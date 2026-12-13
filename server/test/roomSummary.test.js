import { describe, it, expect } from 'vitest';
import { Room } from '../src/game/Room.js';
import { ROOM_STATUS } from '../../shared/constants/gameConstants.js';

describe('Room - toLobbySummary', () => {
  it('returns public lobby metadata for room browser listings', () => {
    const host = { socketId: 's1', sessionToken: 't1', name: 'Host' };
    const room = new Room('SUM001', host, { turnDurationSec: 30, maxPlayers: 8, isPublic: true });

    expect(room.toLobbySummary()).toEqual({
      code: 'SUM001',
      status: ROOM_STATUS.LOBBY,
      playerCount: 1,
      maxPlayers: 8,
      turnDurationSec: 30,
    });
    room.destroy();
  });
});
