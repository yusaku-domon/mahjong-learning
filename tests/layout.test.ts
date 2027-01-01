import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { discard, doraIndicator, draw, newGame, type Seat } from '../src/core/game';
import { atSeat, handPose, INDICATOR_SLOT, riverPose, wallPose } from '../src/scene/layout';
import { aim, ROBOT } from '../src/scene/view';

const seats: Seat[] = [0, 1, 2, 3];
/** Turns from one place to the next, seen from above; negative is clockwise. */
const turnBetween = (a: number, b: number) => {
  const angle = (slot: number) => { const [x, , z] = wallPose(slot).position; return Math.atan2(x, z); };
  return ((angle(b) - angle(a) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
};

describe('3D table layout', () => {
  it('rotates coordinates around the center for all four seats', () => {
    const expected = [[1, 2, 3], [3, 2, -1], [-1, 2, -3], [-3, 2, 1]];
    for (const seat of seats) atSeat(seat, 1, 2, 3).forEach((n, i) => expect(n).toBeCloseTo(expected[seat]![i]!));
  });
  it('places 136 wall tiles in 68 two-high stacks', () => {
    const stacks = new Set<string>();
    for (let i = 0; i < 136; i += 2) {
      const upper = wallPose(i), lower = wallPose(i + 1);
      expect(upper.position[0]).toBeCloseTo(lower.position[0]);
      expect(upper.position[2]).toBeCloseTo(lower.position[2]);
      expect(upper.position[1]).toBeGreaterThan(lower.position[1]);
      stacks.add(upper.position.filter((_, j) => j !== 1).map(n => n.toFixed(3)).join(','));
    }
    expect(stacks.size).toBe(68);
    expect(() => wallPose(136)).toThrow();
  });
  it('draws the wall clockwise all the way round', () => {
    for (let slot = 0; slot < 134; slot += 2) expect(turnBetween(slot, slot + 2)).toBeLessThan(0);
  });
  it('shows the indicator on top of the third pile from the break', () => {
    expect(Math.floor((135 - INDICATOR_SLOT) / 2)).toBe(2);
    expect(wallPose(INDICATOR_SLOT).position[1]).toBeGreaterThan(wallPose(INDICATOR_SLOT + 1).position[1]);
    const up = Array.from({ length: 136 }, (_, slot) => slot).filter(slot => wallPose(slot).lean < 0);
    expect(up).toEqual([INDICATOR_SLOT]);
    const game = newGame(5);
    expect(doraIndicator(game)).toBe(game.dead[INDICATOR_SLOT - 122]);
  });
  it('separates the drawn tile, keeps the hand in the middle and raises only the selected tile', () => {
    const game = draw(newGame(42, true)), id = game.drawnId!;
    const xs = game.players[0]!.hand.map(t => handPose(game, 0, t.id).position[0]).sort((a, b) => a - b);
    expect(xs[13]! - xs[12]!).toBeGreaterThan(xs[12]! - xs[11]! + .1);
    expect(xs[0]! + xs[13]!).toBeCloseTo(0);
    expect(handPose(game, 0, id, id).position[1]).toBeGreaterThan(handPose(game, 0, id).position[1]);
    const other = game.players[0]!.hand[0]!.id;
    expect(handPose(game, 0, other, id).position[1]).toBe(handPose(game, 0, other).position[1]);
    expect(() => handPose(game, 0, 999)).toThrow();
  });
  it('starts the discards next to the center, in rows of six toward the player', () => {
    const first = riverPose(0, 0).position, sixth = riverPose(0, 5).position, seventh = riverPose(0, 6).position;
    expect(sixth[2]).toBeCloseTo(first[2]);
    expect(sixth[0]).toBeGreaterThan(first[0]);
    expect(seventh[0]).toBeCloseTo(first[0]);
    expect(seventh[2]).toBeGreaterThan(first[2]);
  });
  it('never lets discards touch each other or the wall', () => {
    const boxes = seats.flatMap(seat => Array.from({ length: 18 }, (_, i) => {
      const [x, , z] = riverPose(seat, i).position, side = seat % 2 === 1, w = side ? .27 : .215, d = side ? .215 : .27;
      return [x - w / 2, z - d / 2, x + w / 2, z + d / 2] as const;
    }));
    boxes.forEach((a, i) => {
      expect(Math.max(...a.map(Math.abs))).toBeLessThan(1.79 - .11);
      for (const b of boxes.slice(i + 1)) expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false);
    });
  });
});

describe('the view from the seat', () => {
  const sizes = [[844, 390], [844, 330], [667, 320], [932, 430], [1180, 720], [1512, 860]] as const;
  for (const [width, height] of sizes) it(`shows the whole hand and the far side at ${width}x${height}`, () => {
    const camera = new PerspectiveCamera(), margins = { side: 78, top: 6, bottom: 32 };
    aim(camera, width, height, margins);
    const at = (x: number, y: number, z: number) => {
      const p = new Vector3(x, y, z).project(camera);
      return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height };
    };
    const game = draw(newGame(1, true));
    const xs = game.players[0]!.hand.map(t => at(...handPose(game, 0, t.id).position).x).sort((a, b) => a - b);
    expect(xs[0]!).toBeGreaterThan(64 + 18);
    expect(xs[13]!).toBeLessThan(width - 64 - 18);
    expect(xs[1]! - xs[0]!).toBeGreaterThan(width >= 800 ? 40 : 33);
    expect(at(0, ROBOT.head, -ROBOT.z).y).toBeGreaterThanOrEqual(5);
    for (const x of [-ROBOT.z, ROBOT.z]) {
      expect(at(x, ROBOT.head, 0).y).toBeGreaterThanOrEqual(5);
      expect(Math.abs(at(x, ROBOT.head, 0).x - width / 2)).toBeLessThan(width / 2 - 78);
    }
    expect(at(0, 0, 2.34).y).toBeCloseTo(height - 32, 0);
  });
  it('sees each of the own discards over the hand', () => {
    const camera = new PerspectiveCamera();
    aim(camera, 844, 390, { side: 78, top: 6, bottom: 32 });
    const top = (p: readonly [number, number, number]) => new Vector3(p[0], p[1] + .22, p[2]).project(camera).y;
    let game = newGame(1, true);
    game = draw(game);
    const handTop = top(handPose(game, 0, game.players[0]!.hand[0]!.id).position);
    for (let i = 0; i < 18; i++) {
      const [x, y, z] = riverPose(0, i).position;
      expect(new Vector3(x, y, z + .135).project(camera).y).toBeGreaterThan(handTop);
    }
    expect(discard(game, game.drawnId!).players[0]!.river).toHaveLength(1);
  });
});
