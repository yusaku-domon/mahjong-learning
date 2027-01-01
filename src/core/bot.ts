import { call, canEnd, canThrow, claim, doraIndicators, doraOf, isClosed, kan, mostOf, ownKans, riichiChoices, seenBy, waitsWithout, windsOf, worthWith, type Call, type Claim, type Game, type OwnKan, type Seat, type Tile } from './game';
import { awayOf, isValued, plans, prospect } from './plan';
import { payments } from './score';
import { countKinds, isEdge, isHonor, waits as waitsIn, type Counts } from './shape';

/** What a robot throws. It only looks at what its player can see, and does the same thing in the same place. */
export type Throw = Readonly<{ id: number; riichi: boolean }>;
/** `easy` only looks at its own hand, `normal` plays safe when it is behind, and `hard` also counts the tiles that are left and weighs points against danger. */
export type Level = 'easy' | 'normal' | 'hard';
/** How near to ready a hand must be to go on when another player has declared riichi. */
const BRAVE = 1;
/** How near to ready a closed hand must come to be opened, and with a triplet that is a yaku. */
const WORTH_OPENING = 1, WORTH_A_TRIPLET = 3;
/** For the strong robot, as measured in games against the others: how dangerous each later turn is, how many more tiles come
 *  to an open hand, as it can call them, and how much of its worth a hand may give up to be quicker. */
const WAY_ON = .03, OPEN_ROOM = 3, SPEED = .6;
const SEATS: readonly Seat[] = [0, 1, 2, 3];

export const rivalsOf = (game: Game, seat: Seat): Seat[] => SEATS.filter(s => s !== seat && game.players[s]!.riichi);
const dorasOf = (game: Game) => doraIndicators(game).map(t => doraOf(t.kind));
/** Whether nobody who declared riichi can win with this kind. */
export const isSafe = (game: Game, seat: Seat, kind: number): boolean => { const seen = seenBy(game, seat); return rivalsOf(game, seat).every(r => danger(game, r, kind, seen) === 0); };
/** How dangerous a kind is against one player after riichi: 0 is safe. */
function danger(game: Game, rival: Seat, kind: number, seen: readonly number[]): number {
  const since = game.players[rival]!.riichi?.since ?? Infinity;
  // What went by after riichi is as safe as what the player has thrown.
  if (game.thrown.some((t, i) => t.kind === kind && (t.seat === rival || i > since))) return 0;
  if (isHonor(kind)) return 4 - Math.min(3, seen[kind]!);
  const rank = kind % 9, thrown = (r: number) => r < 0 || r > 8 || game.thrown.some(t => t.seat === rival && t.kind === kind - rank + r);
  const suji = thrown(rank - 3) && thrown(rank + 3);
  return (isEdge(kind) ? 5 : rank === 1 || rank === 7 ? 7 : 9) - (suji ? 3 : 0);
}
/** One tile of each kind that can be thrown. A red five stays if there is another one, and of equal tiles the last one goes. */
const choicesOf = (game: Game, hand: readonly Tile[]) =>
  [...new Map([...hand].sort((a, b) => Number(b.red ?? 0) - Number(a.red ?? 0)).filter(t => canThrow(game, t)).map(t => [t.kind, t])).values()].sort((a, b) => a.id - b.id);
const less = (counts: Counts, kind: number) => counts.map((n, k) => k === kind ? n - 1 : n);
/** How many tiles that are left bring a hand nearer than `far`. */
function roomOf(counts: Counts, far: number, most: Counts, seen: Counts, away: (c: Counts) => number): number {
  const rest = [...counts];
  return seen.reduce((sum, known, k) => {
    if (known >= 4 || rest[k]! >= most[k]!) return sum;
    rest[k]!++;
    const nearer = away(rest) < far;
    rest[k]!--;
    return nearer ? sum + 4 - known : sum;
  }, 0);
}
const first = <T>(all: readonly T[], score: (one: T) => readonly number[]): T => all.map(one => ({ one, score: score(one) }))
  .reduce((a, b) => { const i = a.score.findIndex((n, at) => n !== b.score[at]); return i >= 0 && b.score[i]! > a.score[i]! ? b : a; }).one;

