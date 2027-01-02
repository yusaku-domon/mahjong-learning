import { clamp, ease, rest, type ArmPose, type Hang, type Pose } from '../src/robot/motion';

/** What the robot does with the whole of its support, to be tried on the sample page. Each begins and ends at rest. */
const held = (t: number, length: number, rise: number, fall: number) => ease(t / rise) * (1 - ease((t - length + fall) / fall));
/** The hands are a little late wherever the head goes. `side` and `up` are how fast it goes. */
function trailing(side: number, up: number, more: Partial<Record<'x' | 'y' | 'z', number>> = {}): Pose['arms'] {
  const arm = (pose: ArmPose, sign: number): ArmPose => ({ ...pose, wrist: pose.wrist.clone().add({ x: -.13 * side * sign + (more.x ?? 0), y: -.13 * up + (more.y ?? 0), z: more.z ?? 0 }) });
  return { right: arm(rest.arms.right, 1), left: arm(rest.arms.left, -1) };
}
const speed = (f: (t: number) => number, t: number) => (f(t + .02) - f(t - .02)) / .04;
/** Goes up, looks over the table, goes down, and comes back. */
export const LIFT = 7;
const height = (t: number) => .32 * ease(t / 1.5) - .77 * ease((t - 2.3) / 1.9) + .45 * ease((t - 5.2) / 1.6);
export function lift(t: number): Pose {
  const y = height(t), v = speed(height, t);
  return { ...rest, pitch: .11 * y / .32 * Number(y > 0), hang: { lift: y }, arms: trailing(0, v), eyes: { happy: 0, gaze: 0, y: y > 0 ? 34 * y / .32 : 40 * y / .45 } };
}
/** Swings to both sides with its whole support, and comes to rest. */
export const SWAY = 7.2;
const angle = (t: number) => .115 * Math.sin(t * Math.PI * 2 / 2.4) * held(t, SWAY, 1, 4.6);
export function sway(t: number): Pose {
  const a = angle(t), v = speed(angle, t) * 4.2;
  return { ...rest, hang: { sway: a }, arms: trailing(v, 0), eyes: { happy: clamp(held(t, SWAY, .6, .6) * 1.2), gaze: 200 * a, y: 0 } };
}
/** Bends forward to see what lies on the table, looks to both sides, and goes back. */
export const PEER = 5.6;
export function peer(t: number): Pose {
  const in_ = held(t, PEER, 1.3, 1.3), looks = Math.sin((t - 1.5) * Math.PI * 2 / 2.4) * held(t - 1.4, PEER - 2.8, .5, .5), at: Hang = { reach: .6 * in_, lift: -.2 * in_, side: .2 * looks };
  return { ...rest, pitch: .17 * in_, yaw: .1 * looks, hang: at, arms: trailing(0, 0, { z: -.25 * in_, x: .05 * in_ }), eyes: { happy: 0, gaze: 34 * looks, y: 18 * in_, lid: .2 * in_ } };
}
/** Is startled: jumps back and up, trembles, and comes back slowly. */
export const STARTLE = 4.2;
export function startle(t: number): Pose {
  const back = ease((t - .15) / .42) * (1 - ease((t - 2.1) / 2)), shakes = Math.sin(t * 34) * .012 * held(t - .5, 1.2, .1, .8);
  return { ...rest, pitch: -.09 * back, hang: { reach: -.34 * back, lift: .3 * back, side: shakes }, arms: trailing(0, 0, { x: .12 * back, y: .55 * back, z: .1 * back }), eyes: { happy: 0, gaze: 0, y: -16 * back } };
}
/** Goes around to both sides, without ever taking its eyes off the one it looks at. */
export const CIRCLE = 7.6;
export function circle(t: number): Pose {
  const amount = held(t, CIRCLE, 1.5, 1.5), a = ease(t / CIRCLE) * Math.PI * 4, x = .52 * Math.sin(a) * amount, y = .17 * Math.sin(2 * a) * amount, late = .52 * Math.cos(a) * amount;
  // The one it looks at sits this far away.
  const far = 5.5;
  return { ...rest, yaw: -Math.atan2(x, far) * 1.1, roll: -.06 * x / .52, hang: { side: x, lift: y, reach: .12 * amount }, arms: trailing(late * 1.5, 0), eyes: { happy: 0, gaze: -60 * x, y: 20 * y, lid: .16 * amount } };
}
export const HANGING = {
  lift: { label: '上下に動く', length: LIFT, at: lift }, sway: { label: '左右に揺れる', length: SWAY, at: sway },
  peer: { label: 'のぞき込む', length: PEER, at: peer }, startle: { label: '驚いて引く', length: STARTLE, at: startle }, circle: { label: '目をそらさず回り込む', length: CIRCLE, at: circle },
} as const;
