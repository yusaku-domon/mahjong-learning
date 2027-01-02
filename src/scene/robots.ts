import * as THREE from 'three';
import type { Seat } from '../core/game';
import { gripFor, HOLD, within, workSlide } from '../robot/arm';
import { clapLength, gestures, glad, GLAD, lost, LOST, over as across, pleased, PLEASED, ready, READY, rest, sorry, SORRY, startle, STARTLE, think, THINK, WAITING, type ArmPose, type Pose } from '../robot/motion';
import { Robot, RobotLook } from '../robot/robot';
import { blinkAt, Screen } from '../robot/screen';
import { POLE } from '../robot/hold';
import { around, SIDES, type Side } from '../robot/shape';
import { atSeat, TILE, WALL } from './layout';
import { ROBOT } from './view';

/** A tile, or the place where one will be. */
type Placed = Readonly<{ position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }>;
/** What an arm does: it goes from where it was to its goal, and stays there. The goal may move, like a tile that is carried. */
type Arm = { from: ArmPose; began: number; lasts: number; load: readonly THREE.Object3D[] | null; shown: ArmPose };
/** A `sudden` one is not the same backward, so it just ends when it is cut short. */
type Gesture = { at: (t: number) => Pose; length: number; began: number; pace: number; words: boolean; sudden: boolean };
/** All that the head does, and from where on a difference no longer shows. */
const ENOUGH = { pitch: .0005, yaw: .0005, roll: .0005, swing: .0005, happy: .01, gaze: .3, y: .3, lid: .005, slant: .01, dots: .05, aside: .01, lift: .0005, side: .0005, reach: .0005, sway: .0002 } as const, HEAD = Object.keys(ENOUGH) as (keyof typeof ENOUGH)[];
/** The short things that a robot does on its own account. */
const MOTIONS = { think: [think, THINK], pleased: [pleased, PLEASED], sorry: [sorry, SORRY], startle: [startle, STARTLE] } as const;
export type Motions = keyof typeof MOTIONS;
type Head = Record<keyof typeof ENOUGH, number>;
const HALF = TILE.map(n => n / 2 / ROBOT.scale), BACK = 420;
/** How high a wrist is that passes over the tiles on the table. */
const high = (y: number) => (y - ROBOT.y) / ROBOT.scale;
/** All three clap at once, so the elbows stay close enough to the screen to keep away from the neighbors. */
export const SEATED = gestures({ hand: ROBOT.hand, clap: { y: high(.6), out: 2.65, via: [new THREE.Vector3(2.95, -.3, 1.3), new THREE.Vector3(2, high(1.1), 2.2)] } });
const same = (a: ArmPose, b: ArmPose) => a === b || a.wrist.distanceTo(b.wrist) < 1e-5 && (['out', 'inward', 'forward', 'twist', 'open', 'flat', 'cup', 'slide', 'along'] as const).every(key => Math.abs(a[key] - b[key]) < 1e-5);
/** The height that the fingers keep over a place: a wall is two tiles high, also beside its last one. */
function ledge({ x, z }: THREE.Vector3): number {
  const off = Math.abs(Math.max(Math.abs(x), Math.abs(z)) - WALL.z);
  return WALL.top * Math.max(0, Math.min(1, (.3 - off) / .12));
}
/** The rail that all three hang from goes around the table behind them, seen from the middle of the table in the size of the robots. */
const BEHIND = ROBOT.z / ROBOT.scale - POLE.z;
export const TRACK = around({ wide: BEHIND, back: -BEHIND, front: 3.6, bend: 1.6 });
/** How a robot rides along the rail toward its tile: so much of the way, at most `most`. A neighbor that it comes near to, by `from` or more, gives way by `give` of that. `time` is how soon they get there, in seconds. */
const RIDE = { share: .17, most: .4, from: .16, give: .6, time: .17 } as const;
/** How far a robot leans over the table for a tile that its arm does not reach: in steps, at most `most`. It goes up a little, above the tiles at its edge, and the elbow may come in by `inward`. */
const BOW = { step: .1, most: 2, up: .17, inward: .5, time: .17, ahead: .3 } as const;
/** How far a hand keeps from the corners of the table while all are dealt tiles. */
const ASIDE = 1;
/** The nearest place on the own side of the table, seen from the seat. There no hand gets in the way of a neighbor. */
function ownSide(at: THREE.Vector3): THREE.Vector3 {
  const x = Math.abs(at.x) * ROBOT.scale, z = ROBOT.z - at.z * ROBOT.scale;
  if (x <= z - ASIDE && z >= .5) return at;
  const depth = Math.max(.5, (x + z + ASIDE) / 2);
  return at.clone().setX(Math.sign(at.x) * Math.min(x, Math.max(0, depth - ASIDE)) / ROBOT.scale).setZ((ROBOT.z - depth) / ROBOT.scale);
}
/** Whether tiles lie where the hand of a player does. */
const near = (tiles: readonly Placed[]) => tiles.some(({ position: { x, z } }) => Math.max(Math.abs(x), Math.abs(z)) > WALL.z + .2);
const headOf = ({ pitch, yaw, roll = 0, swing, hang, eyes }: Pose): Head => ({ pitch, yaw, roll, swing, lid: 0, slant: 0, dots: 0, aside: 0, lift: 0, side: 0, reach: 0, sway: 0, ...hang, ...eyes });
/** The same hand with less than half a turn in its wrist, so that it does not spin on its way back. */
const unwound = (arm: ArmPose): ArmPose => ({ ...arm, twist: arm.twist - 2 * Math.PI * Math.round(arm.twist / (2 * Math.PI)) });

