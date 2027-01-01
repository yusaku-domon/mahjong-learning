import { describe, expect, it } from 'vitest';
import { letters, tileArt } from '../src/tile-art';

const times = (text: string, part: string) => text.split(part).length - 1;
describe('drawings of the tiles', () => {
  it('draws as many circles and bamboo as the number says', () => {
    for (let n = 1; n <= 9; n++) expect(times(tileArt(8 + n), '<circle')).toBe(n * 3);
    for (let n = 2; n <= 9; n++) expect(times(tileArt(17 + n), 'rotate(')).toBe(n);
    expect(tileArt(18)).not.toContain('rotate(');
  });
  it('draws 7 bamboo with one on top of two rows of three', () => {
    const places = [...tileArt(24).matchAll(/translate\((\d+) (\d+)\)/g)].map(m => m[2]);
    expect(places.filter(y => y === places[0])).toHaveLength(1);
    expect(new Set(places).size).toBe(3);
  });
  it('writes the traditional five, colors the dragons and leaves the white one unmarked', () => {
    expect(letters(4).map(l => l.text)).toEqual(['伍', '萬']);
    expect(letters(0).map(l => l.text)).toEqual(['一', '萬']);
    expect(tileArt(31)).toBe('');
    expect(new Set([30, 32, 33].map(k => letters(k)[0]!.color)).size).toBe(3);
    for (let k = 9; k < 27; k++) expect(letters(k)).toEqual([]);
  });
  it('has a different drawing for each kind, inside the tile', () => {
    expect(new Set(Array.from({ length: 34 }, (_, k) => tileArt(k))).size).toBe(34);
    for (let k = 9; k < 18; k++) for (const [, x, y, r] of tileArt(k).matchAll(/cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)) {
      expect(+x! - +r!).toBeGreaterThan(2); expect(+x! + +r!).toBeLessThan(58);
      expect(+y! - +r!).toBeGreaterThan(2); expect(+y! + +r!).toBeLessThan(78);
    }
  });
});
