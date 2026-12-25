import React, { createContext, useContext, useEffect, useState, useRef, useCallback, useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS, AVATARS, SKRIBBL_COLORS, ROOM_STATUS } from '@shared/constants/gameConstants.js';
import { local, session } from '../services/storage.js';
import { createSignal, reconcileRoomSnapshot, createPendingRequest } from '../services/liveSignals.js';
import { sounds } from '../services/soundEffects.js';

const GameContext = createContext(null);
const SignalsContext = createContext(null);

// Public player IDs identify UI rows; the server-issued resume key is private.
function readResumeKey(code) {
  try { return JSON.parse(session.getItem('bingo_resume') || 'null')?.[code]; } catch { return undefined; }
}
function saveResumeKey(result) {
  if (result?.roomCode && result?.resumeKey) {
    try { session.setItem('bingo_resume', JSON.stringify({[result.roomCode]: result.resumeKey})); } catch {}
  }
}
function emitAcknowledged(socket, event, payload, callback) {
  if (!socket?.connected) return callback({success:false,error:'Connection lost. Reconnect and try again.'});
  socket.timeout(10000).emit(event, payload, (err, result) => {
    callback(err ? {success:false,error:'The server did not respond. Try again.'} : result);
  });
}

/**
 * Maps a player's career win count to their current rank title, badge, and next milestone.
 * @param {number} [wins=0]
 * @returns {{title: string, badge: string, color: string, nextAt: number | null}}
 */
export function getRankInfo(wins = 0) {
  if (wins >= 20) return { title: 'Grandmaster', badge: '👑', color: 'text-amber-500', nextAt: null };
  if (wins >= 10) return { title: 'Champion', badge: '🏆', color: 'text-yellow-600', nextAt: 20 };
  if (wins >= 6) return { title: 'Bingo Star', badge: '⭐', color: 'text-sky-500', nextAt: 10 };
  if (wins >= 3) return { title: 'Bingo Scout', badge: '🎯', color: 'text-emerald-600', nextAt: 6 };
  if (wins >= 1) return { title: 'Apprentice', badge: '🎖️', color: 'text-indigo-600', nextAt: 3 };
  return { title: 'Rookie', badge: '🥉', color: 'text-slate-600', nextAt: 1 };
}

