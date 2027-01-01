import type { Saved } from './core/practice';

/** The hand that is being played, kept in this browser. Change the name when `Game` changes its form. */
const KEY = 'mahjong-hand-1';
export function save(hand: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify(hand)); } catch { /* A private window may not keep anything. */ }
}
export function load(): Saved | null {
  try {
    const hand = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return hand?.game.players.length === 4 && Array.isArray(hand.history) ? hand : null;
  } catch { return null; }
}
