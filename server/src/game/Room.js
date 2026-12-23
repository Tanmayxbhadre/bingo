import { randomUUID } from 'node:crypto';
import { BingoEngine } from '../../../shared/game-rules/BingoEngine.js';
import { GAME_CONFIG, ROOM_STATUS } from '../../../shared/constants/gameConstants.js';

/** Authoritative multiplayer Bingo room state and turn manager. */
export class Room {
  /**
   * @param {string} code - 6-character uppercase room code.
   * @param {object} hostInfo - Host player connection metadata.
   * @param {object} [options] - Room configuration overrides.
   */
  constructor(code, hostInfo, options = {}) {
    this.code = code;
    this.status = ROOM_STATUS.LOBBY;
    this.createdAt = Date.now();

    // Configuration
    const bounded = (value, fallback, min, max) => {
      const n = Number(value);
      return Number.isFinite(n) && value != null && value !== '' ? Math.max(min, Math.min(Math.trunc(n), max)) : fallback;
    };
    this.turnDurationSec = bounded(options.turnDurationSec, GAME_CONFIG.DEFAULT_TURN_TIME_SEC, 15, 90);
    this.maxPlayers = bounded(options.maxPlayers, GAME_CONFIG.DEFAULT_MAX_PLAYERS, 2, 24);
    this.isPublic = Boolean(options.isPublic);

    // Host
    this.hostSessionToken = hostInfo.sessionToken;

    // Players: sessionToken -> playerObject
    this.players = new Map();

    // Turn-based game runtime state
    this.turnOrder = []; // Array of sessionTokens
    this.currentTurnIndex = 0;
    this.turnPlayerSessionToken = null;
    this.turnTimeRemaining = this.turnDurationSec;
    this.turnTimer = null;
    this.turnInterval = null;
    this.botTurnTimeout = null;
    this.botMarkTimeouts = [];

    // Numbers history
    this.calledNumbers = [];
    this.calledNumbersSet = new Set();
    this.currentCalledNumber = null;
    this.currentCallerSessionToken = null;

    this.winner = null;
    this.roundId = null;
    this.gameHandlers = {};
    this.chatMessages = [];
    this.lastChatTimestamp = new Map();

    // Add initial host player
    this.addPlayer(
      hostInfo.socketId,
      hostInfo.sessionToken,
      hostInfo.name,
      hostInfo.avatar,
      hostInfo.color || '#55b338',
      true
    );
  }

  addPlayer(socketId, sessionToken, name, avatar, color = '#55b338', isHost = false) {
    if (this.players.size >= this.maxPlayers && !this.players.has(sessionToken)) {
      throw new Error('Room is full');
    }

    // Existing player reconnecting
    if (this.players.has(sessionToken)) {
      return this.reconnectPlayer(sessionToken, socketId);
    }

    const isSpectating = this.status !== ROOM_STATUS.LOBBY;
    const card = isSpectating ? null : BingoEngine.generateCard();

    const player = {
      sessionToken,
      socketId,
      name: String(name || 'Player').slice(0, 16).trim() || 'Player',
      avatar: avatar ? String(avatar).slice(0, 32) : 'cool',
      color: color || '#55b338',
      isHost,
      isSpectator: isSpectating,
      isOnline: true,
      card,
      completedLines: [],
      completedCount: 0,
      winningCells: [],
      isWinner: false,
      score: 0,
      disconnectTimer: null,
      joinedAt: Date.now(),
    };

    this.players.set(sessionToken, player);
    return player;
  }

  addBot(name = 'BingoBot 🤖', avatar = 'robot', color = '#ff4757') {
    if (this.players.size >= this.maxPlayers) {
      throw new Error('Room is full');
    }

    const botToken = 'bot_' + Math.random().toString(36).substring(2, 9);
    const card = this.status === ROOM_STATUS.LOBBY ? BingoEngine.generateCard() : null;

    const botPlayer = {
      sessionToken: botToken,
      socketId: null,
      name: name || 'BingoBot 🤖',
      avatar: avatar || 'robot',
      color: color || '#ff4757',
      isHost: false,
      isSpectator: false,
      isOnline: true,
      isBot: true,
      card,
      completedLines: [],
      completedCount: 0,
      winningCells: [],
      isWinner: false,
      score: 0,
      disconnectTimer: null,
      joinedAt: Date.now(),
    };

    this.players.set(botToken, botPlayer);
    return botPlayer;
  }

