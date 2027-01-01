import type { Saved } from './core/practice';

/** The hand that is being played, kept in this browser. Change the name when `Game` changes its form. */
const KEY = 'mahjong-hand-2', QUIET = 'mahjong-no-calls';
export function save(hand: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify(hand)); } catch { /* A private window may not keep anything. */ }
}
/** Whether calls are not to be offered. */
export function keepQuiet(on: boolean): void {
  try { if (on) localStorage.setItem(QUIET, '1'); else localStorage.removeItem(QUIET); } catch { /* as above */ }
}
export function isQuiet(): boolean {
  try { return localStorage.getItem(QUIET) !== null; } catch { return false; }
}
export function load(): Saved | null {
  try {
    const hand = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return hand?.game.players.length === 4 && hand.game.players.every(p => Array.isArray(p.melds)) && Array.isArray(hand.history) ? hand : null;
  } catch { return null; }
}
