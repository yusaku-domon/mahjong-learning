import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings, SPEEDS, USUAL } from '../src/store';

const keep = (value: unknown) => {
  const all = new Map([['mahjong-settings-1', JSON.stringify(value)]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => all.get(key) ?? null, setItem: (key: string, text: string) => all.set(key, text) });
};
afterEach(() => vi.unstubAllGlobals());
describe('the speed of the robots', () => {
  it('is twofold at first, and when what was kept makes no sense', () => {
    for (const kept of [{}, null, { speed: 7 }, { speed: 'quick' }, { speed: null }]) { keep(kept); expect(loadSettings().speed).toBe(2); }
  });
  it('takes over what was chosen by its former name, with the other settings', () => {
    for (const [former, speed] of [['slow', 1.5], ['normal', 2], ['fast', 4]] as const) { keep({ speed: former, tips: false }); expect(loadSettings()).toEqual({ ...USUAL, speed, tips: false }); }
  });
  it('is kept', () => {
    keep({});
    for (const speed of SPEEDS) { saveSettings({ ...USUAL, speed }); expect(loadSettings().speed).toBe(speed); }
  });
});
