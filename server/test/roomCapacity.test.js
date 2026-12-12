import { describe, it, expect } from 'vitest';
import { Room } from '../src/game/Room.js';

describe('Room - Capacity Clamping', () => {
  it('caps maxPlayers at 24', () => {
    const host = { socketId: 's1', sessionToken: 't1', name: 'Host' };
    const room = new Room('CCC333', host, { maxPlayers: 100 });
    expect(room.maxPlayers).toBe(24);
    room.destroy();
  });
});