export function GameProvider({ children }) {
  const [sessionToken] = useState(() => {
    let token = session.getItem('bingo_session_token');
    if (!token || token.length > 128 || token.startsWith('bot_')) {
      session.removeItem('bingo_resume');
      token = 'user_' + (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).substring(2, 10) + Date.now().toString(36));
      session.setItem('bingo_session_token', token);
    }
    return token;
  });

  const [name, setName] = useState(() => (local.getItem('bingo_name') || '').trim().slice(0, 16) || 'Player');
  const [avatarIndex, setAvatarIndex] = useState(() => {
    const saved = local.getItem('bingo_avatar_idx');
    return Number.isInteger(Number(saved)) && AVATARS[Number(saved)] ? Number(saved) : 0;
  });
  const [avatarColor, setAvatarColor] = useState(() => {
    const color = local.getItem('bingo_avatar_color');
    return /^#[0-9a-f]{6}$/i.test(color || '') ? color : SKRIBBL_COLORS[0];
  });

  // Player Career Stats & Win Streak
  const [stats, setStats] = useState(() => {
    try {
      const saved = local.getItem('bingo_player_stats');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && ['played','wins','winStreak','bestStreak','totalLines'].every(k => Number.isSafeInteger(parsed[k]) && parsed[k] >= 0)) return parsed;
      }
    } catch (e) {}
    return {
      played: 0,
      wins: 0,
      winStreak: 0,
      bestStreak: 0,
      totalLines: 0,
    };
  });

  const [roomState, setRoomState] = useState(null);
  const [publicRooms, setPublicRooms] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [isMuted, setIsMuted] = useState(sounds.isMuted);
  const [signals] = useState(() => ({clock: createSignal(45), reactions: createSignal([])}));

  const currentAvatar = AVATARS[avatarIndex] || AVATARS[0];

  const socketRef = useRef(null);
  const currentRoomCodeRef = useRef(null);
  // Route recovery must not undo an intentional Leave during navigation.
  const lastLeftRoomRef = useRef(null);
  const recordedMatchRef = useRef(session.getItem('bingo_last_round'));
  const callingRef = useRef(null);
  if (!callingRef.current) callingRef.current = createPendingRequest();
  const roomRequestRef = useRef(0);
  const roomSnapshotRef = useRef(null);
  const statsRef = useRef(stats);
  const nameRef = useRef(name);
  const avatarRef = useRef(currentAvatar);
  const colorRef = useRef(avatarColor);

  useEffect(() => {
    nameRef.current = name;
  }, [name]);
  useEffect(() => {
    avatarRef.current = currentAvatar;
  }, [currentAvatar]);
  useEffect(() => {
    colorRef.current = avatarColor;
  }, [avatarColor]);

  useEffect(() => {
    signals.reactions.set([]);
  }, [roomState?.roomCode, roomState?.roundId]);

  useEffect(() => {
    roomSnapshotRef.current = roomState;
    if (roomState?.roomCode) {
      currentRoomCodeRef.current = roomState.roomCode;
    }
  }, [roomState?.roomCode]);

  // The join acknowledgement may be the only state received after a reload.
  // Apply the same round/stat bookkeeping as live state broadcasts.
  const acceptRoomState = (updatedState) => {
    if (!updatedState) return;
    if (!roomSnapshotRef.current?.isMyTurn && updatedState.isMyTurn) sounds.playTurnAlert();
    const next = reconcileRoomSnapshot(roomSnapshotRef.current, updatedState);
    roomSnapshotRef.current = next;
    setRoomState(next);
    if (updatedState.turnTimeRemaining !== undefined) signals.clock.set(updatedState.turnTimeRemaining);

    if (updatedState.status !== ROOM_STATUS.GAME_OVER || !updatedState.winner || updatedState.isSpectator) return;
    const matchKey = updatedState.roundId || `${updatedState.roomCode}-${updatedState.winner.sessionToken}-${updatedState.calledNumbers?.length || 0}`;
    if (recordedMatchRef.current === matchKey) return;
    recordedMatchRef.current = matchKey;
    session.setItem('bingo_last_round', matchKey);
    const isMe = updatedState.winner.sessionToken === sessionToken;
    const prev = statsRef.current;
    const streak = isMe ? prev.winStreak + 1 : 0;
    const nextStats = {
      played: prev.played + 1,
      wins: prev.wins + (isMe ? 1 : 0),
      winStreak: streak,
      bestStreak: Math.max(prev.bestStreak, streak),
      totalLines: prev.totalLines + (updatedState.myCompletedCount || 0),
    };
    local.setItem('bingo_player_stats', JSON.stringify(nextStats));
    statsRef.current = nextStats;
    setStats(nextStats);
  };

  useEffect(() => {
    // In local dev on Vite, connect directly to backend on 4000
    // When embedded in iframes or portals (itch.io, CrazyGames), connect to live Render backend
    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    const serverUrl =
      import.meta.env.VITE_SERVER_URL ||
      (isLocalhost
        ? (import.meta.env.DEV ? 'http://localhost:4000' : window.location.origin)
        : (typeof window !== 'undefined' &&
           (window.location.origin.includes('trybingo.me') ||
            window.location.origin.includes('onrender.com'))
            ? window.location.origin
            : 'https://trybingo.me'));

    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;
    const reactionTimers = new Set();

    socket.on('connect', () => {
      setConnected(true);
      setError(null);

      // Rebind to active room if socket reconnected
      const code = currentRoomCodeRef.current;
      const requestId = roomRequestRef.current;
      const connectionId = socket.id;
      if (code && sessionToken) {
        emitAcknowledged(socket,
          SOCKET_EVENTS.JOIN_ROOM,
          {
            roomCode: code,
            sessionToken,
            resumeKey: readResumeKey(code),
            name: nameRef.current || 'Player',
            avatar: avatarRef.current?.id || 'cool',
            color: colorRef.current || '#55b338',
          },
          (res) => {
            if (requestId !== roomRequestRef.current || code !== currentRoomCodeRef.current || socket.id !== connectionId) return;
            if (res?.success && res.state) {
              saveResumeKey(res);
              acceptRoomState(res.state);
            } else {
              currentRoomCodeRef.current = null;
              setError(res?.error || 'Could not reconnect to the room');
              setRoomState(null);
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      callingRef.current.cancel();
      setConnected(false);
    });

    // ROOM_UPDATED delivers the authoritative personal state; do not rejoin on every start.
    socket.on(SOCKET_EVENTS.ERROR, message => {
      callingRef.current.cancel();
      // A superseded tab must not automatically reclaim the new socket.
      try { session.removeItem('bingo_resume'); } catch {}
      currentRoomCodeRef.current = null;
      roomRequestRef.current += 1;
      roomSnapshotRef.current = null;
      setRoomState(null);
      setError(typeof message === 'string' ? message : 'Room connection lost.');
    });

    socket.on(SOCKET_EVENTS.ROOM_UPDATED, (updatedState) => {
      if (currentRoomCodeRef.current !== updatedState.roomCode) return;
      acceptRoomState(updatedState);
    });

    socket.on('turn_tick', ({ timeRemaining }) => {
      if (currentRoomCodeRef.current) signals.clock.set(timeRemaining);
    });

    // When opponent or caller calls a number
    socket.on(SOCKET_EVENTS.NUMBER_CALLED, (data) => {
      sounds.playNumberCall();
    });

    socket.on(SOCKET_EVENTS.PLAYER_JOINED, () => {
      sounds.playJoin();
    });

    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, (msg) => {
      const prev = roomSnapshotRef.current;
      if (!prev || prev.chatMessages.some(m => m.id === msg.id)) return;
      const next = {...prev, chatMessages: [...prev.chatMessages, msg].slice(-50)};
      roomSnapshotRef.current = next;
      setRoomState(next);
    });

    // Real-time floating emoji reaction
    socket.on(SOCKET_EVENTS.REACTION_EMOJI, (reaction) => {
      if (!currentRoomCodeRef.current) return;
      sounds.playReaction();
      signals.reactions.set(prev => [...prev.slice(-3), reaction]);
      const timer = setTimeout(() => {
        reactionTimers.delete(timer);
        signals.reactions.set(prev => prev.some(r => r.id === reaction.id) ? prev.filter(r => r.id !== reaction.id) : prev);
      }, 2400);
      reactionTimers.add(timer);
    });

    return () => {
      callingRef.current.cancel();
      roomRequestRef.current += 1;
      for (const timer of reactionTimers) clearTimeout(timer);
      socket.removeAllListeners();
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [sessionToken]);

  const updateProfile = (newName, newAvatarIdx, newColor) => {
    let updatedName = name;
    let updatedAvatarId = currentAvatar.id;
    let updatedColor = avatarColor;

    if (typeof newName === 'string') {
      const trimmed = newName.slice(0, 16);
      nameRef.current = trimmed;
      setName(trimmed);
      local.setItem('bingo_name', trimmed);
      updatedName = trimmed;
    }
    if (newAvatarIdx !== undefined && AVATARS[newAvatarIdx]) {
      avatarRef.current = AVATARS[newAvatarIdx];
      setAvatarIndex(newAvatarIdx);
      local.setItem('bingo_avatar_idx', String(newAvatarIdx));
      updatedAvatarId = AVATARS[newAvatarIdx].id;
    }
    if (typeof newColor === 'string' && /^#[0-9a-f]{6}$/i.test(newColor)) {
      colorRef.current = newColor;
      setAvatarColor(newColor);
      local.setItem('bingo_avatar_color', newColor);
      updatedColor = newColor;
    }

    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit(SOCKET_EVENTS.UPDATE_PROFILE, {
        name: updatedName,
        avatar: updatedAvatarId,
        color: updatedColor,
      });
    }
  };

  const toggleSound = () => {
    const muted = sounds.toggleMute();
    setIsMuted(muted);
  };

  // Actions
  const createRoom = (options = {}) => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not connected'));
      setError(null);
      const requestId = ++roomRequestRef.current;

      emitAcknowledged(socketRef.current,
        SOCKET_EVENTS.CREATE_ROOM,
        {
          sessionToken,
          name: nameRef.current.trim() || 'Player',
          avatar: avatarRef.current?.id || currentAvatar.id,
          color: colorRef.current || avatarColor,
          options,
        },
        (res) => {
          if (requestId !== roomRequestRef.current) return reject(new Error('Room request cancelled.'));
          if (res?.success) {
            currentRoomCodeRef.current = res.roomCode;
            saveResumeKey(res);
            acceptRoomState(res.state);
            resolve(res);
          } else {
            setError(res?.error || 'Failed to create room');
            reject(new Error(res?.error || 'Failed to create room'));
          }
        }
      );
    });
  };

  const createBotGame = () => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not connected'));
      setError(null);
      const requestId = ++roomRequestRef.current;

      emitAcknowledged(socketRef.current,
        SOCKET_EVENTS.CREATE_BOT_GAME,
        {
          sessionToken,
          name: (nameRef.current || name || 'Player').trim(),
          avatar: avatarRef.current?.id || currentAvatar.id,
          color: colorRef.current || avatarColor,
        },
        (res) => {
          if (requestId !== roomRequestRef.current) return reject(new Error('Room request cancelled.'));
          if (res?.success) {
            currentRoomCodeRef.current = res.roomCode;
            saveResumeKey(res);
            acceptRoomState(res.state);
            resolve(res);
          } else {
            setError(res?.error || 'Failed to start bot game');
            reject(new Error(res?.error || 'Failed to start bot game'));
          }
        }
      );
    });
  };

  const addBot = () => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not connected'));
      emitAcknowledged(socketRef.current, SOCKET_EVENTS.ADD_BOT, {}, (res) => {
        if (res?.success) {
          resolve(res);
        } else {
          setError(res?.error || 'Failed to add bot');
          reject(new Error(res?.error || 'Failed to add bot'));
        }
      });
    });
  };

  const joinRoom = (code, {requireLobby = false, routeRecovery = false} = {}) => {
    const normalizedCode = code.toUpperCase().trim();
    if (routeRecovery && lastLeftRoomRef.current === normalizedCode) {
      return Promise.resolve({cancelled: true});
    }
    if (!routeRecovery) lastLeftRoomRef.current = null;
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not connected'));
      setError(null);
      const requestId = ++roomRequestRef.current;

      emitAcknowledged(socketRef.current,
        SOCKET_EVENTS.JOIN_ROOM,
        {
          roomCode: code.toUpperCase().trim(),
          sessionToken,
          resumeKey: readResumeKey(code.toUpperCase().trim()),
          requireLobby,
          name: nameRef.current.trim() || 'Player',
          avatar: avatarRef.current?.id || currentAvatar.id,
          color: colorRef.current || avatarColor,
        },
        (res) => {
          if (requestId !== roomRequestRef.current) return reject(new Error('Room request cancelled.'));
          if (res?.success) {
            currentRoomCodeRef.current = res.roomCode;
            saveResumeKey(res);
            acceptRoomState(res.state);
            resolve(res);
          } else {
            setError(res?.error || 'Failed to join room');
            reject(new Error(res?.error || 'Failed to join room'));
          }
        }
      );
    });
  };

  const leaveRoom = () => {
    lastLeftRoomRef.current = currentRoomCodeRef.current || roomSnapshotRef.current?.roomCode || null;
    roomRequestRef.current += 1;
    callingRef.current.cancel();
    currentRoomCodeRef.current = null;
    try { session.removeItem('bingo_resume'); } catch {}
    if (socketRef.current?.connected) {
      socketRef.current.emit(SOCKET_EVENTS.LEAVE_ROOM);
    }
    roomSnapshotRef.current = null;
    signals.reactions.set([]);
    setRoomState(null);
    setError(null);
  };

  const startGame = () => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject();
      emitAcknowledged(socketRef.current, SOCKET_EVENTS.START_GAME, {}, (res) => {
        if (res?.success) resolve();
        else {
          setError(res?.error || 'Could not start game');
          reject(new Error(res?.error));
        }
      });
    });
  };

  // Do not stamp local cards until the authoritative server accepts the move.
  const callNumber = useCallback((number) => new Promise((resolve, reject) => {
    const finish = callingRef.current.begin();
    if (!finish) return reject(new Error('A call is already being confirmed.'));
    const requestId = roomRequestRef.current;
    emitAcknowledged(socketRef.current, SOCKET_EVENTS.CALL_NUMBER, { number }, (res) => {
      if (!finish() || requestId !== roomRequestRef.current) return reject(new Error('Call cancelled after leaving or reconnecting.'));
      if (res?.success) { setError(null); resolve(res); }
      else { setError(res?.error || 'Could not call number'); reject(new Error(res?.error)); }
    });
  }), []);

  const markNumber = useCallback((number) => new Promise((resolve, reject) => {
    emitAcknowledged(socketRef.current, SOCKET_EVENTS.MARK_NUMBER, { number }, (res) => {
      if (res?.success) { setError(null); resolve(res); }
      else { setError(res?.error || 'Could not mark number'); reject(new Error(res?.error)); }
    });
  }), []);

  const gameAction = (event) => new Promise((resolve, reject) => {
    emitAcknowledged(socketRef.current, event, {}, res => {
      if (res?.success) { setError(null); resolve(res); }
      else { setError(res?.error || 'Game action failed'); reject(new Error(res?.error)); }
    });
  });
  const pauseGame = () => gameAction(SOCKET_EVENTS.PAUSE_GAME);
  const resumeGame = () => gameAction(SOCKET_EVENTS.RESUME_GAME);
  const playAgain = () => gameAction(SOCKET_EVENTS.PLAY_AGAIN);

  const sendChatMessage = useCallback((text) => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject();
      emitAcknowledged(socketRef.current, SOCKET_EVENTS.CHAT_MESSAGE, { text }, (res) => {
        if (res?.success) resolve();
        else reject(new Error(res?.error || 'Chat failed'));
      });
    });
  }, []);

  const fetchPublicRooms = () => {
    if (!socketRef.current) return;
    emitAcknowledged(socketRef.current, SOCKET_EVENTS.LIST_PUBLIC_ROOMS, {}, (res) => {
      if (res?.success) {
        setPublicRooms(res.rooms || []);
      }
    });
  };

  const sendReaction = useCallback((emoji) => {
    if (!socketRef.current?.connected) return;
    socketRef.current.emit(SOCKET_EVENTS.REACTION_EMOJI, { emoji });
  }, []);

  return (
    <SignalsContext.Provider value={signals}>
    <GameContext.Provider
      value={{
        sessionToken,
        name,
        avatarIndex,
        avatarColor,
        currentAvatar,
        stats,
        updateProfile,
        roomState,
        publicRooms,
        connected,
        error,
        clearError: () => setError(null),
        isMuted,
        toggleSound,
        sendReaction,
        createRoom,
        createBotGame,
        addBot,
        joinRoom,
        leaveRoom,
        startGame,
        callNumber,
        markNumber,
        pauseGame,
        resumeGame,
        playAgain,
        sendChatMessage,
        fetchPublicRooms,
      }}
    >
      {children}
    </GameContext.Provider>
    </SignalsContext.Provider>
  );
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within GameProvider');
  }
  return context;
}

export function useTurnTime() {
  const signal = useContext(SignalsContext).clock;
  return useSyncExternalStore(signal.subscribe, signal.getSnapshot, signal.getSnapshot);
}
export function useFloatingReactions() {
  const signal = useContext(SignalsContext).reactions;
  return useSyncExternalStore(signal.subscribe, signal.getSnapshot, signal.getSnapshot);
}
