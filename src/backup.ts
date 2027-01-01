import type { Entry } from './records';

/** The record as a file, to keep it or to take it to another device. Raise the form when an old app could not read it. */
const APP = 'mahjong-learning', FORM = 1;
/** Far more than a full record takes. */
export const MOST_BYTES = 1_000_000;

export const writeBackup = (records: readonly Entry[], at: number): string => JSON.stringify({ app: APP, form: FORM, at, records }, null, 1);
export function backupName(at: number): string {
  const d = new Date(at), two = (n: number) => String(n).padStart(2, '0');
  return `麻雀の戦績-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
}
const count = (n: unknown, most: number, least = 0): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= most;
/** An entry with what belongs in it and nothing else, or null if something is not as it should be. */
function entryFrom(value: unknown): Entry | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, at, length, level, place, points, total, hands, wins, dealt, riichi, open, gained } = value as Entry;
  const good = count(id, 2 ** 32) && count(at, 8.64e15) && (length === 'east' || length === 'south') && (level === 'easy' || level === 'normal' || level === 'hard')
    && count(place, 4, 1) && count(points, 1e7, -1e7) && Number.isFinite(total) && count(hands, 1000, 1) && [wins, dealt, riichi, open].every(n => count(n, hands)) && count(gained, 1e7);
  return good ? { id, at, length, level, place, points, total, hands, wins, dealt, riichi, open, gained } : null;
}
/** What is in a file, or null if it is not a whole record of this app. */
export function readBackup(text: string): Entry[] | null {
  let file: { app?: unknown; form?: unknown; records?: unknown } | null;
  try { file = JSON.parse(text); } catch { return null; }
  if (file?.app !== APP || file.form !== FORM || !Array.isArray(file.records)) return null;
  const all = file.records.map(entryFrom);
  return all.every(e => e !== null) ? all : null;
}
/** Both together, each match once, in the order they were played. */
export function merge(kept: readonly Entry[], more: readonly Entry[]): { all: Entry[]; added: number } {
  const ids = new Set(kept.map(e => e.id)), fresh = more.filter(e => !ids.has(e.id) && ids.add(e.id));
  return { all: [...kept, ...fresh].sort((a, b) => a.at - b.at), added: fresh.length };
}
/** Hands the file over: on a phone to where the learner sends it, and else to the downloads. Tells whether it went out. */
export async function handOver(name: string, text: string): Promise<'shared' | 'saved' | null> {
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (error) { if ((error as Error).name === 'AbortError') return null; }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'saved';
}
