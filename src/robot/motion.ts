import { CatmullRomCurve3, Vector3 } from 'three';
import { HOLD, workSlide } from './arm';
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
  /** How far the hand is turned around itself, in radians. */
  twist: number;
  open: number; flat: number;
  /** How far the suction cup is out of the palm: 0 is inside, 1 is past the fingertips. */
  cup: number;
  /** Where the shoulder is on its rail: 0 is beside the unit, 1 below it. */
  slide: number;
  /** How far the hand goes along when the support moves the head: 1 is all the way, and 0 stays over the table. */
  along: number;
}>;
/** `lid` is how far the upper lids come down, `slant` how they lie: more is determined, and less than nothing is sad. `dots` counts the points of a thought, and `aside` is where they are: 0 is in the middle, 1 above the eye toward +x. */
export type Eyes = Readonly<{ happy: number; gaze: number; y: number; lid?: number; slant?: number; dots?: number; aside?: number }>;
/** How what holds the head moves: up, to the side and forward, as lengths, and `sway` is an angle around the ceiling. */
export type Hang = Readonly<{ lift?: number; side?: number; reach?: number; sway?: number }>;
/** `roll` tilts the head to a side. `ride` is how far the robot has gone along the rail on the ceiling. */
export type Pose = Readonly<{ pitch: number; yaw: number; swing: number; roll?: number; ride?: number; hang?: Hang; arms: Readonly<Record<Side, ArmPose>>; eyes: Eyes }>;

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Starts and stops softly. */
export const ease = (v: number) => { const x = clamp(v); return x * x * x * (x * (x * 6 - 15) + 10); };
const mix = (a: number, b: number, s: number) => a + (b - a) * s;
const pulse = (t: number, from: number, to: number) => t <= from || t >= to ? 0 : Math.sin(Math.PI * (t - from) / (to - from)) ** 2;

/** What an arm that does something has in common with the others. */
const ARM: ArmPose = { wrist: V(2.976, 0, 0), out: 2.8, inward: 0, forward: 0, twist: 0, open: .3, flat: 0, cup: 0, slide: 0, along: 1 };
/** At rest the shoulders are a little down and the hands a little in front, the left one slightly lower. */
const REST: Pose['arms'] = { right: { ...ARM, wrist: V(2.85, -.5, .7), out: 2.7, slide: .3 }, left: { ...ARM, wrist: V(2.88, -.64, .8), out: 2.7, slide: .3 } };
const CALM: Eyes = { happy: 0, gaze: 0, y: 0 };
/** The eyes go where the head goes. */
const withEyes = (pitch: number, yaw: number): Eyes => ({ happy: 0, gaze: yaw * 150, y: pitch * 120 });
export const rest: Pose = { pitch: 0, yaw: 0, swing: 0, arms: REST, eyes: CALM };
const both = (of: (side: Side) => ArmPose): Pose['arms'] => ({ right: of('right'), left: of('left') });

