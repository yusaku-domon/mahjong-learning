import { CatmullRomCurve3, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, Shape, Vector2, Vector3 } from 'three';
import { ANCHOR, fork, piston, POLE, SUPPORT, tube, type Hold, type Kit } from '../src/robot/shape';

/** Other ways to hang the head from the ceiling, to be compared on the sample page. The carriage on the ceiling and the fork behind the screen stay as they are. */
const V = (x: number, y: number, z: number) => new Vector3(x, y, z), UP = V(0, 1, 0), P = POLE, FOOT = SUPPORT.clone().add(ANCHOR);
type Point = [number, number, number];
const point = (v: Vector3): Point => [v.x, v.y, v.z];
/** All is given as seen from the head at rest. What is below the anchor belongs to the support, which turns a little. */
const on = (k: Kit, bone: 'mount' | 'support', at = new Matrix4()) => { k.bone = bone; k.frame.copy(at); if (bone === 'support') k.frame.premultiply(new Matrix4().makeTranslation(ANCHOR.clone().negate())); return k; };
const toward = (at: Vector3, way: Vector3) => new Matrix4().compose(at, new Quaternion().setFromUnitVectors(UP, way.clone().normalize()), V(1, 1, 1));
/** With y along `way` and x as near to `x` as it can be. */
const facing = (at: Vector3, way: Vector3, x: Vector3) => { const y = way.clone().normalize(), a = x.clone().addScaledVector(y, -x.dot(y)).normalize(); return new Matrix4().makeBasis(a, y, a.clone().cross(y)).setPosition(at); };
const pole = (k: Kit, low: number, r = .15) => { on(k, 'mount').rod(V(P.x, low, P.z), V(P.x, 3.32, P.z), r, 'black', 28); k.plug(V(P.x, 3.35, -1.115), V(0, -1, 0), .038); };
/** What turns in the fork behind the screen, `high` above its bolt. */
const foot = (k: Kit, high: number) => { on(k, 'support').rod(FOOT.clone().add(V(-.1, 0, 0)), FOOT.clone().add(V(.1, 0, 0)), .142, 'edge', 28); k.rounded(.2, high, .17, .02, 'black', FOOT.x, FOOT.y + high / 2, FOOT.z); };
const PLUG = FOOT.clone().add(V(-.13, .08, -.2));