/** One of the other players. Its arms follow the tiles, so that hand and tile can never part. */
class Player {
  readonly robot: Robot;
  private into: THREE.Matrix4;
  private turned: THREE.Quaternion;
  private arms: Record<Side, Arm>;
  private head = headOf(rest);
  private gesture: Gesture | null = null;
  /** How long a hand takes to go back. */
  back = BACK;
  /** How far it rides for its own tile, and what it does for a neighbor that comes near. */
  lean = 0;
  yields: { ride: number; looks: number } | null = null;
  private ride = 0;
  private speed = 0;
  /** How far it leans over the table, and is to lean, where that is done at all. */
  leaning = false;
  private bow = 0;
  /** Where its tiles will be. */
  private goal: readonly Placed[] = [];
  private bent = 0;
  private bends = 0;
  constructor(readonly seat: Exclude<Seat, 0>, look: RobotLook) {
    const { group } = this.robot = new Robot(look, new Screen(), ROBOT.hand);
    group.position.set(...atSeat(seat, 0, ROBOT.y, ROBOT.z));
    group.rotation.y = seat * Math.PI / 2 + Math.PI;
    group.scale.setScalar(ROBOT.scale);
    group.updateMatrixWorld(true);
    this.into = group.matrixWorld.clone().invert();
    this.turned = group.quaternion.clone().invert();
    const arm = (side: Side): Arm => ({ from: rest.arms[side], began: 0, lasts: 0, load: null, shown: rest.arms[side] });
    this.arms = { right: arm('right'), left: arm('left') };
    this.show(0);
  }
  /** Where the hand has to be for a tile, as the arm of a side sees it. */
  private grasp(load: readonly Placed[], side: Side, bent = this.bent): { pose: ArmPose; away: number; x: number } {
    const all = load.map(({ position, quaternion, scale }) => {
      const m = new THREE.Matrix4().makeRotationFromQuaternion(this.turned.clone().multiply(quaternion)).elements, half = (axis: 1 | 2) => [0, 1, 2].reduce((sum, i) => sum + Math.abs(m[i * 4 + axis]!) * HALF[i]! * scale.x, 0);
      return { at: position.clone().applyMatrix4(this.into), high: half(1), deep: half(2) };
    });
    const middle = all.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(all.length), deep = Math.max(...all.map(({ at, deep }) => Math.abs(at.z - middle.z) + deep)), top = Math.max(...all.map(({ at, high }) => at.y + high), ...load.map(({ position }) => ((this.leaning ? 0 : ledge(position)) - ROBOT.y) / ROBOT.scale));
    // While all are dealt tiles, several at a time, each hand keeps to its side. A tile is held by its upper edge, as the tiles beside it leave no room for fingers.
    const { x, z } = load.length > 1 && !this.leaning ? ownSide(middle) : middle, wanted = new THREE.Vector3((x - this.ride) * (side === 'right' ? 1 : -1), top + HOLD * ROBOT.hand - BOW.up * bent, z - bent), out = Math.max(1.6, Math.min(2.8, wanted.x + 2.55 - BOW.inward * Math.min(1, bent))), slide = workSlide(wanted, out), nearest = within(wanted, out, slide), away = nearest.distanceTo(wanted);
    // A hand that does not get there stays above what lies on the table.
    const wrist = away ? within(nearest.add(new THREE.Vector3(0, Math.min(.5, away * .7), 0)), out, slide) : nearest;
    // The arm is told where the hand is before the head leans.
    wrist.z += bent; wrist.y += BOW.up * bent;
    // A tile that is too far away comes to the hand, or is tossed the rest of the way.
    return { pose: { wrist, out, inward: 0, forward: 0, twist: 0, open: gripFor(deep / ROBOT.hand + .1 * Math.min(1, away / .3)), flat: 0, cup: 0, slide, along: 0 }, away, x: middle.x - this.ride };
  }
  /** Lets a hand go for tiles, and then follow them. */
  take(load: readonly THREE.Object3D[], to: readonly Placed[], now: number, lasts: number) {
    // The place in front of the player counts more: there a tile is always in the hand.
    const cost = (side: Side) => [load, to].reduce((sum, tiles) => { const { away, pose } = this.grasp(tiles, side, this.leaning ? this.bowFor(tiles, side) : this.bent); return sum + away * (1 + 4 * Number(near(tiles))) - .04 * pose.wrist.x; }, 0);
    const side = cost('right') <= cost('left') ? 'right' : 'left';
    this.calm(now);
    for (const one of SIDES) if (this.arms[one].load) this.send(one, null, now, this.back);
    this.send(side, load, now, lasts);
    this.goal = to;
    this.bow = this.bowFor(load, side);
    // While all are dealt tiles, everyone stays in place.
    const x = [load, to].reduce((sum, tiles) => sum + this.grasp(tiles, side).x + this.ride, 0) / 2;
    this.lean = load.length > 1 ? 0 : Math.max(-RIDE.most, Math.min(RIDE.most, x * RIDE.share));
  }
  /** How far it has to lean over the table for tiles. */
  private bowFor(load: readonly Placed[], side: Side): number {
    let bow = 0;
    while (this.leaning && bow < BOW.most && this.grasp(load, side, bow).away > .01) bow = Math.min(BOW.most, bow + BOW.step);
    return bow;
  }
  /** How much a hand falls short of a tile that is lifted by so much, however far the robot leans. */
  short({ position, ...rest }: Placed, lift = 0): number { const tile = { ...rest, position: position.clone().setY(position.y + lift) }; const away = Math.min(...SIDES.map(side => this.grasp([tile], side, this.bowFor([tile], side)).away)) * ROBOT.scale; return away > .01 ? away + .15 : 0; }
  get holds() { return SIDES.some(side => this.arms[side].load !== null); }
  private send(side: Side, load: Arm['load'], now: number, lasts: number) { Object.assign(this.arms[side], { from: unwound(this.arms[side].shown), began: now, lasts, load }); }
  /** Lets go of tiles that have arrived. */
  release(tile: THREE.Object3D, now: number) { for (const side of SIDES) if (this.arms[side].load?.at(-1) === tile) { this.send(side, null, now, this.back); this.lean = this.bow = 0; } }
  /** Does something by itself. What it did before ends where it is. */
  act(at: Gesture['at'], length: number, now: number, pace = 1, words = false, sudden = false) {
    this.stop(now);
    this.gesture = { at, length, began: now, pace, words, sudden };
  }
  private stop(now: number) {
    if (this.gesture) for (const side of SIDES) if (!this.arms[side].load) this.send(side, null, now, this.back);
    this.gesture = null;
  }
  /** Whether nothing keeps it from being startled: a tile in its hand, or what it does already. */
  get free() { return !this.holds && (!this.gesture || this.gesture.pace > 2); }
  /** Whether a hand has work to do, or comes back from it. */
  busy(now: number) { return SIDES.some(side => this.arms[side].load !== null || now < this.arms[side].began + this.arms[side].lasts); }
  /** Ends a gesture soon. The arms do the same backward in each one, so it goes back from where it is. */
  calm(now: number) {
    const g = this.gesture;
    if (!g || g.pace > 2) return;
    if (g.sudden) { this.stop(now); return; }
    const t = (now - g.began) / 1000 * g.pace;
    g.began = now - Math.max(t, g.length - t) * 1000 / 3;
    g.pace = 3;
  }
  /** Moves on, and tells whether there is more to come, and whether anything looks different. */
  update(now: number, dt: number): { more: boolean; changed: boolean } {
    const g = this.gesture, t = g ? (now - g.began) / 1000 * g.pace : 0;
    if (g && t >= g.length) this.gesture = null;
    const pose = this.gesture ? this.gesture.at(Math.max(0, t)) : rest, goal = headOf(pose);
    let more = this.gesture !== null, changed = false;
    // The body comes first, as the hands hold on to their tiles wherever it is.
    const wanted = this.lean || (this.yields?.ride ?? 0);
    if (this.ride !== wanted || this.speed) {
      const pull = 2 / (RIDE.time * Math.max(.6, this.back / BACK)), gap = this.ride - wanted, push = (this.speed + pull * gap) * dt, fade = Math.exp(-pull * dt);
      this.ride = wanted + (gap + push) * fade;
      this.speed = (this.speed - pull * push) * fade;
      if (Math.abs(this.ride - wanted) < .0005 && Math.abs(this.speed) < .005) { this.ride = wanted; this.speed = 0; } else more = true;
      changed = true;
    }
    // It goes back with the tile, as the arm would run into the screen: so it is ahead of it on the way.
    const busy = this.leaning ? SIDES.find(side => this.arms[side].load) : undefined;
    if (busy && now >= this.arms[busy].began + this.arms[busy].lasts) {
      const load = this.arms[busy].load!;
      this.bow = Math.min(this.bowFor(load, busy), Math.max(this.bowFor(this.goal, busy), this.bowFor(load.map((one, i) => ({ ...one, position: one.position.clone().lerp(this.goal[i]!.position, BOW.ahead), quaternion: one.quaternion, scale: one.scale })), busy)));
    }
    if (this.bent !== this.bow || this.bends) {
      const pull = 2 / (BOW.time * Math.max(.6, this.back / BACK)), gap = this.bent - this.bow, push = (this.bends + pull * gap) * dt, fade = Math.exp(-pull * dt);
      this.bent = this.bow + (gap + push) * fade;
      this.bends = (this.bends - pull * push) * fade;
      if (Math.abs(this.bent - this.bow) < .0005 && Math.abs(this.bends) < .005) { this.bent = this.bow; this.bends = 0; } else more = true;
      changed = true;
    }
    if (this.yields && !this.gesture) Object.assign(goal, { yaw: .05 * this.yields.looks, gaze: 26 * this.yields.looks });
    for (const side of SIDES) {
      const arm = this.arms[side], sign = side === 'right' ? 1 : -1, s = arm.lasts ? Math.min(1, (now - arm.began) / arm.lasts) : 1, held = arm.load && this.grasp(arm.load, side), own = pose.arms[side];
      // The suction cup does not do the same backward, so it goes in from where it is when a gesture is cut short.
      const to = held?.pose ?? (this.gesture && this.gesture.pace > 2 ? { ...own, cup: Math.max(0, arm.shown.cup - dt * 8) } : own);
      const between = s < 1 ? across(arm.from, to, s, held !== null) : null, next = between ? { ...between, wrist: within(between.wrist, between.out, between.slide) } : to;
      changed ||= !same(next, arm.shown);
      arm.shown = next;
      more ||= s < 1 || held !== null;
      if (held) Object.assign(goal, { pitch: .03, yaw: -.07 * sign, swing: -.052, gaze: Math.max(-34, Math.min(34, held.x * 16)), y: 9 });
    }
    const step = 1 - Math.exp(-dt * 13);
    for (const key of HEAD) {
      const gap = goal[key] - this.head[key];
      if (gap === 0) continue;
      changed = true;
      if (Math.abs(gap) < ENOUGH[key]) this.head[key] = goal[key]; else { this.head[key] += gap * step; more = true; }
    }
    const blink = blinkAt(now / 1000, this.seat), words = this.gesture?.words ? Math.max(0, t - .6) : null;
    this.show(blink, words);
    return { more: more || blink < 1, changed: changed || blink < 1 || words !== null };
  }
  private show(blink: number, words: number | null = null) {
    const { pitch, yaw, roll, swing, lift, side, reach, sway, ...eyes } = this.head;
    this.robot.rig.pose({ pitch, yaw, roll, swing, ride: this.ride, hang: { lift: lift + BOW.up * this.bent, side, reach: reach + this.bent, sway }, arms: { right: this.arms.right.shown, left: this.arms.left.shown }, eyes: rest.eyes });
    this.robot.screen.show(eyes, blink, words);
  }
}