export function botThrow(game: Game, level: Level = 'normal'): Throw {
  if (game.phase !== 'discard') throw new Error('No tile to discard');
  const seat = game.turn, player = game.players[seat]!, { hand, riichi } = player;
  if (riichi) return { id: game.drawnId!, riichi: false };
  if (level === 'hard') return weigh(game, seat);
  const seen = seenBy(game, seat), doras = dorasOf(game), counts = countKinds(hand.map(t => t.kind)), most = mostOf(player), winds = windsOf(game, seat);
  const away = (c: Counts) => awayOf(c, player, winds, most);
  const choices = choicesOf(game, hand).map(tile => ({ tile, far: away(less(counts, tile.kind)) }));
  const nearest = Math.min(...choices.map(c => c.far)), rivals = rivalsOf(game, seat);
  if (level === 'normal' && rivals.length && nearest > BRAVE) {
    const safety = (tile: Tile) => -Math.max(...rivals.map(r => danger(game, r, tile.kind, seen)));
    return { id: first(choices, c => [safety(c.tile), -c.far]).tile.id, riichi: false };
  }
  /** Tiles that are good to keep when everything else is equal. */
  const worth = ({ kind, red }: Tile) => (doras.includes(kind) || red ? 4 : 0) + (isHonor(kind) ? (isValued(kind, winds) ? 1 : 0) : isEdge(kind) ? 2 : 3);
  const near = choices.filter(c => c.far === nearest);
  const { tile } = first(near, c => [-worth(c.tile)]);
  const wait = nearest === 0 && isClosed(player) ? waitsWithout(player, tile.kind) : [];
  return { id: tile.id, riichi: wait.some(k => seen[k]! < 4) && riichiChoices(game).includes(tile.id) };
}

