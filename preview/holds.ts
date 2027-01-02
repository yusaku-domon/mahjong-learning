import { CatmullRomCurve3, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, Shape, Vector2, Vector3, type Bone } from 'three';
import type { Hang } from '../src/robot/motion';
import { ANCHOR, fork, mount, mountCable, piston, POLE, SUPPORT, support, tube, type Hold, type Kit, type Part } from '../src/robot/shape';

/**
 * Other ways to hang the head from the ceiling, to be compared on the sample page, and the usual one with joints that let it move. The carriage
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
/** The ball under the carriage, around which everything sways, and the bright rod on which the pole slides. */
function gimbal(k: Kit, rod: number, low: number) {
  on(k, 'mount').ball(.205, 'steel', TOP, 28);
  k.plug(START, DOWN, .038);
  on(k, 'sway').rod(V(0, low - TOP.y, 0), V(0, 0, 0), rod, 'steel', 28);
}
/** How everything hangs from that ball: it sways to a side and leans forward, by angles or by how far the head gets. */
function swayed({ sway = 0, side = 0, reach = 0 }: Hang, joints = false) {
  const long = TOP.y - FOOT.y, lean = sway + (joints ? 0 : side / long), turn = new Quaternion().setFromAxisAngle(V(0, 0, 1), lean).multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), joints ? 0 : -reach / long));
  return { lean, all: new Matrix4().compose(TOP, turn, V(1, 1, 1)).multiply(shift(-TOP.x, -TOP.y, -TOP.z)) };
}
const ankleAt = (bone: Bone, all: Matrix4, at: Vector3, yaw: number) => put(bone, all.clone().multiply(shift(at.x, at.y, at.z)).multiply(new Matrix4().makeRotationY(yaw)));

/** As it is now. Its pole slides up and down. */
const LINE = names('line', 48);
export const usual: Hold = {
  bones: ['sway', 'drop', 'arm', ...LINE],
  build(k) {
    gimbal(k, .115, 2.7);
    const from = k.parts.length;
    mount(k, false); k.frame.identity(); support(k); k.frame.identity();
    for (let i = from; i < k.parts.length; i++) { const p = k.parts[i]!; k.parts[i] = { ...p, bone: p.bone === 'mount' ? 'drop' : 'arm' }; }
    on(k, 'drop').rod(V(P.x, 3.0, P.z), V(P.x, 3.08, P.z), .172, 'edge', 28);
    k.flexible(LINE, .038);
  },
  lay(bone, at, hang) {
    const { all, lean } = swayed(hang), lift = hang.lift ?? 0, drop = all.clone().multiply(shift(0, lift, 0)), swing = Math.atan2(at.z - ANCHOR.z, at.x - ANCHOR.x) - Math.atan2(SUPPORT.z, SUPPORT.x);
    put(bone('sway'), all.clone().multiply(shift(TOP.x, TOP.y, TOP.z))); put(bone('drop'), drop);
    put(bone('arm'), drop.clone().multiply(shift(ANCHOR.x, ANCHOR.y, ANCHOR.z)).multiply(new Matrix4().makeRotationY(-swing)));
    const { points } = mountCable();
    wire(bone, LINE, points.map(([x, y, z], i) => { const p = V(x + P.x - .65, y + (ANCHOR.y - 2.15), z); return i < 2 ? p : p.applyMatrix4(drop); }));
    return { foot: at.clone().applyMatrix4(drop), lean };
  },
};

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
    BONY.slice(1).forEach((name, i) => k.parts.push(cord([BONY[i]!, name], [behindOf(i), behindOf(i + 1)])));
    k.flexible(NERVE, .034); k.flexible(TAIL, .034);
    foot(k, .16);
  },
  lay(bone, at, hang, yaw) {
    // The neck itself does everything, and the pole stays where it is.
    const long = TOP.y - FOOT.y, sway = hang.sway ?? 0, end = at.clone().add(V((hang.side ?? 0) + Math.sin(sway) * long, (hang.lift ?? 0) + (1 - Math.cos(sway)) * long, hang.reach ?? 0)), curve = neck(end);
    curve.arcLengthDivisions = 300;
    BONY.forEach((name, i) => { const u = .015 + .97 * i / (BONY.length - 1); put(bone(name), facing(curve.getPointAt(u), curve.getTangentAt(u).negate(), V(1, 0, 0))); });
    ankleAt(bone('foot'), new Matrix4(), end, yaw);
    const spur = (i: number, y = 0) => { const b = bone(BONY[i]!); return V(0, y, behindOf(i)).applyQuaternion(b.quaternion).add(b.position); }, last = BONY.length - 1;
    wire(bone, NERVE, [START.clone(), V(P.x, 3.2, -1.1), V(P.x, 2.9, -1), V(P.x, 2.64, -1.07), spur(0, .06), spur(0)]);
    wire(bone, TAIL, [spur(last), spur(last, -.08), end.clone().add(PLUG).add(V(-.04, .08, -.08)), end.clone().add(PLUG)]);
    return { foot: end, lean: sway * .5 };
  },
};
/** A piece of the cable from one vertebra to the next. */
function cord(bones: readonly [string, string], deep: readonly [number, number]): Part {
  const geometry = new LatheGeometry([new Vector2(.034, 0), new Vector2(.034, 1)], 8), p = geometry.getAttribute('position'), ends = Array.from({ length: p.count }, (_, i) => Number(p.getY(i) < .5));
  ends.forEach((end, i) => p.setXYZ(i, p.getX(i), 0, p.getZ(i) + deep[end]!));
  return { bone: bones[0], bones: ends.map(end => bones[end]!), paint: 'rubber', geometry };
}

