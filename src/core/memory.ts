import type { Seat } from './game';

/** Concentration with the tiles of mahjong: two at a time are turned over, and a pair is taken. Nothing here needs to know mahjong. */
export type Size = 24 | 36;
export const SIZES: readonly Size[] = [24, 36];
export const COLUMNS = 6;
export type Wits = 'easy' | 'normal' | 'hard';
export type Board = Readonly<{
  seed: number; wits: Wits;
  /** The picture in each place. */
  kinds: readonly number[];
  /** Who has taken the tile of each place, and as which of all pairs. */
  taken: readonly (Readonly<{ seat: Seat; pair: number }> | null)[];
  turn: Seat;
  /** The places that are turned over now, at most two. */
  open: readonly number[];
  /** Every place that was ever turned over, in turn. That is all that anybody can know. */
  shown: readonly number[];
  /** How many pairs the player in turn has taken in a row. */
  streak: number;
}>;
/** The white dragon stays out: its face is blank, and would look as if the tile was not drawn yet. */
const BLANK = 31;
const KINDS = Array.from({ length: 34 }, (_, kind) => kind).filter(kind => kind !== BLANK);

/** A number from 0 to 1 that is always the same for the same numbers. */
function roll(...numbers: readonly number[]): number {
  let h = 2166136261;
  for (const n of numbers) { h = Math.imul(h ^ n, 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); h ^= h >>> 13; }
  return (Math.imul(h ^ h >>> 16, 3266489909) >>> 0) / 2 ** 32;
}
/** The same things in another order. */
function shuffled<T>(all: readonly T[], seed: number, salt: number): T[] {
  return all.map((one, i) => ({ one, at: roll(seed, salt, i) })).sort((a, b) => a.at - b.at).map(({ one }) => one);
}
export function newBoard(seed: number, size: Size, wits: Wits): Board {
  const kinds = shuffled(KINDS, seed, 1).slice(0, size / 2);
  return { seed, wits, kinds: shuffled([...kinds, ...kinds], seed, 2), taken: Array.from({ length: size }, () => null), turn: 0, open: [], shown: [], streak: 0 };
}
export const isOver = (board: Board): boolean => board.taken.every(t => t !== null);
export const canTurn = (board: Board, place: number): boolean => board.open.length < 2 && board.taken[place] === null && !board.open.includes(place);
export const isPair = ({ open, kinds }: Board): boolean => open.length === 2 && kinds[open[0]!] === kinds[open[1]!];
export function turnUp(board: Board, place: number): Board {
  if (!canTurn(board, place)) throw new Error('This tile cannot be turned over');
  return { ...board, open: [...board.open, place], shown: [...board.shown, place] };
}
/** What follows once both tiles were seen: a pair is taken and the same player goes on, or both are turned back and the next one has a turn. */
export function settle(board: Board): Board {
  if (board.open.length !== 2) throw new Error('Two tiles have to lie open');
  if (!isPair(board)) return { ...board, open: [], turn: ((board.turn + 1) % 4) as Seat, streak: 0 };
  const pair = board.taken.filter(t => t !== null).length / 2;
  return { ...board, open: [], taken: board.taken.map((t, place) => board.open.includes(place) ? { seat: board.turn, pair } : t), streak: board.streak + 1 };
}
export const pairsOf = ({ taken }: Board, seat: Seat): number => taken.filter(t => t?.seat === seat).length / 2;
export type Rank = Readonly<{ seat: Seat; pairs: number; place: number }>;
/** From the best to the last. Who has as many pairs has the same place. */
export function ranks(board: Board): Rank[] {
  const all = ([0, 1, 2, 3] as const).map(seat => ({ seat, pairs: pairsOf(board, seat) }));
  return all.map(one => ({ ...one, place: 1 + all.filter(o => o.pairs > one.pairs).length })).sort((a, b) => a.place - b.place || a.seat - b.seat);
}

/** For how many turned tiles a robot remembers one: at least, and at most. Some are forgotten sooner than others. */
export const SPAN: Readonly<Record<Wits, readonly [number, number]>> = { easy: [1, 7], normal: [4, 22], hard: [14, 90] };
/** What a robot remembers now: the picture of each place. A tile that it saw again is remembered anew. */
export function remembered(board: Board, seat: Seat): Map<number, number> {
  const known = new Map<number, number>(), [least, most] = SPAN[board.wits];
  board.shown.forEach((place, at) => {
    const age = board.shown.length - 1 - at, span = least + (most - least) * roll(board.seed, 3, seat, place, at) ** 1.5;
    if (board.taken[place] === null && age <= span) known.set(place, board.kinds[place]!);
  });
  for (const place of board.open) known.set(place, board.kinds[place]!);
  return known;
}
/** Which tile a robot turns over, and whether it knows what comes. It goes by what it remembers only. */
export function choose(board: Board): { place: number; sure: boolean } {
  const known = remembered(board, board.turn), [first] = board.open, free = board.kinds.flatMap((_, place) => canTurn(board, place) ? [place] : []);
  const pick = (places: readonly number[]) => places[Math.floor(roll(board.seed, 4, board.turn, board.shown.length) * places.length)]!;
  const mate = (place: number) => free.find(other => other !== place && known.get(other) === known.get(place));
  if (first !== undefined) {
    const place = mate(first);
    if (place !== undefined) return { place, sure: true };
  } else {
    const pair = free.find(place => known.has(place) && mate(place) !== undefined);
    if (pair !== undefined) return { place: pair, sure: true };
  }
  // Something new tells more than what it has seen already.
  const fresh = free.filter(place => !known.has(place));
  return { place: pick(fresh.length ? fresh : free), sure: false };
}
