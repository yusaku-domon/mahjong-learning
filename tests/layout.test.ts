import { describe, expect, it } from 'vitest';
import { draw, discard, newGame } from '../src/core/game';
import { atSeat, handPose, riverPose, wallPose } from '../src/scene/layout';

describe('3D table layout', () => {
  it('rotates coordinates around the center for all four seats', () => {
    const expected = [[1, 2, 3], [3, 2, -1], [-1, 2, -3], [-3, 2, 1]];
    for (const seat of [0, 1, 2, 3] as const) {
      atSeat(seat, 1, 2, 3).forEach((n, i) => expect(n).toBeCloseTo(expected[seat]![i]!));
    }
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
  it('separates the drawn tile and raises only the selected tile', () => {
    const game = draw(newGame(42, true));
    const id = game.drawnId!;
    const normal = handPose(game, 0, id);
    const selected = handPose(game, 0, id, id);
    expect(selected.position[1]).toBeGreaterThan(normal.position[1]);
    expect(handPose(game, 0, game.players[0]!.hand[0]!.id, id).position[1]).toBe(normal.position[1]);
    expect(() => handPose(game, 0, 999)).toThrow();
  });
  it('places discards in rows of six from each seat', () => {
    const first = riverPose(0, 0).position, seventh = riverPose(0, 6).position;
    expect(seventh[0]).toBeCloseTo(first[0]);
    expect(seventh[2]).toBeLessThan(first[2]);
    const game = draw(newGame(9));
    const next = discard(game, game.drawnId!);
    expect(next.players[0]!.river).toHaveLength(1);
  });
});
