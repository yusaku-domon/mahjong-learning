import type { Level } from './core/bot';
import { roundName, SEAT_NAMES, type DrawReason, type Game, type Meld, type Round, type Seat, type Tile } from './core/game';
import { faceOf } from './core/game';
import type { Options } from './core/match';

/** Words and small pieces of the page that several panels use. */
export type Draw = (face: number, last?: boolean) => string;
export const points = (n: number): string => n.toLocaleString('ja-JP').replace('-', '−');
export const change = (n: number): string => n === 0 ? '±0' : (n > 0 ? '+' : '−') + points(Math.abs(n));
export const tone = (n: number): string => n > 0 ? 'score-gain' : n < 0 ? 'score-loss' : '';
export const LENGTHS: Record<Options['length'], string> = { east: '東風戦', south: '半荘戦' };
export const LEVELS: Record<Level, string> = { easy: 'やさしい', normal: 'ふつう', hard: 'つよい' };
export const REASONS: Record<DrawReason, string> = { wall: '流局', nine: '九種九牌', winds: '四風連打', riichi: '四家立直', kans: '四槓散了' };
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const windName = ({ dealer }: Round, seat: Seat): string => '東南西北'[(seat - dealer + 4) % 4]!;
export const roundText = (round: Round): string => roundName(round) + (round.honba ? ` ${round.honba}本場` : '');
export const row = (tiles: readonly Tile[], tile: Draw): string => tiles.map(t => tile(faceOf(t))).join('');
/** The called sets of a player, each with a little space before it. */
export const meldRow = (melds: readonly Meld[], tile: Draw): string => melds.map(m => `<span class="set">${row(m.tiles, tile)}</span>`).join('');
export const button = (action: string, label: string, { strong = false, data = {}, state = '' }: { strong?: boolean; data?: Record<string, string | number>; state?: string } = {}): string =>
  `<button class="plain${strong ? ' strong' : ''}" data-action="${action}" data-key="${[action, ...Object.values(data)].join('-')}" ${Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(' ')} ${state}>${label}</button>`;
export const frame = (name: string, title: string, body: string, { aside = '', close = '閉じる' }: { aside?: string; close?: string | null } = {}): string =>
  `<section class="panel ${name}-panel" data-panel="${name}" aria-label="${title}"><header><h2>${title}</h2>${aside}${close ? button('close', close) : ''}</header>${body}</section>`;
/** What ended the hand, in one line. */
export function ending({ result }: Game): string {
  if (!result) return '';
  if (result.kind === 'win') {
    const names = result.wins.map(w => SEAT_NAMES[w.winner]).join('と');
    return result.from === null ? `${names}のツモ和了です。` : `${names}のロン和了です。${SEAT_NAMES[result.from]}が捨てた牌でした。`;
  }
  return result.mangan.length ? `${result.mangan.map(s => SEAT_NAMES[s]).join('と')}の流し満貫です。` : result.reason === 'wall' ? '流局です。山がなくなりました。' : `${REASONS[result.reason]}で流局です。`;
}
