import type { Level } from './core/bot';
import { standings, type Match, type Options } from './core/match';

/** One finished match, as the learner played it. */
export type Entry = Readonly<{
  id: number; at: number; length: Options['length']; level: Level; place: number; points: number; total: number;
  /** In how many hands the learner played, won, threw the tile that another won with, declared riichi, and called. */
  hands: number; wins: number; dealt: number; riichi: number; open: number;
  /** What the won hands brought, in all. */
  gained: number;
}>;
export function entryOf(match: Match, at: number): Entry {
  const { place, points, total } = standings(match).find(s => s.seat === 0)!, { played } = match, { length, level } = match.options;
  const won = played.flatMap(({ result }) => result.kind === 'win' ? result.wins.filter(w => w.winner === 0) : []);
  return {
    id: match.seed, at, length, level, place, points, total, hands: played.length, wins: won.length,
    dealt: played.filter(({ result }) => result.kind === 'win' && result.from === 0).length,
    riichi: played.filter(p => p.riichi.includes(0)).length, open: played.filter(p => p.open.includes(0)).length,
    gained: won.reduce((sum, w) => sum + w.changes[0]!, 0),
  };
}
export type Summary = Readonly<{ matches: number; places: readonly number[]; place: number; total: number; hands: number; wins: number; dealt: number; riichi: number; open: number; gained: number }>;
/** All matches together. The shares of hands are between 0 and 1. */
export function summaryOf(entries: readonly Entry[]): Summary | null {
  if (!entries.length) return null;
  const sum = (of: (e: Entry) => number) => entries.reduce((n, e) => n + of(e), 0), hands = sum(e => e.hands), wins = sum(e => e.wins);
  return {
    matches: entries.length, places: [1, 2, 3, 4].map(n => entries.filter(e => e.place === n).length), place: sum(e => e.place) / entries.length,
    total: Math.round(sum(e => e.total) * 10) / 10, hands, wins: wins / hands, dealt: sum(e => e.dealt) / hands, riichi: sum(e => e.riichi) / hands, open: sum(e => e.open) / hands,
    gained: wins ? Math.round(sum(e => e.gained) / wins) : 0,
  };
}
