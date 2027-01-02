import { CatmullRomCurve3, LatheGeometry, Matrix4, Quaternion, Vector2, Vector3, type Bone } from 'three';
import type { Hang } from '../src/robot/motion';
import { ANCHOR, fork, piston, POLE, SUPPORT, tube, type Hold, type Kit, type Paint, type Part } from '../src/robot/shape';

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

/** Made like the arms of the robot: tubes, from which bright rods come, and joints with cheeks. */
const UPPER = names('upperLine', 40), LOWER = names('lowerLine', 24);
const HIGH = V(P.x, 1.42, P.z), HIP = ANCHOR.clone().add(V(0, .1, 0));
export const telescope: Hold = {
  bones: ['sway', 'drop', 'high', 'first', 'firstRod', 'hip', 'knee', 'kneeNeck', 'second', 'secondRod', 'ankle', 'ankleNeck', 'foot', ...UPPER, ...LOWER],
  build(k) {
    on(k, 'mount').ball(.205, 'steel', TOP, 28); k.plug(START, DOWN, .034);
    on(k, 'sway').rod(V(0, 2.45 - TOP.y, 0), V(0, -.05, 0), .165, 'black', 28);
    for (const y of [3.0, 2.72]) { k.rod(V(0, y - .025 - TOP.y, 0), V(0, y + .025 - TOP.y, 0), .175, 'edge', 28); k.clip(V(0, y - TOP.y, -.215), UP, .038); }
    k.rod(V(0, 2.4 - TOP.y, 0), V(0, 2.54 - TOP.y, 0), .19, 'edge', 32); k.rod(V(0, 2.385 - TOP.y, 0), V(0, 2.4 - TOP.y, 0), .14, 'rubber', 28);
    // What comes out of the pole, seen from the upper joint.
    on(k, 'drop').rod(V(0, .28, 0), V(0, 1.5, 0), .108, 'steel', 28); k.rod(V(0, .24, 0), V(0, .36, 0), .145, 'black', 28);
    fork(b => on(k, b), 'high', 'first', { gap: .12, thick: .05, r: .16, from: .2, to: .27, root: .155 });
    const along = (bone: string) => on(k, bone, new Matrix4().makeRotationX(Math.PI));
    tube(along('first'), .17, 1.12, .125);
    piston(on(k, 'firstRod'), -1.1, -.13, .125, .09);
    const barrel = [[0, .2], [.13, .2], [.165, .185], [.18, .15], [.18, -.16], [.165, -.175], [0, -.175]] as const;
    on(k, 'hip').add('black', new LatheGeometry(barrel.map(([r, y]) => new Vector2(r, y)).reverse(), 32));
    for (const y of [-.11, .11]) k.rod(V(0, y - .02, 0), V(0, y + .02, 0), .187, 'edge', 32);
    k.bolt(V(0, .2, 0), UP, .06); k.rod(V(0, -.2, 0), V(0, -.172, 0), .15, 'steel', 32);
    const small = { gap: .088, thick: .042, r: .115, from: .17, to: .25, root: .12 };
    fork(b => on(k, b), 'knee', 'kneeNeck', small);
    tube(along('kneeNeck'), .15, .62, .1);
    piston(on(k, 'secondRod'), -.78, -.17, .1, .05);
    fork(b => on(k, b), 'ankle', 'ankleNeck', small);
    foot(k, .2);
    k.flexible(UPPER, .034); k.flexible(LOWER, .03);
  },
  lay(bone, at, hang, yaw) {
    // Each joint takes its share of the way. The tubes give way by themselves.
    const { all, lean } = swayed(hang, true), lift = hang.lift ?? 0, by = V(hang.side ?? 0, lift, hang.reach ?? 0), end = at.clone().add(by), high = HIGH.clone().add(V(0, .8 * lift, 0)), hip = HIP.clone().add(V(.55 * by.x, lift, .55 * by.z)), way = hip.clone().sub(high), side = V(way.x, 0, way.z).cross(UP).normalize();
    const knee = hip.clone().add(V(0, -.47, -.03)), ankle = end.clone().add(V(0, .4, 0)), down = ankle.clone().sub(knee), set = (name: string, m: Matrix4) => put(bone(name), all.clone().multiply(m));
    set('sway', shift(TOP.x, TOP.y, TOP.z)); set('drop', shift(high.x, high.y, high.z));
    set('high', facing(high, DOWN, side)); set('first', facing(high, way.clone().negate(), side)); set('firstRod', toward(hip, way)); set('hip', shift(hip.x, hip.y, hip.z));
    set('knee', facing(knee, DOWN, BACK)); set('kneeNeck', facing(knee, down.clone().negate(), BACK)); set('secondRod', toward(ankle, down));
    set('ankle', facing(ankle, down, BACK)); set('ankleNeck', facing(ankle, UP, BACK)); ankleAt(bone('foot'), all, end, yaw);
    const off = (from: Vector3, to: Vector3, s: number, x: number, y: number, z: number) => from.clone().lerp(to, s).add(V(x, y, z)), hung = (p: Vector3) => p.applyMatrix4(all);
    wire(bone, UPPER, [START.clone(), V(P.x, 3.2, -1.1), ...[V(P.x, 3.0, -1.015), V(P.x, 2.72, -1.015), V(P.x + .02, 2.3, -1.03), high.clone().add(V(.14, .33, -.29)), high.clone().add(V(.1, -.12, -.37)), off(high, hip, .3, .02, .02, -.17), off(high, hip, .5, .02, .02, -.17), off(high, hip, .75, 0, .1, -.22), hip.clone().add(V(-.02, .1, -.24)), hip.clone().add(V(0, -.02, -.17))].map(hung)]);
    wire(bone, LOWER, [hip.clone().add(V(0, -.19, -.12)), hip.clone().add(V(-.03, -.3, -.24)), off(knee, ankle, .05, -.1, 0, -.26), off(knee, ankle, .35, 0, 0, -.15), off(knee, ankle, .6, 0, 0, -.15), off(knee, ankle, .9, -.1, 0, -.26), end.clone().add(PLUG).add(V(-.06, .18, -.05)), end.clone().add(PLUG)].map(hung));
    return { foot: hung(end), lean };
  },
};

