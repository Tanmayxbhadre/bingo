import { roomManager } from '../services/RoomManager.js';
import { SOCKET_EVENTS, ROOM_STATUS } from '../../../shared/constants/gameConstants.js';

/**
 * Registers all Socket.IO event listeners and room lifecycle handlers.
 * @param {import('socket.io').Server} io - Configured Socket.IO server instance.
 */
export function setupSocketHandlers(io) {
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

        // Check if next turn belongs to bot
        room.checkAndTriggerBotTurn(handlers.onBotCall, handlers.onGameOver);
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

        // Check if next turn is another bot
        room.checkAndTriggerBotTurn(handlers.onBotCall, handlers.onGameOver);
        broadcastRoomState(room);
      },
      onBotMarked: (botPlayer, markRes) => {
        broadcastRoomState(room);
      },
    };
    return handlers;
  }

  io.on('connection', (socket) => {
    // 1. Create Room
    socket.on(SOCKET_EVENTS.CREATE_ROOM, (payload, callback) => {
      try {
        const { sessionToken, name, avatar, color, options } = payload || {};
        if (!sessionToken) {
          return callback?.({ success: false, error: 'Session token is required' });
        }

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

        socket.join(room.code);
        room.addSystemMessage(`${name || 'Host'} created room ${room.code}!`);

        const state = room.toPublicState(sessionToken);
        callback?.({ success: true, roomCode: room.code, state });
        broadcastRoomState(room);
      } catch (err) {
        console.error('create_room error:', err);
        callback?.({ success: false, error: err.message || 'Failed to create room' });
      }
    });

    // 2. Join Room
    socket.on(SOCKET_EVENTS.JOIN_ROOM, (payload, callback) => {
      try {
        const { roomCode, sessionToken, name, avatar, color } = payload || {};
        if (!roomCode || !sessionToken) {
          return callback?.({ success: false, error: 'Room code and session token are required' });
        }

        const room = roomManager.getRoom(roomCode);
        if (!room) {
          return callback?.({ success: false, error: 'Room not found' });
        }

        const isReconnect = room.players.has(sessionToken);
        const player = room.addPlayer(socket.id, sessionToken, name, avatar, color, false);

        roomManager.bindSocket(socket.id, room.code, sessionToken);
        socket.join(room.code);

        if (isReconnect) {
          room.addSystemMessage(`${player.name} reconnected!`);
          io.to(room.code).emit(SOCKET_EVENTS.PLAYER_RECONNECTED, {
            sessionToken: player.sessionToken,
            name: player.name,
          });
        } else {
          room.addSystemMessage(`${player.name} joined the game!`);
          io.to(room.code).emit(SOCKET_EVENTS.PLAYER_JOINED, {
            sessionToken: player.sessionToken,
            name: player.name,
            avatar: player.avatar,
          });
        }

        const state = room.toPublicState(sessionToken);
        callback?.({ success: true, roomCode: room.code, state });
        broadcastRoomState(room);
      } catch (err) {
        console.error('join_room error:', err);
        callback?.({ success: false, error: err.message || 'Failed to join room' });
      }
    });

    // 3. List Public Rooms
    socket.on(SOCKET_EVENTS.LIST_PUBLIC_ROOMS, (payload, callback) => {
      try {
        const publicRooms = roomManager.listPublicRooms();
        callback?.({ success: true, rooms: publicRooms });
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 4. Start Game (Host only)
    socket.on(SOCKET_EVENTS.START_GAME, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'You are not in a room' });
        }

        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only the room host can start the game' });
        }

        if (room.status === ROOM_STATUS.PLAYING) {
          return callback?.({ success: false, error: 'Game is already running' });
        }

        const firstPlayer = room.players.get(room.turnPlayerSessionToken);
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
    socket.on(SOCKET_EVENTS.CREATE_BOT_GAME, (payload, callback) => {
      try {
        const { sessionToken, name, avatar, color } = payload || {};
        if (!sessionToken) {
          return callback?.({ success: false, error: 'Session token is required' });
        }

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

        socket.join(room.code);

        // Add smart AI bot to room
        const bot = room.addBot('BingoBot 🤖', 'robot', '#ff4757');
        room.addSystemMessage(`🤖 Solo Practice match against ${bot.name} started! Have fun!`);

        // Start game immediately
        const handlers = getGameHandlers(room);
        room.startGame(handlers);

        const state = room.toPublicState(sessionToken);
        callback?.({ success: true, roomCode: room.code, state });
        io.to(room.code).emit(SOCKET_EVENTS.START_GAME, { roomCode: room.code });
        broadcastRoomState(room);
      } catch (err) {
        console.error('create_bot_game error:', err);
        callback?.({ success: false, error: err.message || 'Failed to start bot match' });
      }
    });

    // 4c. ADD BOT TO LOBBY (Host can fill empty slot with a bot)
    socket.on(SOCKET_EVENTS.ADD_BOT, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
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

        callback?.({ success: true, bot });
        broadcastRoomState(room);
      } catch (err) {
        callback?.({ success: false, error: err.message || 'Failed to add bot' });
      }
    });

    // 5. CALL NUMBER (Active player calls a number on their turn)
    socket.on(SOCKET_EVENTS.CALL_NUMBER, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }

        const { room, sessionToken } = record;
        const number = Number(payload?.number);

        if (!number || isNaN(number)) {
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

          // If next turn is a bot, trigger it
          room.checkAndTriggerBotTurn(handlers.onBotCall, handlers.onGameOver);
        }

        callback?.({ success: true, result });
        broadcastRoomState(room);
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 6. MARK NUMBER (Opponents click a called number on their card)
    socket.on(SOCKET_EVENTS.MARK_NUMBER, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }

        const { room, sessionToken } = record;
        const number = Number(payload?.number);
        const player = room.players.get(sessionToken);

        const result = room.markNumber(sessionToken, number);

        if (result.marked) {
          room.addSystemMessage(`✏️ ${player.name} marked number ${number}! (${result.completedCount}/5 lines)`, 'mark');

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
        broadcastRoomState(room);
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 7. Pause Game
    socket.on(SOCKET_EVENTS.PAUSE_GAME, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) return;
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only host can pause' });
        }

        const paused = room.pauseGame();
        if (paused) {
          room.addSystemMessage('The game was paused by the host.');
          callback?.({ success: true });
          broadcastRoomState(room);
        }
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 8. Resume Game
    socket.on(SOCKET_EVENTS.RESUME_GAME, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) return;
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only host can resume' });
        }

        const resumed = room.resumeGame(
          (timeRemaining) => io.to(room.code).emit('turn_tick', { timeRemaining }),
          (autoCallResult) => {
            room.addSystemMessage(`⏰ Auto-called ${autoCallResult.number}!`, 'call');
            io.to(room.code).emit(SOCKET_EVENTS.NUMBER_CALLED, autoCallResult);
            broadcastRoomState(room);
          },
          (gameOverResult) => {
            io.to(room.code).emit(SOCKET_EVENTS.GAME_OVER, gameOverResult);
            broadcastRoomState(room);
          }
        );

        if (resumed) {
          room.addSystemMessage('The game resumed.');
          callback?.({ success: true });
          broadcastRoomState(room);
        }
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 9. Play Again
    socket.on(SOCKET_EVENTS.PLAY_AGAIN, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) return;
        const { room, sessionToken } = record;
        if (room.hostSessionToken !== sessionToken) {
          return callback?.({ success: false, error: 'Only host can reset game' });
        }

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
    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) {
          return callback?.({ success: false, error: 'Not in a room' });
        }

        const { room, sessionToken } = record;
        const text = payload?.text || '';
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
    socket.on(SOCKET_EVENTS.REACTION_EMOJI, (payload) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
        if (!record || !record.room) return;
        const { room, sessionToken } = record;
        const player = room.players.get(sessionToken);
        const emoji = String(payload?.emoji || '🎉').slice(0, 6);

        io.to(room.code).emit(SOCKET_EVENTS.REACTION_EMOJI, {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          emoji,
          senderSessionToken: sessionToken,
          senderName: player ? player.name : 'Someone',
          senderColor: player ? player.avatarColor : '#0084ff',
          xPos: Math.floor(Math.random() * 70) + 15,
          timestamp: Date.now(),
        });
      } catch (err) {
        console.error('Reaction emoji error:', err);
      }
    });

    // 10c. Update Character / Profile in Room
    socket.on(SOCKET_EVENTS.UPDATE_PROFILE, (payload, callback) => {
      try {
        const record = roomManager.getRoomBySocket(socket.id);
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
          callback?.({ success: true, player });
        }
      } catch (err) {
        callback?.({ success: false, error: err.message });
      }
    });

    // 11. Leave Room
    socket.on(SOCKET_EVENTS.LEAVE_ROOM, () => {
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
        broadcastRoomState(room);
      });
      room.addSystemMessage(`${playerName} lost connection.`);
      broadcastRoomState(room);
    } else {
      room.removePlayer(sessionToken);
      room.addSystemMessage(`${playerName} left the room.`);
      broadcastRoomState(room);
    }

    if (room.players.size === 0) {
      roomManager.deleteRoom(room.code);
    }
  }
}
