import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LYING, PLACES, SEATS, TABLE, TILE } from '../preview/seats';
import { bend, HOLD } from '../src/robot/arm';
import { clap, clapLength, cross, crossLength, glance, GLANCE, nod, NOD, rest, turn, waiting, type Pose } from '../src/robot/motion';
import { Rig } from '../src/robot/robot';
import { ANCHOR, BACK, BONES, joined, LINK, OUTSIDE, partsOf, SHOULDER, SIDES, SUPPORT, type Side } from '../src/robot/shape';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), rig = new Rig(), FRAME = 1 / 60, TURN = 6;
const set = (pose: Pose) => { rig.pose(pose); rig.root.updateMatrixWorld(true); };
const at = (bone: string, p = V(0, 0, 0)) => rig.bones[bone]!.localToWorld(p.clone());
/** Every motion, with its length. */
const MOTIONS: readonly (readonly [string, number, (t: number) => Pose])[] = [
  ['nod', NOD, t => nod(t)], ['glance left', GLANCE, t => glance(t, -1)], ['glance right', GLANCE, t => glance(t, 1)], ['cross', crossLength(1.8), t => cross(t)], ['clap', clapLength(4), t => clap(t, 4)],
  ...SIDES.map(side => [`turn ${side}`, TURN, (t: number) => turn(t, TURN, side, PLACES).pose] as const),
];
const through = (length: number, each: (t: number) => void, step = FRAME) => { for (let t = 0; t <= length + step / 2; t += step) each(t); };
type Rod = readonly [a: Vector3, b: Vector3, r: number];
/** How far two rods are apart; less than 0 is how deep they are in each other. */
function gap([a, b, r]: Rod, [c, d, q]: Rod): number {
  let best = Infinity;
  const near = (p: Vector3, x: Vector3, y: Vector3) => { const l = y.clone().sub(x), s = Math.max(0, Math.min(1, p.clone().sub(x).dot(l) / (l.lengthSq() || 1))); return p.distanceTo(x.clone().addScaledVector(l, s)); };
  // The distance to a rod has one lowest place along the other.
  let low = 0, high = 1;
  const f = (s: number) => near(a.clone().lerp(b, s), c, d);
  for (let i = 0; i < 30; i++) { const m = low + (high - low) / 3, n = high - (high - low) / 3; if (f(m) < f(n)) high = n; else low = m; }
  best = f((low + high) / 2);
  return best - r - q;
}
function gapToBox([a, b, r]: Rod, box: Box3, into?: Matrix4): number {
  const [p, q] = [a, b].map(v => into ? v.clone().applyMatrix4(into) : v);
  let best = Infinity;
  for (let i = 0; i <= 24; i++) best = Math.min(best, box.distanceToPoint(p!.clone().lerp(q!, i / 24)));
  return best - r;
}
/** An arm as rods: both links, the hand, and the fingers. */
function armOf(side: Side): Rod[] {
  const s = side + '.', half = LINK / 2;
  return [[at(s + 'upper', V(0, -half, 0)), at(s + 'upper', V(0, half, 0)), .095], [at(s + 'fore', V(0, -half, 0)), at(s + 'fore', V(0, half, 0)), .095], [at(s + 'elbow'), at(s + 'elbow'), .119],
    [at(s + 'hand', V(0, .05, 0)), at(s + 'hand', V(0, 0, 0)), .155], ...[0, 1, 2].flatMap((i): Rod[] => [[at(s + 'joint' + i), at(s + 'pad' + i), .05], [at(s + 'hand', V(0, -.055, 0)), at(s + 'joint' + i), .04]])];
}
const HEAD = [new Box3(V(-2.43, -1.38, -.42), V(2.43, 1.38, .17)), new Box3(V(-1.0, -1.0, -1.32), V(1.0, .66, -.3))];

