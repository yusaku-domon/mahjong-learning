/** Pure state transitions for the initial table prototype.
 * Tile IDs are unique physical copies; kind is the 0..33 tile type.
 */
export type Tile = Readonly<{ id: number; kind: number }>;
export type Seat = 0 | 1 | 2 | 3;
export type Phase = 'draw' | 'discard' | 'finished';
export type Player = Readonly<{ hand: readonly Tile[]; river: readonly Tile[] }>;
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
  events: readonly string[];
}>;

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
    players.push({ hand: sortHand(hand), river: [] });
  }
  const dead = pool.splice(0, 14);
  const live = lessonDraw ? [lessonDraw, ...pool] : pool;
  const roll = (n: number) => 1 + Math.floor(hash(seed, n) * 6);
  const dice = lesson ? [3, 4] as const : [roll(1), roll(2)] as const;
  return { players, live, dead, dice, wallOffset: 52, turn: 0, phase: 'draw', drawnId: null, events: ['東1局の練習を開始しました。'] };
}
function withPlayer(game: Game, seat: Seat, player: Player): Player[] {
  return game.players.map((p, i) => i === seat ? player : p);
}
export function draw(game: Game): Game {
  if (game.phase !== 'draw') throw new Error('Draw is not allowed in this phase');
  const tile = game.live[0];
  if (!tile) return { ...game, phase: 'finished', drawnId: null, events: ['山がなくなり、練習を終了しました。', ...game.events] };
  const player = game.players[game.turn]!;
  return {
    ...game, live: game.live.slice(1), wallOffset: game.wallOffset + 1,
    players: withPlayer(game, game.turn, { ...player, hand: [...player.hand, tile] }),
    phase: 'discard', drawnId: tile.id,
  };
}
export function discard(game: Game, tileId: number): Game {
  if (game.phase !== 'discard') throw new Error('Discard is not allowed in this phase');
  const p = game.players[game.turn]!;
  const tile = p.hand.find(t => t.id === tileId);
  if (!tile) throw new Error('Tile is not in the current hand');
  const hand = sortHand(p.hand.filter(t => t.id !== tileId));
  return {
    ...game, players: withPlayer(game, game.turn, { hand, river: [...p.river, tile] }),
    turn: nextSeat(game.turn), phase: 'draw', drawnId: null,
    events: [`${SEAT_NAMES[game.turn]}：${tileName(tile.kind)}を捨てました。`, ...game.events].slice(0, 40),
  };
}
/** Basic demonstration opponent. It keeps pairs and nearby suited tiles when possible. */
export function botDiscard(game: Game): number {
  if (game.phase !== 'discard') throw new Error('No tile to discard');
  const hand = game.players[game.turn]!.hand;
  const counts = Array<number>(34).fill(0);
  hand.forEach(t => { counts[t.kind] = counts[t.kind]! + 1; });
  const scored = hand.map(t => {
    const k = t.kind, rank = k % 9;
    let value = counts[k]! > 1 ? 4 : 0;
    if (k < 27) {
      for (const d of [-2,-1,1,2]) {
        if (rank + d >= 0 && rank + d < 9 && counts[k+d]) value += Math.abs(d) === 1 ? 2 : 1;
      }
    } else value += 0.5;
    return { id: t.id, value };
  });
  return scored.sort((a,b) => a.value - b.value || a.id - b.id)[0]!.id;
}
/** Drawn tile is separated at the right; the other tiles are sorted by suit. */
export function displayHand(game: Game, seat: Seat): readonly Tile[] {
  const hand = game.players[seat]!.hand;
  const drawn = seat === game.turn && game.drawnId !== null ? hand.find(t => t.id === game.drawnId) : undefined;
  return drawn ? [...sortHand(hand.filter(t => t.id !== drawn.id)), drawn] : sortHand(hand);
}
