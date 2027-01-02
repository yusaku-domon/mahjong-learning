import { BoxGeometry, BufferAttribute, BufferGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, Shape, SphereGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, fork, Kit, PAINTS, piston, tube, UP, V, type Paint, type Part, type Point, type Track } from './kit';
import { HOLD_BONES, holdHead, POLE } from './hold';

/**
 * The look of a robot with a television for a head, hung from the ceiling. Designed by the user with Codex; only
 * how it is put together differs. Every part belongs to one bone, and lies in the space of that bone.
 * The middle of the screen is at x = 0, and the robot looks along +z.
 */
/** How short and how long the two links between shoulder and hand get. */
export const LINK = { min: 2.1, max: 3 } as const;
export const PAD = .05, FINGER = { upper: .34, lower: .29 } as const;
/** Where the fork holds the back of the head, seen from its middle. */
export const BACK = V(0, .02, -1.85);
/** The cables under the unit behind the screen: where each leaves it, where it goes back in, and how low it hangs. */
const LEADS = [{ from: -.06, to: .33, low: -.89 }, { from: -.29, to: .53, low: -.95 }, { from: -.52, to: .73, low: -1.01 }] as const;
/** The shoulders slide on a rail around the unit behind the screen, from its side (0) to below it (1). Seen from the head, for the right arm. */
const RAIL = { r: 1.22, z: -.56, from: -.1403, to: -1.2 } as const, SOCKET = { r: 1.43, z: -.66 } as const;
export const slideAngle = (slide: number) => RAIL.from + (RAIL.to - RAIL.from) * slide;
export const shoulderAt = (slide: number) => { const a = slideAngle(slide); return new Vector3(SOCKET.r * Math.cos(a), BACK.y + SOCKET.r * Math.sin(a), SOCKET.z); };
export const SHOULDER = shoulderAt(0), OUTSIDE = new Vector3(2.9, -.64, -.8);
/** Where the first link ends. It gets longer as the shoulder goes down, so that the arm always stays beside the screen. */
export const outsideAt = (slide: number) => new Vector3(OUTSIDE.x, OUTSIDE.y - .91 * slide, OUTSIDE.z);
/** The tube of the first link, and the rod that slides in it, each from its own end. */
const TUBE = 1.24, ROD = 1.34;
/** The roots of the fingers on the hand, and to which side of a tile each goes. */
export const FINGERS = [{ x: -.105, side: 1 }, { x: .105, side: 1 }, { x: 0, side: -1 }] as const;
export const fingerRoot = ({ x, side }: typeof FINGERS[number]): Vector3 => new Vector3(x, -.055, side * .1);

