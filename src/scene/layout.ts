import { displayHand, type Game, type Seat } from '../core/game';

export type Point = readonly [number, number, number];
export const SEATS: readonly Seat[] = [0,1,2,3];
export function atSeat(seat: Seat, x: number, y: number, z: number): Point {
  const a = seat * Math.PI / 2;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}
export function wallPose(slot: number): { position: Point; angle: number } {
  if (slot < 0 || slot >= 136) throw new RangeError('Invalid wall slot');
  const seat = Math.floor(slot / 34) as Seat;
  const stack = Math.floor((slot % 34) / 2);
  return {
    position: atSeat(seat, (stack - 8) * .198, slot % 2 === 0 ? .119 : .042, 1.79),
    angle: seat * Math.PI / 2,
  };
}
export function handPose(game: Game, seat: Seat, id: number, selected: number | null = null): { position: Point; angle: number } {
  const tiles = displayHand(game, seat);
  const i = tiles.findIndex(t => t.id === id);
  if (i < 0) throw new Error('Tile is not in hand');
  const drawn = game.turn === seat && game.drawnId === id;
  const raised = seat === 0 && selected === id;
  const spacing = seat === 0 ? .31 : .275;
  return {
    position: atSeat(seat, (i - (tiles.length - 1) / 2) * spacing + (drawn ? .12 : 0),
      raised ? .36 : seat === 0 ? .25 : .22, raised ? 1.91 : seat === 0 ? 2 : 2.13),
    angle: seat * Math.PI / 2,
  };
}
export function riverPose(seat: Seat, index: number): { position: Point; angle: number } {
  return {
    position: atSeat(seat, ((index % 6) - 2.5) * .24, .055, 1.43 - Math.floor(index / 6) * .29),
    angle: seat * Math.PI / 2,
  };
}
