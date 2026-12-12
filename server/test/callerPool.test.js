import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - createCallerPool', () => {
  it('returns a shuffled pool of all 25 unique numbers 1..25', () => {
    const pool = BingoEngine.createCallerPool();
    expect(pool).toHaveLength(25);
    expect(new Set(pool).size).toBe(25);
    expect([...pool].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 25 }, (_, i) => i + 1)
    );
  });
});
