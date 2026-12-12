import { describe, it, expect } from 'vitest';
import { RoomManager } from '../src/services/RoomManager.js';

describe('RoomManager - deleteRoom', () => {
  it('removes an existing room and ignores unknown room codes', () => {
    const manager = new RoomManager();
    const room = manager.createRoom({
      socketId: 'sock-1',
      sessionToken: 'tok-1',
      name: 'Host',
    });

    expect(manager.getRoom(room.code)).toBe(room);
    manager.deleteRoom(room.code);
    expect(manager.getRoom(room.code)).toBeNull();
    expect(() => manager.deleteRoom('NONEXISTENT')).not.toThrow();
  });
});
