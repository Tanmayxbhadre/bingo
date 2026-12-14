import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - Diagonal Indices', () => {
  it('defines exact main and anti-diagonal cell indices', () => {
    const lines = BingoEngine.getLineDefinitions();
    const mainDiag = lines.find((l) => l.id === 'diag-main');
    const antiDiag = lines.find((l) => l.id === 'diag-anti');

    expect(mainDiag.cells).toEqual([0, 6, 12, 18, 24]);
    expect(antiDiag.cells).toEqual([4, 8, 12, 16, 20]);
  });
});
