import { Vector3 } from 'three';
import { FINGER, fingerRoot, FINGERS, LINK, outsideAt, PAD } from './shape';

/** How far an arm is stretched before its links get longer, and how far it ever is, as the elbow would snap straight. */
const EASY = .62, FULL = .96, SOFT = .03, LONG = 2.9;
/** From 0 to 1, softly, while `v` goes from one value to another. */
const part = (v: number, from: number, to: number) => { const s = Math.max(0, Math.min(1, (v - from) / (to - from))); return s * s * (3 - 2 * s); };
/** How far both links reach in the upright plane of the elbow. */
const reachOf = (length: number, beside: number, aside: number) => [Math.sqrt(Math.max(0, length ** 2 - beside ** 2)), Math.sqrt(Math.max(0, length ** 2 - aside ** 2))] as const;
/** How long both links are for a wrist that is `far` away in that plane: short while the hand is near, and longer the further it goes. Nothing in it snaps. */
function lengthFor(far: number, beside: number, aside: number, out: number): number {
  let low = Math.max(Math.abs(beside), Math.abs(aside)), high = low + far + 1;
  for (let i = 0; i < 30; i++) { const mid = (low + high) / 2, [a, b] = reachOf(mid, beside, aside); if ((a + b) * EASY < far) low = mid; else high = mid; }
  // An elbow before the screen has to stay above it, so the links are long there.
  const least = LINK.min + (LONG - LINK.min) * (1 - part(out, 2.62, 2.8)), long = (high + least + Math.sqrt((high - least) ** 2 + SOFT)) / 2;
  return Math.max((long + LINK.max - Math.sqrt((long - LINK.max) ** 2 + SOFT)) / 2, Math.abs(aside) + .005);
}
/** How far the first link swings back and forward, down and up. */
const SWING = { back: -.25, front: .28, down: -.12, up: .2 } as const;
/** Where the first link ends, seen from the head: it swings along with the hand, so that the whole arm takes part when it reaches out. */
export function middle(wrist: Vector3, slide: number): Vector3 {
  const at = outsideAt(slide), ahead = part(wrist.z, 0, 3.6), high = part(wrist.y, -2, 1);
  return at.setZ(at.z + SWING.back + (SWING.front - SWING.back) * ahead).setY(at.y + SWING.down + (SWING.up - SWING.down) * high);
}
/**
 * Where the elbow goes when the wrist is at a place, seen from the head, for the right arm; the left arm is its mirror image.
 * The elbow stays in the upright plane `out` beside the screen, and takes the higher of its two places.
 * `slide` is where the shoulder is on its rail. Both links are equally long. A wrist that is out of reach is moved to the nearest place that is not.
 */
export function bend(wrist: Vector3, out: number, slide = 0): { from: Vector3; elbow: Vector3; wrist: Vector3; reached: boolean; length: number } {
  const from = middle(wrist, slide), aside = Math.max(.01 - LINK.max, Math.min(LINK.max - .01, wrist.x - out)), to = new Vector3(out + aside, wrist.y, wrist.z), beside = out - from.x;
  const dy = to.y - from.y, dz = to.z - from.z, far = Math.hypot(dy, dz) || 1e-6, length = lengthFor(far, beside, aside, out), [r1, r2] = reachOf(length, beside, aside);
  const d = Math.max(Math.abs(r1 - r2) + 1e-6, Math.min(r1 + r2 - 1e-6, far));
  const y = dy / far, z = dz / far, along = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - along * along)) * (z < 0 ? -1 : 1);
  to.y = from.y + y * d;
  to.z = from.z + z * d;
  return { from, elbow: new Vector3(out, from.y + along * y + h * z, from.z + along * z - h * y), wrist: to, reached: d === far && aside === wrist.x - out, length };
}
/** How the fingers stand: 0 holds a tile, 1 is wide open. `flat` stretches them, for a hand that holds nothing. */
export type Grip = Readonly<{ open: number; flat: number }>;
/** From the wrist to the middle of a tile that is held, and from the wrist to the hand. */
export const HOLD = .73, PALM = .20;
/** How far the shoulder goes down for work at the table: the further the hand is before the screen, the deeper, but only a little when the elbow has to come before it as well. */
export function workSlide(wrist: Vector3, out: number): number {
  return LEAST + (1 - LEAST) * part(wrist.z, NEAR, FAR) * part(out, 2.4, 2.8);
}
const LEAST = .3, NEAR = 2, FAR = 3.5;
/** The nearest place to `wrist` that the arm reaches with ease, so that the nearer one of two arms goes there. */
export function within(wanted: Vector3, out: number, slide = 0): Vector3 {
  let wrist = wanted;
  // The first link swings with the hand, so a place that is brought nearer is looked at once more.
  for (let i = 0; i < 2; i++) {
    const from = middle(wrist, slide), aside = Math.max(-LONG * .9, Math.min(LONG * .9, wrist.x - out)), [r1, r2] = reachOf(LONG, out - from.x, aside);
    const dy = wrist.y - from.y, dz = wrist.z - from.z, far = Math.hypot(dy, dz) || 1e-6, k = Math.max(Math.abs(r1 - r2) + .1, Math.min((r1 + r2) * FULL, far)) / far;
    wrist = new Vector3(out + aside, from.y + dy * k, from.z + dz * k);
  }
  return wrist;
}
const TIP = { held: .305, wide: .09, down: -.50, flat: { down: -.655, aside: .16 } } as const;
/** How far the fingers open for something that is so deep, from its middle to its side. */
export const gripFor = (deep: number) => (deep + PAD + .005 - TIP.held) / TIP.wide;
/** The knuckle and the tip of a finger, seen from the hand. */
export function finger(f: typeof FINGERS[number], { open, flat }: Grip): { root: Vector3; knuckle: Vector3; tip: Vector3 } {
  const root = fingerRoot(f), aside = TIP.held + open * TIP.wide;
  const tip = new Vector3(f.x, TIP.down + (TIP.flat.down - TIP.down) * flat, f.side * (aside + (TIP.flat.aside - aside) * flat));
  const axis = tip.clone().sub(root), d = axis.length(), { upper: u, lower: v } = FINGER;
  axis.divideScalar(d);
  const along = (u * u - v * v + d * d) / (2 * d);
  const knuckle = root.clone().addScaledVector(axis, along).addScaledVector(new Vector3(0, f.side * axis.z, -f.side * axis.y), Math.sqrt(Math.max(0, u * u - along * along)));
  return { root, knuckle, tip };
}
