import { describe, it, expect, vi } from 'vitest';
import { RoomManager } from '../src/services/RoomManager.js';

describe('RoomManager - cleanupEmptyRooms', () => {
  it('removes rooms whose players are all offline for over 5 minutes', () => {
    const manager = new RoomManager();
    const room = manager.createRoom({
      socketId: 's1',
      sessionToken: 't1',
      name: 'Host',
    });

    const player = room.players.get('t1');
    player.isOnline = false;
    room.createdAt = Date.now() - 310000;

    const clock = vi.spyOn(Date, 'now');
    try {
      const now = Date.now();
      manager.cleanupEmptyRooms();
      expect(manager.getRoom(room.code)).toBe(room);
      clock.mockReturnValue(now + 300001);
      manager.cleanupEmptyRooms();
      expect(manager.getRoom(room.code)).toBeNull();
    } finally { clock.mockRestore(); manager.deleteRoom(room.code); }
  });

  it('resets empty-room age when a human returns, even with online bots', () => {
    const manager = new RoomManager();
    const room = manager.createRoom({ socketId: 's1', sessionToken: 't1', name: 'Host' });
    room.addBot();
    const player = room.players.get('t1');
    const clock = vi.spyOn(Date, 'now');
    try {
      clock.mockReturnValue(1000000);
      player.isOnline = false;
      manager.cleanupEmptyRooms();
      clock.mockReturnValue(1200000);
      player.isOnline = true;
      manager.cleanupEmptyRooms();
      player.isOnline = false;
      clock.mockReturnValue(1400000);
      manager.cleanupEmptyRooms();
      expect(manager.getRoom(room.code)).toBe(room);
      clock.mockReturnValue(1700001);
      manager.cleanupEmptyRooms();
      expect(manager.getRoom(room.code)).toBeNull();
    } finally { clock.mockRestore(); manager.deleteRoom(room.code); }
  });
});
