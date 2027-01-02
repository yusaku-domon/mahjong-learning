import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The look of a robot with a television for a head, hung from the ceiling. Designed by the user with Codex; only
 * how it is put together differs. Every part belongs to one bone, and lies in the space of that bone.
 * The middle of the screen is at x = 0, and the robot looks along +z.
 */
export const PAD = .05, LINK = 2.9, FINGER = { upper: .34, lower: .29 } as const;
export const SHOULDER = new Vector3(1.10, -.18, -.72), OUTSIDE = new Vector3(2.9, -.64, -.8);
/** The hinge at the top of the lower support, where the support ends, and that end as the body sees it. */
const ASIDE = .176, LOW = -1.35;
export const ANCHOR = new Vector3(-.88 + ASIDE, 2.15 + LOW, -1.65), SUPPORT = new Vector3(.704, -1.704, -.16), BACK = new Vector3(0, .02, -1.85);
/** The neck between the plate and the ball: how thick it is, by the distance from the plate. The collar on it is the thickest part near the ball. */
const NECK = [[.225, 0], [.215, .03], [.165, .065], [.125, .12], [.102, .2], [.092, .3], [.092, .5]] as const;
export const COLLAR = .118;
/** The cables under the unit behind the screen: where each leaves it, where it goes back in, and how low it hangs. */
const LEADS = [{ from: -.06, to: .33, low: -.94 }, { from: -.29, to: .53, low: -1.03 }, { from: -.52, to: .73, low: -1.12 }] as const;
/** The roots of the fingers on the hand, and to which side of a tile each goes. */
export const FINGERS = [{ x: -.105, side: 1 }, { x: .105, side: 1 }, { x: 0, side: -1 }] as const;
export const fingerRoot = ({ x, side }: typeof FINGERS[number]): Vector3 => new Vector3(x, -.055, side * .1);

/** What a hand is made of. */
export const HAND = ['hand', ...FINGERS.flatMap((_, i) => [`upper${i}`, `lower${i}`, `joint${i}`, `pad${i}`])] as const;
const ARM = ['upper', 'fore', 'elbow', 'wrist', 'wire1', 'wire2', ...HAND] as const;
export type Side = 'right' | 'left';
export const SIDES: readonly Side[] = ['right', 'left'];
export const BONES: readonly string[] = ['mount', 'support', 'body', ...SIDES.flatMap(s => ARM.map(a => `${s}.${a}`))];

/** What a part is made of: color, metalness and roughness. */
export const PAINTS = { black: [0x171a20, .65, .3], edge: [0x30353d, .65, .3], dark: [0x0b0e12, .35, .42], steel: [0x656c75, .8, .28], rubber: [0x171b20, .05, .8] } as const;
type Paint = keyof typeof PAINTS;
export type Part = Readonly<{ bone: string; paint: Paint; geometry: BufferGeometry }>;
type Point = readonly [number, number, number];

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), UP = V(0, 1, 0);
const along = (a: Vector3, b: Vector3) => new Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1));

/** Collects parts. What is added lies in `frame` within the bone. */
class Kit {
  readonly parts: Part[] = [];
  bone = 'body';
  frame = new Matrix4();
  add(paint: Paint, geometry: BufferGeometry, at = new Matrix4()) { this.parts.push({ bone: this.bone, paint, geometry: geometry.applyMatrix4(at).applyMatrix4(this.frame) }); }
  box(w: number, h: number, d: number, paint: Paint, x: number, y: number, z: number) { this.add(paint, new BoxGeometry(w, h, d), new Matrix4().makeTranslation(x, y, z)); }
  rounded(w: number, h: number, d: number, r: number, paint: Paint, x: number, y: number, z: number, at = new Matrix4()) {
    const s = new Shape(), a = -w / 2, b = -h / 2;
    s.moveTo(a + r, b); s.lineTo(a + w - r, b); s.quadraticCurveTo(a + w, b, a + w, b + r);
    s.lineTo(a + w, b + h - r); s.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
    s.lineTo(a + r, b + h); s.quadraticCurveTo(a, b + h, a, b + h - r);
    s.lineTo(a, b + r); s.quadraticCurveTo(a, b, a + r, b);
    const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: Math.min(.025, r / 3), bevelThickness: Math.min(.025, d / 4), curveSegments: 5 });
    this.add(paint, g.translate(x, y, z - d / 2), at);
  }
  rod(a: Vector3, b: Vector3, r: number, paint: Paint, round = 16) { this.add(paint, new CylinderGeometry(r, r, a.distanceTo(b), round), along(a, b)); }
  ball(r: number, paint: Paint, at = V(0, 0, 0), round = 24) { this.add(paint, new SphereGeometry(r, round, Math.round(round * .7)).translate(at.x, at.y, at.z)); }
  cable(points: readonly Point[], r = .035) { this.add('rubber', new TubeGeometry(new CatmullRomCurve3(points.map(p => V(...p))), 28, r, 6, false)); }
  screw(x: number, y: number, z: number) { this.rod(V(x, y, z), V(x, y, z - .025), .048, 'steel', 12); this.box(.054, .009, .009, 'dark', x, y, z - .028); }
}

