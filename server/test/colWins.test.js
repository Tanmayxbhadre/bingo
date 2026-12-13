import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - Column Completion Detection', () => {
  it('detects completed vertical columns across indices 0..24', () => {
    const card = BingoEngine.generateCard();
    for (let r = 0; r < 5; r++) {
      card[r * 5 + 2].marked = true; // Column 2
    }
    const result = BingoEngine.evaluateLines(card);
    expect(result.completedLines).toContain('col-2');
    expect(result.completedCount).toBe(1);
    expect(result.isWinner).toBe(false);
  });
});