/** From one pose of an arm to another: the wrist on a curve through `via`, and the rest along with it. */
function between(from: ArmPose, to: ArmPose, via: readonly Vector3[]): (s: number) => ArmPose {
  const curve = new CatmullRomCurve3([from.wrist, ...via, to.wrist], false, 'centripetal');
  return s => ({ wrist: curve.getPointAt(clamp(s)), out: mix(from.out, to.out, s), inward: mix(from.inward, to.inward, s), forward: mix(from.forward, to.forward, s), twist: mix(from.twist, to.twist, s), open: mix(from.open, to.open, s), flat: mix(from.flat, to.flat, s), cup: mix(from.cup, to.cup, s), slide: mix(from.slide, to.slide, s), along: mix(from.along, to.along, s) });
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

const APART = .46, TOUCH = .172;
export const RAISE = 1.1, CLAP = .44;
export const clapLength = (times: number) => 2 * RAISE + times * CLAP;
/**
 * How the hands clap before the screen depends on the room there: how large they are, and how they get to where they meet.
 */
export type Room = Readonly<{ hand: number; clap: Readonly<{ y: number; out: number; via: readonly [Vector3, Vector3] }> }>;
/** The applause, for a robot that has so much room. */
export function gestures({ hand, clap: { y: high, out, via } }: Room) {
  /** The hands stand up in front of the screen and meet in the middle. The shoulders go all the way down and the elbows out, so that the arms pass below the eyes. */
  const clapPose = (x: number): ArmPose => ({ wrist: V(x, high, 1.62), out, inward: 0, forward: 2.85, twist: 0, open: 0, flat: 1, cup: 0, slide: 1, along: 1 });
  const raising = { right: between(REST.right, clapPose(TOUCH + APART), via), left: between(REST.left, clapPose(TOUCH + APART), via) };
  function clap(t: number, times = 8): Pose {
    const end = clapLength(times), up = ease(t / RAISE) * (1 - ease((t - end + RAISE) / RAISE)), beat = (t - RAISE) / CLAP;
    const closed = beat > 0 && beat < times ? (1 - Math.cos(2 * Math.PI * beat)) / 2 : 0;
    // Smaller hands come closer before they meet, but not so close that the arms touch.
    const arm = (side: Side) => up < 1 ? raising[side](up) : clapPose(TOUCH + APART - (TOUCH - Math.max(.105, TOUCH * hand) + APART) * closed), pitch = -.03 * up + .018 * closed;
    return { ...rest, pitch, arms: both(arm), eyes: { happy: clamp(up * 1.3), gaze: 0, y: -4 * up } };
  }
  return { clap };
}
/** The applause with hands of full size, and nothing in their way. */
export const { clap } = gestures({ hand: 1, clap: { y: -2.02, out: 2.68, via: [V(3, -.4, 1.2), V(2.1, -1.5, 2)] } });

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
  const arm = (wrist: Vector3, open: number): ArmPose => ({ ...ARM, wrist, open, slide: workSlide(wrist, ARM.out) }), still = REST[side];
  const reach = between(still, arm(wall, 1), [V(3, .55, 1.5), wall.clone().add(V(.5, .8, -.2))]), back = between(arm(river, 1), still, [river.clone().add(V(.5, .8, -.2)), V(3, .55, 1.5)]);
  const moves: Record<typeof name, () => ArmPose> = {
    nods: () => still, reach: () => reach(ease(s)), take: () => arm(wall, 1 - ease(s)), bring: () => arm(carry(wall, drawn, s, .75), 0), leave: () => arm(drawn, ease(s)),
    think: () => arm(carry(drawn, chosen, ease(s), .7), 1), pinch: () => arm(chosen, 1 - ease(s)), throw: () => arm(carry(chosen, river, s, .75), 0), drop: () => arm(river, ease(s)), back: () => back(ease(s)), ends: () => still,
  };
  const at = (find: typeof name) => STEPS.findIndex(([n]) => n === find);
  const lean = step < at('reach') ? 0 : step === at('reach') ? ease(s) : step < at('back') ? 1 : step === at('back') ? 1 - ease(s) : 0;
  const look = name === 'think' ? pulse(s, .5, 1) - pulse(s, 0, .5) : 0, pitch = .05 * (name === 'nods' ? pulse(s, 0, 1) : 0) + .026 * (name === 'ends' ? pulse(s, 0, 1) : 0);
  // The edge on the side of the arm comes forward.
  const yaw = (side === 'right' ? -1 : 1) * .07 * lean + .08 * look;
  return {
    pose: { pitch, yaw, swing: -.052 * lean, arms: both(one => one === side ? moves[name]() : REST[one]), eyes: withEyes(pitch + .04 * lean, yaw) },
    held: name === 'bring' ? 'drawn' : name === 'throw' ? 'thrown' : null, drawn: step >= at('leave'), thrown: step >= at('drop'), says,
  };
}

