import { describe, it, expect } from 'vitest';
import { RoomManager } from '../src/services/RoomManager.js';
import { GAME_CONFIG } from '../../shared/constants/gameConstants.js';

describe('RoomManager - Room Code Generation & Lookup', () => {
  it('generates room codes of configured length without ambiguous characters', () => {
    const manager = new RoomManager();
    const code = manager.generateRoomCode();
    expect(code).toHaveLength(GAME_CONFIG.ROOM_CODE_LENGTH);
    expect(code).not.toMatch(/[0O1I]/);
  });

  it('creates and retrieves rooms case-insensitively with whitespace trimming', () => {
    const manager = new RoomManager();
    const room = manager.createRoom({
      socketId: 'sock-1',
      sessionToken: 'tok-1',
      name: 'Tester',
    });

    expect(manager.getRoom(room.code)).toBe(room);
    expect(manager.getRoom(`  ${room.code.toLowerCase()}  `)).toBe(room);
    expect(manager.getRoom('')).toBeNull();
    expect(manager.getRoom('ZZZZZZ')).toBeNull();
  });
});