/** A neck like that of an animal: a row of vertebrae on a bright core, with the cable along its back. It keeps its length, so it bends more when the head comes up, and gets straight when it goes down. */
const BONY = names('vertebra', 17), NERVE = names('nerve', 10), TAIL = names('tail', 8), LENGTH = 3.92;
const sizeOf = (i: number) => .225 - .065 * i / (BONY.length - 1), behindOf = (i: number) => -(sizeOf(i) + .13);
function neck(foot: Vector3): CatmullRomCurve3 {
  const from = V(P.x, 2.15, P.z), to = foot.clone().add(V(0, .45, 0)), at = (bulge: number) => new CatmullRomCurve3([V(P.x, 2.45, P.z), from, ...([[.2, .03, 0], [.42, -.34, -.12], [.58, -.62, -.18], [.74, -.56, -.16], [.9, -.2, -.06]] as const).map(([s, x, z]) => from.clone().lerp(to, s).add(V(x * bulge, 0, z * bulge))), to, foot.clone().add(V(0, .2, 0))], false, 'centripetal');
  let low = 0, high = 3;
  for (let i = 0; i < 14; i++) { const middle = (low + high) / 2, c = at(middle); c.arcLengthDivisions = 80; if (c.getLength() < LENGTH) low = middle; else high = middle; }
  return at((low + high) / 2);
}
/** The neck itself does everything, and the pole stays where it is. */
function bent(at: Vector3, { sway = 0, side = 0, lift = 0, reach = 0 }: Hang) {
  const long = TOP.y - FOOT.y, end = at.clone().add(V(side + Math.sin(sway) * long, lift + (1 - Math.cos(sway)) * long, reach)), curve = neck(end);
  curve.arcLengthDivisions = 300;
  return { end, curve, lean: sway * .5 };
}
export const spine: Hold = {
  bones: [...BONY, 'foot', ...NERVE, ...TAIL],
  build(k) {
    on(k, 'mount').rod(V(P.x, 2.45, P.z), V(P.x, 3.32, P.z), .15, 'black', 28); k.plug(START, DOWN, .034);
    k.rod(V(P.x, 2.87, P.z), V(P.x, 2.93, P.z), .158, 'edge', 28); k.clip(V(P.x, 2.9, -1), UP, .036);
    on(k, 'mount', shift(P.x, 0, P.z)).turned('edge', [[.12, 2.4], [.2, 2.42], [.215, 2.5], [.2, 2.58], [.15, 2.62]], 32);
    const apart = LENGTH * .97 / (BONY.length - 1);
    BONY.forEach((name, i) => {
      // A vertebra: a waisted body with a rim on both sides, a spur at its back, and a bright pin through it.
      const r = sizeOf(i); on(k, name);
      k.turned('black', [[.07, -.078], [r * .86, -.078], [r, -.062], [r, -.04], [r * .82, -.014], [r * .82, .014], [r, .04], [r, .062], [r * .86, .078], [.07, .078]], 22);
      k.rod(V(0, -.012, 0), V(0, .012, 0), r * .86, 'edge', 22);
      k.rounded(.07, .08, .15, .02, 'edge', 0, 0, -(r + .05));
      for (const side of [-1, 1]) k.rod(V(side * r * .78, 0, 0), V(side * (r + .025), 0, 0), .03, 'steel', 12);
      if (i) k.ball(r * .6, 'steel', V(0, apart / 2, 0), 14);
    });
    BONY.slice(1).forEach((name, i) => k.parts.push(cord([BONY[i]!, name], [V(0, 0, behindOf(i)), V(0, 0, behindOf(i + 1))])));
    k.flexible(NERVE, .034); k.flexible(TAIL, .034);
    foot(k, .16);
  },
  lay(bone, at, hang, yaw) {
    const { end, curve, lean } = bent(at, hang);
    BONY.forEach((name, i) => { const u = .015 + .97 * i / (BONY.length - 1); put(bone(name), facing(curve.getPointAt(u), curve.getTangentAt(u).negate(), V(1, 0, 0))); });
    ankleAt(bone('foot'), new Matrix4(), end, yaw);
    const spur = (i: number, y = 0) => { const b = bone(BONY[i]!); return V(0, y, behindOf(i)).applyQuaternion(b.quaternion).add(b.position); }, last = BONY.length - 1;
    wire(bone, NERVE, [START.clone(), V(P.x, 3.2, -1.1), V(P.x, 2.9, -1), V(P.x, 2.64, -1.07), spur(0, .06), spur(0)]);
    wire(bone, TAIL, [spur(last), spur(last, -.08), end.clone().add(PLUG).add(V(-.04, .08, -.08)), end.clone().add(PLUG)]);
    return { foot: end, lean };
  },
};
/** A straight piece of something thin, from one bone to the next. */
function cord(bones: readonly [string, string], at: readonly [Vector3, Vector3], r = .034, paint: Paint = 'rubber', round = 8): Part {
  const geometry = new LatheGeometry([new Vector2(r, 0), new Vector2(r, 1)], round), p = geometry.getAttribute('position'), ends = Array.from({ length: p.count }, (_, i) => Number(p.getY(i) < .5));
  ends.forEach((end, i) => p.setXYZ(i, p.getX(i) + at[end]!.x, at[end]!.y, p.getZ(i) + at[end]!.z));
  return { bone: bones[0], bones: ends.map(end => bones[end]!), paint, geometry };
}

