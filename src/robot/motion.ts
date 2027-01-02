import { CatmullRomCurve3, Vector3 } from 'three';
import { HOLD } from './arm';
import { SIDES, type Side } from './shape';

/**
 * How a robot moves. A motion is a pure function of the time in seconds, and both begins and ends at rest, so that
 * any motion can follow any other without a jump.
 *
 * Places are seen from the seat: x = 0 is the middle of the robot, +z is toward the table, and for an arm +x is
 * outward, so that the same numbers serve the right and the left arm.
 */
export type ArmPose = Readonly<{
  wrist: Vector3;
  /** How far beside the screen the elbow is. */
  out: number;
  /** The hand hangs down; `inward` and then `forward` turn it up, in radians. */
  inward: number; forward: number;
  open: number; flat: number;
}>;
export type Eyes = Readonly<{ happy: number; gaze: number; y: number }>;
export type Pose = Readonly<{ pitch: number; yaw: number; swing: number; arms: Readonly<Record<Side, ArmPose>>; eyes: Eyes }>;

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Starts and stops softly. */
export const ease = (v: number) => { const x = clamp(v); return x * x * x * (x * (x * 6 - 15) + 10); };
const mix = (a: number, b: number, s: number) => a + (b - a) * s;
const pulse = (t: number, from: number, to: number) => t <= from || t >= to ? 0 : Math.sin(Math.PI * (t - from) / (to - from)) ** 2;

const REST: ArmPose = { wrist: V(2.976, 0, 0), out: 2.8, inward: 0, forward: 0, open: .3, flat: 0 };
const CALM: Eyes = { happy: 0, gaze: 0, y: 0 };
/** The eyes go where the head goes. */
const withEyes = (pitch: number, yaw: number): Eyes => ({ happy: 0, gaze: yaw * 150, y: pitch * 120 });
export const rest: Pose = { pitch: 0, yaw: 0, swing: 0, arms: { right: REST, left: REST }, eyes: CALM };
const both = (of: (side: Side) => ArmPose): Pose['arms'] => ({ right: of('right'), left: of('left') });

/** From one pose of an arm to another: the wrist on a curve through `via`, and the rest along with it. */
function between(from: ArmPose, to: ArmPose, via: readonly Vector3[]): (s: number) => ArmPose {
  const curve = new CatmullRomCurve3([from.wrist, ...via, to.wrist], false, 'centripetal');
  return s => ({ wrist: curve.getPointAt(clamp(s)), out: mix(from.out, to.out, s), inward: mix(from.inward, to.inward, s), forward: mix(from.forward, to.forward, s), open: mix(from.open, to.open, s), flat: mix(from.flat, to.flat, s) });
}

export const NOD = 1.1, GLANCE = 1.5;
export function nod(t: number, depth = .06): Pose {
  const pitch = depth * pulse(t, 0, NOD);
  return { ...rest, pitch, eyes: withEyes(pitch, 0) };
}
/** Looks at someone: 1 is toward +x. The eyes go first. */
export function glance(t: number, toward: 1 | -1): Pose {
  const over = (from: number) => ease((t - from) / .4) * (1 - ease((t - GLANCE + .4 + from) / .4));
  return { ...rest, yaw: toward * .12 * over(.1), eyes: { ...CALM, gaze: toward * 26 * clamp(over(0) + over(.1)) } };
}

/** The arms cross in front of the lower edge of the screen, and the eyes stay free. The right one lies on top. */
const CROSSED: Record<Side, ArmPose> = {
  right: { wrist: V(-.22, -1.62, 1.98), out: 2.5, inward: 1.85, forward: 0, open: 0, flat: 1 },
  left: { wrist: V(-.22, -2.1, 1.88), out: 2.5, inward: 1.85, forward: 0, open: 0, flat: 1 },
};
const AROUND = { right: [V(3, -.4, 1.3), V(2.1, -1.0, 2.25)], left: [V(3, -.7, 1.3), V(2.2, -1.9, 2.1)] };
const crossing = { right: between(REST, CROSSED.right, AROUND.right), left: between(REST, CROSSED.left, AROUND.left) };
const FOLD = 1.1, LATER = .36;
export const crossLength = (hold: number) => 2 * (FOLD + LATER) + hold;
export function cross(t: number, hold = 1.8): Pose {
  const end = crossLength(hold), s = (side: Side) => {
    const wait = side === 'right' ? LATER : 0;
    return ease((t - wait) / FOLD) * (1 - ease((t - end + FOLD + wait) / FOLD));
  };
  const pitch = .035 * ease(t / FOLD) * (1 - ease((t - end + FOLD) / FOLD));
  return { ...rest, pitch, arms: both(side => crossing[side](s(side))), eyes: { ...withEyes(pitch, 0), y: pitch * 120 } };
}

/** The hands stand up in front of the screen, below the eyes, and meet in the middle. */
const APART = .46, TOUCH = .172;
const clapPose = (x: number): ArmPose => ({ wrist: V(x, -2.02, 1.62), out: 2.62, inward: 0, forward: 2.85, open: 0, flat: 1 });
const raising = between(REST, clapPose(TOUCH + APART), [V(3, -.4, 1.2), V(2.1, -1.5, 2)]);
export const RAISE = 1.1, CLAP = .44;
export const clapLength = (times: number) => 2 * RAISE + times * CLAP;
export function clap(t: number, times = 8): Pose {
  const end = clapLength(times), up = ease(t / RAISE) * (1 - ease((t - end + RAISE) / RAISE)), beat = (t - RAISE) / CLAP;
  const closed = beat > 0 && beat < times ? (1 - Math.cos(2 * Math.PI * beat)) / 2 : 0;
  const arm = up < 1 ? raising(up) : clapPose(TOUCH + APART * (1 - closed)), pitch = -.03 * up + .018 * closed;
  return { ...rest, pitch, arms: both(() => arm), eyes: { happy: clamp(up * 1.3), gaze: 0, y: -4 * up } };
}

