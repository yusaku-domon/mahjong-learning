import { DEAD_WALL, displayHand, INDICATOR, isOpen, wallOwner, type Game, type Meld, type Seat, type Tile } from '../core/game';

export type Point = readonly [number, number, number];
/** `lean` turns a tile around its long side: 0 stands, a negative value leans it back. */
export type Place = { position: Point; angle: number; lean: number };
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const INDICATOR_SLOT = DEAD_WALL + INDICATOR;
/** The places of the dora indicators that are shown. */
export const isIndicator = (slot: number, shown = 1) => slot <= INDICATOR_SLOT && slot > INDICATOR_SLOT - 2 * shown && slot % 2 === 0;
const TURN = Math.PI / 2;

/** One shape for every tile, in the proportions of a real one (26 : 19.5 : 16 mm). */
export const TILE = [.3, .4, .242] as const;
/** The tiles away from the own hand are all of one size. */
export const SMALL = .7;
const W = TILE[0] * SMALL, H = TILE[1] * SMALL, D = TILE[2] * SMALL;
/** Half the width of the console in the middle, and the frame around the cloth. */
export const CONSOLE = .6;
export const RIM = { inner: 2.5, outer: 3, top: .06 } as const;
/** Where a wall stands, and how high its two tiles are. */
export const WALL = { z: 1.95, top: 2 * D + .004 } as const;
/** The own hand is larger than the rest, to be read and pressed on a phone. It leans back a little. */
export const OWN_HAND = { z: 2.3, lean: -.2, spacing: .303, gap: .13 } as const;
const OWN_HEIGHT = TILE[1] / 2 * Math.cos(OWN_HAND.lean) - TILE[2] / 2 * Math.sin(OWN_HAND.lean) + .003;

export function atSeat(seat: Seat, x: number, y: number, z: number): Point {
  const a = seat * TURN;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}
/** The places of the wall that are passed over: from the dealer's right corner to the opening, as the dice say. */
export const opening = (game: Pick<Game, 'dice' | 'round'>) => ((4 - wallOwner(game)) % 4) * 34 + (game.dice[0] + game.dice[1]) * 2;
/** Slots follow the order of drawing: clockwise, and from right to left for whoever sits behind the wall. */
export function wallPose(slot: number, start: number, shown = 1): Place {
  if (slot < 0 || slot >= 136) throw new RangeError('Invalid wall slot');
  const place = (slot + start) % 136;
  const seat = ((4 - Math.floor(place / 34)) % 4) as Seat, stack = Math.floor((place % 34) / 2);
  return {
    position: atSeat(seat, (8 - stack) * (W + .002), slot % 2 === 0 ? D * 1.5 + .004 : D / 2 + .002, WALL.z),
    angle: seat * TURN, lean: isIndicator(slot, shown) ? -TURN : TURN,
  };
}
/** How wide a called set is. The tile that was taken lies on its side, and shows by its place whom it came from. */
const STEP = W + .004, widthOf = ({ tiles, taken, added }: Meld) => STEP * (tiles.length - (added ? 1 : 0)) + (taken ? H - W : 0);
const APART = { own: .12, others: .1, sets: .05 } as const, ROOM = { own: 4.36, others: 4.16 } as const;
/** The hand and the called sets share the side of a player: the sets lie on the right, the first one outermost. They become
 *  a little smaller where the room does not suffice. */
