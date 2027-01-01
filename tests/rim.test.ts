import { describe, expect, it } from 'vitest';
import { RIM } from '../src/scene/layout';
import { rimGeometry } from '../src/scene/rim';

describe('the wooden frame', () => {
  const { position, normal, uv } = rimGeometry().attributes;
  const points = Array.from({ length: position!.count }, (_, i) => i);
  const out = (i: number) => Math.max(Math.abs(position!.getX(i)), Math.abs(position!.getZ(i)));

  it('faces up on top and away from the table outside, to be seen', () => {
    const top = points.filter(i => position!.getY(i) > RIM.top - .001 && out(i) > RIM.inner + .1 && out(i) < RIM.outer - .15);
    expect(top.length).toBeGreaterThan(100);
    for (const i of top) expect(normal!.getY(i)).toBeGreaterThan(.9);
    const outside = points.filter(i => position!.getY(i) < -.1 && position!.getY(i) > -.21 && out(i) > RIM.outer - .01);
    expect(outside.length).toBeGreaterThan(20);
    for (const i of outside) expect(position!.getX(i) * normal!.getX(i) + position!.getZ(i) * normal!.getZ(i)).toBeGreaterThan(0);
  });
  it('closes all the way round and stays between the cloth and its outer side', () => {
    const at = new Map<string, { times: number; corner: boolean }>();
    for (const i of points) {
      expect(out(i)).toBeLessThan(RIM.outer + .001);
      const [x, y, z] = [position!.getX(i), position!.getY(i), position!.getZ(i)];
      const key = [x, y, z].map(n => (n + 9).toFixed(4)).join();
      at.set(key, { times: (at.get(key)?.times ?? 0) + 1, corner: Math.abs(Math.abs(x) - Math.abs(z)) < 1e-4 });
    }
    // Neighboring boards share the points of the joint, and no others.
    const corners = [...at.values()].filter(p => p.corner);
    expect(corners.length).toBeGreaterThan(40);
    for (const p of at.values()) expect(p.times).toBe(p.corner ? 2 : 1);
  });
  it('gives each of the four boards its own piece of the grain', () => {
    const each = points.length / 4;
    const first = [0, 1, 2, 3].map(k => `${uv!.getX(k * each + 5).toFixed(3)} ${uv!.getY(k * each + 5).toFixed(3)}`);
    expect(new Set(first).size).toBe(4);
    for (const i of points) for (const n of [uv!.getX(i), uv!.getY(i)]) { expect(n).toBeGreaterThanOrEqual(-.0001); expect(n).toBeLessThanOrEqual(1.0001); }
  });
});
