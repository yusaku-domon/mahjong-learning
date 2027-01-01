import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FIRST_ROUND, newGame, wallOwner } from '../src/core/game';
import { facing, shown } from '../src/scene/dice';
import { atSeat, INDICATOR_SLOT, opening, wallPose } from '../src/scene/layout';

const pairs = Array.from({ length: 36 }, (_, i) => [1 + i % 6, 1 + Math.floor(i / 6)] as const);
describe('opening the wall', () => {
  it('counts the players counterclockwise from the dealer', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => wallOwner({ dice: [1, n - 1], round: FIRST_ROUND }))).toEqual([1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
  });
  it('passes over as many piles as the dice say, from the right of the owner, and takes the next', () => {
    for (const dice of pairs) {
      const total = dice[0] + dice[1], owner = wallOwner({ dice, round: FIRST_ROUND }), start = opening({ dice, round: FIRST_ROUND });
      // Seen by the owner, x grows to the right. The first pile is at the right end.
      const pile = (n: number) => atSeat(owner, (8 - (n - 1)) * .212, 0, 1.95);
      const close = (slot: number, n: number) => { const [x, , z] = wallPose(slot, start).position, [a, , b] = pile(n); expect(x).toBeCloseTo(a, 5); expect(z).toBeCloseTo(b, 5); };
      for (let n = 1; n <= total; n++) close(136 - (total - n + 1) * 2, n);
      close(0, total + 1);
      // The indicator is in the third pile, counted back from the opening.
      if (total >= 3) close(INDICATOR_SLOT, total - 2);
    }
  });
  it('rolls fair dice, and the same ones for the same game', () => {
    const counts = Array<number>(7).fill(0);
    for (let seed = 0; seed < 3000; seed++) for (const n of newGame(seed).dice) counts[n]!++;
    expect(counts[0]).toBe(0);
    for (const n of counts.slice(1)) expect(Math.abs(n - 1000)).toBeLessThan(130);
    expect(newGame(8).dice).toEqual(newGame(8).dice);
  });
});
describe('dice', () => {
  it('lie with the number that was rolled on top, flat on the table', () => {
    for (let n = 1; n <= 6; n++) for (const twist of [0, .5, -2]) {
      expect(shown(facing(n, twist))).toBe(n);
      const up = new Vector3(0, 1, 0).applyQuaternion(facing(n, twist).invert());
      expect(Math.max(...up.toArray().map(Math.abs))).toBeCloseTo(1);
    }
    expect(shown(new Quaternion())).toBe(1);
  });
});