/** From one pose of an arm to another that may move: up first, then over, and down at the end, with the fingers wide for what is to be taken. */
export function over(from: ArmPose, to: ArmPose, s: number, takes: boolean): ArmPose {
  const way = ease((s - .16) / .68), up = ease(Math.min(s, 1 - s) / .34), far = Math.min(1, from.wrist.distanceTo(to.wrist) / 2.5);
  const all = (key: 'inward' | 'forward' | 'twist' | 'open' | 'flat' | 'cup' | 'slide' | 'along') => mix(from[key], to[key], way);
  // It goes around the edge of the screen: forward before it goes in, and in the other order on its way back.
  const wrist = from.wrist.clone().lerp(to.wrist, way), beside = clamp(1 - wrist.z / 2);
  wrist.x = mix(from.wrist.x, to.wrist.x, ease((s - (takes ? .28 : .14)) / .58));
  wrist.add(V(.7 * beside * far, .5 + .2 * far, .5 * far).multiplyScalar(up));
  // The elbow comes in only when the hand is well before the screen, and goes out first.
  const out = mix(from.out, to.out, takes ? ease((s - .4) / .6) : ease(s / .6));
  return { wrist, out, inward: all('inward'), forward: all('forward'), twist: all('twist'), open: all('open') + (takes ? 1.1 * ease(Math.min(s / .4, (1 - s) / .12)) : 0), flat: all('flat'), cup: all('cup'), slide: Math.min(all('slide'), workSlide(wrist, out)), along: all('along') };
}
/** Both shoulders go down their rail and up again. */
export const SLIDE = 3.4;
export function slide(t: number): Pose {
  const low = ease(t / 1.3) * (1 - ease((t - SLIDE + 1.3) / 1.3));
  return { ...rest, arms: both(side => ({ ...REST[side], slide: mix(REST[side].slide, 1, low) })) };
}
/** Rides along the rail on the ceiling to both sides, looks where it goes, and lags behind a little. */
export const RIDE = 7.4;
export function ride(t: number): Pose {
  const at = (s: number) => 1.5 * (ease(s / 1.9) - 2 * ease((s - 2.2) / 2.9) + ease((s - 5.4) / 1.9)), fast = (at(t) - at(t - .1)) / .1;
  return { ...rest, ride: at(t), swing: -.045 * fast, yaw: .05 * fast, eyes: { ...CALM, gaze: 16 * fast } };
}
/** Holds a hand before the screen, turns it both ways, and bends the wrist. */
export const WRIST = 5.6;
export function wrist(t: number): Pose {
  const up = ease(t / 1.2) * (1 - ease((t - WRIST + 1.2) / 1.2)), turned = Math.PI * (ease((t - 1.1) / .9) - ease((t - 2.1) / .9)), bent = 1.3 * (ease((t - 3) / .7) - ease((t - 3.8) / .7));
  const arm = over(REST.right, { ...ARM, wrist: V(1.7, -.9, 2.1) }, up, false);
  return { ...rest, arms: { right: { ...arm, twist: turned, forward: bent }, left: REST.left }, eyes: { ...CALM, gaze: 16 * up, y: 8 * up } };
}
/** From nothing to all of it and back, for a motion of a length: `rise` and `fall` are how long that takes. */
const held = (t: number, length: number, rise: number, fall: number) => ease(t / rise) * (1 - ease((t - length + fall) / fall));
/** Thinks: the head tilts, a hand goes up beside the face, turns around itself and stops. Then it knows, and the hand goes back the way it came. Seen from a corner, the dots go `aside`, to the side of that hand. */
export const PONDER = 6;
export function ponder(t: number, side: Side = 'right', aside = 0): Pose {
  const sign = side === 'right' ? 1 : -1;
  const up = held(t, PONDER, 1.1, 1.1), thinks = ease((t - .3) / .6) * (1 - ease((t - 3.2) / .25)), knows = pulse(t, 3.25, 3.95);
  const turned = 2 * Math.PI * held(t - 1, PONDER - 2, 1.3, 1.3), wanders = Math.sin((t - .6) * 1.7);
  const arm = over(REST[side], { ...ARM, wrist: V(2.85, .25, 1.25), forward: 2.5, open: .55 }, up, false);
  return {
    ...rest, pitch: -.03 * thinks + .05 * knows, yaw: .03 * sign * thinks, roll: -.075 * sign * thinks, arms: both(one => one === side ? { ...arm, twist: turned } : REST[one]),
    eyes: { ...CALM, gaze: 24 * sign * thinks * wanders, y: -20 * thinks + 8 * knows, lid: .34 * thinks, aside: aside * sign, dots: thinks * (1 + ((t - .6) * 1.6 % 3 + 3) % 3) },
  };
}
/** Declares riichi: both shoulders go down, the hands come far forward to the lower corners of the screen, and the head leans over the table. */
export const READY = 3.2;
export function ready(t: number): Pose {
  const low = held(t, READY, .8, .8), leans = ease((t - .15) / .4) * (1 - ease((t - READY + .9) / .8)) + .35 * pulse(t, .35, .85);
  // The hands go straight there, as the way around the edge of the screen comes too near to the neighbors.
  const arm = (side: Side) => between(REST[side], { ...ARM, wrist: V(2, -1.5, 2), out: 2.68, forward: .55, inward: .2, open: 0, slide: 1 }, [V(2.6, -.9, 1.6)])(low);
  return { ...rest, pitch: .085 * leans, arms: both(side => ({ ...arm(side), slide: mix(REST[side].slide, 1, low) })), eyes: { ...CALM, y: 10 * leans, lid: .36 * low, slant: .5 * low } };
}
/** Has lost: the arms hang down as far as they can, the head sinks and sways, and sighs once. */
export const LOST = 5;
export function lost(t: number): Pose {
  const down = held(t, LOST, 1.1, 1.1), sighs = pulse(t, 1.9, 3.3), sways = Math.sin((t - .5) * 2.4) * down;
  const arm = (side: Side) => over(REST[side], { ...ARM, wrist: V(2.9, -1.9, .3), open: .9 }, down, false);
  return { ...rest, pitch: .1 * down + .03 * sighs, roll: .035 * down + .012 * sways, swing: .012 * sways, arms: both(side => ({ ...arm(side), slide: mix(REST[side].slide, 1, down) })), eyes: { ...CALM, y: 26 * down + 6 * sighs, lid: .42 * down + .1 * sighs, slant: -.55 * down } };
}
/** Is bored: lets the suction cup of a hand pop out and in, watches it, and likes it in the end. */
export const BORED = 5.6;
export function bored(t: number, side: Side = 'right'): Pose {
  const sign = side === 'right' ? 1 : -1;
  const up = held(t, BORED, 1.1, 1.1), pop = (from: number) => ease((t - from) / .16) * (1 - ease((t - from - .38) / .22)), pops = pop(1.3) + pop(2.1) + pop(2.9) + pop(3.35);
  const arm = over(REST[side], { ...ARM, wrist: V(2.75, -.75, 1.9), inward: .1, open: 1 }, up, false), likes = ease((t - 3.3) / .2) * (1 - ease((t - 4.5) / .4));
  return { ...rest, yaw: .05 * sign * up, roll: .05 * sign * up, pitch: .02 * up + .012 * pops, arms: both(one => one === side ? { ...arm, cup: pops } : REST[one]), eyes: { happy: likes, gaze: 34 * sign * up, y: 20 * up + 5 * pops, lid: .4 * up * (1 - likes) } };
}
/** Joy over a hand that was won: both hands go up beside the screen, and all of it swings from side to side. The hands bounce at each end. */
export const GLAD = 3.6;
export function glad(t: number): Pose {
  const up = held(t, GLAD, 1.1, 1.1), swings = held(t - .3, GLAD - .6, .7, .7), beat = Math.sin((t - GLAD / 2) * Math.PI * 2 / 1.5), bounce = beat * beat * swings, pitch = .03 * bounce;
  const arm = (side: Side) => between(REST[side], { ...ARM, wrist: V(2.95, .6, .6), forward: 2.6, open: 1 }, [V(2.95, .1, .9)])(up);
  return { ...rest, pitch, hang: { sway: .1 * beat * swings }, arms: both(side => { const one = arm(side); return { ...one, wrist: one.wrist.setY(one.wrist.y + .16 * bounce) }; }), eyes: { ...withEyes(pitch, 0), gaze: 20 * beat * swings, happy: ease(t / .25) * (1 - ease((t - GLAD + .25) / .25)) } };
}
/** Bends forward on its support to see what lies on the table, looks to both sides, and goes back. */
export const PEER = 5.6;
export function peer(t: number): Pose {
  const bends = held(t, PEER, 1.3, 1.3), looks = Math.sin((t - 1.5) * Math.PI * 2 / 2.4) * held(t - 1.4, PEER - 2.8, .5, .5);
  const arm = (side: Side): ArmPose => ({ ...REST[side], wrist: REST[side].wrist.clone().add(V(.05, 0, -.25).multiplyScalar(bends)) });
  return { ...rest, pitch: .17 * bends, yaw: .1 * looks, hang: { reach: .6 * bends, lift: -.2 * bends, side: .2 * looks }, arms: both(arm), eyes: { ...CALM, gaze: 34 * looks, y: 18 * bends, lid: .2 * bends } };
}
/** Is startled: jumps back and up, trembles, and comes back slowly. */
export const STARTLE = 4.2;
export function startle(t: number): Pose {
  const back = ease((t - .15) / .42) * (1 - ease((t - 2.1) / 2)), trembles = Math.sin(t * 34) * .012 * held(t - .5, 1.2, .1, .8);
  const arm = (side: Side): ArmPose => ({ ...REST[side], wrist: REST[side].wrist.clone().add(V(.12, .55, .1).multiplyScalar(back)) });
  return { ...rest, pitch: -.09 * back, hang: { reach: -.34 * back, lift: .3 * back, side: trembles }, arms: both(arm), eyes: { ...CALM, y: -16 * back } };
}