function share(game: Game, seat: Seat): { shift: number; right: number; size: number } {
  const { melds } = game.players[seat]!, own = seat === 0;
  if (!melds.length) return { shift: 0, right: 0, size: 1 };
  const hand = (14 - 3 * melds.length) * (own ? OWN_HAND.spacing : W + .002) + (own ? OWN_HAND.gap : .09), apart = own ? APART.own : APART.others;
  const sets = melds.reduce((sum, m) => sum + widthOf(m), 0) + APART.sets * (melds.length - 1);
  const size = Math.min(1, ((own ? ROOM.own : ROOM.others) - hand - apart) / sets), all = hand + apart + sets * size;
  return { shift: -(apart + sets * size) / 2, right: all / 2, size };
}
/** The tiles of the called sets of a player, with their size. Of a closed kan the outer two are turned over. */
export function meldPoses(game: Game, seat: Seat): { id: number; kind: number | null; red?: true; place: Place; size: number }[] {
  const { right, size } = share(game, seat), found: ReturnType<typeof meldPoses> = [];
  let edge = right;
  for (const meld of game.players[seat]!.melds) {
    const { taken, from, added } = meld, rest = meld.tiles.filter(t => t.id !== taken?.id && t.id !== added?.id);
    // From the left: the player before, across, and the one after.
    const at = taken ? [0, rest.length, 1, 0][(from! - seat + 4) % 4]! : -1, row = taken ? [...rest.slice(0, at), taken, ...rest.slice(at)] : rest;
    let x = edge - widthOf(meld) * size;
    edge = x - APART.sets * size;
    row.forEach((t, i) => {
      const side = t.id === taken?.id, width = (side ? H + .004 : STEP) * size, hidden = meld.type === 'closed kan' && (i === 0 || i === 3);
      const z = OWN_HAND.z + (side ? (H - W) / 2 * size : 0), put = ({ id, red }: Tile, kind: number | null, y: number) => found.push({
        id, kind, ...(red && { red }), size: SMALL * size, place: { position: atSeat(seat, x + width / 2, y, z), angle: seat * TURN + (side ? TURN : 0), lean: hidden ? TURN : -TURN },
      });
      put(t, hidden ? null : t.kind, D * size / 2 + .002);
      if (side && added) put(added, added.kind, D * size * 1.5 + .004);
      x += width;
    });
  }
  return found;
}
export function handPose(game: Game, seat: Seat, id: number, selected: number | null = null): Place {
  const tiles = displayHand(game, seat), i = tiles.findIndex(t => t.id === id);
  if (i < 0) throw new Error('Tile is not in hand');
  const holdsDrawn = game.turn === seat && game.drawnId !== null, drawn = holdsDrawn && game.drawnId === id;
  const fromMiddle = i - (tiles.length - 1) / 2, { shift } = share(game, seat);
  if (seat !== 0) {
    const open = isOpen(game, seat);
    return { position: atSeat(seat, shift + fromMiddle * (W + .002) + (drawn ? .09 : 0), (open ? D : H) / 2 + .002, OWN_HAND.z), angle: seat * TURN, lean: open ? -TURN : 0 };
  }
  const raised = selected === id;
  const x = shift + fromMiddle * OWN_HAND.spacing + (drawn ? OWN_HAND.gap : 0) - (holdsDrawn ? OWN_HAND.gap / 2 : 0);
  return { position: [x, OWN_HEIGHT + (raised ? .11 : 0), OWN_HAND.z - (raised ? .05 : 0)], angle: 0, lean: OWN_HAND.lean };
}
/** Hands put tiles down almost, but not quite, in line. The same tile always lies the same way. */
const off = (id: number, n: number) => ((Math.imul(id * 4 + n + 1, 2654435761) >>> 0) / 2 ** 32 - .5) * 2;
/** Rows of six, and what is left in the third one. The first row is next to the center, the following ones come nearer to the player.
 *  The tile at `riichi` lies on its side, and the ones after it in its row make room. */
export function riverPose(seat: Seat, index: number, id: number, riichi: number | null = null): Place {
  const rowOf = (i: number) => Math.min(2, Math.floor(i / 6)), row = rowOf(index), side = index === riichi, after = riichi !== null && rowOf(riichi) === row && index > riichi;
  const x = (index - row * 6 - 2.5) * (W + .009) + (after ? H - W : side ? (H - W) / 2 : 0) + off(id, 0) * .002;
  const z = .81 + row * (H + .013) + (side ? (H - W) / 2 : 0) + off(id, 1) * .004;
  return { position: atSeat(seat, x, D / 2 + .002, z), angle: seat * TURN + (side ? TURN : 0) + off(id, 2) * .016, lean: -TURN };
}
