import { describe, it, expect } from 'vitest';
import { BingoEngine } from '../../shared/game-rules/BingoEngine.js';

describe('BingoEngine - Card Validation', () => {
  it('rejects non-array or wrong-length cards', () => {
    expect(BingoEngine.validateCard(null).valid).toBe(false);
    expect(BingoEngine.validateCard([]).valid).toBe(false);
    expect(BingoEngine.validateCard(BingoEngine.generateCard().slice(0, 24)).valid).toBe(false);
  });

  it('rejects cards containing out-of-range numbers', () => {
    const card = BingoEngine.generateCard();
    card[0] = { ...card[0], number: 26 };
    const result = BingoEngine.validateCard(card);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('out of range');
  });

  it('rejects cards containing duplicate numbers', () => {
    const card = BingoEngine.generateCard();
    card[1] = { ...card[1], number: card[0].number };
    const result = BingoEngine.validateCard(card);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Duplicate');
  });
});