/** Thinks for a moment: the head tilts, and the points of a thought appear. */
export const THINK = 1.5;
export function think(t: number): Pose {
  const on = held(t, THINK, .3, .3);
  return { ...rest, pitch: -.02 * on, roll: .04 * on, eyes: { ...CALM, y: -12 * on, lid: .2 * on, dots: on * Math.min(3, 1 + t * 2.2) } };
}
/** Is pleased: bounces twice on its support, with smiling eyes. */
export const PLEASED = 1.7;
export function pleased(t: number): Pose {
  const on = held(t, PLEASED, .25, .4), hops = Math.sin(t * Math.PI * 2 / .6) ** 2 * on;
  return { ...rest, hang: { lift: .14 * hops, sway: .03 * Math.sin(t * Math.PI * 2 / 1.2) * on }, eyes: { ...CALM, happy: on } };
}
/** Is sorry: the head sinks a little and is shaken once. */
export const SORRY = 1.7;
export function sorry(t: number): Pose {
  const on = held(t, SORRY, .35, .5);
  return { ...rest, pitch: .07 * on, yaw: .05 * Math.sin(t * Math.PI * 2 / .85) * on, hang: { lift: -.12 * on }, eyes: { ...CALM, y: 16 * on, lid: .34 * on, slant: -.5 * on } };
}

