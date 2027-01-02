import { Box3, Matrix4, Vector3 } from 'three';
import type { Rig } from '../src/robot/robot';
import { LINK, type Side } from '../src/robot/shape';

/** What an arm takes up, as round rods. */
export type Rod = readonly [a: Vector3, b: Vector3, r: number];
/** How far two rods are apart; less than 0 is how deep they are in each other. */
export function gap([a, b, r]: Rod, [c, d, q]: Rod): number {
  let best = Infinity;
  const near = (p: Vector3, x: Vector3, y: Vector3) => { const l = y.clone().sub(x), s = Math.max(0, Math.min(1, p.clone().sub(x).dot(l) / (l.lengthSq() || 1))); return p.distanceTo(x.clone().addScaledVector(l, s)); };
  // The distance to a rod has one lowest place along the other.
  let low = 0, high = 1;
  const f = (s: number) => near(a.clone().lerp(b, s), c, d);
  for (let i = 0; i < 30; i++) { const m = low + (high - low) / 3, n = high - (high - low) / 3; if (f(m) < f(n)) high = n; else low = m; }
  best = f((low + high) / 2);
  return best - r - q;
}
export function gapToBox([a, b, r]: Rod, box: Box3, into?: Matrix4): number {
  const [p, q] = [a, b].map(v => into ? v.clone().applyMatrix4(into) : v);
  let best = Infinity;
  for (let i = 0; i <= 24; i++) best = Math.min(best, box.distanceToPoint(p!.clone().lerp(q!, i / 24)));
  return best - r;
}
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** An arm as rods: both links, the hand, and the fingers. */
export function rodsOf(rig: Rig, side: Side): Rod[] {
  const at = (bone: string, p = V(0, 0, 0)) => rig.bones[bone]!.localToWorld(p.clone());
  const s = side + '.', half = LINK / 2;
  return [[at(s + 'upper', V(0, -half, 0)), at(s + 'upper', V(0, half, 0)), .095], [at(s + 'fore', V(0, -half, 0)), at(s + 'fore', V(0, half, 0)), .095], [at(s + 'elbow'), at(s + 'elbow'), .119],
    [at(s + 'hand', V(0, .05, 0)), at(s + 'hand', V(0, 0, 0)), .155 * rig.hand], ...[0, 1, 2].flatMap((i): Rod[] => [[at(s + 'joint' + i), at(s + 'pad' + i), .05 * rig.hand], [at(s + 'hand', V(0, -.055, 0)), at(s + 'joint' + i), .04 * rig.hand]])];
}
/** The screen, and what is behind it. */
export const HEAD = [new Box3(V(-2.43, -1.38, -.42), V(2.43, 1.38, .17)), new Box3(V(-1.23, -1.21, -1.32), V(1.23, .74, -.3))];