/** What a player after riichi, or one with open sets, may win from a discard: how likely the tile is to be it, times what it costs. */
function costOf(game: Game, seat: Seat, seen: Counts, doras: readonly number[]): { tile: (kind: number) => number; later: number } {
  const threats = SEATS.flatMap(s => {
    if (s === seat) return [];
    const { riichi, melds } = game.players[s]!, open = melds.filter(m => m.type !== 'closed kan'), dealer = s === game.round.dealer ? 1.5 : 1;
    const shown = melds.flatMap(m => m.tiles).filter(t => t.red || doras.includes(t.kind)).length;
    if (riichi) return [{ s, sure: 1, loss: (5600 + 1500 * shown) * dealer }];
    const sure = open.length >= 3 ? .6 : open.length === 2 ? (game.live.length < 40 ? .35 : .15) : 0;
    return sure ? [{ s, sure, loss: Math.min(12000, 1800 * 1.8 ** Math.min(3, shown)) * dealer }] : [];
  });
  // About how often a tile of this sort is the one that is waited for, by the steps of `danger`.
  const chance = [0, .006, .03, .06, .035, .065, .05, .085, .085, .125];
  const tile = (kind: number) => threats.reduce((sum, { s, sure, loss }) => sum + sure * loss * chance[danger(game, s, kind, seen)]! * (doras.includes(kind) ? 1.35 : 1), 0);
  return { tile, later: threats.reduce((sum, { sure, loss }) => sum + sure * loss * WAY_ON, 0) };
}
/** How likely a hand is to be won in so many turns, when it needs to draw one tile out of each of these rooms in turn. */
function odds(rooms: readonly number[], turns: number, left: number, ronable: boolean): number {
  let states: number[] = rooms.map((_, i) => i ? 0 : 1), won = 0;
  const steps = rooms.map((n, i) => Math.min(.95, n * (i === rooms.length - 1 ? (ronable ? 2.6 : 1) : 1) / left));
  for (let t = 0; t < turns; t++) {
    won += states.at(-1)! * steps.at(-1)!;
    states = states.map((p, i) => p * (1 - steps[i]!) + (i ? states[i - 1]! * steps[i - 1]! : 0));
  }
  return won;
}
/** Points for so many han with 30 fu, and those in between. */
const PRICE = [0, 1000, 2000, 3900, 7700, 8000, 12000, 12000, 16000, 16000, 16000, 24000, 24000, 32000] as const;
const price = (han: number, dealer: boolean) => {
  const n = Math.min(12.9, Math.max(0, han)), low = Math.floor(n);
  return (PRICE[low]! + (PRICE[low + 1]! - PRICE[low]!) * (n - low)) * (dealer ? 1.5 : 1);
};
type View = { seat: Seat; seen: Counts; doras: readonly number[]; turns: number; left: number };
const viewOf = (game: Game, seat: Seat): View => {
  const seen = seenBy(game, seat);
  return { seat, seen, doras: dorasOf(game), turns: Math.max(0, Math.round(game.live.length / 4)), left: 136 - seen.reduce((a, b) => a + b, 0) };
};
/** What a hand that waits for its next tile can be expected to win. */
function hope(game: Game, { seat, seen, doras, turns, left }: View, hand: readonly Tile[], thrown = -1): { points: number; far: number; riichi: boolean } {
  const player = game.players[seat]!, closed = isClosed(player), most = mostOf(player), winds = windsOf(game, seat), counts = countKinds(hand.map(t => t.kind));
  const away = (c: Counts) => awayOf(c, player, winds, most), far = away(counts), dealer = seat === game.round.dealer;
  if (far > 8) return { points: 0, far, riichi: false };
  if (far === 0) {
    const waits = waitsIn(counts, most).map(kind => ({ kind, left: 4 - seen[kind]! })).filter(w => w.left > 0);
    const all = waits.reduce((sum, w) => sum + w.left, 0);
    if (!all) return { points: 0, far, riichi: false };
    const own = [thrown, ...game.thrown.filter(t => t.seat === seat).map(t => t.kind)], furiten = waits.some(w => own.includes(w.kind));
    const expect = (riichi: boolean) => {
      const worth = waits.map(w => { const s = worthWith(game, seat, hand, w.kind, riichi); return s ? payments(s.base, dealer, false).ron * w.left : 0; });
      const ronable = !furiten && worth.some(Boolean), mean = worth.reduce((a, b) => a + b, 0) / all;
      // A closed hand without a yaku can still be drawn.
      return odds([all], turns, left, ronable) * (mean || (closed ? price(1.3, dealer) : 0)) * (riichi ? 1.3 : 1) * (riichi ? 1 : 1.12);
    };
    const able = closed && !player.riichi && game.points[seat]! >= 1000 && game.live.length >= 4;
    const quiet = expect(false), loud = able ? expect(true) - 250 : 0;
    return { points: Math.max(quiet, loud), far, riichi: loud > quiet };
  }
  const rooms = [roomOf(counts, far, most, seen, away), ...[16, 20, 26].slice(0, far - 1).reverse()].map(n => closed ? n : n * OPEN_ROOM);
  const all = [...hand, ...player.melds.flatMap(m => m.tiles)];
  const bonus = all.reduce((sum, t) => sum + Number(t.red ?? 0) + doras.filter(d => d === t.kind).length, 0);
  const near = plans(counts, player.melds, most, winds).filter(p => p.away <= far).map(p => p.name), has = (name: string) => near.includes(name);
  const yaku = (has('役牌') ? 1 : 0) + (has('断么九') ? 1 : 0) + (has('混一色') ? (closed ? 3 : 2) : 0) + (has('対々和') ? 2 : 0);
  const han = bonus * .9 + yaku + (closed ? 1.2 : 0);
  return { points: odds([...rooms, 5.2], turns, left, true) * price(han, dealer), far, riichi: false };
}
/** Throws the tile after which the hand promises the most, less what the tile may cost. Going on costs more later. */
function weigh(game: Game, seat: Seat): Throw {
  const { tile, look } = weighed(game, seat, viewOf(game, seat));
  return { id: tile.id, riichi: look.riichi && riichiChoices(game).includes(tile.id) };
}
function weighed(game: Game, seat: Seat, view: View) {
  const { hand } = game.players[seat]!, cost = costOf(game, seat, view.seen, view.doras), winds = windsOf(game, seat);
  const looks = choicesOf(game, hand).map(tile => ({ tile, look: hope(game, view, hand.filter(t => t.id !== tile.id), tile.kind) }));
  // Only what keeps the hand as near to ready as it can be is a way forward. Everything else is a way out.
  const nearest = Math.min(...looks.map(c => c.look.far));
  return first(looks.map(({ tile, look }) => {
    const going = look.far > nearest ? 0 : look.points - cost.later * Math.min(5, view.turns) * (look.far ? 1.2 : .8);
    const keep = (view.doras.includes(tile.kind) || tile.red ? 4 : 0) + (isHonor(tile.kind) ? Number(isValued(tile.kind, winds)) : isEdge(tile.kind) ? 2 : 3);
    return { tile, look, keep, sum: Math.max(0, going) - cost.tile(tile.kind) };
  }), c => [Math.round(c.sum * 100), -c.look.far, -c.keep]);
}
/** Whether a hand with nine kinds of ones, nines and honors is given up. Eleven are near enough to thirteen orphans. */
export function botEnds(game: Game): boolean {
  return canEnd(game) && new Set(game.players[game.turn]!.hand.filter(t => isEdge(t.kind)).map(t => t.kind)).size < 11;
}
/** A kan that does not set the hand back, and not while another player is ready after riichi. */
export function botKan(game: Game, level: Level = 'normal'): OwnKan | null {
  const seat = game.turn, player = game.players[seat]!, drawn = player.hand.find(t => t.id === game.drawnId), winds = windsOf(game, seat);
  if (level === 'easy' || !drawn || (!player.riichi && rivalsOf(game, seat).length)) return null;
  const now = awayOf(countKinds(player.hand.filter(t => t !== drawn).map(t => t.kind)), player, winds);
  return ownKans(game).find(option => {
    if (player.riichi) return true;
    const made = kan(game, option), next = made.players[seat]!;
    return awayOf(countKinds(next.hand.map(t => t.kind)), next, winds) <= now && (level !== 'hard' || now < 2);
  }) ?? null;
}
/** A robot calls if the hand comes nearer to ready and still has a way to a yaku. It never opens a hand for a kan. */
export function botCall(game: Game, { seat, calls }: Claim, level: Level = 'normal'): Call | null {
  const player = game.players[seat]!, winds = windsOf(game, seat), now = awayOf(countKinds(player.hand.map(t => t.kind)), player, winds), closed = isClosed(player);
  if (level === 'hard') {
    const view = viewOf(game, seat), stay = hope(game, view, player.hand).points;
    const all = calls.filter(c => c.type !== 'kan').map(option => {
      const { sum, look } = weighed(take(game, option), seat, view);
      return { option, sum: look.far < now ? sum : 0 };
    });
    const best = all.length ? first(all, c => [c.sum]) : null;
    return best && best.sum > Math.max(stay * SPEED, 60) ? best.option : null;
  }
  const limit = (option: Call) => level === 'easy' ? (option.type === 'pon' && isValued(option.use[0]!.kind, winds) ? 9 : -1)
    : rivalsOf(game, seat).length ? 0 : !closed ? 9 : option.type === 'pon' && isValued(option.use[0]!.kind, winds) ? WORTH_A_TRIPLET : WORTH_OPENING;
  let best: { option: Call; away: number } | null = null;
  for (const option of calls) {
    if (option.type === 'kan') continue;
    const away = prospect(take(game, option), seat)?.away ?? 9;
    if (away < now && away <= limit(option) && (!best || away < best.away)) best = { option, away };
  }
  return best?.option ?? null;
}
/** The game after a call, also if the same player could win instead. */
function take(game: Game, option: Call): Game {
  const asked = claim(game)!;
  return call(asked.ron ? { ...game, players: game.players.map((p, s) => s === asked.seat ? { ...p, missed: true } : p) } : game, option);
}
