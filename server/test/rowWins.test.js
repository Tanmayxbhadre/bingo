import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - Row Completion Detection', () => {
  it('detects completed horizontal rows across indices 0..24', () => {
    const card = BingoEngine.generateCard();
    for (let c = 0; c < 5; c++) {
      card[c].marked = true; // Row 0
    }
    const result = BingoEngine.evaluateLines(card);
    expect(result.completedLines).toContain('row-0');
    expect(result.completedCount).toBe(1);
    expect(result.isWinner).toBe(false);
  });
});