/** Made like the arms of the robot: tubes, from which bright rods come, and joints with cheeks. */
export const telescope: Hold = k => {
  const high = V(P.x, 1.42, P.z), hip = ANCHOR.clone().add(V(0, .1, 0)), way = hip.clone().sub(high), flat = V(way.x, 0, way.z).normalize(), side = flat.clone().cross(UP);
  pole(k, 2.45, .165);
  for (const y of [3.0, 2.72]) { k.rod(V(P.x, y - .025, P.z), V(P.x, y + .025, P.z), .175, 'edge', 28); k.clip(V(P.x, y, -1.015), UP, .038); }
  k.rod(V(P.x, 2.4, P.z), V(P.x, 2.54, P.z), .19, 'edge', 32); k.rod(V(P.x, 2.385, P.z), V(P.x, 2.4, P.z), .14, 'rubber', 28);
  k.rod(V(P.x, 1.7, P.z), V(P.x, 2.4, P.z), .108, 'steel', 28); k.rod(V(P.x, 1.66, P.z), V(P.x, 1.78, P.z), .145, 'black', 28);
  // The upper joint: the cheeks hang from the pole, and the link goes off to the side.
  const big = { gap: .12, thick: .05, r: .16, from: .2, to: .27, root: .155 }, above = facing(high, V(0, -1, 0), side), first = facing(high, way.clone().negate(), side);
  fork(b => on(k, 'mount', b === 'yoke' ? above : first), 'yoke', 'neck', big);
  const start = toward(high, way), end = toward(hip, way);
  tube(on(k, 'mount', start), .17, 1.12, .125);
  piston(on(k, 'mount', end), -.9, -.13, .125, .09);
  // The hip, which turns around the upright axis.
  const barrel = [[0, .2], [.13, .2], [.165, .185], [.18, .15], [.18, -.16], [.165, -.175], [0, -.175]] as const;
  on(k, 'mount', new Matrix4().makeTranslation(hip)).add('black', new LatheGeometry(barrel.map(([r, y]) => new Vector2(r, y)).reverse(), 32));
  for (const y of [-.11, .11]) k.rod(V(0, y - .02, 0), V(0, y + .02, 0), .187, 'edge', 32);
  k.bolt(V(0, .2, 0), UP, .06);
  on(k, 'support').rod(hip.clone().add(V(0, -.2, 0)), hip.clone().add(V(0, -.172, 0)), .15, 'steel', 32);
  // The lower link, between two joints whose bolts point back.
  const knee = V(hip.x, hip.y - .47, hip.z - .03), ankle = FOOT.clone().add(V(0, .4, 0)), down = ankle.clone().sub(knee), back = V(0, 0, 1), small = { gap: .088, thick: .042, r: .115, from: .17, to: .25, root: .12 };
  fork(b => on(k, 'support', b === 'yoke' ? facing(knee, V(0, -1, 0), back) : facing(knee, down.clone().negate(), back)), 'yoke', 'neck', small);
  tube(on(k, 'support', toward(knee, down)), .15, .62, .1);
  piston(on(k, 'support', toward(ankle, down)), -.6, -.17, .1, .05);
  fork(b => on(k, 'support', b === 'yoke' ? facing(ankle, down, back) : facing(ankle, UP, back)), 'yoke', 'neck', small);
  foot(k, .2);
  // The cable goes around each joint in a loose loop.
  const off = (from: Vector3, to: Vector3, s: number, by: Vector3) => point(from.clone().lerp(to, s).add(by)), b1 = V(0, .02, -.17).add(flat.clone().multiplyScalar(-.02));
  on(k, 'mount').cable([[P.x, 3.35, -1.115], [P.x, 3.2, -1.1], [P.x, 3.0, -1.015], [P.x, 2.72, -1.015], [P.x + .02, 2.3, -1.03], [P.x + .14, 1.75, -1.09], [P.x + .1, 1.3, -1.17], off(high, hip, .3, b1), off(high, hip, .5, b1), off(high, hip, .75, V(0, .1, -.22)), [hip.x - .02, hip.y + .1, hip.z - .24], [hip.x, hip.y - .02, hip.z - .17]], .034, 64);
  k.clip(high.clone().lerp(hip, .3).add(b1), way.clone().normalize(), .034); k.clip(high.clone().lerp(hip, .5).add(b1), way.clone().normalize(), .034);
  on(k, 'support').cable([[hip.x, hip.y - .19, hip.z - .12], [hip.x - .03, hip.y - .3, hip.z - .24], off(knee, ankle, .05, V(-.1, 0, -.26)), off(knee, ankle, .35, V(0, 0, -.15)), off(knee, ankle, .6, V(0, 0, -.15)), off(knee, ankle, .9, V(-.1, 0, -.26)), point(PLUG.clone().add(V(-.06, .18, -.05))), point(PLUG)], .03, 48);
  k.clip(knee.clone().lerp(ankle, .42).add(V(0, 0, -.145)), down.clone().normalize(), .03);
  k.ball(.045, 'black', PLUG, 14);
};

