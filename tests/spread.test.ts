import { Box3, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SIZES } from '../src/core/memory';
import { LIFT, onTop, pose, turnOver, carry, type Pose } from '../src/scene/flight';
import { atSeat, RIM, SMALL, TILE } from '../src/scene/layout';
import { SeatRobots } from '../src/scene/robots';
import { spreadPlace, spreadSize, TURN, wonPlace } from '../src/scene/spread';
import { ROBOT } from '../src/scene/view';
import { SIDES } from '../src/robot/shape';
import { gap, gapToBox, HEAD, rodsOf, type Rod } from './rods';

vi.mock('../src/robot/screen', async () => {
  const { Group } = await import('three');
  return { blinkAt: () => 1, Screen: class { group = new Group(); show() {} dispose() {} } };
});
const halves = (p: Pose) => TILE.map(n => n / 2 * p.scale.x) as [number, number, number];
const boxOf = (p: Pose) => { const half = new Vector3(...halves(p)); return new Box3(half.clone().negate(), half).applyMatrix4(new Matrix4().compose(p.position, p.rotation, new Vector3(1, 1, 1))); };
const at = (place: number, size: number, open = false) => pose(spreadPlace(place, size, open), spreadSize(size));
/** Every pair that there could be at all, before every player. */
const won = [0, 1, 2, 3].flatMap(seat => Array.from({ length: 18 }, (_, n) => [false, true].map(upper => pose(wonPlace(seat as 0 | 1 | 2 | 3, n, upper), SMALL))).flat());

describe('the tiles for concentration', () => {
  it.each(SIZES)('lie apart from each other, and from all pairs that can be taken (%i)', size => {
    const tiles = Array.from({ length: size }, (_, place) => boxOf(at(place, size)));
    tiles.forEach((a, i) => tiles.slice(i + 1).forEach(b => expect(a.clone().expandByScalar(.03).intersectsBox(b)).toBe(false)));
    for (const pair of won.map(boxOf)) for (const t of tiles) expect(t.intersectsBox(pair), 'pair').toBe(false);
    for (const t of tiles) expect(t.min.y).toBeGreaterThan(0);
  });
  it('keep the pairs of each player apart, and on the cloth', () => {
    const boxes = won.slice(0, 36).map(p => boxOf(p).expandByScalar(-.0005));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => expect(a.intersectsBox(b)).toBe(false)));
    for (const b of won.map(boxOf)) for (const n of [b.min.x, b.min.z, b.max.x, b.max.z]) expect(Math.abs(n)).toBeLessThan(RIM.inner);
  });
  it('look the same turned back as before, whoever turns them', () => {
    for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) {
      const tile = new Object3D(), to = at(3, 24, true);
      turnOver(tile, to, { axis, toward: new Vector3() }, .3, 0);
      const back = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q);
      expect(back(tile.quaternion).y).toBeCloseTo(1);
      turnOver(tile, to, { axis, toward: new Vector3() }, .3, 1);
      expect(tile.position.distanceTo(to.position)).toBeLessThan(1e-9);
      expect(tile.quaternion.angleTo(to.rotation)).toBeLessThan(1e-6);
    }
  });
});

