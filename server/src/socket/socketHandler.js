import { randomBytes } from 'node:crypto';
import { roomManager } from '../services/RoomManager.js';
import { SOCKET_EVENTS, ROOM_STATUS, AVATARS } from '../../../shared/constants/gameConstants.js';

/**
 * Registers all Socket.IO event listeners and room lifecycle handlers.
 * @param {import('socket.io').Server} io - Configured Socket.IO server instance.
 */
export function setupSocketHandlers(io) {
  const validToken = token => typeof token === 'string' && token.length > 0 && token.length <= 128 && !token.startsWith('bot_');
  const newKey = () => randomBytes(32).toString('hex');

  function activeBinding(socket) {
    const record = roomManager.getRoomBySocket(socket.id);
    const player = record?.room?.players.get(record.sessionToken);
    return player?.socketId === socket.id && player.isOnline ? record : null;
  }

  function reconcileRoom(room) {
    const humans = [...room.players.values()].filter(p => !p.isBot);
    if (!humans.length) {
      roomManager.deleteRoom(room.code);
      return;
    }
    if (room.status !== ROOM_STATUS.LOBBY && !humans.some(p => !p.isSpectator)) {
      room.resetForNewGame();
      room.migrateHost();
    }
    broadcastRoomState(room);
  }
  function broadcastRoomState(room) {
    for (const player of room.players.values()) {
      if (player.socketId) {
        const personalState = room.toPublicState(player.sessionToken);
        io.to(player.socketId).emit(SOCKET_EVENTS.ROOM_UPDATED, personalState);
      }
    }
  }

  function getGameHandlers(room) {
    const handlers = {
      onTurnTick: (timeRemaining) => {
        io.to(room.code).emit('turn_tick', { timeRemaining });
      },
      onAutoCall: (autoCallResult) => {
        room.addSystemMessage(`⏰ Time up! Auto-called ${autoCallResult.number}!`, 'call');
        io.to(room.code).emit(SOCKET_EVENTS.NUMBER_CALLED, {
          number: autoCallResult.number,
          callerSessionToken: autoCallResult.callerSessionToken,
          callerName: autoCallResult.callerName,
          nextTurnSessionToken: autoCallResult.nextTurnSessionToken,
          nextTurnName: autoCallResult.nextTurnName,
        });

        // Trigger bot marking for this number
        room.triggerBotMarking(autoCallResult.number, handlers.onBotMarked, handlers.onGameOver);

        broadcastRoomState(room);
      },
      onGameOver: (gameOverResult) => {
        if (gameOverResult.winner) {
          room.addSystemMessage(`🎉 BINGO! ${gameOverResult.winner.name} completed 5 lines and won the game! 🏆`, 'win');
          io.to(room.code).emit(SOCKET_EVENTS.GAME_OVER, {
            winner: gameOverResult.winner,
          });
        }
        broadcastRoomState(room);
      },
      onBotCall: (botResult) => {
        room.addSystemMessage(`🤖 ${botResult.callerName} called number ${botResult.number}! Click it on your card!`, 'call');
        io.to(room.code).emit(SOCKET_EVENTS.NUMBER_CALLED, {
          number: botResult.number,
          callerSessionToken: botResult.callerSessionToken,
          callerName: botResult.callerName,
          nextTurnSessionToken: botResult.nextTurnSessionToken,
          nextTurnName: botResult.nextTurnName,
        });

        // Trigger bot marking for other bots if any
        room.triggerBotMarking(botResult.number, handlers.onBotMarked, handlers.onGameOver);

        broadcastRoomState(room);
      },
      onBotMarked: (botPlayer, markRes) => {
        broadcastRoomState(room);
      },
    };
    return handlers;
  }

  io.on('connection', (socket) => {
    // Socket.IO clients can send extra data in the acknowledgement position.
    // Never call an untrusted non-function, including inside an error handler.
    const onRequest = (event, handler) => socket.on(event, (payload, acknowledgement) => {
      const callback = typeof acknowledgement === 'function' ? acknowledgement : undefined;
      if (payload != null && (typeof payload !== 'object' || Array.isArray(payload))) {
        return callback?.({ success: false, error: 'Invalid request payload' });
      }
      const data = payload || {};
      if ([SOCKET_EVENTS.CREATE_ROOM, SOCKET_EVENTS.CREATE_BOT_GAME, SOCKET_EVENTS.JOIN_ROOM, SOCKET_EVENTS.UPDATE_PROFILE].includes(event)) {
        if ((data.name != null && (typeof data.name !== 'string' || data.name.length > 64)) ||
            (data.avatar != null && !AVATARS.some(avatar => avatar.id === data.avatar)) ||
            (data.color != null && (typeof data.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(data.color)))) {
          return callback?.({ success: false, error: 'Invalid player profile' });
        }
      }
      if (event === SOCKET_EVENTS.CREATE_ROOM && data.options != null &&
          (typeof data.options !== 'object' || Array.isArray(data.options) ||
           ['maxPlayers', 'turnDurationSec'].some(key => data.options[key] != null && typeof data.options[key] !== 'number') ||
           (data.options.isPublic != null && typeof data.options.isPublic !== 'boolean'))) {
        return callback?.({ success: false, error: 'Invalid room options' });
      }
      handler(data, callback);
    });
    let lastReactionAt = -Infinity;

    // 1. Create Room
    onRequest(SOCKET_EVENTS.CREATE_ROOM, (payload, callback) => {
      try {
        const { sessionToken, name, avatar, color, options } = payload || {};
        if (!validToken(sessionToken)) {
          return callback?.({ success: false, error: 'Session token is required' });
        }

        handleUserLeave(socket);
        const room = roomManager.createRoom(
          {
            socketId: socket.id,
            sessionToken,
            name: name || 'Host',
            avatar: avatar || 'cool',
            color: color || '#55b338',
          },
          options || {}
        );

        const player = room.players.get(sessionToken);
        player.resumeKey = newKey();
        socket.join(room.code);
        room.addSystemMessage(`${player.name} created room ${room.code}!`);

        const state = room.toPublicState(sessionToken);
        callback?.({ success: true, roomCode: room.code, state, resumeKey: room.players.get(sessionToken).resumeKey });
        broadcastRoomState(room);
      } catch (err) {
        console.error('create_room error:', err);
        callback?.({ success: false, error: err.message || 'Failed to create room' });
      }
    });

    // 2. Join Room
    onRequest(SOCKET_EVENTS.JOIN_ROOM, (payload, callback) => {
      try {
        const { roomCode, sessionToken, name, avatar, color, resumeKey, requireLobby } = payload || {};
        if (typeof roomCode !== 'string' || !validToken(sessionToken)) {
          return callback?.({ success: false, error: 'Room code and session token are required' });
        }

        const room = roomManager.getRoom(roomCode);
        if (!room) {
          return callback?.({ success: false, error: 'Room not found' });
        }

        const existing = room.players.get(sessionToken);
        if (requireLobby && !existing && room.status !== ROOM_STATUS.LOBBY) return callback?.({success:false,error:'Room already started'});
        if (existing && (existing.isBot || (existing.socketId !== socket.id && (!resumeKey || resumeKey !== existing.resumeKey)))) {
          return callback?.({ success: false, error: 'This player session cannot be resumed' });
        }
        if (!existing && room.players.size >= room.maxPlayers) return callback?.({success:false,error:'Room is full'});
        const current = roomManager.getRoomBySocket(socket.id);
        if (current?.roomCode === room.code && current.sessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Leave this room before changing player identity' });
        }
        if (current && (current.roomCode !== room.code || current.sessionToken !== sessionToken)) handleUserLeave(socket);
        const oldSocketId = existing?.socketId;
        if (oldSocketId && oldSocketId !== socket.id) {
          roomManager.unbindSocket(oldSocketId);
          const oldSocket = io.sockets.sockets.get(oldSocketId);
          oldSocket?.leave(room.code);
          oldSocket?.emit(SOCKET_EVENTS.ERROR, 'This room was opened in another tab.');
        }
        const isReconnect = Boolean(existing);
        const player = room.addPlayer(socket.id, sessionToken, name, avatar, color, false);
        if (!player.resumeKey) player.resumeKey = newKey();

        roomManager.bindSocket(socket.id, room.code, sessionToken);
        socket.join(room.code);

        if (isReconnect && oldSocketId !== socket.id) {
          room.addSystemMessage(`${player.name} reconnected!`);
          io.to(room.code).emit(SOCKET_EVENTS.PLAYER_RECONNECTED, {
            sessionToken: player.sessionToken,
            name: player.name,
          });
        } else if (!isReconnect) {
          room.addSystemMessage(`${player.name} joined the game!`);
          io.to(room.code).emit(SOCKET_EVENTS.PLAYER_JOINED, {
            sessionToken: player.sessionToken,
            name: player.name,
            avatar: player.avatar,
          });
        }

        const state = room.toPublicState(sessionToken);
        callback?.({ success: true, roomCode: room.code, state, resumeKey: room.players.get(sessionToken).resumeKey });
        broadcastRoomState(room);
      } catch (err) {
        console.error('join_room error:', err);
        callback?.({ success: false, error: err.message || 'Failed to join room' });
      }
    });

    // 3. List Public Rooms
    onRequest(SOCKET_EVENTS.LIST_PUBLIC_ROOMS, (payload, callback) => {
      try {
        const publicRooms = roomManager.listPublicRooms();
        callback?.({ success: true, rooms: publicRooms });
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 4. Start Game (Host only)
    onRequest(SOCKET_EVENTS.START_GAME, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'You are not in a room' });
        }

        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only the room host can start the game' });
        }

        if (room.status !== ROOM_STATUS.LOBBY) {
          return callback?.({ success: false, error: 'Return to the lobby before starting a new round' });
        }
        if ([...room.players.values()].filter(p => p.isOnline && !p.isSpectator).length < 2) return callback?.({ success: false, error: 'At least two online players are needed (or add a bot)' });
        room.addSystemMessage('The game has started! Players take turns calling numbers. First to 5 lines wins! 🏆');

        const handlers = getGameHandlers(room);
        room.startGame(handlers);

        callback?.({ success: true });
        io.to(room.code).emit(SOCKET_EVENTS.START_GAME, { roomCode: room.code });
        broadcastRoomState(room);
      } catch (err) {
        console.error('game_start error:', err);
        callback?.({ success: false, error: err.message });
      }
    });

    // 4b. CREATE BOT GAME (Instant Solo Play vs AI)
    onRequest(SOCKET_EVENTS.CREATE_BOT_GAME, (payload, callback) => {
      try {
        const { sessionToken, name, avatar, color } = payload || {};
        if (!validToken(sessionToken)) {
          return callback?.({ success: false, error: 'Session token is required' });
        }

        handleUserLeave(socket);
        const room = roomManager.createRoom(
          {
            socketId: socket.id,
            sessionToken,
            name: name || 'Player',
            avatar: avatar || 'cool',
            color: color || '#55b338',
          },
          { turnDurationSec: 45, maxPlayers: 2, isPublic: false }
        );

        room.players.get(sessionToken).resumeKey = newKey();
        socket.join(room.code);

        // Add smart AI bot to room
        const bot = room.addBot('BingoBot 🤖', 'robot', '#ff4757');
        room.addSystemMessage(`🤖 Solo Practice match against ${bot.name} started! Have fun!`);

        // Start game immediately
        const handlers = getGameHandlers(room);
        room.startGame(handlers);

        const state = room.toPublicState(sessionToken);
        callback?.({ success: true, roomCode: room.code, state, resumeKey: room.players.get(sessionToken).resumeKey });
        io.to(room.code).emit(SOCKET_EVENTS.START_GAME, { roomCode: room.code });
        broadcastRoomState(room);
      } catch (err) {
        console.error('create_bot_game error:', err);
        callback?.({ success: false, error: err.message || 'Failed to start bot match' });
      }
    });

    // 4c. ADD BOT TO LOBBY (Host can fill empty slot with a bot)
    onRequest(SOCKET_EVENTS.ADD_BOT, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only the host can add a bot' });
        }
        if (room.status !== ROOM_STATUS.LOBBY) {
          return callback?.({ success: false, error: 'Can only add bots in lobby' });
        }

        const botNames = ['BingoBot 🤖', 'DoodleBot ⚡', 'PixelBot 🎮', 'StarBot ⭐'];
        const existingBots = Array.from(room.players.values()).filter((p) => p.isBot).length;
        const botName = botNames[existingBots % botNames.length];

        const bot = room.addBot(botName, 'robot', '#ff4757');
        room.addSystemMessage(`🤖 ${bot.name} joined the room!`);

        callback?.({ success: true });
        broadcastRoomState(room);
      } catch (err) {
        callback?.({ success: false, error: err.message || 'Failed to add bot' });
      }
    });

    // 5. CALL NUMBER (Active player calls a number on their turn)
    onRequest(SOCKET_EVENTS.CALL_NUMBER, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }

        const { room, sessionToken } = record;
        const number = payload?.number;

        if (!Number.isInteger(number)) {
          return callback?.({ success: false, error: 'Invalid number' });
        }

        const result = room.callNumber(sessionToken, number);

        // System announcement: Player called number!
        room.addSystemMessage(`📢 ${result.callerName} called number ${result.number}! Click it on your card!`, 'call');

        // Broadcast to everyone that the number has been called
        io.to(room.code).emit(SOCKET_EVENTS.NUMBER_CALLED, {
          number: result.number,
          callerSessionToken: result.callerSessionToken,
          callerName: result.callerName,
          nextTurnSessionToken: result.nextTurnSessionToken,
          nextTurnName: result.nextTurnName,
        });

        const handlers = getGameHandlers(room);

        if (result.isWinner) {
          room.addSystemMessage(`🎉 BINGO! ${result.winner.name} completed 5 lines and won! 🏆`, 'win');
          io.to(room.code).emit(SOCKET_EVENTS.GAME_OVER, {
            winner: result.winner,
          });
        } else {
          // Trigger bot marking for this called number
          room.triggerBotMarking(number, handlers.onBotMarked, handlers.onGameOver);

        }

        callback?.({ success: true, result });
        broadcastRoomState(room);
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 6. MARK NUMBER (Opponents click a called number on their card)
    onRequest(SOCKET_EVENTS.MARK_NUMBER, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }

        const { room, sessionToken } = record;
        const number = payload?.number;
        const player = room.players.get(sessionToken);

        const result = room.markNumber(sessionToken, number);

        if (result.marked) {
          // The board and roster display marking progress. Do not flood every
          // room state/chat with one redundant log entry per stamped cell.
          io.to(room.code).emit(SOCKET_EVENTS.CELL_MARKED, {
            sessionToken,
            playerName: player.name,
            number,
            completedCount: result.completedCount,
          });
        }

        if (result.isWinner) {
          room.addSystemMessage(`🎉 BINGO! ${result.winner.name} completed 5 lines and won! 🏆`, 'win');
          io.to(room.code).emit(SOCKET_EVENTS.GAME_OVER, {
            winner: result.winner,
          });
        }

        callback?.({ success: true, result });
        // A repeat tap/late retry is acknowledged, but has changed no state.
        // Avoid serializing and sending every private card/chat history again.
        if (result.marked) broadcastRoomState(room);
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 7. Pause Game
    onRequest(SOCKET_EVENTS.PAUSE_GAME, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) return callback?.({success:false,error:'Not in a room'});
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only host can pause' });
        }

        const paused = room.pauseGame();
        if (paused) {
          room.addSystemMessage('The game was paused by the host.');
          callback?.({ success: true });
          broadcastRoomState(room);
        } else callback?.({success:false,error:'Game is not active'});
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 8. Resume Game
    onRequest(SOCKET_EVENTS.RESUME_GAME, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) return callback?.({success:false,error:'Not in a room'});
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only host can resume' });
        }

        const resumed = room.resumeGame(getGameHandlers(room));

        if (resumed) {
          room.addSystemMessage('The game resumed.');
          callback?.({ success: true });
          broadcastRoomState(room);
        } else callback?.({success:false,error:'Game is not paused'});
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 9. Play Again
    onRequest(SOCKET_EVENTS.PLAY_AGAIN, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) return callback?.({success:false,error:'Not in a room'});
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only host can reset game' });
        }

        if (room.status !== ROOM_STATUS.GAME_OVER) return callback?.({success:false,error:'Finish the current round first'});
        const hasBots = Array.from(room.players.values()).some((p) => p.isBot);
        room.resetForNewGame();

        if (hasBots && room.players.size <= 2) {
          // Instant rematch against bot!
          const handlers = getGameHandlers(room);
          room.startGame(handlers);
          room.addSystemMessage('Rematch started! Good luck! 🤖⚡');
          callback?.({ success: true });
          io.to(room.code).emit(SOCKET_EVENTS.START_GAME, { roomCode: room.code });
          broadcastRoomState(room);
        } else {
          room.addSystemMessage('New round ready! Host can start when everyone is ready.');
          callback?.({ success: true });
          broadcastRoomState(room);
        }
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 10. Live Chat Message
    onRequest(SOCKET_EVENTS.CHAT_MESSAGE, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }

        const { room, sessionToken } = record;
        const text = payload?.text;
        if (typeof text !== 'string' || text.length > 2000) {
          return callback?.({ success: false, error: 'Message must be text (maximum 2000 characters)' });
        }
        const msg = room.addChatMessage(sessionToken, text);

        if (msg) {
          io.to(room.code).emit(SOCKET_EVENTS.CHAT_MESSAGE, msg);
          callback?.({ success: true, message: msg });
        } else {
          callback?.({ success: false, error: 'Empty message' });
        }
      } catch (err) {
        callback?.({ success: false, error: err.message || 'Chat error' });
      }
    });

    // 10b. Real-Time Floating Emoji Reaction
    onRequest(SOCKET_EVENTS.REACTION_EMOJI, (payload) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) return;
        const { room, sessionToken } = record;
        const player = room.players.get(sessionToken);
        if (typeof payload?.emoji !== 'string' || !payload.emoji.trim() || payload.emoji.length > 16) return;
        const now = Date.now();
        if (now - lastReactionAt < 250) return;
        lastReactionAt = now;
        const emoji = payload.emoji;

        io.to(room.code).emit(SOCKET_EVENTS.REACTION_EMOJI, {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          emoji,
          senderSessionToken: sessionToken,
          senderName: player ? player.name : 'Someone',
          senderColor: player?.color || '#0084ff',
          xPos: Math.floor(Math.random() * 70) + 15,
          timestamp: Date.now(),
        });
      } catch (err) {
        console.error('Reaction emoji error:', err);
      }
    });

    // 10c. Update Character / Profile in Room
    onRequest(SOCKET_EVENTS.UPDATE_PROFILE, (payload, callback) => {
      try {
        const record = activeBinding(socket);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }
        const { room, sessionToken } = record;
        const player = room.updatePlayerProfile(sessionToken, {
          name: payload?.name,
          avatar: payload?.avatar,
          color: payload?.color,
        });

        if (player) {
          broadcastRoomState(room);
          callback?.({ success: true });
        }
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 11. Leave Room
    onRequest(SOCKET_EVENTS.LEAVE_ROOM, () => {
      handleUserLeave(socket);
    });

    // 12. Disconnect
    socket.on('disconnect', () => {
      handleUserLeave(socket, true);
    });
  });

  function handleUserLeave(socket, isDisconnect = false) {
    const record = roomManager.getRoomBySocket(socket.id);
    if (!record || !record.room) return;

    const { room, sessionToken } = record;
    roomManager.unbindSocket(socket.id);
    socket.leave(room.code);

    const player = room.players.get(sessionToken);
    if (!player) return;

    // CRITICAL: If the player has already reconnected with a newer socket,
    // ignore this stale disconnect event so active players aren't marked 'Offline'.
    if (player.socketId && player.socketId !== socket.id) {
      return;
    }

    const playerName = player.name || 'A player';

    if (isDisconnect) {
      room.handleDisconnect(sessionToken, () => {
        room.addSystemMessage(`${playerName} left the game (disconnected).`);
        reconcileRoom(room);
      });
      room.addSystemMessage(`${playerName} lost connection.`);
      broadcastRoomState(room);
    } else {
      room.removePlayer(sessionToken);
      room.addSystemMessage(`${playerName} left the room.`);
      reconcileRoom(room);
    }
  }
}