/** A neck like that of an animal: a row of vertebrae on a bright core, with the cable along its back. */
export const spine: Hold = k => {
  const way = new CatmullRomCurve3([V(P.x, 2.42, P.z), V(P.x, 2.15, P.z), V(.68, 1.72, -.98), V(.1, 1.34, -1.34), V(-.5, 1.08, -1.6), V(-.72, .7, -1.7), V(-.56, .2, -1.75), V(-.2, -.2, -1.8), V(0, -.5, FOOT.z), V(0, -.68, FOOT.z)], false, 'centripetal');
  way.arcLengthDivisions = 600;
  const length = way.getLength(), n = Math.round(length / .172), frameAt = (u: number) => facing(way.getPointAt(u), way.getTangentAt(u).negate(), V(1, 0, 0)), bone = (u: number) => way.getPointAt(u).y > ANCHOR.y ? 'mount' as const : 'support' as const;
  pole(k, 2.5);
  k.clip(V(P.x, 2.9, -1), UP, .036); k.rod(V(P.x, 2.87, P.z), V(P.x, 2.93, P.z), .158, 'edge', 28);
  k.turned('edge', [[.15, 2.62], [.2, 2.58], [.215, 2.5], [.2, 2.42], [.12, 2.4]].map(([r, y]) => [r!, y!] as const).reverse(), 32);
  // `turned` goes around the middle, so it is moved to the pole.
  k.parts.at(-1)!.geometry.translate(P.x, 0, P.z);
  for (let i = 0; i <= n; i++) {
    const u = .015 + .97 * i / n, r = .215 - .06 * u, at = on(k, bone(u), frameAt(u));
    // A vertebra: a waisted body with a rim on both sides, a spur at its back, and a wing to each side.
    at.turned('black', [[.07, -.058], [r * .88, -.058], [r, -.045], [r, -.03], [r * .84, -.01], [r * .84, .01], [r, .03], [r, .045], [r * .88, .058], [.07, .058]], 24);
    at.rod(V(0, -.008, 0), V(0, .008, 0), r * .87, 'edge', 24);
    at.rounded(.07, .07, .15, .02, 'edge', 0, 0, -(r + .05));
    for (const side of [-1, 1]) at.rod(V(side * r * .8, 0, 0), V(side * (r + .028), 0, 0), .028, 'steel', 12);
    if (i < n) on(k, bone(u), frameAt(.015 + .97 * (i + .5) / n)).ball(r * .58, 'steel', V(0, 0, 0), 14);
  }
  // The cable runs through the spurs, in two pieces, as the lower one turns with the head.
  const behind = (u: number) => point(V(0, 0, -(.215 - .06 * u + .13)).applyMatrix4(frameAt(u))), part = (from: number, to: number) => Array.from({ length: 14 }, (_, i) => behind(from + (to - from) * i / 13));
  let middle = 0; while (bone(middle) === 'mount') middle += .005;
  on(k, 'mount').cable([[P.x, 3.35, -1.115], [P.x, 3.2, -1.1], [P.x, 2.9, -1], [P.x, 2.6, -1.06], ...part(.02, middle)], .034, 90);
  on(k, 'support').cable([...part(middle, .96), point(PLUG.clone().add(V(-.05, .1, -.1))), point(PLUG)], .034, 60);
  k.ball(.045, 'black', PLUG, 14);
  foot(k, .16);
};

