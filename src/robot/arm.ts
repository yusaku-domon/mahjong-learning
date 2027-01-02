import { Vector3 } from 'three';
import { FINGER, fingerRoot, FINGERS, LINK, outsideAt, PAD } from './shape';

/**
 * Where the elbow goes when the wrist is at a place, seen from the head, for the right arm; the left arm is its mirror image.
 * The elbow stays in the upright plane `out` beside the screen, and takes the higher of its two places.
 * `slide` is where the shoulder is on its rail. Both links keep their length. A wrist that is out of reach is moved to the nearest place that is not.
 */
export function bend(wrist: Vector3, out: number, slide = 0): { elbow: Vector3; wrist: Vector3; reached: boolean } {
  const from = outsideAt(slide), aside = Math.max(-LINK + .01, Math.min(LINK - .01, wrist.x - out)), to = new Vector3(out + aside, wrist.y, wrist.z);
  const r1 = Math.sqrt(LINK ** 2 - (out - from.x) ** 2), r2 = Math.sqrt(LINK ** 2 - aside ** 2);
  const dy = to.y - from.y, dz = to.z - from.z, far = Math.hypot(dy, dz) || 1e-6, d = Math.max(Math.abs(r1 - r2) + 1e-6, Math.min(r1 + r2 - 1e-6, far));
  const y = dy / far, z = dz / far, along = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - along * along)) * (z < 0 ? -1 : 1);
  to.y = from.y + y * d;
  to.z = from.z + z * d;
  return { elbow: new Vector3(out, from.y + along * y + h * z, from.z + along * z - h * y), wrist: to, reached: d === far && aside === wrist.x - out };
}
/** How the fingers stand: 0 holds a tile, 1 is wide open. `flat` stretches them, for a hand that holds nothing. */
export type Grip = Readonly<{ open: number; flat: number }>;
/** From the wrist to the middle of a tile that is held, and from the wrist to the hand. */
export const HOLD = .73, PALM = .20;
/** An arm is never stretched all the way, as the elbow would snap straight. */
const FULL = .96;
/** How far the shoulder goes down for work at the table: the further the hand is before the screen, the deeper, but only a little when the elbow has to come before it as well. */
export function workSlide(wrist: Vector3, out: number): number {
  const part = (v: number, from: number, to: number) => { const s = Math.max(0, Math.min(1, (v - from) / (to - from))); return s * s * (3 - 2 * s); };
  return LEAST + (1 - LEAST) * part(wrist.z, NEAR, FAR) * part(out, 2.4, 2.8);
}
const LEAST = .3, NEAR = 2, FAR = 3.5;
/** The nearest place to `wrist` that the arm reaches with ease. */
export function within(wrist: Vector3, out: number, slide = 0): Vector3 {
  const from = outsideAt(slide), aside = Math.max(-LINK * .9, Math.min(LINK * .9, wrist.x - out)), r1 = Math.sqrt(LINK ** 2 - (out - from.x) ** 2), r2 = Math.sqrt(LINK ** 2 - aside ** 2);
  const dy = wrist.y - from.y, dz = wrist.z - from.z, far = Math.hypot(dy, dz) || 1e-6, k = Math.max(Math.abs(r1 - r2) + .1, Math.min((r1 + r2) * FULL, far)) / far;
  return new Vector3(out + aside, from.y + dy * k, from.z + dz * k);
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
