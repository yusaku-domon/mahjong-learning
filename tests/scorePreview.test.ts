import { describe, expect, it } from 'vitest';
import { scoreExample } from '../src/scorePreview';

describe('score learning examples', () => {
  it('shows child and dealer ron payments', () => {
    expect(scoreExample('ron','child','mangan').payments).toEqual([0,8000,0,0]);
    expect(scoreExample('ron','dealer','simple').payments).toEqual([0,5800,0,0]);
  });
  it('splits tsumo payments by dealer status', () => {
    expect(scoreExample('tsumo','child','mangan').payments).toEqual([0,4000,2000,2000]);
    expect(scoreExample('tsumo','dealer','simple').payments).toEqual([0,2000,2000,2000]);
    expect(scoreExample('tsumo','child','simple').total).toBe(4000);
  });
});
