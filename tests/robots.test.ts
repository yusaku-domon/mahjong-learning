import { Box3, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { botCall, botThrow } from '../src/core/bot';
import { call, claim, discard, draw, newGame, nextSlot, pass, type Game, type Seat } from '../src/core/game';
import { carry, LIFT, NEXT, PAUSE, pose, REACH, type Pose } from '../src/scene/flight';
import { atSeat, handPose, meldPoses, opening, RIM, riverPose, SMALL, TILE, wallPose } from '../src/scene/layout';
import { SeatRobots, TRACK } from '../src/scene/robots';
import { ROBOT } from '../src/scene/view';
import { WAITING } from '../src/robot/motion';
import { POLE } from '../src/robot/hold';
import { SIDES } from '../src/robot/shape';
import { gap, gapToBox, HEAD, rodsOf, type Rod } from './rods';

// The face is painted on a canvas, which only a browser has.
vi.mock('../src/robot/screen', async () => {
  const { Group } = await import('three');
  return { blinkAt: () => 1, Screen: class { group = new Group(); shown: unknown[] = []; show(...all: unknown[]) { this.shown = all; } dispose() {} } };
});
const FRAME = 1000 / 60, SEATS = [0, 1, 2, 3] as const, SIDE_BY_SIDE = [[0, 1], [0, 2], [1, 2]] as const;
const rig = (robots: SeatRobots, seat: number) => robots.players[seat - 1]!.robot.rig;
function rods(robots: SeatRobots, seat: number): Rod[][] {
  robots.players[seat - 1]!.robot.group.updateMatrixWorld(true);
  return SIDES.map(side => rodsOf(rig(robots, seat), side).map(([a, b, r]): Rod => [a, b, r * ROBOT.scale]));
}
const solid = (p: Pose) => {
  const into = new Matrix4().compose(p.position, p.rotation, new Vector3(1, 1, 1)).invert(), half = TILE.map(n => n / 2 * p.scale.x) as [number, number, number];
  return { at: p.position, into, box: new Box3(new Vector3(...half).negate(), new Vector3(...half)) };
};
/** All tiles that lie on the table, by name. */
function tilesOf(game: Game): Map<string, Pose> {
  const all = new Map<string, Pose>();
  for (let slot = game.wallOffset; slot < 136; slot++) all.set('wall-' + slot, pose(wallPose(slot, opening(game)), SMALL));
  for (const seat of SEATS) {
    for (const t of game.players[seat]!.hand) all.set('tile-' + t.id, pose(handPose(game, seat, t.id), seat === 0 ? 1 : SMALL));
    for (const { id, place, size } of meldPoses(game, seat)) all.set('tile-' + id, pose(place, size));
    game.players[seat]!.river.forEach((t, i) => all.set('tile-' + t.id, pose(riverPose(seat, i, t.id, game.players[seat]!.riichi?.at), SMALL)));
  }
  return all;
}
type Step = { seat: Seat; kind: 'draw' | 'throw' | 'set'; from: Pose; to: Pose; others: Map<string, Pose> };
/** Every tile that is carried in a hand of the game, one after the other. */
function* steps(seed: number): Generator<Step> {
  for (let game = draw(newGame(seed)); game.phase !== 'finished';) {
    const before = game, was = tilesOf(before), step = (kind: Step['kind'], seat: Seat, id: number, from: Pose): Step => {
      const others = tilesOf(game), key = 'tile-' + id, to = others.get(key)!;
      others.delete(key);
      return { seat, kind, from, to, others };
    };
    if (before.phase === 'draw') {
      game = draw(before);
      if (game.phase === 'discard') yield step('draw', game.turn, game.drawnId!, was.get('wall-' + nextSlot(before))!);
    } else if (before.phase === 'discard') {
      const { id, riichi } = botThrow(before);
      game = discard(before, id, riichi);
      yield step('throw', before.turn, id, was.get('tile-' + id)!);
    } else {
      const asked = claim(before)!, option = asked.ron ? null : botCall(before, asked);
      game = option ? call(before, option) : pass(before);
      if (option) { const id = game.players[asked.seat]!.melds.at(-1)!.taken!.id; yield step('set', asked.seat, id, was.get('tile-' + id)!); }
    }
  }
}
const MOVES = { draw: { duration: 300, after: 90 }, throw: { duration: 260, after: PAUSE }, set: { duration: 380, after: 410 } } as const;
/** Plays a hand of the game at the speed of the game, and shows each picture. */
function play(seed: number, each: (robots: SeatRobots, step: Step, tile: Object3D, u: number, now: number) => void, every = 1, pace = 1, rest = 1, frame = FRAME) {
  const robots = new SeatRobots();
  robots.pace = pace;
  let now = 1000;
  for (const step of steps(seed)) {
    const duration = MOVES[step.kind].duration * (step.seat ? pace : 1), after = MOVES[step.kind].after * rest, tile = new Object3D(), began = now;
    carry(tile, step.from, step.to, LIFT, 0, true);
    const wait = step.seat ? REACH * pace : 0, goal = { position: step.to.position, quaternion: step.to.rotation, scale: step.to.scale };
    if (step.seat) robots.take(step.seat, [tile], [goal], now, wait);
    for (let n = 0, landed = false; now < began + wait + duration + after; now += frame) {
      const u = Math.max(0, Math.min(1, (now - began - wait) / duration));
      carry(tile, step.from, step.to, LIFT, u, true);
      if (u === 1 && !landed) { landed = true; robots.release(tile, now); }
      robots.update(now);
      if (n++ % every === 0) each(robots, step, tile, u, now);
    }
  }
}

/** The lowest gap of each kind, and where it is. */
class Lowest {
  readonly all: Record<string, [number, string]> = {};
  note(key: string, gap: number, where: string) { if (gap < (this.all[key]?.[0] ?? 9)) this.all[key] = [gap, where]; }
}
function measure(low: Lowest, robots: SeatRobots, others: ReadonlyMap<string, Pose>, where: string) {
  const arms = [1, 2, 3].map(seat => rods(robots, seat)), tiles = [...others].map(([name, p]) => ({ name, ...solid(p) }));
  arms.forEach(([right, left], i) => {
    const into = robots.players[i]!.robot.rig.bones.body!.matrixWorld.clone().invert();
    // The lower edge of the screen stays above the table and what lies on it.
    for (let n = 0; n <= 20; n++) for (const z of [-.1, .17]) {
      const p = robots.players[i]!.robot.rig.bones.body!.localToWorld(new Vector3(-2.43 + 4.86 * n / 20, -1.38, z));
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) < RIM.outer) low.note('screen', p.y - RIM.top, `${i + 1} ${where}`);
      for (const t of tiles) if (t.at.distanceTo(p) < .6) low.note('screen', gapToBox([p, p, 0], t.box, t.into), `${i + 1} ${t.name} ${where}`);
    }
    // The upper link begins right beside the head.
    for (const arm of [right!, left!]) for (const [a, b, r] of arm.slice(1)) for (const box of HEAD) low.note('head', gapToBox([a, b, r / ROBOT.scale], box, into), `${i + 1} ${where}`);
    for (const a of right!) for (const b of left!) low.note('own arms', gap(a, b), `${i + 1} ${where}`);
    for (const rod of [...right!, ...left!]) {
      const lowest = Math.min(rod[0].y, rod[1].y) - rod[2];
      // Only what is over the table can touch it: the shoulders are behind it, and lower.
      if (lowest < .5) for (let n = 0; n <= 20; n++) { const { x, y, z } = rod[0].clone().lerp(rod[1], n / 20); if (Math.max(Math.abs(x), Math.abs(z)) < RIM.outer + rod[2]) low.note('table', y - rod[2] - RIM.top, `${i + 1} ${where}`); }
      if (lowest < .5) for (const t of tiles) if (Math.min(t.at.distanceTo(rod[0]), t.at.distanceTo(rod[1])) < .5) low.note('tiles', gapToBox(rod, t.box, t.into), `${i + 1} ${t.name} ${where}`);
    }
  });
  for (const [i, j] of SIDE_BY_SIDE) for (const a of arms[i]!.flat()) for (const b of arms[j]!.flat()) if (a[0].distanceTo(b[0]) < 3.2) low.note('neighbors', gap(a, b), `${i + 1} and ${j + 1} ${where}`);
}
describe('the hands of the robots in the game', () => {
  // The edges of the tiles are round, and the tips of the fingers are soft.
  it.each([[2027, 1, 1], [5, 1.4, 1], [8, 2, 2], [11, 4, 4]])('touch nothing but the tile they carry (seed %i, pace %f)', (seed, pace, rest) => {
    const low = new Lowest();
    play(seed, (robots, { kind, seat, others }, _, u, now) => measure(low, robots, others, `${kind} ${seat} at ${u.toFixed(2)}, ${Math.round(now)}`), Math.ceil(4 * pace), pace, rest);
    expect(low.all.tiles![0], low.all.tiles![1]).toBeGreaterThan(-.012);
    for (const key of ['own arms', 'table', 'neighbors', 'head']) expect(low.all[key]![0], `${key} ${low.all[key]![1]}`).toBeGreaterThan(.005);
  }, 20_000);
  it('hold the tile by both sides wherever they get to, and always where it leaves or joins a hand', () => {
    let farthest = 0;
    const kinds = new Set<string>();
    play(11, (robots, { seat, kind, to, from }, tile, u, now) => {
      if (!seat || u === 0 || u === 1) return;
      robots.players[seat - 1]!.robot.group.updateMatrixWorld(true);
      const into = new Matrix4().compose(tile.position, tile.quaternion, new Vector3(1, 1, 1)).invert(), where = `${kind} ${seat} at ${u.toFixed(2)}, ${Math.round(now)}`;
      const gaps = SIDES.map(side => {
        const pads = [0, 1, 2].map(i => rig(robots, seat).bones[`${side}.pad${i}`]!.getWorldPosition(new Vector3()).applyMatrix4(into));
        const half = TILE.map(n => n / 2 * tile.scale.x) as [number, number, number], box = new Box3(new Vector3(...half).negate(), new Vector3(...half));
        return Math.max(...pads.map(p => box.distanceToPoint(p)));
      });
      const near = Math.min(...gaps) < .18;
      if (near) kinds.add(kind);
      else if (kind === 'throw') farthest = Math.max(farthest, tile.position.distanceTo(to.position));
      // It is held where the hand of the player is, and a discard is not thrown from there.
      if (kind === 'draw' && tile.position.distanceTo(to.position) < .25 || kind === 'throw' && tile.position.distanceTo(from.position) < .25) expect(near, `${where}: ${gaps}`).toBe(true);
    });
    expect([...kinds].sort()).toEqual(['draw', 'set', 'throw']);
    // A discard leaves the hand only when it is most of the way there, and is tossed the rest.
    expect(farthest).toBeLessThan(1);
  });
  it('never jump', () => {
    const names = SIDES.flatMap(side => [`${side}.hand`, `${side}.elbow`, `${side}.pad0`]), before: Vector3[][] = [[], [], []];
    let most = 0;
    play(12, (robots, { kind, seat }, _, u, now) => robots.players.forEach(({ robot: { rig: { bones } } }, i) => {
      // All of these hang on the head, so nothing else has to be brought up to date.
      bones.body!.updateWorldMatrix(true, false);
      names.forEach((name, n) => {
        const at = bones[name]!.position.clone().applyMatrix4(bones.body!.matrixWorld), was = before[i]![n], d = was ? at.distanceTo(was) : 0;
        if (!(d < .1)) expect.fail(`${d} ${i + 1} ${name}, ${kind} ${seat} at ${u.toFixed(2)}, ${Math.round(now)}`);
        most = Math.max(most, d);
        before[i]![n] = at;
      });
    }), 1, 1, 1, FRAME / 16);
    expect(most).toBeGreaterThan(.01);
  }, 20_000);
  it('carry a tile over the others, and not through them', () => {
    for (const seed of [2027, 3, 4]) play(seed, (_, { seat, kind, others }, tile, u, now) => {
      // The hand closes its gap while the tile leaves it.
      if (!seat || u < (kind === 'throw' ? .2 : .04) || u > .96) return;
      const half = TILE.map(n => n / 2 * tile.scale.x - .02) as [number, number, number], turned = new Matrix4().compose(tile.position, tile.quaternion, new Vector3(1, 1, 1));
      const corners = Array.from({ length: 8 }, (_, i) => new Vector3(i & 1 ? half[0] : -half[0], i & 2 ? half[1] : -half[1], i & 4 ? half[2] : -half[2]).applyMatrix4(turned));
      for (const [name, p] of others) if (p.position.distanceTo(tile.position) < .5) { const o = solid(p); for (const c of corners) expect(o.box.containsPoint(c.clone().applyMatrix4(o.into)), `${kind} ${seat} through ${name} at ${u.toFixed(2)}, ${Math.round(now)}`).toBe(false); }
    });
  });
  it('go back sooner in a fast game', () => {
    const rested = (pace: number) => {
      const robots = new SeatRobots(), tile = new Object3D(), { from, to } = [...steps(5)].find(s => s.seat === 2)!;
      robots.pace = pace;
      carry(tile, from, to, LIFT, 1, true);
      robots.take(2, [tile], [{ position: to.position, quaternion: to.rotation, scale: to.scale }], 1000, 100);
      for (let now = 1000; now < 1200; now += FRAME) robots.update(now);
      robots.release(tile, 1200);
      let now = 1200;
      while (now < 3000 && robots.players[1]!.busy(now)) now += 5;
      return now - 1200;
    };
    expect(rested(.6)).toBeLessThan(rested(1) * .7);
  });
  it.each([4, 1, 2, 3, 5, 6, 7, 8])('deal without a clash (seed %i)', seed => {
    const game = newGame(seed), robots = new SeatRobots(), low = new Lowest(), moves: { seat: Seat; began: number; tiles: { tile: Object3D; from: Pose; to: Pose }[]; landed: boolean; sent: boolean }[] = [];
    for (let round = 0; round < 4; round++) for (const turn of SEATS) {
      const size = round < 3 ? 4 : 1, first = round < 3 ? round * 16 + turn * 4 : 48 + turn, seat = ((game.round.dealer + turn) % 4) as Seat;
      moves.push({ seat, began: 1000 + moves.length * NEXT + (round === 3 ? 200 : 0), landed: false, sent: false, tiles: Array.from({ length: size }, (_, i) => ({
        tile: new Object3D(), from: pose(wallPose(first + i, opening(game)), SMALL), to: pose(handPose(game, seat, game.players[seat]!.hand[round * 4 + i]!.id), seat ? SMALL : 1),
      })) });
    }
    for (let now = 1000, n = 0; now < 5500; now += FRAME) {
      const lying = new Map<string, Pose>();
      for (const [i, m] of moves.entries()) {
        if (now >= m.began && !m.sent) { m.sent = true; m.tiles.forEach(t => carry(t.tile, t.from, t.to, LIFT, 0, true)); robots.take(m.seat, m.tiles.map(t => t.tile), m.tiles.map(({ to }) => ({ position: to.position, quaternion: to.rotation, scale: to.scale })), now, REACH); }
        const u = Math.max(0, Math.min(1, (now - m.began - REACH) / 250));
        m.tiles.forEach((t, j) => { carry(t.tile, t.from, t.to, LIFT, u, true); if (u === 0 || u === 1) lying.set(`${i}-${j}`, u ? t.to : t.from); });
        if (u === 1 && !m.landed) { m.landed = true; robots.release(m.tiles.at(-1)!.tile, now); }
        if (now >= m.began && u === 0) m.tiles.forEach((_, j) => lying.delete(`${i}-${j}`));
      }
      robots.update(now);
      if (n++ % 2 === 0) measure(low, robots, lying, `${Math.round(now)}`);
    }
    expect(low.all.tiles![0], low.all.tiles![1]).toBeGreaterThan(-.012);
    for (const key of ['own arms', 'table', 'neighbors', 'head']) expect(low.all[key]![0], `${key} ${low.all[key]![1]}`).toBeGreaterThan(.005);
  });
});
describe('the gestures', () => {
  const sets = [0, 40, 200].map(n => { const all = [...steps(8)]; return all[Math.min(n, all.length - 1)]!; });
  const doing = (start: (robots: SeatRobots) => void, seconds: number, every: number) => {
    const robots = new SeatRobots(), low = new Lowest();
    start(robots);
    for (let now = 1000, n = 0; now < 1000 + seconds * 1000; now += FRAME) if (robots.update(now).changed && n++ % every === 0) sets.forEach(({ others }, i) => measure(low, robots, others, `set ${i} at ${Math.round(now)}`));
    for (const [key, gap] of [['tiles', .03], ['table', .03], ['own arms', .005], ['neighbors', .1], ['head', .02], ['screen', .05]] as const) expect(low.all[key]?.[0] ?? 9, `${key} ${low.all[key]?.[1]}`).toBeGreaterThan(gap);
  };
  it('pass the time over the tiles', () => doing(robots => robots.wait(true, 1000), 60, 4), 20_000);
  it.each(SEATS)('lean over the tiles after riichi, or are startled by it (seat %i)', seat => doing(robots => robots.ready(seat, 1000), 5, 2), 20_000);
  it.each([1, 2, 3] as const)('swing for joy beside one that has lost (seat %i)', seat => doing(robots => { for (const p of robots.players) if (p.seat === seat) robots.glad(seat, 1000); else robots.lost(p.seat, 1000); }, 6, 2), 20_000);
  it('hang their arms beside the table after a loss', () => doing(robots => ([1, 2, 3] as const).forEach(seat => robots.lost(seat, 1000)), 6, 1), 20_000);
  it('leave room for the hands of the others, also when someone leans over the table', () => {
    const low = new Lowest(), leaning = new Set<Object3D>();
    play(2027, (robots, { kind, seat, others }, tile, u, now) => {
      if (kind === 'throw' && seat && u === 1 && !leaning.has(tile)) { leaning.add(tile); robots.ready(seat, now); }
      measure(low, robots, others, `${kind} ${seat} at ${u.toFixed(2)}, ${Math.round(now)}`);
    }, 4);
    expect(leaning.size).toBeGreaterThan(20);
    expect(low.all.tiles![0], low.all.tiles![1]).toBeGreaterThan(-.012);
    for (const key of ['own arms', 'table', 'neighbors', 'head']) expect(low.all[key]![0], `${key} ${low.all[key]![1]}`).toBeGreaterThan(.005);
  }, 20_000);
  it('clap over the tiles', () => doing(robots => robots.cheer(4, 1.25, 1000), 5, 1), 20_000);
});
describe('the robots by themselves', () => {
  type Shown = [{ happy: number; dots: number; lid: number; slant: number }, number, number | null];
  const face = (robots: SeatRobots, i: number) => (robots.players[i]!.robot.screen as unknown as { shown: Shown }).shown;
  /** Goes on for so many seconds, and tells for how many of them something new was to be seen. */
  const run = (robots: SeatRobots, from: number, seconds: number, each: (now: number) => void = () => {}) => {
    let busy = 0;
    for (let now = from; now < from + seconds * 1000; now += FRAME) { const { more, changed } = robots.update(now); if (changed) busy += FRAME / 1000; if (changed && !more) expect(robots.update(now).changed).toBe(false); each(now); }
    return busy;
  };
  it('need no picture while nothing happens', () => {
    const robots = new SeatRobots();
    expect(run(robots, 1000, 20)).toBe(0);
    expect(robots.due).toBe(null);
  });
  it('do something now and then while the learner thinks, and come to rest in the end', () => {
    const robots = new SeatRobots();
    robots.wait(true, 1000);
    expect(robots.due).toBe(6000);
    expect(run(robots, 1000, 4.9)).toBe(0);
    const minute = run(robots, 5900, 60);
    expect(minute).toBeGreaterThan(5);
    expect(minute).toBeLessThan(30);
    run(robots, 65_900, 180);
    expect(robots.due).toBe(null);
    expect(run(robots, 245_900, 20)).toBe(0);
  });
  it('stop soon when the learner goes on', () => {
    const robots = new SeatRobots();
    robots.wait(true, 1000);
    const { from } = WAITING.find(w => w.says === '悩む')!, deep = 1000 + (from + 2) * 1000;
    run(robots, 1000, deep / 1000 - 1);
    robots.wait(false, deep);
    expect(run(robots, deep, 4)).toBeLessThan(1.6);
    expect(robots.due).toBe(null);
  });
  describe('that think', () => {
    const { from, seat } = WAITING.find(w => w.says === '悩む')!, hand = (robots: SeatRobots) => { robots.group.updateMatrixWorld(true); return rig(robots, seat).bones['right.hand']!; };
    /** Starts to wait, and stops at a time within the thought. */
    const until = (into: number, each: (robots: SeatRobots) => void = () => {}) => { const robots = new SeatRobots(), stop = 1000 + (from + into) * 1000; robots.wait(true, 1000); run(robots, 1000, stop / 1000 - 1, () => each(robots)); return { robots, stop }; };
    it('show dots, and take the hand back without a jump whenever the learner goes on', () => {
      for (let into = .4; into < 6; into += .35) {
        let was: Vector3 | null = null, turned = new Quaternion(), dots = 0, most = 0, turns = 0;
        const look = (robots: SeatRobots) => { const at = hand(robots).getWorldPosition(new Vector3()), is = hand(robots).getWorldQuaternion(new Quaternion()); if (was) { most = Math.max(most, at.distanceTo(was)); turns = Math.max(turns, is.angleTo(turned)); } was = at; turned = is; dots = Math.max(dots, face(robots, seat - 1)[0].dots); };
        const { robots, stop } = until(into, look);
        if (into > 2.5) expect(dots).toBeGreaterThan(2.5);
        robots.wait(false, stop);
        run(robots, stop, 4, () => look(robots));
        // It goes back three times as fast.
        expect(most, `after ${into.toFixed(2)}`).toBeLessThan(.32);
        expect(turns, `after ${into.toFixed(2)}`).toBeLessThan(.7);
        expect(face(robots, seat - 1)[0].dots).toBe(0);
      }
    });
    it('do not spin the hand when something else comes up', () => {
      // A glad one raises the hand again, which is no spin but takes some turning as well.
      for (const [next, most] of [['lost', 4], ['glad', 5.5]] as const) {
        const { robots, stop } = until(2.7), was = new Quaternion(), is = new Quaternion();
        let angle = 0;
        hand(robots).getWorldQuaternion(was);
        robots[next](seat, stop);
        run(robots, stop, .6, () => { hand(robots).getWorldQuaternion(is); angle += was.angleTo(is); was.copy(is); });
        expect(angle, next).toBeLessThan(most);
      }
    });
  });
  it('draw the suction cup in softly when the learner goes on while one is bored', () => {
    const { seat, length, at } = WAITING.find(w => w.says === '退屈する')!;
    let out = 0;
    for (let into = .5; into < length; into += .1) {
      const robots = new SeatRobots(), stop = 10_000, bones = rig(robots, seat).bones;
      // How far it is from the palm.
      const cup = () => { robots.group.updateMatrixWorld(true); return bones['right.cup']!.getWorldPosition(new Vector3()).distanceTo(bones['right.hand']!.getWorldPosition(new Vector3())); }, inside = cup();
      // What came before does not matter, so it starts right here.
      robots.players[seat - 1]!.act(at, length, stop - into * 1000);
      for (let now = stop - into * 1000; now < stop; now += FRAME) robots.update(now);
      let was = cup(), most = 0;
      out = Math.max(out, was - inside);
      robots.players[seat - 1]!.calm(stop);
      for (let now = stop; now < stop + 2500; now += FRAME) { robots.update(now); const is = cup(); most = Math.max(most, Math.abs(is - was)); was = is; }
      expect(most, `after ${into.toFixed(1)}`).toBeLessThan(.08);
      expect(was).toBeCloseTo(inside, 5);
    }
    expect(out).toBeGreaterThan(.1);
  });
  it('clap for the learner with happy eyes and the words, also when they were waiting', () => {
    const robots = new SeatRobots(), happy = [0, 0, 0], words = [0, 0, 0];
    robots.wait(true, 1000);
    run(robots, 1000, 6);
    robots.cheer(4, 1.25, 7000);
    robots.wait(false, 7000);
    run(robots, 7000, 2.6, () => [0, 1, 2].forEach(i => { const [eyes, , said] = face(robots, i); happy[i] = Math.max(happy[i]!, eyes.happy); if (said !== null) words[i] = Math.max(words[i]!, said); }));
    for (const i of [0, 1, 2]) { expect(happy[i]).toBeGreaterThan(.95); expect(words[i]).toBeGreaterThan(1); }
    run(robots, 9600, 4);
    for (const i of [0, 1, 2]) expect(face(robots, i)[0].happy + Number(face(robots, i)[2] !== null)).toBe(0);
  });
  it('lower their lids after riichi and a loss, each in its own way, and open them again', () => {
    for (const [start, sign] of [['ready', 1], ['lost', -1]] as const) {
      const robots = new SeatRobots();
      robots[start](2, 1000);
      run(robots, 1000, 1.6);
      expect([0, 1, 2].map(i => face(robots, i)[0].lid > .3 && face(robots, i)[0].slant * sign > .3)).toEqual([false, true, false]);
      run(robots, 2600, 6);
      expect([face(robots, 1)[0].lid, face(robots, 1)[0].slant]).toEqual([0, 0]);
    }
  });
  it('startle the others with riichi, but none that leans over the table itself, and come back to rest', () => {
    const robots = new SeatRobots(), heads = () => { robots.group.updateMatrixWorld(true); return robots.players.map(p => p.robot.rig.bones.body!.position.clone()); }, still = heads();
    robots.ready(1, 1000);
    run(robots, 1000, .9);
    expect(heads().map((h, i) => h.y - still[i]!.y > .2 && h.z < still[i]!.z - .2)).toEqual([false, true, true]);
    robots.ready(3, 1900);
    run(robots, 1900, .9);
    expect(face(robots, 0)[0].slant).toBeGreaterThan(.3);
    expect(robots.players.map(p => p.free)).toEqual([false, false, false]);
    run(robots, 2800, 6);
    heads().forEach((h, i) => expect(h.distanceTo(still[i]!)).toBeLessThan(1e-9));
  });
  it('bring the head and the hands back softly when a startled one has to draw', () => {
    for (let into = .2; into < 4; into += .2) {
      const robots = new SeatRobots(), stop = 1000 + into * 1000, { from, to } = [...steps(5)].find(s => s.seat === 2 && s.kind === 'draw')!, tile = new Object3D();
      const places = () => { robots.group.updateMatrixWorld(true); return ['body', 'left.hand', 'right.hand'].map(b => rig(robots, 2).bones[b]!.getWorldPosition(new Vector3())); };
      robots.ready(1, 1000);
      run(robots, 1000, into);
      carry(tile, from, to, LIFT, 0, true);
      robots.take(2, [tile], [{ position: to.position, quaternion: to.rotation, scale: to.scale }], stop, REACH);
      let was = places(), most = 0;
      for (let now = stop; now < stop + REACH + 300; now += FRAME) {
        robots.update(now);
        carry(tile, from, to, LIFT, Math.max(0, Math.min(1, (now - stop - REACH) / 300)), true);
        const is = places();
        const step = Math.max(...is.map((p, i) => p.distanceTo(was[i]!)));
        most = Math.max(most, step);
        if (now < stop + 1.5 * FRAME) expect(step, `at once after ${into.toFixed(1)}`).toBeLessThan(.15);
        was = is;
      }
      // A hand that goes for a tile from rest gets to .41, and has less of a way.
      expect(most, `after ${into.toFixed(1)}`).toBeLessThan(.5);
      // The hand keeps hold of the tile, although the head is still on its way.
      expect(Math.min(...was.slice(1).map(h => Math.hypot(h.x - tile.position.x, h.z - tile.position.z))), `after ${into.toFixed(1)}`).toBeLessThan(.12);
    }
  });
  it('lets only the winner be glad', () => {
    const robots = new SeatRobots();
    robots.glad(2, 1000);
    run(robots, 1000, .8);
    expect([0, 1, 2].map(i => face(robots, i)[0].happy > .9)).toEqual([false, true, false]);
  });
});
describe('the rail on the ceiling', () => {
  const robots = new SeatRobots();
  robots.group.updateMatrixWorld(true);
  /** How far a place is from the middle of the rail, seen from above, and how the rail lies there. */
  const nearest = (p: Vector3) => TRACK.slice(1).map((b, i) => {
    const a = TRACK[i]!, x = b.x - a.x, z = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z)));
    return { off: Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t), along: new Vector3(x, 0, z).normalize() };
  }).reduce((a, b) => a.off < b.off ? a : b);
  it('runs over the carriages of all three, also when they ride, and in their direction', () => {
    for (const { robot: { group } } of robots.players) for (const ride of [-1.5, 0, 1.5]) {
      const at = robots.rail.worldToLocal(group.localToWorld(new Vector3(POLE.x + ride, 0, POLE.z))), { off, along } = nearest(at);
      expect(off).toBeLessThan(1e-6);
      expect(at.y).toBeCloseTo(0, 6);
      expect(Math.abs(along.dot(new Vector3(1, 0, 0).transformDirection(group.matrixWorld)))).toBeCloseTo(1, 6);
    }
  });
});
describe('on the rail, the robots', () => {
  const rides = (robots: SeatRobots) => robots.players.map((_, i) => rig(robots, i + 1).root.position.x), middle = (robots: SeatRobots, i: number) => rig(robots, i + 1).bones.body!.getWorldPosition(new Vector3());
  it('go toward their tile, and the neighbor that they come near to goes away from them', () => {
    let own = 0, given = 0, still = 0;
    play(2027, (robots, { seat }, tile, u) => {
      const all = rides(robots);
      for (const r of all) expect(Math.abs(r)).toBeLessThan(.45);
      if (!seat || u !== 1) return;
      const at = robots.players[seat - 1]!.robot.group.worldToLocal(tile.position.clone()).x, ride = all[seat - 1]!;
      if (Math.abs(ride) < .1) still++; else if (Math.abs(at) > 1) { own++; expect(Math.sign(ride)).toBe(Math.sign(at)); }
      all.forEach((r, i) => {
        if (i === seat - 1 || Math.abs(r) < .05 || Math.abs(ride) < .16) return;
        robots.group.updateMatrixWorld(true);
        const away = middle(robots, i).distanceTo(middle(robots, seat - 1));
        robots.players[i]!.robot.rig.root.position.x = 0;
        robots.group.updateMatrixWorld(true);
        expect(away).toBeGreaterThan(middle(robots, i).distanceTo(middle(robots, seat - 1)));
        given++;
      });
    });
    expect([own > 10, given > 3, still > 3], `${own} ${given} ${still}`).toEqual([true, true, true]);
  });
  it('come back to their places', () => {
    const robots = new SeatRobots(), tile = new Object3D(), { from, to } = [...steps(5)].filter(s => s.seat === 2).sort((a, b) => Math.abs(b.from.position.x + b.to.position.x) - Math.abs(a.from.position.x + a.to.position.x))[0]!;
    carry(tile, from, to, LIFT, .5, true);
    robots.take(2, [tile], [{ position: to.position, quaternion: to.rotation, scale: to.scale }], 1000, 100);
    for (let now = 1000; now < 1600; now += FRAME) robots.update(now);
    expect(rides(robots).filter(r => Math.abs(r) > .05)).toHaveLength(2);
    robots.release(tile, 1600);
    for (let now = 1600; now < 3600; now += FRAME) robots.update(now);
    expect(rides(robots)).toEqual([0, 0, 0]);
    expect(robots.update(3600)).toEqual({ more: false, changed: false });
  });
});
