import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LYING, PLACES, SEATS, TABLE, TILE } from '../preview/seats';
import { bend, HOLD, middle } from '../src/robot/arm';
import { bored, BORED, clap, clapLength, glance, GLANCE, lost, LOST, nod, NOD, peer, PEER, ponder, PONDER, ready, READY, ride, RIDE, GLAD, glad, rest, slide, SLIDE, startle, STARTLE, turn, WAITING, wrist, WRIST, type Pose } from '../src/robot/motion';
import { Rig } from '../src/robot/robot';
import { BACK, BONES, ELBOW_CABLE, joined, LINK, OUTSIDE, partsOf, SHOULDER, shoulderAt, SIDES, WRIST_CABLE, type Side } from '../src/robot/shape';
import { gap, gapToBox, HEAD, rodsOf, type Rod } from './rods';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), rig = new Rig(), FRAME = 1 / 60, TURN = 6;
const set = (pose: Pose) => { rig.pose(pose); rig.root.updateMatrixWorld(true); };
const at = (bone: string, p = V(0, 0, 0)) => rig.bones[bone]!.localToWorld(p.clone());
/** Every motion, with its length. */
const MOTIONS: readonly (readonly [string, number, (t: number) => Pose])[] = [
  ['nod', NOD, t => nod(t)], ['glance left', GLANCE, t => glance(t, -1)], ['glance right', GLANCE, t => glance(t, 1)], ['glad', GLAD, t => glad(t)], ['slide', SLIDE, t => slide(t)], ['ride', RIDE, t => ride(t)], ['ponder', PONDER, t => ponder(t)], ['peer', PEER, t => peer(t)], ['startle', STARTLE, t => startle(t)], ['ponder left', PONDER, t => ponder(t, 'left', 1)], ['ready', READY, t => ready(t)], ['lost', LOST, t => lost(t)], ['bored', BORED, t => bored(t)], ['bored left', BORED, t => bored(t, 'left')], ['wrist', WRIST, t => wrist(t)], ['clap', clapLength(4), t => clap(t, 4)],
  ...SIDES.map(side => [`turn ${side}`, TURN, (t: number) => turn(t, TURN, side, PLACES).pose] as const),
];
const through = (length: number, each: (t: number) => void, step = FRAME) => { for (let t = 0; t <= length + step / 2; t += step) each(t); };
const armOf = (side: Side) => rodsOf(rig, side);

