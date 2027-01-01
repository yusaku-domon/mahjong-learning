import { describe, expect, it } from 'vitest';
import { backupName, merge, readBackup, writeBackup } from '../src/backup';
import type { Entry } from '../src/records';

const one: Entry = { id: 7, at: 5, length: 'east', level: 'hard', place: 2, points: 31000, total: -11.5, hands: 4, wins: 2, dealt: 1, riichi: 2, open: 2, gained: 6000 };
const two: Entry = { ...one, id: 4294967295, at: 9, length: 'south', level: 'easy', place: 4, points: -2300, total: -42.3, wins: 0, gained: 0 };
const fileOf = (records: unknown, more = {}) => JSON.stringify({ app: 'mahjong-learning', form: 1, at: 1, records, ...more });
describe('the record as a file', () => {
  it('comes back as it was written', () => {
    expect(readBackup(writeBackup([one, two], 3))).toEqual([one, two]);
    expect(readBackup(writeBackup([], 3))).toEqual([]);
  });
  it('is turned away when it is something else', () => {
    for (const text of ['', 'null', '[]', '3', '{"records":[]}', writeBackup([one], 3).slice(0, -4), fileOf([one], { app: 'other' }), fileOf([one], { form: 2 }), fileOf(null)]) expect(readBackup(text), text).toBeNull();
  });
  it('is turned away as a whole when one value is wrong', () => {
    const wrong: Record<string, unknown[]> = { id: [-1, 1.5, '7', null], at: ['<b>', -1, 9e15], length: ['west', '<img>'], level: ['', 2], place: [0, 5, 1.5], points: ['31000', 1e9], total: ['1', null], hands: [0, -1, 5000], wins: [5, -1], dealt: [5], riichi: [5], open: [5], gained: [-1, '0'] };
    expect(Object.keys(wrong).sort()).toEqual(Object.keys(one).sort());
    for (const [key, values] of Object.entries(wrong)) for (const value of values) expect(readBackup(fileOf([two, { ...one, [key]: value }])), `${key} ${value}`).toBeNull();
    for (const entry of [null, 3, 'x', []]) expect(readBackup(fileOf([entry]))).toBeNull();
  });
  it('brings nothing else along', () => {
    expect(readBackup(fileOf([{ ...one, extra: '<script>' }]))).toEqual([one]);
  });
  it('adds each match once, in the order they were played', () => {
    const late = { ...one, id: 8, at: 99 };
    expect(merge([one, late], [two, one, two])).toEqual({ all: [one, two, late], added: 1 });
    expect(merge([one], [one])).toEqual({ all: [one], added: 0 });
    expect(merge([], [two, one]).all).toEqual([one, two]);
  });
  it('has the day in its name', () => {
    expect(backupName(new Date(2027, 0, 2, 3).getTime())).toBe('麻雀の戦績-2027-01-02.json');
  });
});
