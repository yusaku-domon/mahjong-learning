import type { Options, Match } from './core/match';
import type { Saved } from './core/practice';
import type { Entry } from './records';

/** What is being played, kept in this browser: a hand, and the match that it belongs to. Change the name when its form changes. */
export type Session = Readonly<{ match: Match | null; hand: Saved; autoWin: boolean; quiet: boolean }>;
/** How many times as fast as at leisure the robots play. */
export const SPEEDS = [1, 1.5, 2, 3, 4] as const;
export type Speed = typeof SPEEDS[number];
/** What the speeds were called before. */
const FORMER: Readonly<Record<string, Speed>> = { slow: 1.5, normal: 2, fast: 4 };
export const speedOf = (kept: unknown): Speed => SPEEDS.find(s => s === Number(kept)) ?? FORMER[String(kept)] ?? USUAL.speed;
export type Settings = Readonly<{ readings: boolean; tips: boolean; deal: boolean; speed: Speed; options: Options }>;
export const USUAL: Settings = { readings: true, tips: true, deal: true, speed: 2, options: { length: 'east', level: 'normal', rules: { red: false, doubleRon: false } } };
const SESSION = 'mahjong-game-1', SETTINGS = 'mahjong-settings-1', RECORDS = 'mahjong-records-1';
const MOST_RECORDS = 500;

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
/** Tells whether it was kept. */
function write(key: string, value: unknown): boolean {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; /* A private window may not keep anything. */ }
}
export function loadSession(): Session | null {
  const kept = read<Session>(SESSION), game = kept?.hand?.game;
  return game?.players?.length === 4 && game.players.every(p => Array.isArray(p.melds)) && Array.isArray(kept!.hand.history) && (!kept!.match || Array.isArray(kept!.match.played)) ? kept : null;
}
export const saveSession = (session: Session | null): boolean => write(SESSION, session);
/** What is missing or unknown is as usual. */
export function loadSettings(): Settings {
  const kept = read<Partial<Settings>>(SETTINGS) ?? {}, options = { ...USUAL.options, ...kept.options };
  return { ...USUAL, ...kept, speed: speedOf(kept.speed), options: { ...options, rules: { ...USUAL.options.rules, ...options.rules } } };
}
export const saveSettings = (settings: Settings): boolean => write(SETTINGS, settings);
export function loadRecords(): Entry[] {
  const kept = read<Entry[]>(RECORDS);
  return Array.isArray(kept) ? kept : [];
}
/** Adds a match once, however often its end is looked at. */
export function addRecord(entry: Entry): void {
  const kept = loadRecords();
  if (!kept.some(e => e.id === entry.id)) saveRecords([...kept, entry]);
}
export const saveRecords = (entries: readonly Entry[]): boolean => write(RECORDS, entries.slice(-MOST_RECORDS));
export const clearRecords = (): boolean => write(RECORDS, null);
