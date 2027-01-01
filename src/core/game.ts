import { payments, scoreOf, type Called, type Score } from './score';
import { countKinds, isHonor, waits, type Counts } from './shape';

/** Pure state transitions of one hand. The player at seat 0 is the dealer, in the east round.
 * Tile IDs are unique physical copies; kind is the 0..33 tile type.
 */
export type Tile = Readonly<{ id: number; kind: number }>;
export type Seat = 0 | 1 | 2 | 3;
/** In `claim` someone can win with the last discard or call it, and the game waits for the answer. */
export type Phase = 'draw' | 'discard' | 'claim' | 'finished';
/** `at` is the place in the river of the tile that it was declared with, and `since` its place among all discards.
 *  It is paid once nobody wins with that tile. */
export type Riichi = Readonly<{ at: number; since: number; double: boolean; oneShot: boolean; paid: boolean }>;
/** A set on the table. `taken` came from the player `from`; `added` made a triplet into a kan. */
export type Meld = Readonly<{ type: Called['type']; tiles: readonly Tile[]; taken: Tile | null; from: Seat | null; added: Tile | null }>;
export type Player = Readonly<{
  hand: readonly Tile[];
  melds: readonly Meld[];
  /** The discards that still lie there. Called ones are in the sets of others. */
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
  /** All discards in their order, also the called ones. */
  thrown: readonly Readonly<{ seat: Seat; kind: number }>[];
  /** Where the last discard lies, unless it was called. */
  last: Discard | null;
  /** How many kans there are. Each takes a tile from the dead wall, and the last one of the wall fills it up. */
  kans: number;
  /** How many dora indicators are shown, and whether another one follows with the next discard. */
  shown: number;
  due: boolean;
  /** The next tile comes from the dead wall, or the drawn one did. */
  afterKan: boolean;
  /** A tile that is being added to a triplet, and can be won by others. */
  robbing: Readonly<{ seat: Seat; tile: Tile }> | null;
  /** Who does not want the tile that is offered. */
  declined: readonly Seat[];
  /** Kinds that cannot be thrown right after a call, as the set would only change places. */
  barred: readonly number[];
  points: readonly number[];
  /** What was paid for riichi and lies on the table. */
  deposit: number;
  result: Result | null;
  events: readonly string[];
}>;

export const START_POINTS = 25000, RIICHI_COST = 1000, RIICHI_LEAST_WALL = 4, MOST_KANS = 4;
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
/** The dead wall lies next to the break: two piles for the draws after a kan, then the indicator on top of the third.
 *  The indicators of the kans follow on the piles behind it. */
