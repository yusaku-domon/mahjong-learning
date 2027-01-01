import { describe, expect, it } from 'vitest';
import { newMatch, type Match, type Played } from '../src/core/match';
import type { Result, Seat } from '../src/core/game';
import { entryOf, summaryOf } from '../src/records';

const won = (winner: Seat, from: Seat | null, gain: number): Result => ({ kind: 'win', from, tile: { id: 0, kind: 0 }, changes: [0, 0, 0, 0], wins: [{ winner, score: {} as never, liable: null, changes: [0, 1, 2, 3].map(s => s === winner ? gain : 0) }] });
const hand = (result: Result, riichi: Seat[] = [], open: Seat[] = []): Played => ({ round: { wind: 0, number: 0, honba: 0, dealer: 0 }, points: [], result, riichi, open });
const match: Match = { ...newMatch(7, { length: 'east', level: 'hard', rules: { red: true, doubleRon: false } }), first: 0, over: true, points: [31000, 33000, 21000, 15000],
  played: [hand(won(0, null, 4000), [0, 2]), hand(won(1, 0, 8000), [1], [0]), hand(won(0, 3, 2000), [], [0]), hand(won(2, 3, 1000), [0])] };
describe('the record', () => {
  it('counts what the learner did', () => {
    expect(entryOf(match, 5)).toEqual({ id: 7, at: 5, length: 'east', level: 'hard', place: 2, points: 31000, total: 11, hands: 4, wins: 2, dealt: 1, riichi: 2, open: 2, gained: 6000 });
  });
  it('puts matches together', () => {
    const one = entryOf(match, 5), two = { ...one, id: 8, place: 4, total: -30.5, hands: 6, wins: 0, dealt: 2, riichi: 0, open: 1, gained: 0 };
    expect(summaryOf([one, two])).toEqual({ matches: 2, places: [0, 1, 0, 1], place: 3, total: -19.5, hands: 10, wins: .2, dealt: .3, riichi: .2, open: .3, gained: 3000 });
    expect(summaryOf([])).toBeNull();
    expect(summaryOf([two])!.gained).toBe(0);
  });
});
