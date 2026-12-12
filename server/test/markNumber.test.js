import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - markNumber', () => {
  it('marks matching cell and returns its index', () => {
    const card = BingoEngine.generateCard();
    const target = card[12].number;
    const res = BingoEngine.markNumber(card, target);
    expect(res.marked).toBe(true);
    expect(res.cellIndex).toBe(12);
    expect(card[12].marked).toBe(true);
  });

  it('returns marked: false when number is not on the card', () => {
    const card = BingoEngine.generateCard();
    const res = BingoEngine.markNumber(card, 99);
    expect(res).toEqual({ marked: false, cellIndex: -1 });
  });
});