export const INDICATOR = 8;
const EXTRA_DRAWS = [12, 13, 10, 11] as const;
export const doraIndicators = ({ dead, shown }: Game): readonly Tile[] => Array.from({ length: shown }, (_, i) => dead[INDICATOR - 2 * i]!);
/** They lie under the dora indicators and count for whoever won after riichi. */
export const uraIndicators = ({ dead, shown }: Game): readonly Tile[] => Array.from({ length: shown }, (_, i) => dead[INDICATOR + 1 - 2 * i]!);
/** The places in the dead wall that are empty. */
export const emptied = ({ kans, phase, afterKan }: Game): readonly number[] => EXTRA_DRAWS.slice(0, kans - (phase === 'draw' && afterKan ? 1 : 0));
/** Where the next tile is drawn, in the order of the whole wall. The dead wall begins at 122. */
export const DEAD_WALL = 122;
export const nextSlot = (game: Game): number => game.afterKan ? DEAD_WALL + EXTRA_DRAWS[game.kans - 1]! : game.wallOffset;
/** The dora follows its indicator: 9 goes back to 1, north to east, and red to white. */
export function doraOf(indicator: number): number {
  if (indicator < 0 || indicator >= KIND_COUNT) throw new RangeError('Invalid tile kind');
  if (indicator < 27) return indicator % 9 === 8 ? indicator - 8 : indicator + 1;
  return indicator === 30 ? 27 : indicator === 33 ? 31 : indicator + 1;
}
export type Discard = Readonly<{ seat: Seat; index: number }>;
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
/** Hands with prepared tiles: one to win after riichi, and one to win with calls. */
export type Lesson = 'riichi' | 'calls' | null;
export function newGame(seed: number, lesson: Lesson = null): Game {
  const pool = shuffledTiles(seed);
  const takeKind = (kind: number): Tile => {
    const i = pool.findIndex(t => t.kind === kind);
    if (i < 0) throw new Error('Lesson tile unavailable');
    return pool.splice(i, 1)[0]!;
  };
  // Reserve the entire lesson before dealing to prevent accidental fifth copies.
  const lessonHand = lesson && (lesson === 'riichi' ? [0,1,2,3,4,5,10,11,12,23,24,27,27] : [2,3,4,11,12,18,20,21,23,23,30,33,33]).map(takeKind);
  const lessonDraw = lesson && takeKind(8);
  const players: Player[] = [];
  for (let seat = 0; seat < 4; seat++) {
    const hand = seat === 0 && lessonHand ? lessonHand : pool.splice(0, 13);
    players.push({ hand: sortHand(hand), melds: [], river: [], riichi: null, missed: false });
  }
  const dead = pool.splice(0, 14);
  const live = lessonDraw ? [lessonDraw, ...pool] : pool;
  const roll = (n: number) => 1 + Math.floor(hash(seed, n) * 6);
  const dice = lesson ? [3, 4] as const : [roll(1), roll(2)] as const;
  return { players, live, dead, dice, wallOffset: 52, turn: 0, phase: 'draw', drawnId: null,
    thrown: [], last: null, kans: 0, shown: 1, due: false, afterKan: false, robbing: null, declined: [], barred: [],
    points: [START_POINTS, START_POINTS, START_POINTS, START_POINTS], deposit: 0, result: null, events: ['東1局の練習を開始しました。'] };
}
function withPlayer(game: Game, seat: Seat, player: Player): Player[] {
  return game.players.map((p, i) => i === seat ? player : p);
}
/** Whose hand lies open at the end: the winner's, or those that were ready when the wall ran out. The own hand always faces the learner. */
export const isOpen = ({ result }: Game, seat: Seat): boolean =>
  seat !== 0 && result !== null && (result.kind === 'win' ? result.winner === seat : result.ready.includes(seat));
