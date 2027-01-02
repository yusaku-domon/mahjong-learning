import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings, speedOf, SPEED, SPEEDS, USUAL } from '../src/store';

const keep = (value: unknown) => {
  const all = new Map([['mahjong-settings-1', JSON.stringify(value)]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => all.get(key) ?? null, setItem: (key: string, text: string) => all.set(key, text) });
};
afterEach(() => vi.unstubAllGlobals());
describe('the speed of the robots', () => {
  it('is twofold at first, and when what was kept makes no sense', () => {
    for (const kept of [{}, null, { speed: 'quick' }, { speed: NaN }, { speed: null }]) { keep(kept); expect(loadSettings().speed).toBe(2); }
  });
  it('takes over what was chosen by its former name, with the other settings', () => {
    for (const [former, speed] of [['slow', 1.5], ['normal', 2], ['fast', 2]] as const) { keep({ speed: former, tips: false }); expect(loadSettings()).toEqual({ ...USUAL, speed, tips: false }); }
  });
  it('stays between half and twofold, at a step of the slider', () => {
    for (const [asked, speed] of [[4, 2], [3, 2], [2.05, 2], [.45, .5], [0, .5], [-1, .5], [1.26, 1.25], [1.23, 1.25], [1.1 + .05, 1.15]] as const) { expect(speedOf(asked)).toBe(speed); keep({ speed: asked }); expect(loadSettings().speed).toBe(speed); }
  });
  it('reaches each step once, both ways', () => {
    const up = [SPEED.min as number], down = [SPEED.max as number];
    while (up.at(-1)! < SPEED.max && up.length < 99) up.push(speedOf(up.at(-1)! + SPEED.step));
    while (down.at(-1)! > SPEED.min && down.length < 99) down.push(speedOf(down.at(-1)! - SPEED.step));
    expect(up).toHaveLength(31);
    expect(down.reverse()).toEqual(up);
    for (const speed of SPEEDS) expect(up).toContain(speed);
  });
  it('is kept', () => {
    keep({});
    for (const speed of [...SPEEDS, 1.35]) { saveSettings({ ...USUAL, speed }); expect(loadSettings().speed).toBe(speed); }
  });
});