function head(k: Kit) {
  k.rounded(4.8, 2.7, .19, .09, 'black', 0, 0, 0);
  k.rounded(4.69, 2.59, .035, .07, 'edge', 0, 0, .104);
  k.rounded(4.61, 2.51, .025, .065, 'dark', 0, 0, .131);
  k.rounded(4.58, 2.48, .22, .1, 'black', 0, 0, -.19);
  for (let y = -1.02; y <= 1.03; y += .255) k.rounded(3.95, .045, .035, .02, 'edge', 0, y, -.315);
  k.rounded(1.85, 1.14, .5, .09, 'edge', 0, -.04, -.59);
  k.rounded(1.65, .98, .09, .06, 'black', 0, -.04, -.88);
  for (let i = 0; i < 6; i++) k.box(.07, .19, .38, 'edge', -.72 + i * .16, -.66, -.6);
  for (let i = 0; i < 7; i++) k.box(.5, .025, .018, 'dark', .4, -.36 + i * .1, -.94);
  for (const x of [-.73, .73]) for (const y of [-.44, .36]) k.rod(V(x, y, -.94), V(x, y, -.965), .045, 'steel');
  // Three cables, each from a plug on the back of the unit to a socket under it, one loop inside the other.
  k.rounded(.66, .13, .34, .03, 'black', .53, -.655, -.66);
  for (const { from, to, low } of LEADS) {
    k.box(.13, .13, .07, 'edge', from, -.47, -.955);
    k.rod(V(from, -.52, -.955), V(from, -.58, -.955), .042, 'steel');
    k.rod(V(to, -.71, -.69), V(to, -.79, -.69), .05, 'steel');
    k.cable([[from, -.56, -.955], [from, low + .12, -.955], [from + .12, low, -.88], [to - .12, low, -.77], [to, low + .1, -.69], [to, -.77, -.69]], .027);
  }
  for (const side of [-1, 1]) {
    k.rounded(1.18, 1.94, .035, .07, 'black', side * 1.64, 0, -.342);
    for (let i = 0; i < 7; i++) k.rounded(.89, .028, .018, .012, 'edge', side * 1.64, -.72 + i * .24, -.374);
    for (const y of [-.89, .89]) for (const x of [1.18, 2.1]) k.screw(side * x, y, -.37);
    // The socket of the shoulder opens away from the unit behind the screen.
    k.rod(V(side * .85, -.18, -.72), V(side * .98, -.18, -.72), .18, 'black');
    const at = (turn: Quaternion) => new Matrix4().compose(V(side * 1.10, -.18, -.72), turn, V(1, 1, 1));
    k.add('black', new SphereGeometry(.2475, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), at(new Quaternion().setFromUnitVectors(UP, V(-side, 0, 0))));
    k.add('edge', new TorusGeometry(.2385, .0135, 8, 32), at(new Quaternion().setFromAxisAngle(UP, Math.PI / 2)));
  }
  k.rounded(1.12, .68, .12, .06, 'black', -.19, .02, -.98);
  for (const x of [-.68, .3]) for (const y of [-.25, .29]) k.screw(x, y, -1.06);
  for (let i = 0; i < 8; i++) { k.box(.39, .025, .025, 'dark', .59, -.38 + i * .1, -.97); k.box(.035, .16, .42, 'edge', -.68 + i * .19, .55, -.61); }
  // The plate with four bolts, and the neck with the ball that the support holds. The head turns around that ball.
  k.rounded(1.02, .8, .075, .045, 'black', 0, .02, -1.14);
  for (const x of [-.38, .38]) for (const y of [-.24, .28]) {
    k.rod(V(x, y, -1.035), V(x, y, -1.235), .038, 'black');
    k.rod(V(x, y, -1.225), V(x, y, -1.255), .047, 'steel');
    k.box(.046, .009, .006, 'dark', x, y, -1.259);
  }
  const out = (from: number, to: number) => [V(0, BACK.y, from), V(0, BACK.y, to)] as const;
  k.rod(...out(-1.17, -1.225), .27, 'edge', 32);
  k.add('black', new LatheGeometry(NECK.map(([r, y]) => new Vector2(r, y)), 28), new Matrix4().compose(V(0, BACK.y, -1.22), new Quaternion().setFromUnitVectors(UP, V(0, 0, -1)), V(1, 1, 1)));
  k.rod(...out(-1.5, -1.55), COLLAR, 'edge', 28);
  k.ball(.205, 'steel', BACK, 32);
  // The first link of each arm does not move against the head.
  for (const side of [1, -1]) {
    const over = (v: Vector3) => V(v.x * side, v.y, v.z), a = over(SHOULDER), b = over(OUTSIDE), lower = V(0, -.08, -.04);
    k.add('black', link(a.distanceTo(b)), along(a, b));
    k.ball(.20625, 'steel', a);
    k.ball(.125, 'black', b);
    k.rod(a.clone().add(lower), b.clone().add(lower), .012, 'rubber', 6);
  }
}
/** What hangs from the ceiling and stays: a short rail, the pole, and the bar that holds the support. */
function mount(k: Kit) {
  k.bone = 'mount';
  const pole = .65 + ASIDE;
  k.box(2.2, .10, .28, 'edge', pole, 3.48, -.8);
  for (const dx of [-.55, .55]) k.box(.09, .15, .34, 'black', pole + dx, 3.45, -.8);
  k.rod(V(pole, 2.35 + LOW, -.8), V(pole, 3.36, -.8), .15, 'black');
  k.rod(V(pole, 3.32, -.8), V(pole, 3.43, -.8), .43, 'edge', 28);
  k.frame.makeTranslation(ASIDE, LOW, 0);
  k.rod(V(.65, 2.23, -.8), V(.65, 2.42, -.8), .21, 'edge');
  k.rounded(.34, .38, .34, .07, 'black', -.88, 2.23, -1.65);
  k.rod(V(-.88, 1.98, -1.65), V(-.88, 2.31, -1.65), .205, 'black');
  k.cable([[.75, 2.45, -.8], [.8, 2.39, -.85], [.55, 2.04, -.98], [-.75, 2.06, -1.64], [-.99, 2.15, -1.85]], .045);
  for (const [x, y, z] of [[.65, 2.27, -.8], [-.88, 2.22, -1.65]] as const) {
    k.rod(V(x, y, z - .13), V(x, y, z + .13), .105, 'edge');
    k.rod(V(x, y, z + .13), V(x, y, z + .15), .053, 'steel');
  }
  for (const x of [-.58, 0, .47]) k.box(.07, .07, .29, 'edge', x, 2.09, -1.305 + (x + .115) * .85 / 1.53);
  const length = Math.hypot(1.53, .85);
  k.frame.makeTranslation(-.115 + ASIDE, 2.23 + LOW, -1.225).multiply(new Matrix4().makeRotationY(-Math.atan2(.85, 1.53)));
  k.rounded(length, .32, .34, .065, 'black', 0, 0, 0);
  k.rounded(length - .22, .045, .28, .02, 'edge', 0, .178, 0);
  k.rounded(length * .55, .055, .012, .018, 'dark', 0, -.035, -.181);
  for (const x of [-.43, .43]) k.box(.07, .10, .385, 'black', x, -.10, 0);
  k.frame.identity();
}
/** The slanted arm between the bar and the head. It turns a little around its upper end. */
function support(k: Kit) {
  k.bone = 'support';
  const length = SUPPORT.length(), end = length / 2;
  for (const side of [-1, 1]) { k.rod(V(0, 0, side * .17), V(0, 0, side * .184), .062, 'steel'); k.rod(V(0, 0, side * .185), V(0, 0, side * .19), .024, 'dark'); }
  k.rod(V(0, 0, -.17), V(0, 0, .17), .145, 'black');
  // The cup around the ball of the head. It opens away from the arm and toward the neck, so that the neck has room to turn.
  const cup = new Quaternion().setFromUnitVectors(UP, SUPPORT.clone().normalize().negate().add(V(0, 0, -1)).normalize());
  k.add('black', new SphereGeometry(.235, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), new Matrix4().compose(SUPPORT, cup, V(1, 1, 1)));
  k.add('edge', new TorusGeometry(.222, .018, 10, 40), new Matrix4().compose(SUPPORT, cup.clone().multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)), V(1, 1, 1)));
  // From here on, +y is down the arm.
  k.frame.copy(along(V(0, 0, 0), SUPPORT));
  const start = V(-.11, 0, -.2);
  k.ball(.06, 'black', start.applyMatrix4(k.frame.clone().invert()), 16);
  // The cable lies on the back of the arm and goes into it above the ball.
  k.cable([[start.x, start.y, start.z], [0, -end * .68, -.19], [0, -end * .5, -.155], [0, 0, -.15], [0, end * .24, -.155], [0, end * .36, -.19], [0, end * .45, -.18], [0, end * .48, -.1]], .032);
  k.rod(V(0, end * .48, -.1), V(0, end * .48, -.145), .052, 'steel');
  k.rod(V(0, end - .36, 0), V(0, end - .16, 0), .135, 'black', 28);
  k.rod(V(0, end - .30, 0), V(0, end - .26, 0), .15, 'edge', 28);
  k.rounded(.20, length - .30, .16, .055, 'black', 0, -.15, 0);
  k.rounded(.30, length - .47, .19, .055, 'black', 0, -.085, 0);
  for (const side of [-1, 1]) {
    k.rounded(.255, length - .60, .017, .04, 'edge', 0, -.085, side * .109);
    k.rounded(.032, length * .48, .008, .014, 'dark', 0, -.085, side * .122);
  }
  k.rod(V(0, end * .5, .119), V(0, end * .5, .133), .033, 'steel');
  for (const y of [-end * .5, end * .16]) k.box(.14, .06, .075, 'black', 0, y, -.15);
  k.frame.identity();
}
/** A link of an arm, upright around its middle, a little thicker toward the middle. */
function link(length: number): BufferGeometry {
  const h = length / 2;
  const profile = [[0, -h + .07], [.037, -h + .074], [.050, -h + .12], [.065, -h + .20], [.075, -h + .29], [.075, -h + .32], [.067, -h + .34], [.073, -h + .36], [.069, h - .34], [.061, h - .23], [.048, h - .14], [.035, h - .075], [0, h - .07]] as const;
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r * 1.25, y)), 20);
}
function arm(k: Kit, side: Side) {
  const on = (bone: typeof ARM[number]) => { k.bone = `${side}.${bone}`; return k; };
  on('upper').add('black', link(LINK));
  on('fore').add('black', link(LINK));
  on('elbow').ball(.11875, 'black');
  on('wrist').ball(.10625, 'black');
  for (const wire of ['wire1', 'wire2'] as const) on(wire).rod(V(0, -LINK / 2, 0), V(0, LINK / 2, 0), .012, 'rubber', 6);
  const palm = [[0, -.10], [.13, -.10], [.155, -.07], [.155, -.025], [.135, .045], [.105, .11], [.085, .18], [.075, .24], [0, .25]] as const;
  on('hand').add('black', new LatheGeometry(palm.map(([r, y]) => new Vector2(r, y)), 24));
  FINGERS.forEach((f, i) => {
    on('hand').ball(.04, 'black', fingerRoot(f), 14);
    on(`upper${i}`).rod(V(0, -FINGER.upper / 2, 0), V(0, FINGER.upper / 2, 0), .032, 'edge', 12);
    on(`lower${i}`).rod(V(0, -FINGER.lower / 2, 0), V(0, FINGER.lower / 2, 0), .035, 'black', 12);
    on(`joint${i}`).ball(f.side < 0 ? .040 : .047, 'steel', undefined, 14);
    on(`pad${i}`).ball(PAD, 'rubber', undefined, 14);
  });
}
export function partsOf(): Part[] {
  const k = new Kit();
  head(k); mount(k); support(k); SIDES.forEach(side => arm(k, side));
  return k.parts;
}
/** All parts as one skinned shape. The first coordinate of the texture tells the paint. */
export function joined(parts: readonly Part[]): BufferGeometry {
  const paints = Object.keys(PAINTS);
  const all = parts.map(({ bone, paint, geometry }) => {
    const g = geometry.clone(), n = g.getAttribute('position').count, u = (paints.indexOf(paint) + .5) / paints.length;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.clearGroups();
    g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2 ? .5 : u), 2));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(n * 4).map((_, i) => i % 4 ? 0 : BONES.indexOf(bone)), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 ? 0 : 1), 4));
    return g;
  });
  const one = mergeGeometries(all);
  all.forEach(g => g.dispose());
  return one;
}
