import { describe, expect, it } from 'vitest';
import { countKinds, improving, isComplete, readings, shanten, waits } from '../src/core/shape';
import { kinds } from './hands';

const of = (text: string) => countKinds(kinds(text));
describe('the shape of a hand', () => {
  it('counts what is missing', () => {
    for (const [hand, missing] of [
      ['123456m234p55s111z', -1], ['123456m234p5s111z', 0], ['123456m24p55s11z1p', 1],
      ['1122m3344p5566s7z', 0], ['1122m3344p556s67z', 1], ['19m19p19s1234567z', 0], ['147m258p369s1234z', 6],
    ] as const) expect(shanten(of(hand)), hand).toBe(missing);
  });
  it('finds every wait', () => {
    for (const [hand, wait] of [
      ['123456m234p67s11z', '58s'], ['123m456p78999s11z', '69s1z'], ['123m456p12s99s111z', '3s'], ['123m456p13s99s111z', '2s'],
      ['123m456p789s111z5z', '5z'], ['123m456p22s33s111z', '23s'], ['1112345678999m', '123456789m'], ['2223456m111p222z', '13467m'],
      ['1122m3344p5566s7z', '7z'], ['19m19p19s1234567z', '19m19p19s1234567z'],
    ] as const) expect(waits(of(hand)), hand).toEqual(kinds(wait));
    expect(waits(of('123456m24p55s11z1p'))).toEqual([]);
  });
  it('does not wait for a fifth tile', () => {
    // 3333s is a triplet and a lonely tile, and all four are in the hand.
    expect(waits(of('778899m123p3333s'))).toEqual([]);
    expect(shanten(of('778899m123p3333s'))).toBe(1);
  });
  it('finds the tiles that help', () => {
    expect(improving(of('123456m23p67s11z5z'))).toEqual(kinds('14p58s'));
  });
  it('reads a hand in every way, and does not need a yaku', () => {
    expect(readings(of('111222333m456p99s'))).toHaveLength(2);
    expect(readings(of('112233m112233p55z'))).toHaveLength(1);
    expect(isComplete(of('1133m1133p1133s55z'))).toBe(true);
    expect(isComplete(of('1111m2233p4455s66z'))).toBe(false); // four of a kind are not two pairs
    expect(isComplete(of('19m19p19s12345677z'))).toBe(true);
    expect(isComplete(of('123m456p789s123z55z'))).toBe(false); // honors make no runs
    expect(isComplete(of('89m1p123456p789s55z'))).toBe(false); // and runs stay in their suit
  });
});
