import { payments, scoreOf, type Score } from './score';
import { countKinds, waits } from './shape';

/** Pure state transitions of one hand without calls. The player at seat 0 is the dealer, in the east round.
 * Tile IDs are unique physical copies; kind is the 0..33 tile type.
 */
export type Tile = Readonly<{ id: number; kind: number }>;
export type Seat = 0 | 1 | 2 | 3;
/** In `claim` the last discard can be won by someone, and the next draw waits for the answer. */
export type Phase = 'draw' | 'discard' | 'claim' | 'finished';
/** `at` is the place in the river of the tile that it was declared with. */
export type Riichi = Readonly<{ at: number; double: boolean; oneShot: boolean }>;
export type Player = Readonly<{
  hand: readonly Tile[];
  river: readonly Tile[];
  riichi: Riichi | null;
  /** A tile to win with went by. It holds until the next draw, or after riichi until the end. */
  missed: boolean;
}>;
export type Result = Readonly<
  | { kind: 'win'; winner: Seat; from: Seat | null; tile: Tile; score: Score; changes: readonly number[] }
  | { kind: 'draw'; ready: readonly Seat[]; changes: readonly number[] }
>;
export type Game = Readonly<{
  players: readonly Player[];
  live: readonly Tile[];
  dead: readonly Tile[];
  wallOffset: number;
  /** What the dealer rolled. It decides where the wall is opened. */
  dice: readonly [number, number];
  turn: Seat;
  phase: Phase;
  drawnId: number | null;
  points: readonly number[];
  /** What was paid for riichi and lies on the table. */
  deposit: number;
  result: Result | null;
  events: readonly string[];
}>;

export const START_POINTS = 25000, RIICHI_COST = 1000, RIICHI_LEAST_WALL = 4;
const ALL_SEATS: readonly Seat[] = [0, 1, 2, 3];
export const SEAT_NAMES = ['あなた', '下家', '対面', '上家'] as const;
export const KIND_COUNT = 34;
export const nextSeat = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;
export function tileName(kind: number): string {
  const numbers = ['一','二','三','四','五','六','七','八','九'];
  const honors = ['東','南','西','北','白','發','中'];
  if (kind < 0 || kind >= KIND_COUNT) throw new RangeError('Invalid tile kind');
  return kind < 27 ? numbers[kind % 9]! + ['萬','筒','索'][Math.floor(kind / 9)]! : honors[kind - 27]!;
}
export function tileReading(kind: number): string {
  const n = ['イー','リャン','サン','スー','ウー','ロー','チー','パー','キュー'];
  const h = ['トン','ナン','シャー','ペー','ハク','ハツ','チュン'];
  return kind < 27 ? n[kind % 9]! + ['マン','ピン','ソー'][Math.floor(kind / 9)]! : h[kind - 27]!;
}
/** The dead wall lies next to the break: two piles for extra draws, then the indicator on top of the third. */
export const INDICATOR = 8;
export const doraIndicator = (game: Game): Tile => game.dead[INDICATOR]!;
/** It lies under the dora indicator and counts for whoever won after riichi. */
export const uraIndicator = (game: Game): Tile => game.dead[INDICATOR + 1]!;
/** The dora follows its indicator: 9 goes back to 1, north to east, and red to white. */
export function doraOf(indicator: number): number {
  if (indicator < 0 || indicator >= KIND_COUNT) throw new RangeError('Invalid tile kind');
  if (indicator < 27) return indicator % 9 === 8 ? indicator - 8 : indicator + 1;
  return indicator === 30 ? 27 : indicator === 33 ? 31 : indicator + 1;
}
export type Discard = Readonly<{ seat: Seat; index: number }>;
/** The discard on the table that was made last. */
export function lastDiscard(game: Game): Discard | null {
  const seat = ((game.turn + 3) % 4) as Seat;
  const index = game.players[seat]!.river.length - 1;
  return index < 0 ? null : { seat, index };
}
export function createTiles(): Tile[] {
  return Array.from({ length: 136 }, (_, id) => ({ id, kind: Math.floor(id / 4) }));
}
/** Seeded shuffle makes a lesson or test reproducible. */
export function shuffledTiles(seed: number): Tile[] {
  const tiles = createTiles();
  let n = seed >>> 0;
  const random = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = n;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  return tiles;
}
const sortHand = (hand: readonly Tile[]) => [...hand].sort((a,b) => a.kind - b.kind || a.id - b.id);

