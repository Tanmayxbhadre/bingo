import { describe, it, expect } from 'vitest';
import { Room } from '../src/game/Room.js';

describe('Room - Player Management', () => {
  it('adds host on creation and rejects extra players when room is full', () => {
    const host = { socketId: 's1', sessionToken: 't1', name: 'Host' };
    const room = new Room('FULL01', host, { maxPlayers: 2 });

    room.addPlayer('s2', 't2', 'Guest', 'classic', '#0084ff');
    expect(room.players.size).toBe(2);

    expect(() => room.addPlayer('s3', 't3', 'Extra', 'nerd', '#ff4500')).toThrow('Room is full');
    room.destroy();
  });
});
