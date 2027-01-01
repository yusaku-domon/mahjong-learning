import { displayHand, INDICATOR, isOpen, wallOwner, type Game, type Seat } from '../core/game';

export type Point = readonly [number, number, number];
/** `lean` turns a tile around its long side: 0 stands, a negative value leans it back. */
export type Place = { position: Point; angle: number; lean: number };
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const INDICATOR_SLOT = 122 + INDICATOR;
const TURN = Math.PI / 2;

/** One shape for every tile, in the proportions of a real one (26 : 19.5 : 16 mm). */
export const TILE = [.3, .4, .242] as const;
/** The tiles away from the own hand are all of one size. */
export const SMALL = .7;
const W = TILE[0] * SMALL, H = TILE[1] * SMALL, D = TILE[2] * SMALL;
/** Half the width of the console in the middle, and the frame around the cloth. */
export const CONSOLE = .6;
export const RIM = { inner: 2.5, outer: 3, top: .06 } as const;
/** The own hand is larger than the rest, to be read and pressed on a phone. It leans back a little. */
export const OWN_HAND = { z: 2.3, lean: -.2, spacing: .303, gap: .13 } as const;
const OWN_HEIGHT = TILE[1] / 2 * Math.cos(OWN_HAND.lean) - TILE[2] / 2 * Math.sin(OWN_HAND.lean) + .003;

export function atSeat(seat: Seat, x: number, y: number, z: number): Point {
  const a = seat * TURN;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}
/** The places of the wall that are passed over: from the dealer's right corner to the opening, as the dice say. */
export const opening = (dice: Game['dice']) => ((4 - wallOwner(dice)) % 4) * 34 + (dice[0] + dice[1]) * 2;
/** Slots follow the order of drawing: clockwise, and from right to left for whoever sits behind the wall. */
export function wallPose(slot: number, start: number): Place {
  if (slot < 0 || slot >= 136) throw new RangeError('Invalid wall slot');
  const place = (slot + start) % 136;
  const seat = ((4 - Math.floor(place / 34)) % 4) as Seat, stack = Math.floor((place % 34) / 2);
  return {
    position: atSeat(seat, (8 - stack) * (W + .002), slot % 2 === 0 ? D * 1.5 + .004 : D / 2 + .002, 1.95),
    angle: seat * TURN, lean: slot === INDICATOR_SLOT ? -TURN : TURN,
  };
}
export function handPose(game: Game, seat: Seat, id: number, selected: number | null = null): Place {
  const tiles = displayHand(game, seat), i = tiles.findIndex(t => t.id === id);
  if (i < 0) throw new Error('Tile is not in hand');
  const holdsDrawn = game.turn === seat && game.drawnId !== null, drawn = holdsDrawn && game.drawnId === id;
  const fromMiddle = i - (tiles.length - 1) / 2;
  if (seat !== 0) {
    const open = isOpen(game, seat);
    return { position: atSeat(seat, fromMiddle * (W + .002) + (drawn ? .09 : 0), (open ? D : H) / 2 + .002, OWN_HAND.z), angle: seat * TURN, lean: open ? -TURN : 0 };
  }
  const raised = selected === id;
  const x = fromMiddle * OWN_HAND.spacing + (drawn ? OWN_HAND.gap : 0) - (holdsDrawn ? OWN_HAND.gap / 2 : 0);
  return { position: [x, OWN_HEIGHT + (raised ? .11 : 0), OWN_HAND.z - (raised ? .05 : 0)], angle: 0, lean: OWN_HAND.lean };
}
/** Hands put tiles down almost, but not quite, in line. The same tile always lies the same way. */
const off = (id: number, n: number) => ((Math.imul(id * 4 + n + 1, 2654435761) >>> 0) / 2 ** 32 - .5) * 2;
/** Rows of six. The first row is next to the center, the following ones come nearer to the player.
 *  The tile at `riichi` lies on its side, and the ones after it in its row make room. */
export function riverPose(seat: Seat, index: number, id: number, riichi: number | null = null): Place {
  const row = Math.floor(index / 6), side = index === riichi, after = riichi !== null && Math.floor(riichi / 6) === row && index > riichi;
  const x = ((index % 6) - 2.5) * (W + .009) + (after ? H - W : side ? (H - W) / 2 : 0) + off(id, 0) * .002;
  const z = .81 + row * (H + .013) + (side ? (H - W) / 2 : 0) + off(id, 1) * .004;
  return { position: atSeat(seat, x, D / 2 + .002, z), angle: seat * TURN + (side ? TURN : 0) + off(id, 2) * .016, lean: -TURN };
}