/** A third rail, like those on the ceiling and around the shoulders: the head hangs from a carriage that climbs on a large bow. */
const BOW = (() => {
  // Its middle is right below the pole, so that the upper carriage is level, and it ends above the fork.
  const a = V(P.x, 1.62, P.z), c = FOOT.clone().add(V(0, .42, 0)), out = V(c.x - a.x, 0, c.z - a.z), fall = a.y - c.y, r = (fall ** 2 + out.lengthSq()) / (2 * fall), middle = V(a.x, a.y - r, a.z);
  const end = Math.acos((c.y - middle.y) / r), to = end + .24, planeFor = (out: Vector3) => { const y = V(out.x, 0, out.z).normalize(); return new Matrix4().makeBasis(UP, y, UP.clone().cross(y)).setPosition(middle); };
  return { r, middle, end, from: -.2, to, out, planeFor };
})();
const DROP = names('dropLine', 24), HOOK = names('hookLine', 20), HELD = BOW.end - .95;
export const bow: Hold = {
  bones: ['sway', 'drop', 'bow', 'truck', 'foot', ...DROP, ...HOOK],
  build(k) {
    const { r, from, to } = BOW;
    const ring = (inner: number, outer: number, d: number, paint: 'black' | 'steel' | 'edge', deep: number) => { const s = new Shape(); s.absarc(0, 0, outer, from, to, false); s.absarc(0, 0, inner, to, from, true); on(k, 'bow').add(paint, new ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 48 }).translate(0, 0, deep - d / 2)); };
    gimbal(k, .115, 2.7);
    on(k, 'drop').rod(V(P.x, 1.66, P.z), V(P.x, 3.06, P.z), .15, 'black', 28); k.rod(V(P.x, 3.0, P.z), V(P.x, 3.08, P.z), .172, 'edge', 28);
    for (const h of [2.72, 2.1]) { k.rod(V(P.x, h - .03, P.z), V(P.x, h + .03, P.z), .158, 'edge', 28); k.clip(V(P.x, h, -1), UP, .038); }
    k.rod(V(P.x, 1.6, P.z), V(P.x, 1.86, P.z), .19, 'edge', 32);
    // The bow: a web between two flanges, a bright track on each side, and teeth inside.
    ring(r - .06, r + .06, .12, 'black', 0); ring(r + .06, r + .1, .2, 'black', 0); ring(r - .1, r - .06, .2, 'black', 0);
    for (const side of [-1, 1]) { ring(r + .1, r + .112, .035, 'steel', side * .065); ring(r - .025, r + .025, .008, 'edge', side * .063); }
    const teeth = Math.round((to - from) * r / .06), at = (t: number) => new Matrix4().makeRotationZ(t);
    for (let i = 1; i < teeth; i++) on(k, 'bow', at(from + (to - from) * i / teeth)).box(.02, .024, .11, 'dark', r - .107, 0, 0);
    for (const t of [from, to]) on(k, 'bow', at(t)).rounded(.3, .05, .25, .02, 'edge', r, 0, 0);
    // A carriage: two plates with wheels that hold the bow between them.
    for (const bone of ['bow', 'truck']) {
      on(k, bone, shift(r, 0, 0));
      for (const side of [-1, 1]) {
        k.rounded(.38, .42, .035, .05, 'black', 0, 0, side * .15);
        for (const u of [-.14, .14]) for (const v of [-.145, .145]) { k.rod(V(v, u, side * .09), V(v, u, side * .135), .036, 'steel', 16); k.bolt(V(v, u, side * .1675), V(0, 0, side), .026); }
      }
    }
    // The foot hangs on a pin through the lower carriage, so that it stays upright.
    on(k, 'truck', shift(r, 0, 0)).rod(V(0, 0, -.2), V(0, 0, .2), .085, 'edge', 24);
    foot(k, .2); k.rod(V(0, .15, 0), V(0, .42, 0), .09, 'edge', 28);
    for (let t = .5; t < HELD; t += .42) on(k, 'bow').clip(V((r + .02) * Math.cos(t), (r + .02) * Math.sin(t), .15 * SIDE), V(-Math.sin(t), Math.cos(t), 0), .034);
    k.flexible(DROP, .034); k.flexible(HOOK, .034);
  },
  lay(bone, at, hang, yaw) {
    // Up it climbs on the bow, and down the pole comes out of the carriage. On its way the bow turns around the pole, so that the head stays in the middle.
    const { r, middle, planeFor } = BOW, { all, lean } = swayed(hang), lift = hang.lift ?? 0, down = Math.min(0, lift), turn = Math.acos(Math.max(-1, Math.min(1, (at.y + .42 + Math.max(0, lift) - middle.y) / r))), far = r * Math.sin(turn), x = at.x - P.x, out = V(x, 0, -Math.sqrt(Math.max(.01, far * far - x * x)));
    const drop = all.clone().multiply(shift(0, down, 0)), plane = drop.clone().multiply(planeFor(out)), end = V(P.x + out.x, at.y + Math.max(0, lift), P.z + out.z), wireAt = (t: number) => V((r + .02) * Math.cos(t), (r + .02) * Math.sin(t), .15 * SIDE).applyMatrix4(plane);
    put(bone('sway'), all.clone().multiply(shift(TOP.x, TOP.y, TOP.z))); put(bone('drop'), drop); put(bone('bow'), plane); put(bone('truck'), plane.clone().multiply(new Matrix4().makeRotationZ(turn))); ankleAt(bone('foot'), drop, end, yaw);
    const into = (p: Vector3) => p.applyMatrix4(drop);
    wire(bone, DROP, [START.clone(), V(P.x, 3.2, -1.1), ...[V(P.x, 2.72, -1), V(P.x, 2.1, -1), V(P.x - .02, 1.75, -1.08)].map(into), ...[.34, .5, .7, HELD].map(wireAt)]);
    const plug = into(end.clone().add(PLUG)), held = wireAt(HELD), slack = held.clone().lerp(plug, .5).add(V(-.16, -.05 - .25 * Math.max(0, lift), -.2));
    wire(bone, HOOK, [held, wireAt(HELD + .12), slack, plug.clone().add(V(-.1, .1, -.1)), plug]);
    return { foot: into(end.clone()), lean };
  },
};
/** On which side of the bow its cable lies: the one that is further from the table. */
const SIDE = UP.clone().cross(BOW.out.clone().normalize()).z < 0 ? 1 : -1;
export const HOLDS = { usual: { label: '今の形', hold: usual }, telescope: { label: 'A 伸縮', hold: telescope }, spine: { label: 'B 背骨', hold: spine }, bow: { label: 'C 弓形レール', hold: bow } } as const;
