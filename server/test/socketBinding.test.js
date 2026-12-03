import { describe, it, expect } from 'vitest';
import { RoomManager } from '../src/services/RoomManager.js';

describe('RoomManager - Socket Binding', () => {
  it('binds and unbinds socket IDs to rooms and session tokens', () => {
    const manager = new RoomManager();
    const room = manager.createRoom({
      socketId: 'sock-host',
      sessionToken: 'tok-host',
      name: 'Host',
    });

    manager.bindSocket('sock-guest', room.code, 'tok-guest');
    const found = manager.getRoomBySocket('sock-guest');
    expect(found).not.toBeNull();
    expect(found.room).toBe(room);
    expect(found.sessionToken).toBe('tok-guest');

    manager.unbindSocket('sock-guest');
    expect(manager.getRoomBySocket('sock-guest')).toBeNull();
  });
});
