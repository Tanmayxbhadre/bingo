import { describe, it, expect } from 'vitest';
import { RoomManager } from '../src/services/RoomManager.js';

describe('RoomManager - Public Room Listing', () => {
  it('lists only public rooms in LOBBY status with available capacity', () => {
    const manager = new RoomManager();
    const publicRoom = manager.createRoom(
      { socketId: 's1', sessionToken: 't1', name: 'PublicHost' },
      { isPublic: true }
    );
    manager.createRoom(
      { socketId: 's2', sessionToken: 't2', name: 'PrivateHost' },
      { isPublic: false }
    );

    const list = manager.listPublicRooms();
    expect(list).toHaveLength(1);
    expect(list[0].code).toBe(publicRoom.code);
  });
});
