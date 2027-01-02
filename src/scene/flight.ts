import { Quaternion, Vector3, type Object3D } from 'three';
import { ease } from '../robot/motion';
import { TILE, type Place } from './layout';

/** Where a tile is, how it is turned, and how large it is. */
export type Pose = { position: Vector3; rotation: Quaternion; scale: Vector3 };
/** How long the hand of a robot takes to get to a tile. */
export const REACH = 210;
/** The time between two players who take tiles at the deal, so that their hands do not meet. */
export const NEXT = 195;
/** How long the next one waits after a discard, for the same reason. */
export const PAUSE = 80;
/** How high it carries a tile. */
export const LIFT = .42;
const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0);

export function pose({ position, angle, lean }: Place, scale: number): Pose {
  return {
    position: new Vector3(...position),
    rotation: new Quaternion().setFromAxisAngle(UP, angle).multiply(new Quaternion().setFromAxisAngle(RIGHT, lean)),
    scale: new Vector3(scale, scale, scale),
  };
}
/** Puts a tile on its way from one pose to another; `u` goes from 0 to 1. In the hand of a robot it goes up first, then over, and down, past the tiles that stand in between. */
export function carry(tile: Object3D, from: Pose, to: Pose, arc: number, u: number, held = false): void {
  const e = held ? ease((u - .14) / .74) : u * u * (3 - 2 * u);
  tile.position.lerpVectors(from.position, to.position, e);
  // Carried in a bow, and put down with a little snap.
  tile.position.y += (held ? ease(Math.min(u, 1 - u) / .3) : Math.sin(Math.PI * u ** 1.25)) * arc;
  tile.quaternion.slerpQuaternions(from.rotation, to.rotation, Math.min(1, e * 1.15));
  tile.scale.lerpVectors(from.scale, to.scale, e);
}
/** The place of a tile on top of one that lies flat. */
export const onTop = ({ position, scale }: Pose) => position.clone().setY(position.y + TILE[2] * scale.x + .002);
/** Around which axis a tile is turned over, and how far it comes to the hand for it. */
export type Turning = Readonly<{ axis: Vector3; toward: Vector3 }>;
/** Turns a tile over where it lies: up, half a turn, and down again. */
export function turnOver(tile: Object3D, to: Pose, { axis, toward }: Turning, arc: number, u: number): void {
  const up = ease(Math.min(u, 1 - u) / .4), turned = ease((u - .22) / .56);
  tile.position.copy(to.position).addScaledVector(toward, up).addScaledVector(UP, arc * up);
  tile.quaternion.setFromAxisAngle(axis, Math.PI * (turned - 1)).multiply(to.rotation);
  tile.scale.copy(to.scale);
}
