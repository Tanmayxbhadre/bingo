import { describe, it, expect } from 'vitest';
import { Room } from '../src/game/Room.js';

describe('Room - reconnectPlayer', () => {
  it('restores online state and updates socketId on reconnection', () => {
    const host = { socketId: 'old-sock', sessionToken: 't1', name: 'Host' };
    const room = new Room('REC001', host);

    const player = room.players.get('t1');
    player.isOnline = false;

    room.reconnectPlayer('t1', 'new-sock');
    expect(player.isOnline).toBe(true);
    expect(player.socketId).toBe('new-sock');
    room.destroy();
  });
});
