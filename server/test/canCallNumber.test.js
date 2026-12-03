import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - canCallNumber', () => {
  it('allows valid uncalled numbers between 1 and 25', () => {
    const called = new Set([1, 5, 25]);
    expect(BingoEngine.canCallNumber(12, called).valid).toBe(true);
  });

  it('rejects out-of-range or non-numeric values', () => {
    const called = new Set();
    expect(BingoEngine.canCallNumber(0, called).valid).toBe(false);
    expect(BingoEngine.canCallNumber(26, called).valid).toBe(false);
    expect(BingoEngine.canCallNumber('10', called).valid).toBe(false);
  });

  it('rejects numbers that have already been called', () => {
    const called = new Set([7, 14]);
    const res = BingoEngine.canCallNumber(7, called);
    expect(res.valid).toBe(false);
    expect(res.reason).toContain('already been called');
  });
});