/** The cables across the elbow and the wrist bend with the joint. Each is a row of rings, and each ring is a bone. */
const rings = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i}`);
export const ELBOW_CABLE: readonly string[] = rings('elbowCable', 15), WRIST_CABLE: readonly string[] = rings('wristCable', 8);
/** Where both ends of a cable leave the two parts of a joint, and in which direction, for the right arm. */
export const PLUGS = {
  elbow: [{ at: new Vector3(0, -.275, -.125), to: new Vector3(0, .7, -.7) }, { at: new Vector3(0, -.36, .11), to: new Vector3(0, .7, .7) }],
  wrist: [{ at: new Vector3(.135, -.165, 0), to: new Vector3(.9, .45, 0) }, { at: new Vector3(.175, .068, 0), to: new Vector3(.9, .45, 0) }],
} as const;

/** What a hand is made of. */
export const HAND = [...WRIST_CABLE, 'plug', 'cuff', 'yoke', 'wrist', 'hand', 'cupRod', 'cup', ...FINGERS.flatMap((_, i) => [`upper${i}`, `lower${i}`, `joint${i}`, `pad${i}`])] as const;
const ARM: readonly string[] = ['slide', 'first', 'rod', 'midYoke', 'mid', 'upper', 'upperRod', 'fore', 'foreRod', 'elbowYoke', 'elbow', ...ELBOW_CABLE, ...HAND];
export type Side = 'right' | 'left';
export const SIDES: readonly Side[] = ['right', 'left'];
export const BONES: readonly string[] = ['mount', ...HOLD_BONES, 'fork', 'body', ...SIDES.flatMap(s => ARM.map(a => `${s}.${a}`))];

function head(k: Kit) {
  k.rounded(4.8, 2.7, .19, .09, 'black', 0, 0, 0);
  k.rounded(4.69, 2.59, .035, .07, 'edge', 0, 0, .104);
  k.rounded(4.61, 2.51, .025, .065, 'dark', 0, 0, .131);
  k.rounded(4.58, 2.48, .22, .1, 'black', 0, 0, -.19);
  for (let y = -1.02; y <= 1.03; y += .255) k.rounded(3.95, .045, .035, .02, 'edge', 0, y, -.315);
  // The unit and the plates on it get smaller step by step, all around the middle of the fork.
  k.rounded(1.85, 1.26, .5, .09, 'edge', 0, BACK.y, -.59);
  k.rounded(1.65, 1.10, .09, .06, 'black', 0, BACK.y, -.88);
  for (let i = 0; i < 6; i++) k.box(.07, .19, .38, 'matte', -.72 + i * .16, -.66, -.6);
  for (const x of [-.73, .73]) for (const y of [-.44, .48]) k.rod(V(x, y, -.94), V(x, y, -.965), .045, 'steel');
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
  }
  k.rounded(1.22, .84, .12, .06, 'black', 0, BACK.y, -.98);
  for (let i = 0; i < 8; i++) { for (const x of [-.72, .72]) k.box(.12, .025, .025, 'edge', x, -.33 + i * .1, -.94); k.box(.035, .16, .42, 'matte', -.665 + i * .19, .67, -.61); }
  // The plate with four bolts, and the short fork that the support holds.
  k.rounded(1.02, .68, .075, .045, 'black', 0, BACK.y, -1.14);
  for (const x of [-.38, .38]) for (const y of [-.24, .28]) {
    k.rod(V(x, y, -1.035), V(x, y, -1.235), .038, 'black');
    k.rod(V(x, y, -1.225), V(x, y, -1.255), .047, 'steel');
    k.box(.046, .009, .006, 'dark', x, y, -1.259);
  }
  k.rod(V(0, .02, -1.19), V(0, .02, -1.29), .215, 'edge', 24);
  // The head can tilt to a side: it turns on the round plate, and the fork behind that stays upright.
  k.bone = 'fork';
  k.rod(V(0, .02, -1.285), V(0, .02, -1.31), .175, 'black', 24);
  k.rounded(.36, .23, .20, .035, 'black', 0, .02, -1.37);
  k.rod(V(0, -.10, -1.4), V(0, .14, -1.4), .12, 'black');
  for (const x of [-.18, .18]) {
    const a = V(x, .02, -1.40), b = V(x, .02, -1.85);
    k.rounded(.07, a.distanceTo(b), .19, .034, 'black', 0, 0, 0, along(a, b));
    k.rod(V(x - .017, .02, -1.46), V(x + .017, .02, -1.46), .065, 'edge');
  }
  k.rod(V(-.235, .02, -1.85), V(.235, .02, -1.85), .13, 'black', 24);
  for (const side of [-1, 1]) {
    k.rod(V(side * .23, .02, -1.85), V(side * .252, .02, -1.85), .068, 'steel');
    k.rod(V(side * .252, .02, -1.85), V(side * .257, .02, -1.85), .029, 'dark');
  }
  k.cable([[-.12, .12, -1.31], [-.33, .14, -1.5], [-.34, .02, -1.9], [-.13, .10, -2.05]], .035);
  k.bone = 'body';
  rail(k);
}
/** The rail that both shoulders slide on. */
function rail(k: Kit) {
  const end = .17, ring = (inner: number, outer: number, d: number, paint: Paint, z: number) => {
    const s = new Shape();
    s.absarc(0, 0, outer, end, -Math.PI - end, true); s.absarc(0, 0, inner, -Math.PI - end, end, false);
    k.add(paint, new ExtrudeGeometry(s, { depth: d, bevelEnabled: false, steps: 1, curveSegments: 48 }).translate(0, BACK.y, z - d / 2));
  }, on = (r: number, a: number, z: number) => V(r * Math.cos(a), BACK.y + r * Math.sin(a), z);
  ring(RAIL.r - .07, RAIL.r - .02, .17, 'matte', RAIL.z);
  for (const side of [-1, 1]) ring(RAIL.r - .025, RAIL.r, .04, 'steel', RAIL.z + side * .065);
  // The teeth between the tracks, for the wheels that drive the shoulders.
  for (let i = 0; i <= 84; i++) { const a = end - (Math.PI + 2 * end) * i / 84, at = on(RAIL.r - .017, a, RAIL.z); k.add('dark', new BoxGeometry(.014, .022, .088), new Matrix4().compose(at, new Quaternion().setFromAxisAngle(V(0, 0, 1), a), V(1, 1, 1))); }
  // Stops at both ends, and the feet that hold the rail on the unit.
  for (const a of [end, -Math.PI - end]) k.add('matte', new BoxGeometry(.13, .05, .21), new Matrix4().compose(on(RAIL.r - .03, a, RAIL.z), new Quaternion().setFromAxisAngle(V(0, 0, 1), a), V(1, 1, 1)));
  for (const side of [-1, 1]) for (const y of [.1, -.28]) {
    const x = Math.sqrt((RAIL.r - .05) ** 2 - (y - BACK.y) ** 2);
    k.rounded(x - .88, .09, .12, .02, 'black', side * (x + .88) / 2, y, RAIL.z);
  }
  for (const x of [-.3, .3]) { const y = BACK.y - Math.sqrt((RAIL.r - .05) ** 2 - x * x); k.rounded(.1, -.58 - y, .09, .02, 'black', x, (y - .58) / 2, RAIL.z + .03); }
}
/** A straight rail over one robot. */
export const straight = (length: number): Track => [-1, 1].map(side => ({ x: POLE.x + side * length / 2, z: POLE.z, angle: 0 }));
/** One rail over three robots, open at the front: it goes back on the left, turns two round corners, and comes forward on the right. */
export function around({ wide, back, front, bend }: Readonly<Record<'wide' | 'back' | 'front' | 'bend', number>>): Track {
  const steps = 14, corner = (x: number, from: number) => Array.from({ length: steps + 1 }, (_, i) => { const angle = from - i / steps * Math.PI / 2; return { x: x - bend * Math.sin(angle), z: back + bend - bend * Math.cos(angle), angle }; });
  return [{ x: -wide, z: front, angle: Math.PI / 2 }, ...corner(bend - wide, Math.PI / 2), ...corner(wide - bend, 0), { x: wide, z: front, angle: -Math.PI / 2 }];
}
/** The rail on the ceiling. It is no part of a robot: the carriages of the robots run on its lower flange, and get their power from the two strips below. */
function beam(k: Kit, track: Track) {
  k.along(track, .34, .04, 'edge', 0, 3.76);
  k.along(track, .05, .215, 'edge', 0, 3.6325);
  k.along(track, .34, .035, 'edge', 0, 3.5075);
  for (const side of [-1, 1]) k.along(track, .022, .01, 'steel', side * .05, 3.485);
  const put = (x: number, z: number, angle: number, w: number, h: number, d: number, y: number) => k.add('black', new BoxGeometry(w, h, d), new Matrix4().makeRotationY(angle).setPosition(x, y, z));
  for (const { x, z, angle } of [track[0]!, track.at(-1)!]) put(x, z, angle, .04, .34, .38, 3.64);
  // The plates that hold it on the ceiling.
  track.slice(1).forEach((b, i) => {
    const a = track[i]!, length = Math.hypot(b.x - a.x, b.z - a.z), plates = Math.round(length / 1.4);
    for (let n = 0; n < plates; n++) { const t = (n + .5) / plates; put(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, a.angle, .18, .05, .46, 3.805); }
  });
}
/** What runs on the rail, down to the ring that holds the pole. */
function carriage(k: Kit) {
  k.bone = 'mount';
  const { x: pole, z: deep } = POLE;
  k.rounded(.92, .07, .76, .03, 'black', pole, 3.395, deep);
  k.box(.2, .048, .17, 'dark', pole, 3.454, deep);
  for (const side of [-1, 1]) {
    k.rounded(.86, .3, .035, .05, 'black', pole, 3.57, deep + side * .235);
    for (const x of [-.28, .28]) {
      const at = (z: number) => V(pole + x, 3.595, deep + side * z);
      k.rod(at(.07), at(.16), .07, 'steel', 20); k.rod(at(.16), at(.22), .03, 'edge', 12);
      k.bolt(at(.2575), V(0, 0, side), .036);
    }
  }
  // The motor that drives the wheels.
  for (const [a, b, r, paint] of [[.25, .3, .1, 'edge'], [.3, .5, .08, 'black'], [.5, .525, .066, 'edge']] as const) k.rod(V(pole, 3.58, deep - a), V(pole, 3.58, deep - b), r, paint, 24);
  // The ring under the carriage, and the pole.
  k.rod(V(pole, 3.3, deep), V(pole, 3.365, deep), .24, 'edge', 32);
  for (const turned of [1, 3, 5, 7]) k.bolt(V(pole + .2 * Math.cos(turned * Math.PI / 4), 3.3, deep + .2 * Math.sin(turned * Math.PI / 4)), V(0, -1, 0), .024);
}
/** The suction cup in the palm, for what is too flat for fingers: how far below the middle of the hand its lip is, and how far it comes out, past the fingertips. */
export const CUP = { lip: .18, travel: .49 } as const;
/** How thick the tubes are, from the shoulder to the hand. */
const THICK = { first: .09, upper: .081, fore: .071 } as const;
function arm(k: Kit, side: Side) {
  const on = (bone: string) => { k.bone = `${side}.${bone}`; return k; };
  // The carriage on the rail, seen from the middle of the rail with +x outward, and the socket on it.
  on('slide').rounded(.09, .38, .27, .03, 'black', RAIL.r + .055, 0, RAIL.z - .01);
  for (const z of [-.13, .11]) {
    k.rounded(.17, .34, .035, .03, 'edge', RAIL.r - .01, 0, RAIL.z + z);
    if (z < 0) for (const y of [-.11, .11]) k.bolt(V(RAIL.r - .01, y, RAIL.z + z - .025), V(0, 0, -1), .032);
  }
  // A turned bowl, the ring that keeps the ball in it, with its screws, and a seal. All stay below the middle of the ball, as the arm leans over by 68 degrees.
  const { r, z } = SOCKET, out = new Matrix4().compose(V(r, 0, z), new Quaternion().setFromUnitVectors(UP, V(1, 0, 0)), V(1, 1, 1));
  const turned = (paint: Paint, profile: readonly (readonly [number, number])[]) => k.add(paint, new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 32), out);
  turned('black', [[0, -.25], [.178, -.25], [.18, -.248], [.18, -.216], [.184, -.212], [.205, -.2], [.229, -.155], [.243, -.105], [.244, -.092], [.235, -.088], [.235, -.07]]);
  turned('edge', [[.234, -.076], [.253, -.076], [.256, -.073], [.256, -.017], [.25, -.011], [.215, -.011], [.212, -.014]]);
  turned('rubber', [[.217, -.014], [.215, -.007], [.211, -.004], [.205, -.005]]);
  for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, y = .234 * Math.cos(a), dz = .234 * Math.sin(a); k.rod(V(r - .02, y, z + dz), V(r - .005, y, z + dz), .0125, 'steel', 12); k.rod(V(r - .006, y, z + dz), V(r - .0045, y, z + dz), .006, 'dark', 6); }
  // The first link, upright: the tube begins at the shoulder, and the rod at the other end.
  tube(on('first'), .15, TUBE, THICK.first);
  // The ball, and the collar that the tube stands on. The ball is open where the collar hides it, and at the other side, deep in the bowl.
  k.add('steel', new SphereGeometry(.20625, 32, 16, 0, Math.PI * 2, .2, 2.5));
  k.add('edge', new LatheGeometry([[.07, .188], [.075, .191], [.075, .205], [.072, .209], [.058, .214]].map(([x, y]) => new Vector2(x, y)), 28));
  piston(on('rod'), -ROD, -.07, THICK.first, .06);
  // The joint between shoulder and elbow is made like the wrist.
  fork(on, 'midYoke', 'mid', { gap: .088, thick: .042, r: .108, from: .165, to: .25, root: .112 });
  // The other two links are made the same way, a little thinner toward the hand.
  for (const name of ['upper', 'fore'] as const) {
    tube(on(name), .17, LINK.min - (name === 'upper' ? .35 : .25), THICK[name]);
    // Even in the shortest link the rod ends before the tube gets too thin for it.
    piston(on(`${name}Rod`), .25 - LINK.min, name === 'fore' ? -.03 : -.19, THICK[name], name === 'fore' ? .12 : .05);
  }
  // The elbow folds the most, so its cheeks are longer: both links fit side by side.
  fork(on, 'elbowYoke', 'elbow', { gap: .075, thick: .036, r: .095, from: .24, to: .31, root: .098 });
  // The cable over the elbow, and the one beside the wrist. That one ends on a cuff around the hand, in which the hand spins freely.
  const outer = side === 'right' ? 1 : -1, [ea, eb] = PLUGS.elbow, [wa, wb] = PLUGS.wrist, mirror = (v: Vector3) => V(v.x * outer, v.y, v.z);
  on('elbowYoke').plug(ea.at, ea.to, .021); on('elbow').plug(eb.at, eb.to, .021);
  k.flexible(ELBOW_CABLE.map(b => `${side}.${b}`), .021);
  on('plug').plug(mirror(wa.at), mirror(wa.to), .0145);
  on('cuff').turned('edge', [[.13, .05], [.144, .05], [.147, .053], [.147, .077], [.144, .08], [.115, .08]], 28);
  k.plug(mirror(wb.at), mirror(wb.to), .0145);
  k.flexible(WRIST_CABLE.map(b => `${side}.${b}`), .0145);
  // The wrist bends around a bolt (x) between two cheeks. They turn on the end of the arm (y), and the hand turns on the neck below the bolt.
  on('yoke').rod(V(0, -.20, 0), V(0, -.125, 0), .1, 'edge', 28);
  for (const side of [-1, 1]) {
    k.cheek(side, .07, .036, .082, .15);
    k.bolt(V(side * .106, 0, 0), V(side, 0, 0), .034);
  }
  on('wrist').rod(V(-.066, 0, 0), V(.066, 0, 0), .07, 'edge', 24);
  k.rod(V(0, -.085, 0), V(0, 0, 0), .05, 'steel', 20);
  const palm = [[0, -.10], [.13, -.10], [.155, -.07], [.155, -.025], [.135, .045], [.11, .085], [.098, .09], [0, .09]] as const;
  on('hand').add('black', new LatheGeometry(palm.map(([r, y]) => new Vector2(r, y)), 24));
  // The ring that the hand turns with. Its notches show how far.
  k.rod(V(0, .088, 0), V(0, .12, 0), .092, 'edge', 28);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; k.rod(V(.085 * Math.cos(a), .104, .085 * Math.sin(a)), V(.096 * Math.cos(a), .104, .096 * Math.sin(a)), .011, 'steel', 8); }
  k.rod(V(0, -.118, 0), V(0, -.098, 0), .062, 'steel', 20);
  // Two rods, one in the other, and a cup with two folds, which gives way when it meets a card.
  on('cupRod').rod(V(0, -.125, 0), V(0, .15, 0), .036, 'edge', 16);
  on('cup').rod(V(0, -.13, 0), V(0, .15, 0), .024, 'steel', 14);
  const folds = [[.02, -.115], [.042, -.118], [.046, -.128], [.034, -.136], [.056, -.147], [.040, -.157], [.058, -.166], [.078, -CUP.lip], [.066, -CUP.lip], [.03, -.168], [0, -.166]] as const;
  k.add('rubber', new LatheGeometry(folds.map(([r, y]) => new Vector2(r, y)).reverse(), 24));
  FINGERS.forEach((f, i) => {
    on('hand').ball(.04, 'black', fingerRoot(f), 14);
    on(`upper${i}`).rod(V(0, -FINGER.upper / 2, 0), V(0, FINGER.upper / 2, 0), .032, 'edge', 12);
    // The last link ends in a small fork, and the pad turns on the pin in it.
    const tip = FINGER.lower / 2, inner = -f.side, wide = f.side < 0 ? .11 : .08;
    on(`lower${i}`).rod(V(0, -tip, 0), V(0, tip - .05, 0), .035, 'black', 12);
    for (const x of [-.027, .027]) { k.box(.014, .056, .042, 'black', x, tip - .028, 0); k.rod(V(x - .007, tip, 0), V(x + .007, tip, 0), .025, 'black', 14); }
    k.rod(V(-.041, tip, 0), V(.041, tip, 0), .014, 'steel', 10);
    on(`joint${i}`).ball(f.side < 0 ? .040 : .047, 'steel', undefined, 14);
    // Seen from the pin, the pad lies toward the other fingers, with its face `PAD` away.
    on(`pad${i}`).rod(V(-.017, 0, 0), V(.017, 0, 0), .021, 'edge', 12);
    k.box(.03, .034, .024, 'edge', 0, 0, inner * .012);
    k.rounded(wide, .088, .008, .024, 'black', 0, 0, inner * .022);
    k.rounded(wide - .008, .082, .014, .024, 'rubber', 0, 0, inner * (PAD - .0105));
    for (const y of [-.026, 0, .026]) k.box(wide - .016, .005, .004, 'dark', 0, y, inner * (PAD - .0012));
  });
}
/** The parts of a rail. */
export function railOf(track: Track): Part[] { const k = new Kit(); k.bone = 'mount'; beam(k, track); return k.parts; }
export function partsOf(): Part[] {
  const k = new Kit();
  head(k); carriage(k); holdHead(k); k.frame.identity(); SIDES.forEach(side => arm(k, side));
  return k.parts;
}
/** All parts as one skinned shape. The first coordinate of the texture tells the paint. */
export function joined(parts: readonly Part[], order = BONES): BufferGeometry {
  const paints = Object.keys(PAINTS);
  const all = parts.map(({ bone, bones, paint, geometry }) => {
    const g = geometry.clone(), n = g.getAttribute('position').count, u = (paints.indexOf(paint) + .5) / paints.length;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.clearGroups();
    g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2 ? .5 : u), 2));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(n * 4).map((_, i) => i % 4 ? 0 : order.indexOf(bones?.[i / 4] ?? bone)), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 ? 0 : 1), 4));
    return g;
  });
  const one = mergeGeometries(all);
  all.forEach(g => g.dispose());
  return one;
}