/** A third rail, like those on the ceiling and around the shoulders: the head hangs from a carriage on a large bow. */
export const bow: Hold = k => {
  // Its middle is right below the pole, so that the upper carriage is level, and it ends above the fork.
  const a = V(P.x, 1.62, P.z), c = FOOT.clone().add(V(0, .42, 0)), out = V(c.x - a.x, 0, c.z - a.z), fall = a.y - c.y, r = (fall ** 2 + out.lengthSq()) / (2 * fall), middle = V(a.x, a.y - r, a.z);
  const x = UP, y = out.clone().normalize(), z = x.clone().cross(y), plane = new Matrix4().makeBasis(x, y, z).setPosition(middle), turn = (p: Vector3) => { const d = p.clone().sub(middle); return Math.atan2(d.dot(y), d.dot(x)); }, behind = z.z < 0 ? 1 : -1;
  const end = turn(c), from = -.2, to = end + .24, place = (at: number, far = r, deep = 0) => V(far * Math.cos(at), far * Math.sin(at), deep);
  const ring = (inner: number, outer: number, d: number, paint: 'black' | 'steel' | 'matte' | 'edge', deep: number) => { const s = new Shape(); s.absarc(0, 0, outer, from, to, false); s.absarc(0, 0, inner, to, from, true); on(k, 'mount', plane).add(paint, new ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 64 }).translate(0, 0, deep - d / 2)); };
  pole(k, 1.66);
  for (const h of [2.72, 2.1]) { k.rod(V(P.x, h - .03, P.z), V(P.x, h + .03, P.z), .158, 'edge', 28); k.clip(V(P.x, h, -1), UP, .038); }
  // The bow: a web between two flanges, a bright track on each side, and teeth inside.
  ring(r - .06, r + .06, .12, 'black', 0);
  ring(r + .06, r + .1, .2, 'black', 0); ring(r - .1, r - .06, .2, 'black', 0);
  for (const side of [-1, 1]) { ring(r + .1, r + .112, .035, 'steel', side * .065); ring(r - .025, r + .025, .008, 'edge', side * .063); }
  const teeth = Math.round((to - from) * r / .045);
  for (let i = 1; i < teeth; i++) { const t = from + (to - from) * i / teeth; on(k, 'mount', plane.clone().multiply(new Matrix4().makeRotationZ(t))).box(.02, .018, .11, 'dark', r - .107, 0, 0); }
  for (const t of [from, to]) on(k, 'mount', plane.clone().multiply(new Matrix4().makeRotationZ(t))).rounded(.3, .05, .25, .02, 'edge', r, 0, 0);
  // A carriage: two plates with wheels that hold the bow between them.
  const truck = (bone: 'mount' | 'support', t: number) => {
    on(k, bone, plane.clone().multiply(new Matrix4().makeRotationZ(t)).multiply(new Matrix4().makeTranslation(r, 0, 0)));
    for (const side of [-1, 1]) {
      k.rounded(.38, .42, .035, .05, 'black', 0, 0, side * .15);
      for (const u of [-.14, .14]) for (const v of [-.145, .145]) { k.rod(V(v, u, side * .09), V(v, u, side * .135), .036, 'steel', 16); k.bolt(V(v, u, side * .1675), V(0, 0, side), .026); }
    }
  };
  truck('mount', 0); truck('support', end);
  // The pole ends in a cap on the upper carriage, and the foot of the head begins on the lower one.
  on(k, 'mount').rod(V(P.x, 1.6, P.z), V(P.x, 1.86, P.z), .19, 'edge', 32);
  on(k, 'support').rod(c.clone().add(V(0, -.3, 0)), c.clone().add(V(0, -.12, 0)), .1, 'edge', 28);
  foot(k, .2);
  const wire = (t: number) => point(place(t, r + .02, .15 * behind).applyMatrix4(plane));
  on(k, 'mount').cable([[P.x, 3.35, -1.115], [P.x, 3.2, -1.1], [P.x, 2.72, -1], [P.x, 2.1, -1], [P.x - .02, 1.75, -1.08], ...[.22, .3, .6, .9, 1.2, 1.5, 1.8, 2.1].filter(t => t < end - .55).map(t => wire(t + .12)), wire(end - .42)], .034, 80);
  for (let t = .5; t < end - .45; t += .42) k.clip(V(...wire(t)), place(t + Math.PI / 2, 1).transformDirection(plane), .034);
  on(k, 'support').cable([wire(end - .42), point(V(...wire(end - .2)).add(V(-.12, -.02, -.12))), point(PLUG.clone().add(V(-.14, .2, -.08))), point(PLUG)], .034, 32);
  k.ball(.045, 'black', PLUG, 14);
};
export const HOLDS = { usual: { label: '今の形', hold: undefined }, telescope: { label: 'A 伸縮', hold: telescope }, spine: { label: 'B 背骨', hold: spine }, bow: { label: 'C 弓形レール', hold: bow } } as const;