describe('the shape of a robot', () => {
  const parts = partsOf();
  it('has bones for all of its parts, and is whole', () => {
    expect(new Set(parts.map(p => p.bone))).toEqual(new Set(BONES));
    const one = joined(parts), p = one.getAttribute('position');
    expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
    expect(one.index!.count / 3).toBeLessThan(50_000);
  });
  it('is the same on both sides', () => {
    for (const side of SIDES) expect(parts.filter(p => p.bone.startsWith(side)).length).toBe(parts.filter(p => p.bone.startsWith('left')).length);
  });
});
describe('an arm', () => {
  it('keeps the length of its links wherever the wrist is', () => {
    for (let x = -.5; x < 3.2; x += .37) for (let y = -2; y < 1.5; y += .41) for (let z = -.5; z < 5; z += .43) {
      const { elbow, wrist } = bend(V(x, y, z), 2.7);
      expect(elbow.distanceTo(OUTSIDE)).toBeCloseTo(LINK, 6);
      expect(elbow.distanceTo(wrist)).toBeCloseTo(LINK, 6);
    }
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
      for (const n of [end.pitch, end.yaw, end.swing, end.eyes.happy, end.eyes.gaze, end.eyes.y]) expect(Math.abs(n)).toBeLessThan(1e-6);
    }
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
  it('keeps the head on its support', () => {
    through(length, t => { set(pose(t)); expect(at('body', BACK).distanceTo(at('support', SUPPORT))).toBeLessThan(1e-9); expect(at('support').distanceTo(ANCHOR)).toBeLessThan(1e-9); }, .1);
  });
  it('keeps the arms out of each other, the head, the support and the table', () => {
    const low = { arms: 9, head: 9, support: 9, table: 9 };
    let when = 0;
    through(length, t => {
      set(pose(t));
      const [right, left] = SIDES.map(armOf) as [Rod[], Rod[]], into = rig.bones.body!.matrixWorld.clone().invert(), hold: Rod = [at('support'), at('support', SUPPORT), .17];
      for (const a of right) for (const b of left) { const g = gap(a, b); if (g < low.arms) { low.arms = g; when = t; } }
      // The upper link begins right beside the head.
      for (const a of [...right.slice(1), ...left.slice(1)]) { low.head = Math.min(low.head, ...HEAD.map(box => gapToBox(a, box, into))); low.support = Math.min(low.support, gap(a, hold)); low.table = Math.min(low.table, Math.min(a[0].y, a[1].y) - a[2] - TABLE.top); }
    }, 1 / 30);
    expect(low.arms, `at ${when}`).toBeGreaterThan(-.002);
    for (const key of ['head', 'support', 'table'] as const) expect(low[key], key).toBeGreaterThan(.02);
  });
});
describe('crossing and applause', () => it('pass over the tiles on the table', () => {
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
    const clear = (x: Rod, y: Rod) => x[0].distanceTo(y[0]) - x[0].distanceTo(x[1]) - y[0].distanceTo(y[1]) - x[2] - y[2];
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) for (const a of rods[i]!) for (const b of rods[j]!) for (const x of a) for (const y of b) if (clear(x, y) < low) low = Math.min(low, gap(x, y));
    expect(low).toBeGreaterThan(0);
  });
});
describe('waiting', () => {
  it('is still at first, then does each thing now and then, and never jumps', () => {
    for (let seat = 0; seat < 3; seat++) {
      const said = new Set<string>();
      let before = waiting(0, seat).pose.arms.right.wrist;
      through(60, t => {
        const { pose, says } = waiting(t, seat);
        if (t < 5) expect(says).toBe('待つ');
        said.add(says);
        expect(pose.arms.right.wrist.distanceTo(before)).toBeLessThan(.26);
        before = pose.arms.right.wrist;
      });
      expect([...said].sort()).toEqual(['待つ', '相手を見る', '腕を組む', '頷く'].sort());
    }
  });
});
describe('the shoulder', () => it('is where the first link begins', () => { expect(SHOULDER.x).toBeLessThan(OUTSIDE.x); }));