  updatePlayerProfile(sessionToken, { name, avatar, color }) {
    const player = this.players.get(sessionToken);
    if (!player) return null;
    if (name) {
      player.name = String(name).slice(0, 16).trim() || player.name;
    }
    if (avatar) {
      player.avatar = String(avatar).slice(0, 32);
    }
    if (color) {
      player.color = String(color).slice(0, 20);
    }
    return player;
  }

  reconnectPlayer(sessionToken, newSocketId) {
    const player = this.players.get(sessionToken);
    if (!player) return null;

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

    player.socketId = newSocketId;
    player.isOnline = true;
    if (!this.hostSessionToken) this.migrateHost();
    if (this.status === ROOM_STATUS.PLAYING && !this.turnPlayerSessionToken && !player.isSpectator && this.calledNumbersSet.size < GAME_CONFIG.TOTAL_CELLS) this.advanceTurn();
    return player;
  }

  handleDisconnect(sessionToken, onExpiredCallback) {
    const player = this.players.get(sessionToken);
    if (!player) return;

    if (!player.isOnline) return;
    player.isOnline = false;
    player.socketId = null;
    if (this.turnPlayerSessionToken === sessionToken && this.status === ROOM_STATUS.PLAYING) {
      this.advanceTurn();
    }
    player.disconnectTimer = setTimeout(() => {
      if (player.isOnline || this.players.get(sessionToken) !== player) return;
      this.removePlayer(sessionToken);
      if (onExpiredCallback) onExpiredCallback(sessionToken);
    }, GAME_CONFIG.RECONNECT_GRACE_PERIOD_MS);
  }

  removePlayer(sessionToken) {
    const player = this.players.get(sessionToken);
    if (player && player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
    }
    this.players.delete(sessionToken);
    this.lastChatTimestamp.delete(sessionToken);

    if (this.hostSessionToken === sessionToken) {
      this.migrateHost();
    }

    if (this.turnPlayerSessionToken === sessionToken && this.status === ROOM_STATUS.PLAYING) {
      this.advanceTurn();
    }
  }

  migrateHost() {
    const humans = [...this.players.values()].filter(p => !p.isBot);
    const newHost = humans.find(p => p.isOnline && !p.isSpectator)
      || humans.find(p => p.isOnline) || humans.find(p => !p.isSpectator) || humans[0];
    this.hostSessionToken = newHost?.sessionToken ?? null;
    for (const p of this.players.values()) p.isHost = p === newHost;
  }

  startGame(onTurnTickOrOptions, onAutoCall, onGameOver, onBotCall) {
    if (this.status !== ROOM_STATUS.LOBBY) return;

    let onTurnTick = onTurnTickOrOptions;
    if (typeof onTurnTickOrOptions === 'object' && onTurnTickOrOptions !== null) {
      onTurnTick = onTurnTickOrOptions.onTurnTick;
      onAutoCall = onTurnTickOrOptions.onAutoCall;
      onGameOver = onTurnTickOrOptions.onGameOver;
      onBotCall = onTurnTickOrOptions.onBotCall;
    }

    const eligible = [...this.players.values()].filter(p => p.isOnline && !p.isSpectator);
    if (!eligible.length) throw new Error('Not enough players to start');
    this.clearTurnTimers();
    this.gameHandlers = { onTurnTick, onAutoCall, onGameOver, onBotCall, onBotMarked: onTurnTickOrOptions?.onBotMarked };
    this.roundId = randomUUID();
    // Reset game state
    this.calledNumbers = [];
    this.calledNumbersSet = new Set();
    this.currentCalledNumber = null;
    this.currentCallerSessionToken = null;
    this.winner = null;
    this.status = ROOM_STATUS.PLAYING;

    // Fresh cards for all non-spectator players
    this.turnOrder = [];
    for (const player of this.players.values()) {
      if (!player.isOnline) { player.isSpectator = true; player.card = null; }
      if (!player.isSpectator) {
        player.card = BingoEngine.generateCard();
        player.completedLines = [];
        player.completedCount = 0;
        player.winningCells = [];
        player.isWinner = false;
        this.turnOrder.push(player.sessionToken);
      }
    }

    if (this.turnOrder.length === 0) {
      throw new Error('Not enough players to start');
    }

    // Shuffle turn order for fairness
    for (let i = this.turnOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.turnOrder[i], this.turnOrder[j]] = [this.turnOrder[j], this.turnOrder[i]];
    }

