import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - verifyCardAuthoritative', () => {
  it('strips spoofed client markings that were never called by the server', () => {
    const card = BingoEngine.generateCard().map((cell) => ({
      ...cell,
      marked: true,
    }));

    const calledSet = new Set([card[0].number, card[1].number]);
    const result = BingoEngine.verifyCardAuthoritative(card, calledSet);

    expect(result.isWinner).toBe(false);
    expect(result.completedCount).toBe(0);
    expect(result.sanitizedCard.filter((c) => c.marked)).toHaveLength(2);
  });
});