describe('the shape of a robot', () => {
  const parts = partsOf();
  it('has bones for all of its parts, and is whole', () => {
    expect(new Set(parts.flatMap(p => p.bones ?? p.bone))).toEqual(new Set(BONES));
    const one = joined(parts), p = one.getAttribute('position');
    expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
    expect(one.index!.count / 3).toBeLessThan(60_000);
  });
  it('is the same on both sides', () => {
    for (const side of SIDES) expect(parts.filter(p => p.bone.startsWith(side)).length).toBe(parts.filter(p => p.bone.startsWith('left')).length);
  });
});
describe('an arm', () => {
  it('has links of one length, which the tubes allow, wherever the wrist is', () => {
    for (let x = -.5; x < 3.2; x += .37) for (let y = -2; y < 1.5; y += .41) for (let z = -.5; z < 5; z += .43) {
      const { from, elbow, wrist, length } = bend(V(x, y, z), 2.7);
      expect(elbow.distanceTo(from)).toBeCloseTo(length, 6);
      expect(elbow.distanceTo(wrist)).toBeCloseTo(length, 6);
      expect(length).toBeGreaterThan(LINK.min - .02);
      expect(length).toBeLessThan(LINK.max);
    }
  });
  it('leads the first link past the screen, as far as its tube allows, wherever shoulder and wrist are', () => {
    let low = 9;
    const long: number[] = [];
    for (let slide = 0; slide <= 1; slide += .05) for (let y = -2.5; y <= 1.5; y += .5) for (let z = -.5; z <= 5; z += .5) {
      const a = shoulderAt(slide), b = middle(V(2, y, z), slide);
      low = Math.min(low, gapToBox([a, b, .105], HEAD[0]!));
      long.push(a.distanceTo(b));
    }
    expect(low).toBeGreaterThan(.01);
    // The cap of the rod stays out of the tube, and the rod does not leave it.
    expect(Math.min(...long)).toBeGreaterThan(1.24 + .25);
    expect(Math.max(...long)).toBeLessThan(1.24 + 1.34 - .1);
  });
  it('tells when a place is out of reach, and goes as near as it can', () => {
    expect(bend(V(1, -1, 12), 2.7).reached).toBe(false);
    const { reached, wrist } = bend(V(1, -1, 2), 2.7);
    expect(reached).toBe(true);
    expect(wrist.distanceTo(V(1, -1, 2))).toBeLessThan(1e-9);
  });
});
describe.each(MOTIONS)('the motion %s', (_, length, pose) => {
  it('begins and ends at rest', () => {
    for (const end of [pose(0), pose(length)]) {
      for (const side of SIDES) {
        const { wrist, ...others } = end.arms[side], { wrist: still, ...usual } = rest.arms[side];
        expect(wrist.distanceTo(still)).toBeLessThan(1e-6);
        for (const key of Object.keys(usual) as (keyof typeof usual)[]) expect(others[key], key).toBeCloseTo(usual[key], 6);
      }
      for (const n of [end.pitch, end.yaw, end.swing, end.roll ?? 0, end.ride ?? 0, ...Object.values(end.hang ?? {}), end.eyes.lid ?? 0, end.eyes.slant ?? 0, end.eyes.dots ?? 0, end.eyes.happy, end.eyes.gaze, end.eyes.y]) expect(Math.abs(n)).toBeLessThan(1e-6);
    }
  });
  it('keeps the cables of elbow and wrist clear of the joints and the screen', () => {
    through(length, t => {
      set(pose(t));
      const into = rig.bones.body!.matrixWorld.clone().invert();
      for (const side of SIDES) for (const [cable, neck, r] of [[ELBOW_CABLE, 'elbow', .021], [WRIST_CABLE, 'wrist', .0145]] as const) {
        const size = rig.bones[`${side}.${neck}`]!.scale.x, points = cable.map(n => at(`${side}.${n}`)), bolt: Rod = [at(`${side}.${neck}`, V(-.1, 0, 0)), at(`${side}.${neck}`, V(.1, 0, 0)), (neck === 'elbow' ? .095 : .084) * size];
        points.slice(1).forEach((p, i) => {
          const rod: Rod = [points[i]!, p, r * size];
          expect(gap(rod, bolt), `${side} ${neck} at ${t.toFixed(2)}`).toBeGreaterThan(.005);
          for (const box of HEAD) expect(gapToBox(rod, box, into), `${side} ${neck} and the screen at ${t.toFixed(2)}`).toBeGreaterThan(.1);
        });
      }
    });
  });
  it('never jumps, and each place is in reach', () => {
    let before: Vector3[] | null = null;
    through(length, t => {
      set(pose(t));
      expect(rig.reached, `at ${t}`).toEqual({ right: true, left: true });
      const now = BONES.map(b => at(b, V(0, .2, 0)));
      if (before) expect(Math.max(...now.map((p, i) => p.distanceTo(before![i]!))), `at ${t}`).toBeLessThan(.26);
      before = now;
    });
  });
  it('keeps the head on its support, whose rods neither leave their tubes nor run into them', () => {
    through(length, t => {
      set(pose(t));
      for (const part of ['body', 'fork']) expect(at(part, BACK).distanceTo(at('foot'))).toBeLessThan(1e-9);
      // From where the tube begins, `mouth` is its end. The rod is `long`, and its cap ends `cap` before the joint.
      for (const [from, to, mouth, long, cap] of [['high', 'firstRod', 1.06, 1.1, .42], ['knee', 'secondRod', .58, .78, .405]] as const) {
        const far = at(from).distanceTo(at(to));
        expect(far - cap, `${to} at ${t.toFixed(2)}`).toBeGreaterThan(mouth + .011);
        expect(far - long, `${to} at ${t.toFixed(2)}`).toBeLessThan(mouth - .02);
      }
      // The joint stays below the mouth of the pole.
      expect(at('drop', V(0, .54, 0)).distanceTo(at('sway'))).toBeGreaterThan(3.28 - 2.385);
    }, .05);
  });
  it('keeps the arms out of each other, the head, the support and the table', () => {
    const low = { arms: 9, head: 9, support: 9, table: 9 };
    let when = 0;
    through(length, t => {
      set(pose(t));
      const [right, left] = SIDES.map(armOf) as [Rod[], Rod[]], into = rig.bones.body!.matrixWorld.clone().invert(), holds: Rod[] = [[at('drop'), at('drop', V(0, 1, 0)), .24], [at('high'), at('hip'), .25], [at('hip', V(0, .2, 0)), at('knee'), .277], [at('knee'), at('ankle'), .2], [at('ankle'), at('foot'), .2]];
      for (const a of right) for (const b of left) { const g = gap(a, b); if (g < low.arms) { low.arms = g; when = t; } }
      // The upper link begins right beside the head.
      for (const a of [...right.slice(1), ...left.slice(1)]) { low.head = Math.min(low.head, ...HEAD.map(box => gapToBox(a, box, into))); low.support = Math.min(low.support, ...holds.map(hold => gap(a, hold))); low.table = Math.min(low.table, Math.min(a[0].y, a[1].y) - a[2] - TABLE.top); }
    }, 1 / 30);
    expect(low.arms, `at ${when}`).toBeGreaterThan(-.002);
    for (const key of ['head', 'support', 'table'] as const) expect(low[key], key).toBeGreaterThan(.02);
  });
});
describe('a robot that only moves what is new', () => it('looks the same as one that does everything for the first time', () => {
  // One thing after the other changes, and the rest stays.
  const arms = ponder(2).arms, poses: Pose[] = [rest, { ...rest, arms: { ...rest.arms, right: arms.right } }, { ...rest, arms }, { ...rest, arms, pitch: .1 }, { ...rest, arms, pitch: .1, roll: .1 }, { ...rest, arms, ride: 1 }, { ...rest, arms, swing: .05 }, { ...rest, arms, yaw: .1 },
    ...(['lift', 'side', 'reach', 'sway'] as const).map(key => ({ ...rest, arms, hang: { [key]: .1 } })), rest];
  const one = new Rig(2 / 3);
  for (const [n, pose] of poses.entries()) {
    const fresh = new Rig(2 / 3);
    for (const r of [one, fresh]) { r.pose(pose); r.root.updateMatrixWorld(true); }
    for (const b of BONES) one.bones[b]!.matrixWorld.elements.forEach((e, i) => { if (Math.abs(e - fresh.bones[b]!.matrixWorld.elements[i]!) > 1e-9) expect.fail(`${b} in pose ${n}`); });
    expect(one.reached).toEqual(fresh.reached);
  }
}));
describe('what is done in the game', () => it.each([['ponder', PONDER, ponder], ['ready', READY, ready], ['lost', LOST, lost], ['glad', GLAD, glad], ['bored', BORED, bored], ['peer', PEER, peer]] as const)('moves the arms the same backward, so that it can be cut short: %s', (_, length, pose) => {
  for (let t = 0; t <= length / 2; t += .05) for (const side of SIDES) {
    const a = pose(t).arms[side], b = pose(length - t).arms[side];
    expect(a.wrist.distanceTo(b.wrist), `at ${t}`).toBeLessThan(1e-6);
    // The suction cup of a bored one has a rhythm of its own, and is drawn in when that is cut short.
    for (const key of ['out', 'inward', 'forward', 'twist', 'open', 'flat', 'slide', ...length === BORED ? [] : ['cup'] as const] as const) expect(a[key], `${key} at ${t}`).toBeCloseTo(b[key], 6);
  }
}));
describe('gestures and applause', () => it('pass over the tiles on the table', () => {
  let low = 9;
  const boxes = [...LYING, ...Object.values(PLACES)].flatMap(p => [1, -1].map(sign => new Box3().setFromCenterAndSize(V(p.x * sign, p.y, p.z), V(TILE.w, TILE.h, TILE.d))));
  for (const [name, length, pose] of MOTIONS) if (!name.startsWith('turn')) through(length, t => { set(pose(t)); for (const rod of SIDES.flatMap(armOf)) for (const box of boxes) low = Math.min(low, gapToBox(rod, box)); }, 1 / 20);
  expect(low).toBeGreaterThan(.05);
}));
describe.each(SIDES)('a turn with the %s arm', side => {
  const sign = side === 'right' ? 1 : -1, over = (v: Vector3) => V(v.x * sign, v.y, v.z), pads = () => [0, 1, 2].map(i => at(`${side}.pad${i}`));
  it('holds the tile between the fingers from wall to river', () => {
    const seen = new Set<string>();
    through(TURN, t => {
      const now = turn(t, TURN, side, PLACES);
      set(now.pose);
      if (!now.held) return;
      seen.add(now.held);
      const tile = over(now.pose.arms[side].wrist.clone().sub(V(0, HOLD, 0)));
      // Two fingers on one side and one on the other, just touching, whatever the head does.
      pads().forEach((p, i) => { expect(Math.abs(p.z - tile.z - (i < 2 ? .305 : -.305))).toBeLessThan(1e-6); expect(Math.abs(p.x - tile.x)).toBeLessThan(.11); expect(Math.abs(p.y - tile.y)).toBeLessThan(TILE.h / 2); });
    });
    expect([...seen]).toEqual(['drawn', 'thrown']);
  });
  it('takes each tile where it lies, and puts it where it belongs', () => {
    const all: [keyof typeof PLACES, string | null][] = [];
    let before = turn(0, TURN, side, PLACES);
    through(TURN, t => {
      const now = turn(t, TURN, side, PLACES), place = (p: typeof now) => (Object.keys(PLACES) as (keyof typeof PLACES)[]).find(k => PLACES[k].distanceTo(p.pose.arms[side].wrist.clone().sub(V(0, HOLD, 0))) < .02);
      if (now.held !== before.held) all.push([place(now) ?? place(before)!, now.held]);
      before = now;
    }, 1 / 240);
    expect(all).toEqual([['wall', 'drawn'], ['drawn', null], ['chosen', 'thrown'], ['river', null]]);
  });
  it('closes the fingers before it lifts, and opens them after it has put down', () => {
    let before = turn(0, TURN, side, PLACES), changes = 0;
    through(TURN, t => {
      const now = turn(t, TURN, side, PLACES);
      if (now.held !== before.held) { changes++; for (const one of [now, before]) expect(one.pose.arms[side].open, `at ${t}`).toBeLessThan(.02); }
      before = now;
    }, 1 / 240);
    expect(changes).toBe(4);
  });
  it('moves no other tile', () => {
    let low = 9;
    const boxes = (tiles: readonly Vector3[]) => tiles.map(p => new Box3().setFromCenterAndSize(over(p), V(TILE.w + .02, TILE.h + .02, TILE.d + .03)));
    through(TURN, t => {
      const { pose, held, drawn, thrown } = turn(t, TURN, side, PLACES);
      set(pose);
      const others = boxes([...LYING, ...(drawn ? [PLACES.drawn] : []), ...(thrown ? [PLACES.river] : [])]), tile = held && boxes([pose.arms[side].wrist.clone().sub(V(0, HOLD, 0))])[0]!;
      if (tile) for (const box of others) expect(tile.intersectsBox(box), `tile at ${t}`).toBe(false);
      for (const rod of armOf(side)) for (const box of others) low = Math.min(low, gapToBox(rod, box));
    }, 1 / 30);
    expect(low).toBeGreaterThan(-.03);
  });
});
describe('three robots', () => {
  it('keep out of each other, whatever each of them does', () => {
    // Everything that an arm or a head ever reaches, seen from above, for each seat.
    const places = SEATS.map(({ at: [x, y, z], turn: angle, side }) => ({ into: new Matrix4().makeRotationY(angle).setPosition(x, y, z), side }));
    const poses = MOTIONS.filter(([name]) => !name.startsWith('turn')).flatMap(([, length, pose]) => { const all: Pose[] = []; through(length, t => all.push(pose(t)), .12); return all; });
    const turns = (side: Side) => { const all: Pose[] = []; through(TURN, t => all.push(turn(t, TURN, side, PLACES).pose), .12); return all; };
    const rods = places.map(({ into, side }) => [...poses, ...turns(side)].map(pose => {
      set(pose);
      // The links, elbow and hand of both arms, and the head as a thick rod.
      return [...SIDES.flatMap(one => armOf(one).slice(0, 4)), [at('body', V(-1.1, 0, -.1)), at('body', V(1.1, 0, -.1)), 1.5] as Rod].map(([a, b, r]): Rod => [a.applyMatrix4(into), b.applyMatrix4(into), r]);
    }));
    let low = 9;
    // Far enough apart to need no closer look.
    const ball = (all: readonly Rod[]) => { const middle = all.flatMap(([a, b]) => [a, b]).reduce((sum, p) => sum.add(p), V(0, 0, 0)).divideScalar(all.length * 2); return { all, middle, r: Math.max(...all.map(([a, b, r]) => Math.max(a.distanceTo(middle), b.distanceTo(middle)) + r)) }; };
    const balls = rods.map(poses => poses.flatMap(pose => [pose.slice(0, 4), pose.slice(4, 8), pose.slice(8)].map(ball)));
    const clear = (x: Rod, y: Rod) => x[0].distanceTo(y[0]) - x[0].distanceTo(x[1]) - y[0].distanceTo(y[1]) - x[2] - y[2];
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) for (const a of balls[i]!) for (const b of balls[j]!) if (a.middle.distanceTo(b.middle) - a.r - b.r < low) for (const x of a.all) for (const y of b.all) if (clear(x, y) < low) low = Math.min(low, gap(x, y));
    expect(low).toBeGreaterThan(0);
  });
});
describe('waiting', () => it('begins with a rest, and then has one robot after the other do something, less and less often', () => {
  expect(WAITING[0]!.from).toBeGreaterThanOrEqual(5);
  const pauses = WAITING.slice(1).map((w, i) => w.from - WAITING[i]!.from - WAITING[i]!.length);
  pauses.forEach((p, i) => expect(p).toBeGreaterThan(pauses[i - 1] ?? 2));
  expect(new Set(WAITING.map(w => w.seat + w.says)).size).toBe(15);
  WAITING.slice(1).forEach((w, i) => expect(w.seat).not.toBe(WAITING[i]!.seat));
}));
describe('the shoulder', () => it('is where the first link begins', () => { expect(SHOULDER.x).toBeLessThan(OUTSIDE.x); }));