const hash = (seed: number, n: number) => {
  let t = Math.imul(seed ^ (n * 0x9e3779b9), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
/** Counted from the dealer, counterclockwise: whose wall is opened. */
export const wallOwner = ([a, b]: Game['dice']): Seat => ((a + b - 1) % 4) as Seat;
export function newGame(seed: number, lesson = false): Game {
  const pool = shuffledTiles(seed);
  const takeKind = (kind: number): Tile => {
    const i = pool.findIndex(t => t.kind === kind);
    if (i < 0) throw new Error('Lesson tile unavailable');
    return pool.splice(i, 1)[0]!;
  };
  // Reserve the entire lesson before dealing to prevent accidental fifth copies.
  const lessonHand = lesson ? [0,1,2,3,4,5,10,11,12,23,24,27,27].map(takeKind) : null;
  const lessonDraw = lesson ? takeKind(8) : null;
  const players: Player[] = [];
  for (let seat = 0; seat < 4; seat++) {
    const hand = seat === 0 && lessonHand ? lessonHand : pool.splice(0, 13);
    players.push({ hand: sortHand(hand), river: [], riichi: null, missed: false });
  }
  const dead = pool.splice(0, 14);
  const live = lessonDraw ? [lessonDraw, ...pool] : pool;
  const roll = (n: number) => 1 + Math.floor(hash(seed, n) * 6);
  const dice = lesson ? [3, 4] as const : [roll(1), roll(2)] as const;
  return { players, live, dead, dice, wallOffset: 52, turn: 0, phase: 'draw', drawnId: null,
    points: [START_POINTS, START_POINTS, START_POINTS, START_POINTS], deposit: 0, result: null, events: ['東1局の練習を開始しました。'] };
}
function withPlayer(game: Game, seat: Seat, player: Player): Player[] {
  return game.players.map((p, i) => i === seat ? player : p);
}
/** Whose hand lies open at the end: the winner's, or those that were ready when the wall ran out. The own hand always faces the learner. */
export const isOpen = ({ result }: Game, seat: Seat): boolean =>
  seat !== 0 && result !== null && (result.kind === 'win' ? result.winner === seat : result.ready.includes(seat));
/** What each player waits for, read from the 13 tiles without the drawn one. */
const known = new WeakMap<readonly Tile[], readonly number[]>();
export function waitsOf(game: Game, seat: Seat): readonly number[] {
  const { hand } = game.players[seat]!;
  let found = known.get(hand);
  if (!found) {
    const tiles = hand.length === 14 ? hand.filter(t => t.id !== game.drawnId) : hand;
    known.set(hand, found = waits(countKinds(tiles.map(t => t.kind))));
  }
  return found;
}
/** Who waits for a tile that they have thrown, or let one go by, cannot win with a discard. */
export function isFuriten(game: Game, seat: Seat): boolean {
  const { river, missed } = game.players[seat]!, wait = waitsOf(game, seat);
  return wait.length > 0 && (missed || river.some(t => wait.includes(t.kind)));
}
function scoreWith(game: Game, seat: Seat, tile: Tile, tsumo: boolean): Score | null {
  if (!waitsOf(game, seat).includes(tile.kind)) return null;
  const { hand, river, riichi } = game.players[seat]!;
  return scoreOf({
    kinds: (tsumo ? hand : [...hand, tile]).map(t => t.kind), tile: tile.kind, tsumo,
    seatWind: 27 + seat, roundWind: 27, riichi: riichi && (riichi.double ? 'double' : 'riichi'), oneShot: riichi?.oneShot ?? false,
    last: game.live.length === 0, first: tsumo && river.length === 0,
    dora: [doraOf(doraIndicator(game).kind)], ura: [doraOf(uraIndicator(game).kind)],
  });
}
/** What the drawn tile is worth to whoever holds it. */
export function tsumoScore(game: Game): Score | null {
  const tile = game.phase === 'discard' ? game.players[game.turn]!.hand.find(t => t.id === game.drawnId) : undefined;
  return tile ? scoreWith(game, game.turn, tile, true) : null;
}
/** What the last discard is worth to a player who may take it. */
function ronScore(game: Game, seat: Seat): Score | null {
  const last = lastDiscard(game);
  if (!last || last.seat === seat || isFuriten(game, seat)) return null;
  return scoreWith(game, seat, game.players[last.seat]!.river[last.index]!, false);
}
/** Who may win with the last discard. Of several it is the first one after the player who threw it. */
export function claimant(game: Game): Seat | null {
  const last = game.phase === 'claim' ? lastDiscard(game) : null;
  if (!last) return null;
  const order = [1, 2, 3].map(n => ((last.seat + n) % 4) as Seat);
  return order.find(seat => ronScore(game, seat)) ?? null;
}
/** The tiles that riichi can be declared with: the hand must be ready without them. */
export function riichiChoices(game: Game): readonly number[] {
  const { hand, riichi } = game.players[game.turn]!;
  if (game.phase !== 'discard' || riichi || game.live.length < RIICHI_LEAST_WALL || game.points[game.turn]! < RIICHI_COST) return [];
  return hand.filter(t => waitsWithout(hand, t.kind).length).map(t => t.id);
}
/** What 14 tiles wait for once one of this kind is thrown. */
export function waitsWithout(hand: readonly Tile[], kind: number): number[] {
  const counts = countKinds(hand.map(t => t.kind));
  counts[kind]!--;
  return waits(counts);
}
export function draw(game: Game): Game {
  if (game.phase !== 'draw') throw new Error('Draw is not allowed in this phase');
  const tile = game.live[0];
  if (!tile) return endWithoutWinner(game);
  const player = game.players[game.turn]!;
  return {
    ...game, live: game.live.slice(1), wallOffset: game.wallOffset + 1,
    players: withPlayer(game, game.turn, { ...player, hand: [...player.hand, tile], missed: player.missed && player.riichi !== null }),
    phase: 'discard', drawnId: tile.id,
  };
}
export function discard(game: Game, tileId: number, declare = false): Game {
  if (game.phase !== 'discard') throw new Error('Discard is not allowed in this phase');
  const p = game.players[game.turn]!;
  const tile = p.hand.find(t => t.id === tileId);
  if (!tile) throw new Error('Tile is not in the current hand');
  if (p.riichi && tileId !== game.drawnId) throw new Error('After riichi only the drawn tile can be thrown');
  if (declare && !riichiChoices(game).includes(tileId)) throw new Error('Riichi is not allowed with this tile');
  const hand = sortHand(p.hand.filter(t => t.id !== tileId));
  const riichi = declare ? { at: p.river.length, double: p.river.length === 0, oneShot: true } : p.riichi && { ...p.riichi, oneShot: false };
  const next: Game = {
    ...game, players: withPlayer(game, game.turn, { ...p, hand, river: [...p.river, tile], riichi }),
    turn: nextSeat(game.turn), phase: 'claim', drawnId: null,
    events: [`${SEAT_NAMES[game.turn]}：${tileName(tile.kind)}を捨てました。`, ...game.events].slice(0, 40),
  };
  return claimant(next) === null ? letGo(next) : next;
}
/** Nobody takes the discard. Riichi is paid only now, as it does not count when its tile is won. */
function letGo(game: Game): Game {
  const last = lastDiscard(game)!, { river, riichi } = game.players[last.seat]!, paid = riichi?.at === last.index;
  return {
    ...game, phase: 'draw', deposit: game.deposit + (paid ? RIICHI_COST : 0),
    points: game.points.map((p, seat) => paid && seat === last.seat ? p - RIICHI_COST : p),
    players: game.players.map((p, seat) =>
      seat !== last.seat && waitsOf(game, seat as Seat).includes(river[last.index]!.kind) ? { ...p, missed: true } : p),
  };
}
/** The claimant does not want the discard. */
export function pass(game: Game): Game {
  const seat = claimant(game);
  if (seat === null) throw new Error('There is nothing to pass');
  const next = { ...game, players: withPlayer(game, seat, { ...game.players[seat]!, missed: true }) };
  return claimant(next) === null ? letGo(next) : next;
}
function finish(game: Game, result: Result): Game {
  return { ...game, phase: 'finished', result, points: game.points.map((p, seat) => p + result.changes[seat]!), deposit: result.kind === 'win' ? 0 : game.deposit };
}
function win(game: Game, winner: Seat, from: Seat | null, tile: Tile, score: Score): Game {
  const pay = payments(score.base, winner === 0, from === null);
  const changes = ALL_SEATS.map(seat => seat === winner ? 0 : from === null ? -(seat === 0 ? pay.dealer : pay.child) : seat === from ? -pay.ron : 0);
  changes[winner] = game.deposit - changes.reduce((a, b) => a + b, 0);
  return finish(game, { kind: 'win', winner, from, tile, score, changes });
}
export function tsumo(game: Game): Game {
  const score = tsumoScore(game);
  if (!score) throw new Error('This hand cannot be won');
  return win(game, game.turn, null, game.players[game.turn]!.hand.find(t => t.id === game.drawnId)!, score);
}
export function ron(game: Game): Game {
  const winner = claimant(game), last = lastDiscard(game);
  if (winner === null || !last) throw new Error('This discard cannot be won');
  return win(game, winner, last.seat, game.players[last.seat]!.river[last.index]!, ronScore(game, winner)!);
}
/** The wall is empty: whoever is not ready pays, 3,000 points in all. */
function endWithoutWinner(game: Game): Game {
  const ready = ALL_SEATS.filter(seat => waitsOf(game, seat).length), share = ready.length % 4 ? 3000 : 0;
  return finish(game, {
    kind: 'draw', ready,
    changes: ALL_SEATS.map(seat => share && (ready.includes(seat) ? share / ready.length : -share / (4 - ready.length))),
  });
}
/** The tiles that a player can see: the own hand, all discards, and the dora indicator. */
export function seenBy(game: Game, seat: Seat): number[] {
  return countKinds([...game.players[seat]!.hand, ...game.players.flatMap(p => p.river), doraIndicator(game)].map(t => t.kind));
}
/** Drawn tile is separated at the right; the other tiles are sorted by suit. */
export function displayHand(game: Game, seat: Seat): readonly Tile[] {
  const hand = game.players[seat]!.hand;
  const drawn = seat === game.turn && game.drawnId !== null ? hand.find(t => t.id === game.drawnId) : undefined;
  return drawn ? [...sortHand(hand.filter(t => t.id !== drawn.id)), drawn] : sortHand(hand);
}