    this.currentTurnIndex = 0;
    this.turnPlayerSessionToken = this.turnOrder[0];
    this.scheduleTurn();
  }

  // Reset each turn's clock independently of delayed marking on other cards.
  scheduleTurn(remainingSeconds = this.turnDurationSec) {
    this.clearTurnClock();
    if (this.status !== ROOM_STATUS.PLAYING || !this.turnPlayerSessionToken ||
        this.calledNumbersSet.size >= GAME_CONFIG.TOTAL_CELLS) {
      this.turnTimeRemaining = 0;
      return;
    }
    this.turnTimeRemaining = remainingSeconds;
    const {onTurnTick, onAutoCall, onGameOver, onBotCall} = this.gameHandlers;
    this.turnInterval = setInterval(() => {
      this.turnTimeRemaining--;
      onTurnTick?.(this.turnTimeRemaining);
      if (this.turnTimeRemaining <= 0) {
        this.clearTurnClock();
        this.handleTurnTimeout(onAutoCall, onGameOver, onBotCall);
      }
    }, 1000);
    this.checkAndTriggerBotTurn(onBotCall, onGameOver);
  }

  startTurnTimer(onTurnTick, onAutoCall, onGameOver, onBotCall) {
    this.gameHandlers = {...this.gameHandlers, onTurnTick, onAutoCall, onGameOver, onBotCall};
    this.scheduleTurn();
  }

  clearTurnClock() {
    if (this.turnInterval) clearInterval(this.turnInterval);
    if (this.turnTimer) clearTimeout(this.turnTimer);
    if (this.botTurnTimeout) clearTimeout(this.botTurnTimeout);
    this.turnInterval = this.turnTimer = this.botTurnTimeout = null;
  }

  clearTurnTimers() {
    this.clearTurnClock();
    for (const t of this.botMarkTimeouts) {
      clearTimeout(t);
    }
    this.botMarkTimeouts = [];
  }

  /**
   * Smart AI decision engine to pick the best number to call
   */
  pickSmartBotNumber(botPlayer) {
    if (!botPlayer || !botPlayer.card) return null;

    const lineDefs = BingoEngine.getLineDefinitions();
    const candidateWeights = new Map();

    // Collect all uncalled numbers on bot's card
    const uncalledNumbers = botPlayer.card
      .filter((c) => !c.marked && !this.calledNumbersSet.has(c.number))
      .map((c) => c.number);

    if (uncalledNumbers.length === 0) {
      for (let i = GAME_CONFIG.MIN_NUMBER; i <= GAME_CONFIG.MAX_NUMBER; i++) {
        if (!this.calledNumbersSet.has(i)) return i;
      }
      return null;
    }

    // Default weight
    uncalledNumbers.forEach((n) => candidateWeights.set(n, 10));

    // Evaluate each line for urgency
    for (const line of lineDefs) {
      const lineCells = line.cells.map((idx) => botPlayer.card[idx]);
      const markedCount = lineCells.filter((c) => c && c.marked).length;
      const uncalledCellsInLine = lineCells.filter(
        (c) => c && !c.marked && !this.calledNumbersSet.has(c.number)
      );

      let weight = 0;
      if (markedCount === 4) weight = 250; // 1 away from line completion!
      else if (markedCount === 3) weight = 90;
      else if (markedCount === 2) weight = 35;
      else if (markedCount === 1) weight = 15;

      for (const cell of uncalledCellsInLine) {
        candidateWeights.set(cell.number, (candidateWeights.get(cell.number) || 0) + weight);
      }
    }

    // Sort candidates descending by weight
    uncalledNumbers.sort((a, b) => (candidateWeights.get(b) || 0) - (candidateWeights.get(a) || 0));

    // When an immediate line completion is available (weight >= 250), always take it!
    const highestWeight = candidateWeights.get(uncalledNumbers[0]) || 0;
    if (highestWeight >= 250 || Math.random() < 0.85 || uncalledNumbers.length <= 1) {
      return uncalledNumbers[0];
    }
    const topChoices = uncalledNumbers.slice(0, Math.min(3, uncalledNumbers.length));
    return topChoices[Math.floor(Math.random() * topChoices.length)];
  }

  /**
   * Executes bot's turn with human-like thinking delay
   */
  checkAndTriggerBotTurn(onBotCall, onGameOver) {
    if (this.status !== ROOM_STATUS.PLAYING) return;
    if (this.botTurnTimeout) {
      clearTimeout(this.botTurnTimeout);
      this.botTurnTimeout = null;
    }

    const activePlayer = this.players.get(this.turnPlayerSessionToken);
    if (!activePlayer?.isBot || !activePlayer.isOnline || this.calledNumbersSet.size >= GAME_CONFIG.TOTAL_CELLS) return;

    // Realistic human-like delay (1.2 to 2.2 seconds)
    const thinkingDelay = 1200 + Math.floor(Math.random() * 1000);

    this.botTurnTimeout = setTimeout(() => {
      if (this.status !== ROOM_STATUS.PLAYING) return;
      if (this.turnPlayerSessionToken !== activePlayer.sessionToken) return;

      const numberToCall = this.pickSmartBotNumber(activePlayer);
      if (numberToCall) {
        const result = this.callNumber(activePlayer.sessionToken, numberToCall);
        if (onBotCall) onBotCall(result);
        if (result.isWinner && onGameOver) {
          onGameOver(result);
        }
      }
    }, thinkingDelay);
  }

  /**
   * Automatically marks called numbers on all bots' cards with natural response time
   */
  triggerBotMarking(number, onBotMarked, onGameOver) {
    if (this.status !== ROOM_STATUS.PLAYING) return;

    for (const player of this.players.values()) {
      if (player.isBot && player.card && !player.isWinner && !player.card.find(c => c.number === number)?.marked) {
        const delay = 400 + Math.floor(Math.random() * 600);
        const timeout = setTimeout(() => {
          this.botMarkTimeouts = this.botMarkTimeouts.filter(t => t !== timeout);
          if (this.status !== ROOM_STATUS.PLAYING) return;
          try {
            const markRes = this.markNumber(player.sessionToken, number);
            if (onBotMarked) onBotMarked(player, markRes);
            if (markRes.isWinner && onGameOver) {
              onGameOver(markRes);
            }
          } catch (e) {}
        }, delay);
        this.botMarkTimeouts.push(timeout);
      }
    }
  }

  handleTurnTimeout(onAutoCall, onGameOver, onBotCall) {
    if (this.status !== ROOM_STATUS.PLAYING) return;

    const activePlayer = this.players.get(this.turnPlayerSessionToken);
    if (!activePlayer?.isOnline) {
      this.advanceTurn();
      return;
    }

    // Pick an uncalled number from player's card, or random uncalled number
    let numberToCall = null;
    if (activePlayer.card) {
      const unmarkedCell = activePlayer.card.find((c) => !c.marked && !this.calledNumbersSet.has(c.number));
      if (unmarkedCell) {
        numberToCall = unmarkedCell.number;
      }
    }

    if (!numberToCall) {
      // Pick any uncalled 1..25
      const uncalled = [];
      for (let i = GAME_CONFIG.MIN_NUMBER; i <= GAME_CONFIG.MAX_NUMBER; i++) {
        if (!this.calledNumbersSet.has(i)) uncalled.push(i);
      }
      if (uncalled.length > 0) {
        numberToCall = uncalled[Math.floor(Math.random() * uncalled.length)];
      }
    }

    if (numberToCall) {
      const result = this.callNumber(this.turnPlayerSessionToken, numberToCall);
      if (onAutoCall) onAutoCall(result);
      if (result.isWinner && onGameOver) {
        onGameOver(result);
      }
    }
  }

  /**
   * Active player calls a number!
   */
  callNumber(sessionToken, number) {
    if (this.status !== ROOM_STATUS.PLAYING) {
      throw new Error('Game is not active');
    }

    if (this.turnPlayerSessionToken !== sessionToken) {
      throw new Error('It is not your turn to call a number');
    }

    const check = BingoEngine.canCallNumber(number, this.calledNumbersSet);
    if (!check.valid) {
      throw new Error(check.reason);
    }

    const caller = this.players.get(sessionToken);
    if (!caller?.isOnline || caller.isSpectator || !caller.card) throw new Error('Player not active');

    // Register call
    this.calledNumbers.push(number);
    this.calledNumbersSet.add(number);
    this.currentCalledNumber = number;
    this.currentCallerSessionToken = sessionToken;

    // Automatically mark on caller's card because they called it!
    if (caller.card) {
      BingoEngine.markNumber(caller.card, number);
      const evalResult = BingoEngine.evaluateLines(caller.card);
      caller.completedLines = evalResult.completedLines;
      caller.completedCount = evalResult.completedCount;
      caller.winningCells = evalResult.winningCellIndices;

      if (evalResult.isWinner && !caller.isWinner) {
        caller.isWinner = true;
        caller.score += 1;
        this.winner = caller;
        this.status = ROOM_STATUS.GAME_OVER;
        this.clearTurnTimers();
        this.turnPlayerSessionToken = null;
        this.currentCalledNumber = null;

        return {
          success: true,
          number,
          callerSessionToken: sessionToken,
          callerName: caller.name,
          isWinner: true,
          winner: {
            sessionToken: caller.sessionToken,
            name: caller.name,
            avatar: caller.avatar,
            color: caller.color,
            completedCount: caller.completedCount,
          },
        };
      }
    }

    // Once every number has been called, let players finish marking their cards.
    if (this.calledNumbersSet.size >= GAME_CONFIG.TOTAL_CELLS) {
      this.turnPlayerSessionToken = null;
      this.scheduleTurn();
    } else this.advanceTurn();

    const nextPlayer = this.players.get(this.turnPlayerSessionToken);

    return {
      success: true,
      number,
      callerSessionToken: sessionToken,
      callerName: caller.name,
      callerCardMarked: true,
      nextTurnSessionToken: this.turnPlayerSessionToken,
      nextTurnName: nextPlayer ? nextPlayer.name : '',
      isWinner: false,
    };
  }

  /**
   * Opponent marks a called number on their card!
   */
  markNumber(sessionToken, number) {
    if (this.status !== ROOM_STATUS.PLAYING) {
      throw new Error('Game is not active');
    }

    if (!this.calledNumbersSet.has(number)) {
      throw new Error(`Number ${number} has not been called yet!`);
    }

    const player = this.players.get(sessionToken);
    if (!player?.isOnline || player.isSpectator || !player.card) {
      throw new Error('Player or card not found');
    }

    if (player.card.find(c => c.number === number)?.marked) {
      return { success: true, marked: false, alreadyMarked: true, completedCount: player.completedCount };
    }
    const markResult = BingoEngine.markNumber(player.card, number);
    if (!markResult.marked) {
      return { success: false, marked: false, reason: 'Number is not on your card' };
    }

    const evalResult = BingoEngine.evaluateLines(player.card);
    player.completedLines = evalResult.completedLines;
    player.completedCount = evalResult.completedCount;
    player.winningCells = evalResult.winningCellIndices;

    if (evalResult.isWinner && !player.isWinner) {
      player.isWinner = true;
      player.score += 1;
      this.winner = player;
      this.status = ROOM_STATUS.GAME_OVER;
      this.clearTurnTimers();
      this.turnPlayerSessionToken = null;
      this.currentCalledNumber = null;

      return {
        success: true,
        marked: true,
        cellIndex: markResult.cellIndex,
        completedCount: player.completedCount,
        completedLines: player.completedLines,
        isWinner: true,
        winner: {
          sessionToken: player.sessionToken,
          name: player.name,
          avatar: player.avatar,
          color: player.color,
          completedCount: player.completedCount,
        },
      };
    }

    return {
      success: true,
      marked: true,
      cellIndex: markResult.cellIndex,
      completedCount: player.completedCount,
      completedLines: player.completedLines,
      isWinner: false,
    };
  }

  advanceTurn() {
    if (this.status !== ROOM_STATUS.PLAYING) return;
    const previous = this.turnOrder.indexOf(this.turnPlayerSessionToken);
    let next = null;
    for (let i = 1; i <= this.turnOrder.length; i++) {
      const index = (previous + i) % this.turnOrder.length;
      const player = this.players.get(this.turnOrder[index]);
      if (player?.isOnline && !player.isSpectator) {
        next = player.sessionToken;
        this.currentTurnIndex = index;
        break;
      }
    }
    this.turnPlayerSessionToken = next;
    this.scheduleTurn();
  }

  pauseGame() {
    if (this.status !== ROOM_STATUS.PLAYING) return false;
    this.status = ROOM_STATUS.PAUSED;
    this.clearTurnTimers();
    return true;
  }

  resumeGame(handlers, onAutoCall, onGameOver) {
    if (this.status !== ROOM_STATUS.PAUSED) return false;
    if (typeof handlers === 'object' && handlers !== null) this.gameHandlers = handlers;
    else if (typeof handlers === 'function') this.gameHandlers = {...this.gameHandlers, onTurnTick: handlers, onAutoCall, onGameOver};
    this.status = ROOM_STATUS.PLAYING;
    if (this.calledNumbersSet.size >= GAME_CONFIG.TOTAL_CELLS) {
      this.turnPlayerSessionToken = null;
      this.scheduleTurn();
    } else if (!this.players.get(this.turnPlayerSessionToken)?.isOnline) {
      // The paused caller left: a different player gets a full fresh turn.
      this.advanceTurn();
    } else {
      // Pause is not a new turn. Keep its remaining time rather than allowing
      // repeated pause/resume to replenish the clock indefinitely.
      this.scheduleTurn(this.turnTimeRemaining);
    }
    // Pausing cancelled bot marking timers. Restore all missed marks on resume.
    for (const number of this.calledNumbers) {
      this.triggerBotMarking(number, this.gameHandlers.onBotMarked, this.gameHandlers.onGameOver);
    }
    return true;
  }

  resetForNewGame() {
    this.clearTurnTimers();
    this.status = ROOM_STATUS.LOBBY;
    this.roundId = null;
    this.turnOrder = [];
    this.turnPlayerSessionToken = null;
    this.turnTimeRemaining = this.turnDurationSec;
    this.calledNumbers = [];
    this.calledNumbersSet = new Set();
    this.currentCalledNumber = null;
    this.currentCallerSessionToken = null;
    this.winner = null;

    for (const player of this.players.values()) {
      player.isSpectator = false;
      player.card = BingoEngine.generateCard();
      player.completedLines = [];
      player.completedCount = 0;
      player.winningCells = [];
      player.isWinner = false;
    }
  }

  addChatMessage(sessionToken, text) {
    const player = this.players.get(sessionToken);
    if (!player) return null;

    const now = Date.now();
    const lastTime = this.lastChatTimestamp.get(sessionToken) || 0;
    if (now - lastTime < GAME_CONFIG.CHAT_RATE_LIMIT_MS) {
      throw new Error('Message sent too quickly');
    }
    this.lastChatTimestamp.set(sessionToken, now);

    const sanitizedText = text
      .trim()
      .slice(0, 150)
      .replace(/<[^>]*>?/gm, '');

    if (!sanitizedText) return null;

    const chatMsg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sessionToken,
      senderName: player.name,
      senderAvatar: player.avatar,
      senderColor: player.color || '#55b338',
      text: sanitizedText,
      timestamp: now,
      isSystem: false,
    };

    this.chatMessages.push(chatMsg);
    if (this.chatMessages.length > 100) {
      this.chatMessages.shift();
    }

    return chatMsg;
  }

  addSystemMessage(text, type = 'info') {
    const chatMsg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderName: 'skribbl Bot',
      senderAvatar: '✏️',
      text,
      type, // 'info', 'call', 'mark', 'win'
      timestamp: Date.now(),
      isSystem: true,
    };
    this.chatMessages.push(chatMsg);
    if (this.chatMessages.length > 100) {
      this.chatMessages.shift();
    }
    return chatMsg;
  }

  toPublicState(recipientSessionToken) {
    const isPlaying = this.status === ROOM_STATUS.PLAYING;

    const playersList = Array.from(this.players.values()).map((p, idx) => ({
      sessionToken: p.sessionToken,
      name: p.name,
      avatar: p.avatar,
      color: p.color || '#55b338',
      isHost: p.sessionToken === this.hostSessionToken,
      isSpectator: Boolean(p.isSpectator),
      isOnline: Boolean(p.isOnline),
      isBot: Boolean(p.isBot),
      isTurn: isPlaying && p.sessionToken === this.turnPlayerSessionToken,
      completedCount: p.completedCount,
      completedLines: p.completedLines,
      isWinner: p.isWinner,
      score: p.score,
      rank: idx + 1,
    }));

    const selfPlayer = this.players.get(recipientSessionToken);
    const turnPlayer = isPlaying && this.turnPlayerSessionToken ? this.players.get(this.turnPlayerSessionToken) : null;

    return {
      roomCode: this.code,
      status: this.status,
      roundId: this.roundId,
      turnDurationSec: this.turnDurationSec,
      turnTimeRemaining: isPlaying ? this.turnTimeRemaining : 0,
      maxPlayers: this.maxPlayers,
      isPublic: this.isPublic,
      hostSessionToken: this.hostSessionToken,
      isHost: recipientSessionToken === this.hostSessionToken,
      isSpectator: Boolean(selfPlayer?.isSpectator),
      players: playersList,
      playerCount: playersList.length,

      // Turn Info
      turnPlayerSessionToken: isPlaying ? this.turnPlayerSessionToken : null,
      turnPlayerName: turnPlayer ? turnPlayer.name : '',
      turnPlayerAvatar: turnPlayer ? turnPlayer.avatar : '',
      isMyTurn: isPlaying && recipientSessionToken === this.turnPlayerSessionToken,

      // Called numbers
      currentCalledNumber: isPlaying ? this.currentCalledNumber : null,
      currentCallerSessionToken: isPlaying ? this.currentCallerSessionToken : null,
      calledNumbers: this.calledNumbers,

      winner: this.winner
        ? {
            sessionToken: this.winner.sessionToken,
            name: this.winner.name,
            avatar: this.winner.avatar,
            color: this.winner.color || '#55b338',
            completedCount: this.winner.completedCount,
          }
        : null,

      myCard: selfPlayer ? selfPlayer.card : null,
      myCompletedCount: selfPlayer ? selfPlayer.completedCount : 0,
      myCompletedLines: selfPlayer ? selfPlayer.completedLines : [],
      myWinningCells: selfPlayer ? selfPlayer.winningCells : [],
      chatMessages: this.chatMessages.slice(-50),
    };
  }

  /** Returns a lightweight public summary of the room for lobby browser listings. */
  toLobbySummary() {
    return {
      code: this.code,
      status: this.status,
      playerCount: this.players.size,
      maxPlayers: this.maxPlayers,
      turnDurationSec: this.turnDurationSec,
    };
  }

  destroy() {
    this.clearTurnTimers();
    for (const player of this.players.values()) {
      if (player.disconnectTimer) {
        clearTimeout(player.disconnectTimer);
      }
    }
  }
}