/** A row of bells, each on the ball of the next, like a hose for coolant. The cable runs inside, so that nothing hangs on the neck. */
const BELLS = names('bell', 15), INLET = names('inlet', 16), BELL = LENGTH / BELLS.length;
const ballOf = (i: number) => .15 - .05 * i / BELLS.length;
/** A bell around a ball in the middle of the frame. However far it turns on the ball, it never touches it. */
function bell(k: Kit, ball: number, top: number, neck: number) {
  const r = ball + .03, from = Math.acos(Math.min(1, neck / r)), dome = Array.from({ length: 8 }, (_, i) => { const a = from * i / 7; return [r * Math.cos(a), r * Math.sin(a)] as const; });
  k.turned('black', [[r, -.03], ...dome, [neck, Math.max(top, r * Math.sin(from) + .01)]], 26);
  k.turned('edge', [[r - .004, -.042], [r + .01, -.042], [r + .014, -.036], [r + .014, -.004], [r + .01, .002], [r - .002, .002]], 26);
  k.turned('rubber', [[ball + .002, -.026], [r - .002, -.04]], 26);
}
export const bells: Hold = {
  bones: [...BELLS, 'foot', ...INLET, ...TAIL],
  build(k) {
    on(k, 'mount').rod(V(P.x, 2.58, P.z), V(P.x, 3.32, P.z), .15, 'black', 28);
    k.rod(V(P.x, 2.6, P.z), V(P.x, 2.66, P.z), .162, 'edge', 28);
    bell(on(k, 'mount', shift(P.x, 2.45, P.z)), ballOf(0), .15, .12); on(k, 'mount').plug(START, DOWN, .034);
    // Where the cable goes into the pole.
    k.rod(V(P.x, 2.84, -.9), V(P.x, 2.84, -1.0), .06, 'edge', 20); k.rod(V(P.x, 2.84, -1.0), V(P.x, 2.84, -1.02), .046, 'rubber', 16);
    BELLS.forEach((name, i) => {
      const r = ballOf(i), next = ballOf(i + 1);
      on(k, name).ball(r, 'steel', undefined, 22); k.rod(V(0, -BELL + next, 0), V(0, 0, 0), r * .62, 'edge', 20);
      bell(on(k, name, shift(0, -BELL, 0)), next, BELL - r * .9, r * .62);
    });
    foot(k, .12); k.ball(ballOf(BELLS.length), 'steel', V(0, .2, 0), 22);
    k.flexible(INLET, .034); k.flexible(TAIL, .034);
  },
  lay(bone, at, hang, yaw) {
    const { end, curve, lean } = bent(at, hang), points = Array.from({ length: BELLS.length + 1 }, (_, i) => curve.getPointAt(i / BELLS.length));
    BELLS.forEach((name, i) => put(bone(name), facing(points[i]!, points[i]!.clone().sub(points[i + 1]!), V(1, 0, 0))));
    ankleAt(bone('foot'), new Matrix4(), end, yaw);
    wire(bone, INLET, [START.clone(), V(P.x, 3.2, -1.125), V(P.x, 2.98, -1.15), V(P.x, 2.87, -1.1), V(P.x, 2.84, -1.0)]);
    wire(bone, TAIL, [end.clone().add(V(-.06, .09, -.08)), end.clone().add(V(-.08, .11, -.17)), end.clone().add(V(-.12, .12, -.23)), end.clone().add(PLUG)]);
    return { foot: end, lean };
  },
};

