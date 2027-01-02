import { CatmullRomCurve3, LatheGeometry, Matrix4, Quaternion, Vector2, Vector3, type Bone } from 'three';
import type { Hang } from '../src/robot/motion';
import { ANCHOR, fork, piston, POLE, SUPPORT, tube, type Hold, type Kit } from '../src/robot/shape';

/**
 * Other ways to hang the head from the ceiling, to be compared on the sample page. The carriage
 * on the ceiling and the fork behind the screen stay as they are. All places are seen from the head at rest.
 */
const V = (x: number, y: number, z: number) => new Vector3(x, y, z), UP = V(0, 1, 0), DOWN = V(0, -1, 0), BACK = V(0, 0, 1), P = POLE, FOOT = SUPPORT.clone().add(ANCHOR);
const names = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i}`);
const on = (k: Kit, bone: string, at = new Matrix4()) => { k.bone = bone; k.frame.copy(at); return k; };
const put = (bone: Bone, m: Matrix4) => { m.decompose(bone.position, bone.quaternion, bone.scale); };
const shift = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const toward = (at: Vector3, way: Vector3) => new Matrix4().compose(at, new Quaternion().setFromUnitVectors(UP, way.clone().normalize()), V(1, 1, 1));
/** With y along `way` and x as near to `x` as it can be. */
const facing = (at: Vector3, way: Vector3, x: Vector3) => { const y = way.clone().normalize(), a = x.clone().addScaledVector(y, -x.dot(y)).normalize(); return new Matrix4().makeBasis(a, y, a.clone().cross(y)).setPosition(at); };
const START = V(P.x, 3.35, -1.115), PLUG = V(-.13, .08, -.2), TOP = V(P.x, 3.28, P.z);
/** Lays the rings of a cable along a curve. */
function wire(bone: (name: string) => Bone, rings: readonly string[], points: readonly Vector3[]) {
  const curve = new CatmullRomCurve3([...points], false, 'centripetal'), turned = new Quaternion();
  let was = UP;
  rings.forEach((ring, i) => { const t = i / (rings.length - 1), way = curve.getTangentAt(t), b = bone(ring); b.position.copy(curve.getPointAt(t)); b.quaternion.copy(turned.premultiply(new Quaternion().setFromUnitVectors(was, way))); was = way; });
}
/** What turns in the fork behind the screen, `high` above its bolt, which is the middle of the bone. */
function foot(k: Kit, high: number) {
  on(k, 'foot').rod(V(-.1, 0, 0), V(.1, 0, 0), .142, 'edge', 28);
  k.rounded(.2, high, .17, .02, 'black', 0, high / 2, 0);
  k.ball(.045, 'black', PLUG, 14);
}
/** How everything hangs from that ball: it sways to a side and leans forward, by angles or by how far the head gets. */
function swayed({ sway = 0, side = 0, reach = 0 }: Hang, joints = false) {
  const long = TOP.y - FOOT.y, lean = sway + (joints ? 0 : side / long), turn = new Quaternion().setFromAxisAngle(V(0, 0, 1), lean).multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), joints ? 0 : -reach / long));
  return { lean, all: new Matrix4().compose(TOP, turn, V(1, 1, 1)).multiply(shift(-TOP.x, -TOP.y, -TOP.z)) };
}
const ankleAt = (bone: Bone, all: Matrix4, at: Vector3, yaw: number) => put(bone, all.clone().multiply(shift(at.x, at.y, at.z)).multiply(new Matrix4().makeRotationY(yaw)));

/** Made like the arms of the robot: tubes, from which bright rods come, and joints with cheeks. All of it is `f` times as thick, and what lies between its ends makes room for that. */
const UPPER = names('upperLine', 40), LOWER = names('lowerLine', 24);
const telescope = (f: number): Hold => {
  const more = f - 1, HIGH = V(P.x, 1.42 + .16 * more, P.z), HIP = ANCHOR.clone().add(V(0, .1 + .4 * more, 0)), flat = 1 + .3 * more, KNEE = .2 * flat + .25 * f + .02, ANKLE = .2 + .2 * f, big = new Matrix4().makeScale(f, f, f);
  return {
  bones: ['sway', 'drop', 'high', 'first', 'firstRod', 'hip', 'knee', 'kneeNeck', 'second', 'secondRod', 'ankle', 'ankleNeck', 'foot', ...UPPER, ...LOWER],
  build(k) {
    on(k, 'mount').ball(.205, 'steel', TOP, 28); k.plug(START, DOWN, .034);
    // The pole is thicker only below the ring that holds it.
    const from = -.05 - .16 * more / .5;
    on(k, 'sway').rod(V(0, from - .01, 0), V(0, -.05, 0), .165, 'black', 28); k.rod(V(0, 2.45 - TOP.y, 0), V(0, from, 0), .165 * f, 'black', 32);
    for (const y of [3.0, 2.72]) { k.rod(V(0, y - .025 - TOP.y, 0), V(0, y + .025 - TOP.y, 0), .165 * f + .01, 'edge', 32); k.clip(V(0, y - TOP.y, -.165 * f - .05), UP, .038); }
    k.rod(V(0, 2.4 - TOP.y, 0), V(0, 2.54 - TOP.y, 0), .19 * f, 'edge', 32); k.rod(V(0, 2.385 - TOP.y, 0), V(0, 2.4 - TOP.y, 0), .14 * f, 'rubber', 28);
    // What comes out of the pole, seen from the upper joint.
    on(k, 'drop').rod(V(0, .28 * f, 0), V(0, 1.5, 0), .108 * f, 'steel', 28); k.rod(V(0, .24 * f, 0), V(0, .36 * f, 0), .145 * f, 'black', 28);
    fork(b => on(k, b, big), 'high', 'first', { gap: .12, thick: .05, r: .16, from: .2, to: .27, root: .155 });
    const along = (bone: string) => on(k, bone, new Matrix4().makeRotationX(Math.PI));
    tube(along('first'), .17 * f, 1.12 - .12 * more, .125 * f);
    piston(on(k, 'firstRod', big), -1.1 / f, -.11, .125, .09);
    const barrel = [[0, .2], [.13, .2], [.165, .185], [.18, .15], [.18, -.16], [.165, -.175], [0, -.175]] as const;
    on(k, 'hip').add('black', new LatheGeometry(barrel.map(([r, y]) => new Vector2(r * f, y * flat)).reverse(), 32));
    for (const y of [-.11, .11]) k.rod(V(0, y * flat - .02, 0), V(0, y * flat + .02, 0), .18 * f + .007, 'edge', 32);
    k.bolt(V(0, .2 * flat, 0), UP, .06 * f); k.rod(V(0, -.2 * flat, 0), V(0, -.172 * flat, 0), .15 * f, 'steel', 32);
    const small = { gap: .088, thick: .042, r: .115, from: .17, to: .25, root: .12 };
    fork(b => on(k, b, big), 'knee', 'kneeNeck', small);
    tube(along('kneeNeck'), .15 * f, .62 - .08 * more, .1 * f);
    piston(on(k, 'secondRod', big), -.78 / f, -.17, .1, f > 1 ? .02 : .05);
    fork(b => on(k, b, big), 'ankle', 'ankleNeck', small);
    foot(k, .2);
    k.flexible(UPPER, .034); k.flexible(LOWER, .03);
  },
  lay(bone, at, hang, yaw) {
    // Each joint takes its share of the way. The tubes give way by themselves.
    const { all, lean } = swayed(hang, true), lift = hang.lift ?? 0, by = V(hang.side ?? 0, lift, hang.reach ?? 0), end = at.clone().add(by), high = HIGH.clone().add(V(0, .8 * lift, 0)), hip = HIP.clone().add(V(.55 * by.x, lift, .55 * by.z)), way = hip.clone().sub(high), side = V(way.x, 0, way.z).cross(UP).normalize();
    const knee = hip.clone().add(V(0, -KNEE, -.03)), ankle = end.clone().add(V(0, ANKLE, 0)), down = ankle.clone().sub(knee), set = (name: string, m: Matrix4) => put(bone(name), all.clone().multiply(m));
    set('sway', shift(TOP.x, TOP.y, TOP.z)); set('drop', shift(high.x, high.y, high.z));
    set('high', facing(high, DOWN, side)); set('first', facing(high, way.clone().negate(), side)); set('firstRod', toward(hip, way)); set('hip', shift(hip.x, hip.y, hip.z));
    set('knee', facing(knee, DOWN, BACK)); set('kneeNeck', facing(knee, down.clone().negate(), BACK)); set('secondRod', toward(ankle, down));
    set('ankle', facing(ankle, down, BACK)); set('ankleNeck', facing(ankle, UP, BACK)); ankleAt(bone('foot'), all, end, yaw);
    const off = (from: Vector3, to: Vector3, s: number, x: number, y: number, z: number) => from.clone().lerp(to, s).add(V(x, y, z)), hung = (p: Vector3) => p.applyMatrix4(all);
    const back = P.z - .165 * f - .05;
    wire(bone, UPPER, [START.clone(), V(P.x, 3.2, -1.1), ...[V(P.x, 3.0, back), V(P.x, 2.72, back), V(P.x + .02, 2.3, back - .015 - .025 * more), high.clone().add(V(.14 * f, .33 * f, -.29 * f)), high.clone().add(V(.1 * f, -.12 * f, -.37 * f)), off(high, hip, .3, .02, .02, -.17 * f), off(high, hip, .5, .02, .02, -.17 * f), off(high, hip, .75, 0, .1, -.22 * f), hip.clone().add(V(-.02, .1, -.24 * f)), hip.clone().add(V(0, -.02, -.17 * f))].map(hung)]);
    wire(bone, LOWER, [hip.clone().add(V(0, -.19 * flat, -.12 * f)), hip.clone().add(V(-.03, -.3 * flat, -.24 * f)), off(knee, ankle, .05, -.1 * f, 0, -.26 * f), off(knee, ankle, .35, 0, 0, -.15 * f), off(knee, ankle, .6, 0, 0, -.15 * f), off(knee, ankle, .9, -.1 * f, 0, -.26 * f), end.clone().add(PLUG).add(V(-.06, .18, -.05)), end.clone().add(PLUG)].map(hung));
    return { foot: hung(end), lean };
  },
  };
};

export const HOLDS = { thin: { label: 'A 元の太さ', hold: telescope(1) }, thick: { label: 'A 1.5倍', hold: telescope(1.5) } } as const;
