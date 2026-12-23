import { Room } from '../game/Room.js';
import { GAME_CONFIG, ROOM_STATUS } from '../../../shared/constants/gameConstants.js';

export class RoomManager {
  constructor() {
    this.emptySince = new Map(); // roomCode -> first observed time without online humans
    this.rooms = new Map(); // roomCode -> Room
    this.socketToRoom = new Map(); // socketId -> { roomCode, sessionToken }
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Avoid easily confused 0, O, 1, I
    let code = '';
    let attempts = 0;

    do {
      code = '';
      for (let i = 0; i < GAME_CONFIG.ROOM_CODE_LENGTH; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      attempts++;
      if (attempts > 1000) {
        throw new Error('Could not generate unique room code');
      }
    } while (this.rooms.has(code));

    return code;
  }

  createRoom(hostInfo, options = {}) {
    const code = this.generateRoomCode();
    const room = new Room(code, hostInfo, options);
    this.rooms.set(code, room);
    this.socketToRoom.set(hostInfo.socketId, { roomCode: code, sessionToken: hostInfo.sessionToken });
    return room;
  }

  /** Looks up an active room by its 6-character code (case-insensitive). */
  getRoom(roomCode) {
    if (typeof roomCode !== 'string' || !roomCode) return null;
    return this.rooms.get(roomCode.toUpperCase().trim()) || null;
  }

  getRoomBySocket(socketId) {
    const record = this.socketToRoom.get(socketId);
    if (!record) return null;
    const room = this.rooms.get(record.roomCode);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return null;
    }
    return { room, sessionToken: record.sessionToken, roomCode: record.roomCode };
  }

  bindSocket(socketId, roomCode, sessionToken) {
    this.socketToRoom.set(socketId, { roomCode, sessionToken });
  }

  unbindSocket(socketId) {
    this.socketToRoom.delete(socketId);
  }

  /** Returns public lobby summaries for rooms currently accepting players. */
  listPublicRooms() {
    const publicRooms = [];
    for (const room of this.rooms.values()) {
      if (room.isPublic && room.status === ROOM_STATUS.LOBBY && room.players.size < room.maxPlayers) {
        publicRooms.push(room.toLobbySummary());
      }
    }
    return publicRooms;
  }

  /** Destroys timers and removes a room from the active registry. */
  deleteRoom(roomCode) {
    const room = this.rooms.get(roomCode);
    if (room) {
      room.destroy();
      this.rooms.delete(roomCode);
      this.emptySince.delete(roomCode);
      for (const [socketId, record] of this.socketToRoom) if (record.roomCode === roomCode) this.socketToRoom.delete(socketId);
    }
  }

  /** Periodically removes rooms that have been empty for more than 5 minutes. */
  cleanupEmptyRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const onlineCount = Array.from(room.players.values()).filter((p) => p.isOnline && !p.isBot).length;
      if (onlineCount > 0) {
        this.emptySince.delete(code);
        continue;
      }
      // Room age is unrelated to disconnection age: an old game still gets its
      // full reconnect window. Normal disconnect timers remove departed users sooner.
      const emptySince = this.emptySince.get(code);
      if (emptySince == null) this.emptySince.set(code, now);
      else if (now - emptySince >= 300000) this.deleteRoom(code);
    }
  }
}

export const roomManager = new RoomManager();

