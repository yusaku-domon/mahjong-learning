import { describe, expect, it } from 'vitest';
import { scoreOf } from '../src/core/score';
import { winOf, YAKU } from '../src/yaku';

describe('the list of yaku', () => {
  it.each(YAKU.map(entry => [entry.name, entry] as const))('has a hand for %s', (_, entry) => {
    const win = winOf(entry), score = scoreOf(win)!, names = entry.name.split('・');
    expect(win.kinds.length + 3 * (win.called?.length ?? 0)).toBe(14);
    const found = score.yaku.find(y => names.some(n => y.name.startsWith(n)))!;
    expect(found?.han, score.yaku.map(y => y.name).join()).toBe(win.called?.some(c => c.type !== 'closed kan') ? entry.open : entry.han);
  });
  it('tells what a yaku is worth after a call', () => {
    for (const entry of YAKU.filter(e => e.han < 13 && !e.called && e.name !== '七対子')) {
      const win = winOf(entry), sets = scoreOf(win)!.groups!.filter(g => g.type !== 'pair' && !(win.tile >= g.kind && win.tile <= g.kind + (g.type === 'run' ? 2 : 0)));
      // Any one set that is called, with the tiles of it taken out of the hand.
      const values = sets.map(g => {
        const kinds = [...win.kinds];
        for (const k of g.type === 'run' ? [g.kind, g.kind + 1, g.kind + 2] : [g.kind, g.kind, g.kind]) kinds.splice(kinds.indexOf(k), 1);
        const score = scoreOf({ ...win, kinds, called: [{ type: g.type === 'run' ? 'chi' : 'pon', kind: g.kind }], riichi: null, dora: [], ...(win.riichi ? { tsumo: false } : {}) });
        return score?.yaku.find(y => entry.name.split('・').some(n => y.name.startsWith(n)))?.han ?? 0;
      });
      if (entry.name !== '三暗刻') expect([entry.name, Math.max(...values)]).toEqual([entry.name, entry.open]);
    }
  });
});
