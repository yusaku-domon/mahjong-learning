import { displayHand, INDICATOR, type Game, type Seat } from '../core/game';

export type Point = readonly [number, number, number];
/** `lean` turns a tile around its long side: 0 stands, a negative value leans it back. */
export type Place = { position: Point; angle: number; lean: number };
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const INDICATOR_SLOT = 122 + INDICATOR;
const TURN = Math.PI / 2;

/** The own hand is near the edge and leans back a little, so that the discards behind it can be seen. */
export const OWN_HAND = { z: 2.28, lean: -.2, spacing: .31, gap: .12 } as const;
const OWN_HEIGHT = .235 * Math.cos(OWN_HAND.lean) - .085 * Math.sin(OWN_HAND.lean) + .012;

export function atSeat(seat: Seat, x: number, y: number, z: number): Point {
  const a = seat * TURN;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}
/** Slots follow the order of drawing: clockwise, and from right to left for whoever sits behind the wall. */
export function wallPose(slot: number): Place {
  if (slot < 0 || slot >= 136) throw new RangeError('Invalid wall slot');
  const seat = ((4 - Math.floor(slot / 34)) % 4) as Seat;
  const stack = Math.floor((slot % 34) / 2);
  return {
    position: atSeat(seat, (8 - stack) * .198, slot % 2 === 0 ? .119 : .042, 1.79),
    angle: seat * TURN, lean: slot === INDICATOR_SLOT ? -TURN : TURN,
  };
}
export function handPose(game: Game, seat: Seat, id: number, selected: number | null = null): Place {
  const tiles = displayHand(game, seat);
  const i = tiles.findIndex(t => t.id === id);
  if (i < 0) throw new Error('Tile is not in hand');
  const holdsDrawn = game.turn === seat && game.drawnId !== null;
  const drawn = holdsDrawn && game.drawnId === id;
  const fromMiddle = i - (tiles.length - 1) / 2;
  if (seat !== 0) {
    return { position: atSeat(seat, fromMiddle * .275 + (drawn ? OWN_HAND.gap : 0), .22, 2.13), angle: seat * TURN, lean: 0 };
  }
  const raised = selected === id;
  const x = fromMiddle * OWN_HAND.spacing + (drawn ? OWN_HAND.gap : 0) - (holdsDrawn ? OWN_HAND.gap / 2 : 0);
  return {
    position: [x, OWN_HEIGHT + (raised ? .11 : 0), OWN_HAND.z - (raised ? .06 : 0)],
    angle: 0, lean: OWN_HAND.lean,
  };
}
/** Rows of six. The first row is next to the center, the following ones come nearer to the player. */
export function riverPose(seat: Seat, index: number): Place {
  return {
    position: atSeat(seat, ((index % 6) - 2.5) * .24, .055, .85 + Math.floor(index / 6) * .29),
    angle: seat * TURN, lean: -TURN,
  };
}
