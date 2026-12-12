import { describe, it, expect } from 'vitest';
import { Room } from '../src/game/Room.js';

describe('Room - Turn Duration Clamping', () => {
  it('clamps turnDurationSec between 15 and 90 seconds', () => {
    const host = { socketId: 's1', sessionToken: 't1', name: 'Host' };
    const tooShort = new Room('AAA111', host, { turnDurationSec: 5 });
    const tooLong = new Room('BBB222', host, { turnDurationSec: 300 });
    expect(tooShort.turnDurationSec).toBe(15);
    expect(tooLong.turnDurationSec).toBe(90);
    tooShort.destroy();
    tooLong.destroy();
  });
});
