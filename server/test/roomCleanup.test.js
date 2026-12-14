import { describe, it, expect } from 'vitest';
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

    manager.cleanupEmptyRooms();
    expect(manager.getRoom(room.code)).toBeNull();
  });
});
