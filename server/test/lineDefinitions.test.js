import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';
import { GAME_CONFIG } from '../../shared/constants/gameConstants.js';

describe('BingoEngine - Line Definitions', () => {
  it('returns exactly 12 possible winning lines (5 rows, 5 cols, 2 diagonals)', () => {
    const lines = BingoEngine.getLineDefinitions();
    expect(lines).toHaveLength(GAME_CONFIG.TOTAL_POSSIBLE_LINES);
    expect(lines.filter((l) => l.type === 'row')).toHaveLength(5);
    expect(lines.filter((l) => l.type === 'col')).toHaveLength(5);
    expect(lines.filter((l) => l.type === 'diagonal')).toHaveLength(2);
  });

  it('ensures every line contains 5 distinct cell indices within 0..24', () => {
    const lines = BingoEngine.getLineDefinitions();
    for (const line of lines) {
      expect(line.cells).toHaveLength(5);
      const unique = new Set(line.cells);
      expect(unique.size).toBe(5);
      for (const idx of line.cells) {
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThan(25);
      }
    }
  });
});