/** What the robots do while the learner thinks: nothing at first, and then one of them something small, less and less often. */
/** The player across, who is seen best, is the first to think, and to be bored when it takes long. The others use the hand that is nearer to the middle of the picture. */
export const WAITING = (() => {
  const all = [
    { length: NOD, says: '頷く', at: () => (t: number) => nod(t) },
    { length: PONDER, says: '悩む', at: (_: number, seat: number) => (t: number) => ponder(t, seat === 1 ? 'left' : 'right', Number(seat !== 2)) },
    { length: PEER, says: 'のぞき込む', at: () => (t: number) => peer(t) },
    { length: GLANCE, says: '相手を見る', at: (n: number) => (t: number) => glance(t, n % 10 < 5 ? 1 : -1) },
    { length: BORED, says: '退屈する', at: (_: number, seat: number) => (t: number) => bored(t, seat === 1 ? 'left' : 'right') },
  ];
  // Everyone does everything once, and never two things in a row.
  const seats = Array.from({ length: 15 }, (_, n) => ([1, 2, 3] as const)[n % 3]!);
  let from = 5;
  return seats.map((seat, n) => {
    const { length, says, at } = all[n % all.length]!, one = { from, length, says, seat, at: at(n, seat) };
    from += length + 2.5 + n * .7;
    return one;
  });
})();
export const armsOf = (pose: Pose) => SIDES.map(side => [side, pose.arms[side]] as const);
