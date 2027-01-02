import type { Seat } from '../core/game';
import { COLUMNS } from '../core/memory';
import { atSeat, OWN_HAND, SMALL, TILE, type Place } from './layout';

/** How the tiles lie for concentration: in rows in the middle, and the pairs of each player before them. The fewer there are, the larger they can be. */
export const spreadSize = (size: number) => size > 24 ? 1 : 1.2;
/** There is room for the fingers of a hand between them. */
const GAP = .1;
/** They lie a little nearer to the player who has to read them, where there is room. */
const nearer = (size: number) => size > 24 ? .2 : .35;
/** Laid by hand, they are almost in line. */
const off = (n: number, salt: number) => ((Math.imul(n * 4 + salt + 1, 2654435761) >>> 0) / 2 ** 32 - .5) * 2;
export function spreadPlace(at: number, size: number, open: boolean): Place {
  const column = at % COLUMNS, row = Math.floor(at / COLUMNS), rows = size / COLUMNS, large = spreadSize(size);
  return {
    position: [(column - (COLUMNS - 1) / 2) * (TILE[0] * large + GAP) + off(at, 0) * .006, TILE[2] * large / 2 + .002, (row - (rows - 1) / 2) * (TILE[1] * large + GAP) + nearer(size) + off(at, 1) * .006],
    angle: off(at, 2) * (open ? .02 : -.02), lean: open ? -Math.PI / 2 : Math.PI / 2,
  };
}
/** The pairs of a player lie side by side, the first one in the middle, each one in two layers. */
export function wonPlace(seat: Seat, n: number, upper: boolean): Place {
  const step = n % 2 ? (n + 1) / 2 : -n / 2, high = TILE[2] * SMALL;
  return { position: atSeat(seat, step * (TILE[0] * SMALL + .012), high * (upper ? 1.5 : .5) + (upper ? .004 : .002), OWN_HAND.z), angle: seat * Math.PI / 2, lean: -Math.PI / 2 };
}
/** How tiles are turned over and taken. The hand of a robot has a longer way than at mahjong. */
export const TURN = { own: { duration: 300, arc: .26 }, robot: { duration: 420, arc: .3, reach: 330 }, take: { duration: 500, reach: 260 }, stack: { duration: 300, arc: .3 } } as const;