/** Where the tiles of a turn lie, with +x toward the arm that takes them. */
export type Places = Readonly<{ wall: Vector3; drawn: Vector3; chosen: Vector3; river: Vector3 }>;
/** What becomes of the tiles: the one in the hand, and those that have been put down. */
export type Turn = Readonly<{ pose: Pose; held: 'drawn' | 'thrown' | null; drawn: boolean; thrown: boolean; says: string }>;
/** The parts of a turn, in shares of the whole. */
const STEPS = [
  ['nods', 2, '手番の始まり'], ['reach', 5, '山へ手を伸ばす'], ['take', 1, '牌をつまむ'], ['bring', 5, '手元へ運ぶ'], ['leave', 1, '牌を離す'],
  ['think', 5, '左右を見て、牌を選ぶ'], ['pinch', 1, '選んだ牌をつまむ'], ['throw', 5, '捨てる場所へ運ぶ'], ['drop', 1, '牌を離す'], ['back', 5, '手を戻す'], ['ends', 2, '手番の終わり'],
] as const;
const WHOLE = STEPS.reduce((sum, [, n]) => sum + n, 0);
/** Up, over and down, so that a tile does not touch the ones beside it. */
function carry(from: Vector3, to: Vector3, s: number, height: number): Vector3 {
  const over = ease((s - .12) / .76), rise = ease(Math.min(s, 1 - s) / .42);
  return V(mix(from.x, to.x, over), mix(from.y, to.y, over) + height * rise, mix(from.z, to.z, over));
}
/** A turn that takes `length` seconds, done with one arm. */
export function turn(t: number, length: number, side: Side, places: Places): Turn {
  let left = clamp(t / length) * WHOLE, step = 0;
  while (step < STEPS.length - 1 && left >= STEPS[step]![1]) left -= STEPS[step++]![1];
  const [name, share, says] = STEPS[step]!, s = left / share, grip = (at: Vector3) => at.clone().add(V(0, HOLD, 0));
  const wall = grip(places.wall), drawn = grip(places.drawn), chosen = grip(places.chosen), river = grip(places.river);
  const arm = (wrist: Vector3, open: number): ArmPose => ({ ...REST, wrist, open });
  const reach = between(REST, arm(wall, 1), [V(3, .55, 1.5), wall.clone().add(V(.5, .8, -.2))]), back = between(arm(river, 1), REST, [river.clone().add(V(.5, .8, -.2)), V(3, .55, 1.5)]);
  const moves: Record<typeof name, () => ArmPose> = {
    nods: () => REST, reach: () => reach(ease(s)), take: () => arm(wall, 1 - ease(s)), bring: () => arm(carry(wall, drawn, s, .75), 0), leave: () => arm(drawn, ease(s)),
    think: () => arm(carry(drawn, chosen, ease(s), .7), 1), pinch: () => arm(chosen, 1 - ease(s)), throw: () => arm(carry(chosen, river, s, .75), 0), drop: () => arm(river, ease(s)), back: () => back(ease(s)), ends: () => REST,
  };
  const at = (find: typeof name) => STEPS.findIndex(([n]) => n === find);
  const lean = step < at('reach') ? 0 : step === at('reach') ? ease(s) : step < at('back') ? 1 : step === at('back') ? 1 - ease(s) : 0;
  const look = name === 'think' ? pulse(s, .5, 1) - pulse(s, 0, .5) : 0, pitch = .05 * (name === 'nods' ? pulse(s, 0, 1) : 0) + .026 * (name === 'ends' ? pulse(s, 0, 1) : 0);
  // The edge on the side of the arm comes forward.
  const yaw = (side === 'right' ? -1 : 1) * .07 * lean + .08 * look;
  return {
    pose: { pitch, yaw, swing: -.052 * lean, arms: both(one => one === side ? moves[name]() : REST), eyes: withEyes(pitch + .04 * lean, yaw) },
    held: name === 'bring' ? 'drawn' : name === 'throw' ? 'thrown' : null, drawn: step >= at('leave'), thrown: step >= at('drop'), says,
  };
}

/** What a robot does while the learner thinks: nothing for a while, and then now and then something. The same seat always does the same. */
export function waiting(t: number, seat: number): { pose: Pose; says: string } {
  const all = [
    { length: NOD, says: '頷く', at: (s: number) => nod(s) },
    { length: GLANCE, says: '相手を見る', at: (s: number) => glance(s, seat === 0 ? -1 : seat === 1 ? 1 : -1) },
    { length: crossLength(1.8), says: '腕を組む', at: (s: number) => cross(s) },
  ];
  for (let n = 0, from = 5 + seat * 1.3; from <= t; n++) {
    const { length, says, at } = all[(n + seat) % all.length]!;
    if (t < from + length) return { pose: at(t - from), says };
    from += length + 2.2 + (seat * 13 + n * 7) % 4 * .7;
  }
  return { pose: rest, says: '待つ' };
}
export const armsOf = (pose: Pose) => SIDES.map(side => [side, pose.arms[side]] as const);