export const isClosed = ({ melds }: Player): boolean => melds.every(m => m.type === 'closed kan');
/** How many tiles of each kind a hand can have next to its called sets. */
export function mostOf({ melds }: Player): Counts {
  const lying = countKinds(melds.flatMap(m => m.tiles.map(t => t.kind)));
  return lying.map(n => 4 - n);
}
/** What each player waits for, without the drawn tile. Nothing is known between a call and the discard. */
const known = new WeakMap<readonly Tile[], readonly number[]>();
export function waitsOf(game: Game, seat: Seat): readonly number[] {
  const player = game.players[seat]!, { hand } = player;
  let found = known.get(hand);
  if (!found) {
    const tiles = hand.length % 3 === 2 ? hand.filter(t => t.id !== game.drawnId) : hand;
    known.set(hand, found = tiles.length % 3 === 1 ? waits(countKinds(tiles.map(t => t.kind)), mostOf(player)) : []);
  }
  return found;
}
/** Who waits for a tile that they have thrown, or let one go by, cannot win with a discard. */
export function isFuriten(game: Game, seat: Seat): boolean {
  const wait = waitsOf(game, seat);
  return wait.length > 0 && (game.players[seat]!.missed || game.thrown.some(t => t.seat === seat && wait.includes(t.kind)));
}
/** Nobody has called, and this player has not thrown a tile yet. */
const isFirstTurn = (game: Game, seat: Seat) => !game.thrown.some(t => t.seat === seat) && game.players.every(p => !p.melds.length);
function scoreWith(game: Game, seat: Seat, tile: Tile, tsumo: boolean): Score | null {
  if (!waitsOf(game, seat).includes(tile.kind)) return null;
  const { hand, melds, riichi } = game.players[seat]!;
  return scoreOf({
    kinds: (tsumo ? hand : [...hand, tile]).map(t => t.kind), called: melds.map(m => ({ type: m.type, kind: Math.min(...m.tiles.map(t => t.kind)) })),
    tile: tile.kind, tsumo, seatWind: 27 + seat, roundWind: 27,
    riichi: riichi && (riichi.double ? 'double' : 'riichi'), oneShot: riichi?.oneShot ?? false,
    last: game.live.length === 0 && !(tsumo && game.afterKan), first: tsumo && isFirstTurn(game, seat),
    afterKan: tsumo && game.afterKan, robbed: !tsumo && game.robbing !== null,
    dora: doraIndicators(game).map(t => doraOf(t.kind)), ura: uraIndicators(game).map(t => doraOf(t.kind)),
  });
}
/** What the drawn tile is worth to whoever holds it. */
export function tsumoScore(game: Game): Score | null {
  const tile = game.phase === 'discard' ? game.players[game.turn]!.hand.find(t => t.id === game.drawnId) : undefined;
  return tile ? scoreWith(game, game.turn, tile, true) : null;
}
/** The tile that others may take now, and whose it is. */
export function offered(game: Game): Readonly<{ seat: Seat; tile: Tile }> | null {
  if (game.phase !== 'claim') return null;
  return game.robbing ?? (game.last && { seat: game.last.seat, tile: game.players[game.last.seat]!.river[game.last.index]! });
}
/** What the offered tile is worth to a player who may take it. */
function ronScore(game: Game, seat: Seat): Score | null {
  const offer = offered(game);
  return !offer || offer.seat === seat || game.declined.includes(seat) || isFuriten(game, seat) ? null : scoreWith(game, seat, offer.tile, false);
}
/** A set that can be made with the last discard: these tiles of the hand go with it. */
export type Call = Readonly<{ type: 'chi' | 'pon' | 'kan'; use: readonly Tile[] }>;
export type Claim = Readonly<{ seat: Seat; ron: boolean; calls: readonly Call[] }>;
/** Kinds that only give back what was taken: the same one, or the other end of the run. */
function barredBy(kind: number, { type, use }: Call): number[] {
  if (type !== 'chi') return [kind];
  const [low, high] = use.map(t => t.kind).sort((a, b) => a - b) as [number, number];
  const other = kind < low ? kind + 3 : kind > high ? kind - 3 : -1;
  return other >= 0 && Math.floor(other / 9) === Math.floor(kind / 9) ? [kind, other] : [kind];
}
function callsOf(game: Game, seat: Seat): Call[] {
  const offer = offered(game), { hand, riichi } = game.players[seat]!;
  if (!offer || game.robbing || offer.seat === seat || riichi || !game.live.length || game.declined.includes(seat)) return [];
  const { kind } = offer.tile, same = hand.filter(t => t.kind === kind), found: Call[] = [];
  if (seat === nextSeat(offer.seat) && !isHonor(kind)) {
    for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]] as const) {
      const rank = kind % 9;
      if (rank + a < 0 || rank + b > 8) continue;
      const use = [a, b].map(n => hand.find(t => t.kind === kind + n));
      if (!use[0] || !use[1]) continue;
      const call: Call = { type: 'chi', use: [use[0], use[1]] }, barred = barredBy(kind, call);
      if (hand.some(t => !call.use.includes(t) && !barred.includes(t.kind))) found.push(call);
    }
  }
  if (same.length > 1) found.push({ type: 'pon', use: same.slice(0, 2) });
  if (same.length > 2 && game.kans < MOST_KANS) found.push({ type: 'kan', use: same });
  return found;
}
/** Who is asked about the offered tile. Winning comes before all, in turn after the player whose tile it is, then a triplet or kan, then a run. */
export function claim(game: Game): Claim | null {
  const offer = offered(game);
  if (!offer) return null;
  const order = [1, 2, 3].map(n => ((offer.seat + n) % 4) as Seat), calls = (seat: Seat) => callsOf(game, seat);
  const winner = order.find(seat => ronScore(game, seat));
  if (winner !== undefined) return { seat: winner, ron: true, calls: calls(winner) };
  const seat = order.find(s => calls(s).some(c => c.type !== 'chi')) ?? order.find(s => calls(s).length);
  return seat === undefined ? null : { seat, ron: false, calls: calls(seat) };
}
/** Kinds that a player waits for, but could not win with from a discard, as the hand has no yaku. */
export function withoutYaku(game: Game, seat: Seat, hand = game.players[seat]!.hand): readonly number[] {
  const later: Game = { ...game, players: withPlayer(game, seat, { ...game.players[seat]!, hand }), phase: 'draw', drawnId: null, afterKan: false, robbing: null };
  return waitsOf(later, seat).filter(kind => !scoreWith(later, seat, { id: -1, kind }, false));
}
/** The tiles that riichi can be declared with: the hand must be closed, and ready without them. */
export function riichiChoices(game: Game): readonly number[] {
  const player = game.players[game.turn]!;
  if (game.phase !== 'discard' || player.riichi || !isClosed(player) || game.live.length < RIICHI_LEAST_WALL || game.points[game.turn]! < RIICHI_COST) return [];
  return player.hand.filter(t => waitsWithout(player, t.kind).length).map(t => t.id);
}
/** What a hand that is to throw waits for once one of this kind is gone. */
export function waitsWithout(player: Player, kind: number): number[] {
  const counts = countKinds(player.hand.map(t => t.kind));
  counts[kind]!--;
  return waits(counts, mostOf(player));
}
/** A kan that the player in turn can make after drawing. */
export type OwnKan = Readonly<{ kind: number; added: boolean }>;
export function ownKans(game: Game): OwnKan[] {
  const player = game.players[game.turn]!, { hand, melds, riichi } = player;
  if (game.phase !== 'discard' || game.drawnId === null || !game.live.length || game.kans >= MOST_KANS) return [];
  const counts = countKinds(hand.map(t => t.kind)), found: OwnKan[] = [];
  counts.forEach((n, kind) => {
    if (n === 4 && (!riichi || keepsWaits(game, kind))) found.push({ kind, added: false });
    if (n && !riichi && melds.some(m => m.type === 'pon' && m.tiles[0]!.kind === kind)) found.push({ kind, added: true });
  });
  return found;
}
/** After riichi a kan is only allowed with the drawn tile, and if the hand goes on waiting for the same. */
function keepsWaits(game: Game, kind: number): boolean {
  const player = game.players[game.turn]!;
  if (player.hand.find(t => t.id === game.drawnId)?.kind !== kind) return false;
  const rest = player.hand.filter(t => t.kind !== kind).map(t => t.kind), most = mostOf(player).map((n, k) => k === kind ? 0 : n);
  return waits(countKinds(rest), most).join() === waitsOf(game, game.turn).join();
}
const unbroken = (players: readonly Player[]): Player[] => players.map(p => p.riichi?.oneShot ? { ...p, riichi: { ...p.riichi, oneShot: false } } : p);
/** A kan is made: the wall gets shorter by one, and an indicator is turned at once, or with the next discard. */
function afterKan(game: Game, atOnce: boolean): Game {
  return {
    ...game, phase: 'draw', afterKan: true, kans: game.kans + 1, live: game.live.slice(0, -1), dead: [...game.dead, game.live.at(-1)!],
    shown: game.shown + Number(game.due) + Number(atOnce), due: !atOnce, players: unbroken(game.players), drawnId: null, robbing: null, declined: [], barred: [],
  };
}
export function kan(game: Game, { kind, added }: OwnKan): Game {
  if (!ownKans(game).some(k => k.kind === kind && k.added === added)) throw new Error('This kan is not allowed');
  const player = game.players[game.turn]!, tiles = player.hand.filter(t => t.kind === kind), hand = sortHand(player.hand.filter(t => t.kind !== kind));
  const say = (text: string) => [`${SEAT_NAMES[game.turn]}：${tileName(kind)}を${text}しました。`, ...game.events].slice(0, 40);
  if (!added) {
    const melds: Meld[] = [...player.melds, { type: 'closed kan', tiles, taken: null, from: null, added: null }];
    return afterKan({ ...game, events: say('暗槓'), players: withPlayer(game, game.turn, { ...player, hand, melds }) }, true);
  }
  const melds = player.melds.map((m): Meld => m.type === 'pon' && m.tiles[0]!.kind === kind ? { ...m, type: 'kan', tiles: [...m.tiles, tiles[0]!], added: tiles[0]! } : m);
  const next: Game = { ...game, events: say('加槓'), players: withPlayer(game, game.turn, { ...player, hand, melds }), phase: 'claim', drawnId: null, robbing: { seat: game.turn, tile: tiles[0]! }, declined: [] };
  return claim(next) ? next : goOn(next);
}
export function draw(game: Game): Game {
  if (game.phase !== 'draw') throw new Error('Draw is not allowed in this phase');
  const tile = game.afterKan ? game.dead[EXTRA_DRAWS[game.kans - 1]!]! : game.live[0];
  if (!tile) return endWithoutWinner(game);
  const player = game.players[game.turn]!;
  return {
    ...game, ...(game.afterKan ? {} : { live: game.live.slice(1), wallOffset: game.wallOffset + 1 }),
    players: withPlayer(game, game.turn, { ...player, hand: [...player.hand, tile], missed: player.missed && player.riichi !== null }),
    phase: 'discard', drawnId: tile.id,
  };
}
/** Whether a tile of the player in turn can be thrown. */
export function canThrow(game: Game, tile: Tile): boolean {
  return game.phase === 'discard' && (game.players[game.turn]!.riichi ? tile.id === game.drawnId : !game.barred.includes(tile.kind));
}
export function discard(game: Game, tileId: number, declare = false): Game {
  if (game.phase !== 'discard') throw new Error('Discard is not allowed in this phase');
  const p = game.players[game.turn]!;
  const tile = p.hand.find(t => t.id === tileId);
  if (!tile) throw new Error('Tile is not in the current hand');
  if (!canThrow(game, tile)) throw new Error(p.riichi ? 'After riichi only the drawn tile can be thrown' : 'This tile cannot be thrown after the call');
  if (declare && !riichiChoices(game).includes(tileId)) throw new Error('Riichi is not allowed with this tile');
  const hand = sortHand(p.hand.filter(t => t.id !== tileId));
  const riichi = declare ? { at: p.river.length, since: game.thrown.length, double: isFirstTurn(game, game.turn), oneShot: true, paid: false } : p.riichi && { ...p.riichi, oneShot: false };
  const next: Game = {
    ...game, players: withPlayer(game, game.turn, { ...p, hand, river: [...p.river, tile], riichi }),
    thrown: [...game.thrown, { seat: game.turn, kind: tile.kind }], last: { seat: game.turn, index: p.river.length },
    turn: nextSeat(game.turn), phase: 'claim', drawnId: null, afterKan: false, shown: game.shown + Number(game.due), due: false, declined: [], barred: [],
    events: [`${SEAT_NAMES[game.turn]}：${tileName(tile.kind)}を捨てました。`, ...game.events].slice(0, 40),
  };
  return claim(next) ? next : goOn(next);
}
/** Nobody wins with the offered tile. Riichi is paid only now, and whoever waited for the tile has missed it. */
function settle(game: Game): Game {
  const { seat: from, tile } = offered(game)!, owes = game.players[from]!.riichi?.paid === false;
  return {
    ...game, deposit: game.deposit + (owes ? RIICHI_COST : 0), points: game.points.map((p, seat) => owes && seat === from ? p - RIICHI_COST : p),
    players: game.players.map((p, seat) => seat === from ? (owes ? { ...p, riichi: { ...p.riichi!, paid: true } } : p)
      : waitsOf(game, seat as Seat).includes(tile.kind) ? { ...p, missed: true } : p),
  };
}
/** Nobody takes the offered tile. */
function goOn(game: Game): Game {
  const next = settle(game);
  return game.robbing ? afterKan(next, false) : { ...next, phase: 'draw', declined: [] };
}
/** The player who is asked does not want the tile. */
export function pass(game: Game): Game {
  const asked = claim(game);
  if (!asked) throw new Error('There is nothing to pass');
  const next = { ...game, declined: [...game.declined, asked.seat] };
  return claim(next) ? next : goOn(next);
}
/** The player who is asked makes a set with the last discard. Someone else who wins with it goes first. */
export function call(game: Game, wanted: Call): Game {
  const asked = claim(game), ids = wanted.use.map(t => t.id).join();
  const found = asked?.calls.find(c => c.type === wanted.type && c.use.map(t => t.id).join() === ids);
  if (!asked || !found || !game.last) throw new Error('This call is not allowed');
  if (asked.ron) { const next = pass(game); if (claim(next)?.ron) return next; }
  const { seat } = asked, { last } = game, offer = offered(game)!, settled = settle(game), { type, use } = found;
  const giver = settled.players[last.seat]!, caller = settled.players[seat]!;
  const meld: Meld = { type, tiles: sortHand([...use, offer.tile]), taken: offer.tile, from: last.seat, added: null };
  const players = unbroken(settled.players.map((p, s) => s === last.seat ? { ...giver, river: giver.river.slice(0, -1) }
    : s === seat ? { ...caller, hand: caller.hand.filter(t => !use.includes(t)), melds: [...caller.melds, meld], missed: false } : p));
  const next: Game = {
    ...settled, players, turn: seat, last: null, phase: 'discard', drawnId: null, declined: [], barred: barredBy(offer.tile.kind, found),
    events: [`${SEAT_NAMES[seat]}：${tileName(offer.tile.kind)}を${CALL_NAMES[type]}しました。`, ...game.events].slice(0, 40),
  };
  return type === 'kan' ? afterKan(next, false) : next;
}
export const CALL_NAMES = { chi: 'チー', pon: 'ポン', kan: 'カン', 'closed kan': 'カン' } as const;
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
  const asked = claim(game), offer = offered(game);
  if (!asked?.ron || !offer) throw new Error('This tile cannot be won');
  return win(game, asked.seat, offer.seat, offer.tile, ronScore(game, asked.seat)!);
}
/** The wall is empty: whoever is not ready pays, 3,000 points in all. */
function endWithoutWinner(game: Game): Game {
  const ready = ALL_SEATS.filter(seat => waitsOf(game, seat).length), share = ready.length % 4 ? 3000 : 0;
  return finish(game, {
    kind: 'draw', ready,
    changes: ALL_SEATS.map(seat => share && (ready.includes(seat) ? share / ready.length : -share / (4 - ready.length))),
  });
}
/** The tiles that a player can see: the own hand, all discards and called sets, and the dora indicators. */
export function seenBy(game: Game, seat: Seat): number[] {
  const open = game.players.flatMap(p => [...p.river, ...p.melds.flatMap(m => m.tiles)]);
  return countKinds([...game.players[seat]!.hand, ...open, ...doraIndicators(game)].map(t => t.kind));
}
/** Drawn tile is separated at the right; the other tiles are sorted by suit. */
export function displayHand(game: Game, seat: Seat): readonly Tile[] {
  const hand = game.players[seat]!.hand;
  const drawn = seat === game.turn && game.drawnId !== null ? hand.find(t => t.id === game.drawnId) : undefined;
  return drawn ? [...sortHand(hand.filter(t => t.id !== drawn.id)), drawn] : sortHand(hand);
}
