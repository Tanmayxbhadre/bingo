import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - 5-Line Win Threshold', () => {
  it('declares winner once at least 5 lines are completed', () => {
    const card = BingoEngine.generateCard();
    // Mark all 25 cells -> 12 lines, definitely >= 5
    card.forEach((cell) => {
      cell.marked = true;
    });
    const result = BingoEngine.evaluateLines(card);
    expect(result.completedCount).toBe(12);
    expect(result.isWinner).toBe(true);
  });
});