/** The three other players. They move only when there is a reason to, as each picture costs power. */
export class SeatRobots {
  readonly group = new THREE.Group();
  readonly players: readonly Player[];
  /** More is slower. */
  set pace(pace: number) { for (const p of this.players) p.back = BACK * pace; }
  /** The room is dark behind the black arms. */
  private look = new RobotLook(.4);
  readonly rail = this.look.rail(TRACK);
  private last = 0;
  private waits: { began: number; next: number } | null = null;
  constructor() {
    this.players = ([1, 2, 3] as const).map(seat => new Player(seat, this.look));
    this.group.add(...this.players.map(p => p.robot.group), this.rail);
    this.rail.position.y = ROBOT.y;
    this.rail.scale.setScalar(ROBOT.scale);
  }
  set leaning(on: boolean) { for (const p of this.players) p.leaning = on; }
  short(seat: Seat, tile: Placed, lift: number): number { return this.of(seat)?.short(tile, lift) ?? 0; }
  /** Lets one robot do something short. The pastime of all ends with it. */
  act(seat: Seat, motion: Motions, now: number) { const [at, length] = MOTIONS[motion]; this.wait(false, now); this.of(seat)?.act(at, length, now, 1, false, motion === 'startle'); }
  private of(seat: Seat) { return this.players[seat - 1]; }
  take(seat: Seat, ...rest: Parameters<Player['take']>) { this.of(seat)?.take(...rest); }
  release(tile: THREE.Object3D, now: number) { for (const p of this.players) p.release(tile, now); }
  /** The learner thinks, or no longer does. */
  wait(on: boolean, now: number) {
    if (on === (this.waits !== null)) return;
    this.waits = on ? { began: now, next: 0 } : null;
    if (!on) for (const p of this.players) p.calm(now);
  }
  /** When the next of the small gestures is due, while the learner thinks. */
  get due(): number | null { const w = this.waits, next = w && WAITING[w.next]; return next ? w.began + next.from * 1000 : null; }
  /** Whether nothing but small gestures is to be seen. */
  idle(now: number) { return this.waits !== null && !this.players.some(p => p.busy(now)); }
  cheer(times: number, pace: number, now: number) { this.wait(false, now); this.players.forEach((p, i) => p.act(t => SEATED.clap(t, times), clapLength(times), now + i * 90, pace, true)); }
  glad(seat: Seat, now: number) { this.wait(false, now); this.of(seat)?.act(glad, GLAD, now); }
  /** Has declared riichi, and leans over the table. The others are startled, one a little after the other. */
  ready(seat: Seat, now: number) {
    this.wait(false, now);
    for (const p of this.players) if (p.seat === seat) p.act(ready, READY, now); else if (p.free) p.act(startle, STARTLE, now + 70 * ((p.seat - seat + 4) % 4 - 1), 1, false, true);
  }
  /** Has to pay for the win of another one. */
  lost(seat: Seat, now: number) { this.wait(false, now); this.of(seat)?.act(lost, LOST, now); }
  /** Whether more is to come, and whether a new picture is needed. */
  update(now: number): { more: boolean; changed: boolean } {
    while (this.due !== null && now >= this.due) { const { seat, at, length } = WAITING[this.waits!.next++]!; const p = this.of(seat); if (p && !p.busy(now)) p.act(at, length, now); }
    // Along the rail the seats go from the left of the learner (3) to the right (1).
    for (const p of this.players) {
      const comes = p.holds ? undefined : this.players.find(q => Math.abs(q.lean) >= RIDE.from && q.seat - Math.sign(q.lean) === p.seat);
      p.yields = comes ? { ride: comes.lean * RIDE.give, looks: -Math.sign(comes.lean) } : null;
    }
    const dt = Math.min(.1, (now - this.last) / 1000), all = this.players.map(p => p.update(now, dt));
    this.last = now;
    return { more: all.some(a => a.more), changed: all.some(a => a.changed) };
  }
  dispose() { this.players.forEach(p => p.robot.dispose()); this.rail.geometry.dispose(); this.look.dispose(); }
}