const FRAME = 1000 / 30;
describe('the robots at concentration', () => {
  /** Turns two tiles over with each robot, as soon after each other as in the game, and takes both. The smallest gaps are kept. */
  it.each([[24, 1], [36, 1], [36, 3]])('reach every tile, and touch nothing else (%i, pace %i)', (size, pace) => {
    const low: Record<string, [number, string]> = {}, note = (key: string, gap: number, where: string) => { if (gap < (low[key]?.[0] ?? 9)) low[key] = [gap, where]; };
    const worst = { first: 0, second: 0, take: 0 };
    const goal = (p: Pose) => ({ position: p.position, quaternion: p.rotation, scale: p.scale });
    for (const seat of [1, 2, 3] as const) for (let n = seat; n < size; n += pace > 1 ? 11 : 5) {
      const robots = new SeatRobots(), pair = [n, (n * 7 + 5) % size], tiles = pair.map(() => new Object3D()), open = pair.map(place => at(place, size, true));
      robots.leaning = true;
      robots.pace = pace;
      let now = 1000;
      const others = Array.from({ length: size }, (_, n) => at(n, size)).filter((_, n) => !pair.includes(n)).concat(won.filter((_, n) => n % 36 < 12));
      const solids = others.map(p => ({ p, into: new Matrix4().compose(p.position, p.rotation, new Vector3(1, 1, 1)).invert(), box: new Box3(new Vector3(...halves(p)).negate(), new Vector3(...halves(p))) }));
      const measure = (where: string, held: Object3D | null) => {
        robots.group.updateMatrixWorld(true);
        const arms = robots.players.map(p => SIDES.map(side => rodsOf(p.robot.rig, side).map(([a, b, r]): Rod => [a, b, r * ROBOT.scale])));
        const mine = robots.players[seat - 1]!.robot.rig, body = mine.bones.body!, into = body.matrixWorld.clone().invert();
        for (let n = 0; n <= 12; n++) for (const z of [-.1, .17]) {
          const p = body.localToWorld(new Vector3(-2.43 + 4.86 * n / 12, -1.38, z));
          if (Math.max(Math.abs(p.x), Math.abs(p.z)) < RIM.outer) note('screen over the rim', p.y - RIM.top, where);
          for (const s of solids) if (s.p.position.distanceTo(p) < .8) note('screen', gapToBox([p, p, 0], s.box, s.into), where);
        }
        for (const arm of arms[seat - 1]!) for (const rod of arm) {
          if (Math.min(rod[0].y, rod[1].y) < .9) for (const s of solids) if (Math.min(s.p.position.distanceTo(rod[0]), s.p.position.distanceTo(rod[1])) < .7) note('tiles', gapToBox(rod, s.box, s.into), where);
          for (const [i, other] of arms.entries()) if (i !== seat - 1) for (const b of other.flat()) if (rod[0].distanceTo(b[0]) < 3.2) note('neighbors', gap(rod, b), where);
        }
        for (const arm of arms[seat - 1]!) for (const [a, b, r] of arm.slice(1)) for (const box of HEAD) note('head', gapToBox([a, b, r / ROBOT.scale], box, into), where);
        if (!held) return;
        const back = new Matrix4().compose(held.position, held.quaternion, new Vector3(1, 1, 1)).invert(), half = new Vector3(...TILE).multiplyScalar(held.scale.x / 2), box = new Box3(half.clone().negate(), half);
        const key = where.split(' ')[0] as keyof typeof worst;
        worst[key] = Math.max(worst[key], Math.min(...SIDES.map(side => Math.max(...[0, 1, 2].map(i => box.distanceToPoint(mine.bones[`${side}.pad${i}`]!.getWorldPosition(new Vector3()).applyMatrix4(back)))))));
      };
      const go = (moved: Object3D[], ends: Pose[], show: (u: number) => void, { reach, duration }: { reach: number; duration: number }, after: number, name: string) => {
        const began = now, wait = reach * pace, lasts = duration * pace;
        show(0);
        robots.take(seat, moved, ends.map(goal), now, wait);
        for (let landed = false; now < began + wait + lasts + after; now += FRAME) {
          const u = Math.max(0, Math.min(1, (now - began - wait) / lasts));
          show(u);
          if (u === 1 && !landed) { landed = true; for (const t of moved) robots.release(t, now); }
          robots.update(now);
          measure(`${name} ${pair} by ${seat} at ${u.toFixed(2)}`, u > .4 && u < .6 ? moved.at(-1)! : null);
        }
      };
      pair.forEach((_, i) => {
        const turning = { axis: seat % 2 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1), toward: new Vector3(...atSeat(seat, 0, 0, robots.short(seat, goal(open[i]!), TURN.robot.arc + .1))) };
        go([tiles[i]!], [open[i]!], u => turnOver(tiles[i]!, open[i]!, turning, TURN.robot.arc, u), TURN.robot, i ? 700 : 120 * pace, i ? 'second' : 'first');
      });
      const ends = [false, true].map(upper => pose(wonPlace(seat, n % 9 + 6, upper), SMALL));
      go(tiles, ends, u => tiles.forEach((t, i) => carry(t, i ? { ...open[0]!, position: onTop(open[0]!) } : open[0]!, ends[i]!, LIFT, u, true)), TURN.take, 700, 'take');
      robots.dispose();
    }
    if (process.env.TELL) process.stderr.write(JSON.stringify({ size, pace, worst, low }));
    // A tile that is too far away comes to the hand, and a pair soon after it was lifted.
    for (const gap of Object.values(worst)) expect(gap).toBeLessThan(.2);
    for (const [key, [gap, where]] of Object.entries(low)) expect(gap, `${key}: ${where}`).toBeGreaterThan(key === 'tiles' ? -.012 : 0);
  }, 20_000);
});