/** Thin plates on a slender core, pulled by three wires from motors at the top. One can look through it, and the cable winds once around the core. */
const PLATES = names('plate', 14);
const plateOf = (i: number) => .235 - .07 * i / (PLATES.length - 1);
const round = (r: number, a: number, y = 0) => V(r * Math.cos(a), y, r * Math.sin(a));
const WIRES = [3, 7, 11].map(n => n * Math.PI / 6), woundAt = (i: number) => round(plateOf(i) * .56, -Math.PI / 2 + i * 2 * Math.PI / (PLATES.length - 1));
export const wires: Hold = {
  bones: [...PLATES, 'foot', ...NERVE, ...TAIL],
  build(k) {
    on(k, 'mount').rod(V(P.x, 2.6, P.z), V(P.x, 3.32, P.z), .15, 'black', 28); k.plug(START, DOWN, .034);
    k.rod(V(P.x, 2.97, P.z), V(P.x, 3.03, P.z), .158, 'edge', 28); k.clip(V(P.x, 3, -1), UP, .036);
    // The motors: a drum with a cap over each wire.
    on(k, 'mount', shift(P.x, 0, P.z)).turned('black', [[.1, 2.45], [.24, 2.45], [.255, 2.465], [.255, 2.6], [.235, 2.63], [.15, 2.66]], 36);
    k.turned('edge', [[.25, 2.5], [.263, 2.503], [.263, 2.535], [.25, 2.538]], 36);
    for (const a of WIRES) { k.rod(round(.19, a, 2.6), round(.19, a, 2.7), .052, 'edge', 20); k.bolt(round(.19, a, 2.7), UP, .03); k.rod(round(.19, a, 2.42), round(.19, a, 2.46), .024, 'steel', 12); }
    PLATES.forEach((name, i) => {
      const r = plateOf(i); on(k, name);
      k.turned('black', [[.05, -.016], [r - .008, -.016], [r, -.008], [r, .008], [r - .008, .016], [.05, .016]], 30);
      k.turned('edge', [[.04, -.06], [.062, -.06], [.068, -.05], [.068, .05], [.062, .06], [.04, .06]], 18);
      for (const a of WIRES) k.rod(round(r * .84, a, -.026), round(r * .84, a, .026), .021, 'steel', 10);
      k.rod(woundAt(i).add(V(0, -.028, 0)), woundAt(i).add(V(0, .028, 0)), .046, 'edge', 14);
    });
    PLATES.slice(1).forEach((name, i) => {
      const pair = [PLATES[i]!, name] as const;
      k.parts.push(cord(pair, [V(0, 0, 0), V(0, 0, 0)], .042, 'steel', 14), cord(pair, [woundAt(i), woundAt(i + 1)]), ...WIRES.map(a => cord(pair, [round(plateOf(i) * .84, a), round(plateOf(i + 1) * .84, a)], .011, 'steel', 6)));
    });
    foot(k, .14); k.rod(V(0, .13, 0), V(0, .26, 0), .06, 'edge', 20);
    k.flexible(NERVE, .034); k.flexible(TAIL, .034);
  },
  lay(bone, at, hang, yaw) {
    const { end, curve, lean } = bent(at, hang), last = PLATES.length - 1;
    PLATES.forEach((name, i) => { const u = .015 + .97 * i / last; put(bone(name), facing(curve.getPointAt(u), curve.getTangentAt(u).negate(), V(1, 0, 0))); });
    ankleAt(bone('foot'), new Matrix4(), end, yaw);
    const wound = (i: number, y = 0) => { const b = bone(PLATES[i]!); return woundAt(i).add(V(0, y, 0)).applyQuaternion(b.quaternion).add(b.position); };
    wire(bone, NERVE, [START.clone(), V(P.x, 3.2, -1.1), V(P.x, 3, -1), V(P.x, 2.82, -.99), V(P.x, 2.6, -.99)]);
    wire(bone, TAIL, [wound(last), wound(last, -.07), end.clone().add(PLUG).add(V(-.04, .08, -.08)), end.clone().add(PLUG)]);
    return { foot: end, lean };
  },
};
export const HOLDS = { telescope: { label: 'A 伸縮', hold: telescope }, spine: { label: 'B 背骨', hold: spine }, bells: { label: 'B2 玉と殻', hold: bells }, wires: { label: 'B3 円盤とワイヤー', hold: wires } } as const;
