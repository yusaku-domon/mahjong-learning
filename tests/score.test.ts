import { describe, expect, it } from 'vitest';
import { basePoints, payments, scoreOf, type Win } from '../src/core/score';
import { kinds } from './hands';

const EAST = 27, SOUTH = 28;
/** A south player in the east round wins by ron, unless told otherwise. */
const win = (hand: string, tile: string, more: Partial<Win> = {}) =>
  scoreOf({ kinds: kinds(hand), tile: kinds(tile)[0]!, tsumo: false, seatWind: SOUTH, roundWind: EAST, ...more });
const names = (hand: string, tile: string, more?: Partial<Win>) => win(hand, tile, more)?.yaku.map(y => y.name) ?? null;

describe('points', () => {
  it('follow the usual table', () => {
    const ron = (han: number, fu: number, dealer = false) => payments(basePoints(han, fu).base, dealer, false).ron;
    expect([1, 2, 3, 4].map(h => ron(h, 30))).toEqual([1000, 2000, 3900, 7700]);
    expect([1, 2, 3, 4].map(h => ron(h, 40))).toEqual([1300, 2600, 5200, 8000]);
    expect([1, 2, 3].map(h => ron(h, 50))).toEqual([1600, 3200, 6400]);
    expect([1, 2, 3].map(h => ron(h, 60))).toEqual([2000, 3900, 7700]);
    expect([1, 2, 3].map(h => ron(h, 70))).toEqual([2300, 4500, 8000]);
    expect([2, 3, 4].map(h => ron(h, 25))).toEqual([1600, 3200, 6400]);
    expect([1, 2, 3, 4].map(h => ron(h, 30, true))).toEqual([1500, 2900, 5800, 11600]);
    expect([1, 2, 3].map(h => ron(h, 40, true))).toEqual([2000, 3900, 7700]);
    expect([5, 6, 7, 8, 10, 11, 12, 13].map(h => ron(h, 30))).toEqual([8000, 12000, 12000, 16000, 16000, 24000, 24000, 32000]);
    expect([5, 6, 8, 11, 13].map(h => ron(h, 30, true))).toEqual([12000, 18000, 24000, 36000, 48000]);
  });
  it('are shared when the winner drew the tile', () => {
    const tsumo = (han: number, fu: number, dealer = false) => { const p = payments(basePoints(han, fu).base, dealer, true); return [p.child, p.dealer]; };
    expect([1, 2, 3, 4].map(h => tsumo(h, 30))).toEqual([[300, 500], [500, 1000], [1000, 2000], [2000, 3900]]);
    expect([2, 3, 4].map(h => tsumo(h, 20))).toEqual([[400, 700], [700, 1300], [1300, 2600]]);
    expect([1, 2, 3, 4].map(h => tsumo(h, 30, true)[0])).toEqual([500, 1000, 2000, 3900]);
    expect(tsumo(5, 30)).toEqual([2000, 4000]);
  });
});
describe('yaku', () => {
  it('are needed to win', () => {
    expect(win('123m456p789s11155z', '9s')?.yaku.map(y => y.name)).toEqual(['場風 東']);
    expect(win('123m456p789s33322z', '9s')).toBeNull();
    expect(win('123m456p789s33322z', '9s', { dora: [0] })).toBeNull(); // dora is no yaku
    expect(names('123m456p789s33322z', '9s', { tsumo: true })).toEqual(['門前清自摸和']);
  });
  it('tell pinfu from hands that look like it', () => {
    expect(names('123m456p234678s99p', '8s')).toEqual(['平和']);
    expect(names('123m456p234678s99p', '7s')).toBeNull(); // the middle of a run
    expect(names('123m456p234789s99p', '7s')).toBeNull(); // 8-9 waits on one side only
    expect(names('123m456p234678s22z', '8s')).toBeNull(); // the own wind as the pair
    expect(names('123m456p234678s33z', '8s')).toEqual(['平和']);
    expect(win('123m456p234678s99p', '8s')?.fu).toBe(30);
    expect(win('123m456p234678s99p', '8s', { tsumo: true })?.fu).toBe(20);
  });
  it('count the better reading', () => {
    expect(names('112233m445566p77s', '1m', { riichi: 'riichi' })).toEqual(['立直', '平和', '二盃口']);
    expect(names('1133m5577p2299s11z', '1z')).toEqual(['七対子']);
    // Three runs of 1-2-3 and not three triplets, as that is worth more.
    expect(names('111222333m99p123s', '1s')).toEqual(['平和', '一盃口', '純全帯么九']);
  });
  it('do not call a triplet closed that ron finished', () => {
    expect(names('222m444p666s88p345s', '6s')).toEqual(['断么九']);
    expect(names('222m444p666s88p345s', '5s')).toEqual(['断么九', '三暗刻']);
    expect(names('222m444p666888s55z', '8s')).toEqual(['対々和', '三暗刻']);
    expect(names('222m444p666888s55z', '8s', { tsumo: true })).toEqual(['四暗刻']);
    expect(names('222m444p666888s55z', '5z')).toEqual(['四暗刻']);
  });
  it('know the winds of the seat and the round', () => {
    expect(names('123m456p99s111222z', '1m')).toEqual(['場風 東', '自風 南']);
    expect(names('123m456p99s111333z', '1m', { seatWind: EAST })).toEqual(['自風 東', '場風 東']);
    expect(names('123m456p99789s555z', '7s')).toEqual(['役牌 白']);
  });
  it('count the fu', () => {
    const parts = (hand: string, tile: string, more?: Partial<Win>) => win(hand, tile, more)!.fuParts.map(p => p.fu);
    expect(parts('123m456p99s111222z', '1m')).toEqual([20, 10, 8, 8]);
    expect(parts('123m456p99s111222z', '1z')).toEqual([20, 10, 4, 8]);
    expect(parts('123m456p789s55566z', '2m')).toEqual([20, 10, 2, 8, 2]);
    expect(parts('234m456p678s44411z', '1z', { seatWind: EAST, riichi: 'riichi' })).toEqual([20, 10, 2, 2, 8, 2]);
    expect(win('1133m5577p2299s11z', '1z')?.fu).toBe(25);
  });
  it('add dora, and ura dora only after riichi', () => {
    expect(win('123m456p234678s99p', '8s', { dora: [17], ura: [0] })?.han).toBe(3);
    expect(win('123m456p234678s99p', '8s', { dora: [17], ura: [0], riichi: 'riichi' })?.han).toBe(5);
  });
  it('let a yakuman stand alone', () => {
    expect(names('19m19p19s12345677z', '7z', { riichi: 'riichi', dora: [33] })).toEqual(['国士無双']);
    expect(names('11123455678999m', '5m')).toEqual(['九蓮宝燈']);
    expect(names('123m456p234678s99p', '8s', { tsumo: true, first: true, seatWind: EAST })).toEqual(['天和']);
    const two = win('555666777z111m22m', '1m')!;
    expect([two.yaku[0]!.name, two.yakuman, payments(two.base, false, false).ron]).toEqual(['大三元', 1, 32000]);
    expect(win('555666777111z22z', '2z')!.yakuman).toBe(3);
  });
});
