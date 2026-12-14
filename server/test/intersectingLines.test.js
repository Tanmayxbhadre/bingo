import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - Intersecting Lines', () => {
  it('counts both a completed row and column sharing a center cell', () => {
    const card = BingoEngine.generateCard();
    // Mark Row 2 (10..14) and Col 2 (2, 7, 12, 17, 22)
    [10, 11, 12, 13, 14, 2, 7, 17, 22].forEach((idx) => {
      card[idx].marked = true;
    });

    const result = BingoEngine.evaluateLines(card);
    expect(result.completedLines).toContain('row-2');
    expect(result.completedLines).toContain('col-2');
    expect(result.completedCount).toBe(2);
  });
});
