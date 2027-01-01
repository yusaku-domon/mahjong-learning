import { describe, expect, it } from 'vitest';
import { scoreOf, type Called, type Win } from '../src/core/score';
import { countKinds, shanten, waits } from '../src/core/shape';
import { kinds } from './hands';

const k = (tile: string) => kinds(tile)[0]!;
describe('the score of an open hand', () => {
  const win = (hand: string, tile: string, called: Called[], more: Partial<Win> = {}) => scoreOf({ kinds: kinds(hand), called, tile: k(tile), tsumo: false, seatWind: 28, roundWind: 27, ...more });
  const names = (...a: Parameters<typeof win>) => win(...a)?.yaku.map(y => y.name + y.han) ?? null;
  const chi = (low: string): Called => ({ type: 'chi', kind: k(low) }), pon = (t: string): Called => ({ type: 'pon', kind: k(t) });
  it('loses what needs a closed hand', () => {
    expect(names('123m456p22s78s9s', '9s', [chi('1p')])).toBeNull(); // no pinfu
    expect(names('123123m22s', '3m', [chi('4p'), chi('7p')])).toBeNull(); // no pure double run
    expect(names('234m456p22s', '2m', [chi('6s'), chi('3p')], { tsumo: true })).toEqual(['断么九1']); // no closed tsumo
  });
  it('counts one less for some', () => {
    expect(names('123p123s99m789s', '9s', [chi('1m')])).toEqual(['三色同順1', '純全帯么九2']);
    expect(names('456m789m234s55p', '9m', [chi('1m')])).toEqual(['一気通貫1']);
    expect(names('456m345m99m', '3m', [chi('1m'), pon('5z')])).toEqual(['混一色2', '役牌 白1']);
    expect(names('456m345m99m', '3m', [chi('1m'), chi('7m')])).toEqual(['清一色5', '一気通貫1']);
  });
  it('counts the fu of called sets and kans', () => {
    const fu = (...a: Parameters<typeof win>) => win(...a)!.fuParts.map(p => p.fu);
    expect(fu('456m345m99m', '3m', [pon('5z'), chi('1p')])).toEqual([20, 4]);
    expect(fu('456m345m99m', '3m', [pon('5z'), { type: 'kan', kind: k('2p') }])).toEqual([20, 4, 8]);
    expect(fu('456m345m99m', '3m', [pon('5z'), { type: 'closed kan', kind: k('1z') }])).toEqual([20, 4, 32]);
    expect(win('234m678s55p345p', '3p', [chi('2p')])!.fu).toBe(30);
  });
  it('knows the yaku of kans', () => {
    const closed = (t: string): Called => ({ type: 'closed kan', kind: k(t) });
    expect(names('234m55p678s', '8s', [closed('2s'), closed('9p')], { riichi: 'riichi' })).toEqual(['立直1']);
    expect(names('234m55p', '4m', [closed('2s'), closed('9p'), closed('1m')])).toEqual(['三暗刻2', '三槓子2']);
    expect(names('11z', '1z', [closed('2s'), pon('9p'), closed('1m'), { type: 'kan', kind: 3 }])).toEqual(['対々和2', '三槓子2']);
    expect(win('11z', '1z', [closed('2s'), closed('9p'), closed('1m'), { type: 'kan', kind: 3 }])!.yaku.map(y => y.name)).toEqual(['四槓子']);
    expect(names('234m55p678s345s789p', '9p', [], { robbed: true })).toEqual(['槍槓1', '平和1']);
    expect(names('234m55p678s', '8s', [pon('9p'), chi('1m')], { tsumo: true, afterKan: true })).toEqual(['嶺上開花1']);
  });
});
describe('the shape next to called sets', () => {
  it('needs fewer sets', () => {
    expect(shanten(countKinds(kinds('234m55p67s')))).toBe(0);
    expect(waits(countKinds(kinds('234m55p67s')))).toEqual([k('5s'), k('8s')]);
    expect(waits(countKinds(kinds('5z')))).toEqual([k('5z')]);
  });
  it('does not wait for tiles that all lie in called sets', () => {
    const most = Array.from({ length: 34 }, (_, kind) => kind === k('5s') || kind === k('8s') ? 0 : 4);
    expect(waits(countKinds(kinds('234m55p67s')), most)).toEqual([]);
    expect(waits(countKinds(kinds('234m55p67s')), most.map((n, kind) => kind === k('8s') ? 1 : n))).toEqual([k('8s')]);
  });
});
