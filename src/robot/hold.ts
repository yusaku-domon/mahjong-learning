import { CatmullRomCurve3, LatheGeometry, Matrix4, Quaternion, Vector2, Vector3, type Bone } from 'three';
import { fork, piston, tube, UP, V, type Kit } from './kit';
import type { Hang } from './motion';

/**
 * What holds the head, between the carriage on the ceiling and the fork behind the screen. It is made like the arms of the robot: tubes, from
 * which bright rods come, and joints with cheeks, so that it can move the head by itself. All places are seen from the head at rest.
 */
/** Where the pole is, and so the rail above it, seen from the head. */
export const POLE = { x: .826, z: -.8 } as const;
/** Around `ANCHOR` the head turns when it leans toward a tile, and `SUPPORT` is the bolt of the fork, seen from there. */
export const ANCHOR = V(-.704, .8, -1.65), SUPPORT = V(.704, -1.704, -.16);
const names = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i}`);
const UPPER = names('upperLine', 40), LOWER = names('lowerLine', 24);
export const HOLD_BONES: readonly string[] = ['sway', 'drop', 'high', 'first', 'firstRod', 'hip', 'knee', 'kneeNeck', 'secondRod', 'ankle', 'ankleNeck', 'foot', ...UPPER, ...LOWER];
const P = POLE, DOWN = V(0, -1, 0), BEHIND = V(0, 0, 1);
/** The ball under the carriage, around which everything sways, the joint below the pole, and the block where the support turns down. */
const TOP = V(P.x, 3.28, P.z), HIGH = V(P.x, 1.5, P.z), HIP = ANCHOR.clone().add(V(0, .3, 0));
/** How far the knee is below that block, and the ankle above the bolt of the fork. */
const KNEE = .625, ANKLE = .5;
/** Where the cable leaves the carriage, and where it ends, seen from that bolt. On the pole it lies at `CLIP`. */
const START = V(P.x, 3.35, -1.115), PLUG = V(-.13, .08, -.2), CLIP = -.2975;
const shift = ({ x, y, z }: Vector3) => new Matrix4().makeTranslation(x, y, z);

export function holdHead(k: Kit) {
  // The joints are like those of the arms, but larger.
  const big = new Matrix4().makeScale(1.5, 1.5, 1.5), down = new Matrix4().makeRotationX(Math.PI), on = (bone: string, at = new Matrix4()) => { k.bone = bone; k.frame.copy(at); return k; }, joint = (bone: string) => on(bone, big);
  on('mount').ball(.205, 'steel', TOP, 28); k.plug(START, DOWN, .034);
  // The pole is thicker below the ring of the carriage.
  on('sway', shift(V(0, -TOP.y, 0))).rod(V(0, 3.06, 0), V(0, 3.23, 0), .165, 'black', 28); k.rod(V(0, 2.45, 0), V(0, 3.07, 0), .2475, 'black', 32);
  for (const y of [3, 2.72]) { k.rod(V(0, y - .025, 0), V(0, y + .025, 0), .2575, 'edge', 32); k.clip(V(0, y, CLIP), UP, .038); }
  k.rod(V(0, 2.4, 0), V(0, 2.54, 0), .285, 'edge', 32); k.rod(V(0, 2.385, 0), V(0, 2.4, 0), .21, 'rubber', 28);
  // What comes out of the pole, seen from the upper joint.
  on('drop').rod(V(0, .42, 0), V(0, 1.5, 0), .162, 'steel', 28); k.rod(V(0, .36, 0), V(0, .54, 0), .2175, 'black', 28);
  fork(joint, 'high', 'first', { gap: .12, thick: .05, r: .16, from: .2, to: .27, root: .155 });
  tube(on('first', down), .255, 1.06, .1875);
  piston(joint('firstRod'), -.733, -.11, .125, .09);
  // The block on which the lower half turns.
  on('hip').add('black', new LatheGeometry(([[0, -.201], [.2475, -.201], [.27, -.184], [.27, .1725], [.2475, .213], [.195, .23], [0, .23]] as const).map(([r, y]) => new Vector2(r, y)), 32));
  for (const y of [-.1265, .1265]) k.rod(V(0, y - .02, 0), V(0, y + .02, 0), .277, 'edge', 32);
  k.bolt(V(0, .23, 0), UP, .09); k.rod(V(0, -.23, 0), V(0, -.198, 0), .225, 'steel', 32);
  const small = { gap: .088, thick: .042, r: .115, from: .17, to: .25, root: .12 };
  fork(joint, 'knee', 'kneeNeck', small);
  tube(on('kneeNeck', down), .225, .58, .15);
  piston(joint('secondRod'), -.52, -.17, .1, .02);
  fork(joint, 'ankle', 'ankleNeck', small);
  // What turns in the fork behind the screen.
  on('foot').rod(V(-.1, 0, 0), V(.1, 0, 0), .142, 'edge', 28); k.rounded(.2, .2, .17, .02, 'black', 0, .1, 0); k.ball(.045, 'black', PLUG, 14);
  k.flexible(UPPER, .034); k.flexible(LOWER, .03);
}

const toward = (at: Vector3, way: Vector3) => new Matrix4().compose(at, new Quaternion().setFromUnitVectors(UP, way.clone().normalize()), V(1, 1, 1));
/** With y along `way`, and x as near to `x` as it can be. */
const facing = (at: Vector3, way: Vector3, x: Vector3) => { const y = way.clone().normalize(), a = x.clone().addScaledVector(y, -x.dot(y)).normalize(); return new Matrix4().makeBasis(a, y, a.clone().cross(y)).setPosition(at); };
type Bones = (name: string) => Bone;
/** Where the rings of a cable lie on its curve, as they do not have to be measured out again for each picture. */
const SHARES = new Map<readonly string[], readonly number[]>();
/** Lays the rings of a cable along a curve. */
function wire(bone: Bones, rings: readonly string[], points: readonly Vector3[]) {
  const curve = new CatmullRomCurve3([...points], false, 'centripetal'), turned = new Quaternion(), turn = new Quaternion();
  let shares = SHARES.get(rings), was = UP;
  if (!shares) SHARES.set(rings, shares = rings.map((_, i) => curve.getUtoTmapping(i / (rings.length - 1), 0)));
  const at = rings.map((ring, i) => curve.getPoint(shares[i]!, bone(ring).position));
  rings.forEach((ring, i) => { const way = at[Math.min(at.length - 1, i + 1)]!.clone().sub(at[Math.max(0, i - 1)]!).normalize(); bone(ring).quaternion.copy(turned.premultiply(turn.setFromUnitVectors(was, way))); was = way; });
}
/** Lays all of it so that the bolt of the fork comes to `at`, and from there as far as `hang` tells, and tells where that is. Each joint takes its share of the way, and the tubes give way by themselves. */
export function layHold(bone: Bones, at: Vector3, { lift = 0, side = 0, reach = 0, sway = 0 }: Hang, yaw: number): Vector3 {
  const all = shift(TOP).multiply(new Matrix4().makeRotationZ(sway)).multiply(shift(TOP.clone().negate())), end = at.clone().add(V(side, lift, reach));
  const high = HIGH.clone().add(V(0, .8 * lift, 0)), hip = HIP.clone().add(V(.55 * side, lift, .55 * reach)), way = hip.clone().sub(high), across = V(way.x, 0, way.z).cross(UP).normalize();
  const knee = hip.clone().add(V(0, -KNEE, -.03)), ankle = end.clone().add(V(0, ANKLE, 0)), down = ankle.clone().sub(knee), set = (name: string, m: Matrix4) => { const b = bone(name); all.clone().multiply(m).decompose(b.position, b.quaternion, b.scale); };
  set('sway', shift(TOP)); set('drop', shift(high));
  set('high', facing(high, DOWN, across)); set('first', facing(high, way.clone().negate(), across)); set('firstRod', toward(hip, way)); set('hip', shift(hip));
  set('knee', facing(knee, DOWN, BEHIND)); set('kneeNeck', facing(knee, down.clone().negate(), BEHIND)); set('secondRod', toward(ankle, down));
  set('ankle', facing(ankle, down, BEHIND)); set('ankleNeck', facing(ankle, UP, BEHIND)); set('foot', shift(end).multiply(new Matrix4().makeRotationY(yaw)));
  const hung = (p: Vector3) => p.applyMatrix4(all), by = (from: Vector3, x: number, y: number, z: number) => hung(from.clone().add(V(x, y, z))), on = (from: Vector3, to: Vector3, s: number, x: number, y: number, z: number) => hung(from.clone().lerp(to, s).add(V(x, y, z))), pole = (y: number) => hung(V(P.x, y, P.z + CLIP));
  wire(bone, UPPER, [START, V(P.x, 3.2, -1.1), pole(3), pole(2.72), hung(V(P.x + .02, 2.3, -1.125)), by(high, .21, .495, -.435), by(high, .15, -.18, -.555), on(high, hip, .3, .02, .02, -.255), on(high, hip, .5, .02, .02, -.255), on(high, hip, .75, 0, .1, -.33), by(hip, -.02, .1, -.36), by(hip, 0, -.02, -.255)]);
  wire(bone, LOWER, [by(hip, 0, -.2185, -.18), by(hip, -.03, -.345, -.36), on(knee, ankle, .05, -.15, 0, -.39), on(knee, ankle, .35, 0, 0, -.225), on(knee, ankle, .6, 0, 0, -.225), on(knee, ankle, .9, -.15, 0, -.39), by(end, PLUG.x - .06, PLUG.y + .18, PLUG.z - .05), hung(end.clone().add(PLUG))]);
  return hung(end);
}
