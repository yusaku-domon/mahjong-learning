import { Vector3 } from 'three';
import type { Places } from '../src/robot/motion';
import type { Side } from '../src/robot/shape';

/** The table of the sample, which is not that of the game: who sits where, and where the tiles of a turn lie. */
export const TABLE = { width: 9.6, depth: 6.4, z: 1.4, top: -2.755 } as const;
export const TILE = { w: .33, h: .22, d: .46, y: -2.633, upper: -2.39 } as const;
export const SEATS: readonly { name: string; at: readonly [number, number, number]; turn: number; side: Side }[] = [
  { name: '対面', at: [0, 0, -2.6], turn: 0, side: 'right' },
  { name: '上家', at: [-6.15, 0, 1.4], turn: Math.PI / 2, side: 'left' },
  { name: '下家', at: [6.15, 0, 1.4], turn: -Math.PI / 2, side: 'right' },
];
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const PLACES: Places = { wall: at(1.226, TILE.upper, 3.5), drawn: at(2.426, TILE.y, 2.05), chosen: at(1.226, TILE.y, 2.05), river: at(.626, TILE.y, 2.8) };
/** The tiles that lie there from the start, without the two that the turn moves. */
export const LYING: readonly Vector3[] = [
  ...[0, 1, 2].map(i => at(.826 + i * .4, TILE.y, 3.5)), at(.826, TILE.upper, 3.5), at(1.626, TILE.upper, 3.5),
  ...[0, 1, 3, 4].map(i => at(.426 + i * .4, TILE.y, 2.05)),
];
