import type { Level } from './bot';
import { isClosed, START_POINTS, type Game, type Player, type Result, type Round, type Rules, type Seat, type Setting } from './game';

/** A whole game: an east round of four hands or more, or an east and a south round. */
export type Options = Readonly<{ length: 'east' | 'south'; level: Level; rules: Rules }>;
/** One hand that was played, for the record, with who declared riichi and who had called. */
export type Played = Readonly<{ round: Round; result: Result; points: readonly number[]; riichi: readonly Seat[]; open: readonly Seat[] }>;
export type Match = Readonly<{
  seed: number;
  options: Options;
  /** Who was the dealer first. Of players with the same points, the one nearer after this seat is in front. */
  first: Seat;
  round: Round;
  points: readonly number[];
  deposit: number;
  played: readonly Played[];
  over: boolean;
}>;
/** Whoever is in front must have this many when the last hand is over. */
export const GOAL = 30000;
/** What the places are worth, next to the points won or lost, in thousands. */
export const PLACE_WORTH = [15, 5, -5, -15] as const;
const SEATS: readonly Seat[] = [0, 1, 2, 3];

const mix = (seed: number, n: number) => {
  let t = Math.imul((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return (t ^ (t >>> 16)) >>> 0;
};
export function newMatch(seed: number, options: Options): Match {
  const first = (mix(seed, 1000) % 4) as Seat;
  return { seed, options, first, round: { wind: 0, number: 0, honba: 0, dealer: first }, points: Array<number>(4).fill(START_POINTS), deposit: 0, played: [], over: false };
}
/** The seed of the next hand, and what it begins with. */
export const handSeed = (match: Match) => mix(match.seed, match.played.length);
export const settingOf = ({ options, round, points, deposit }: Match): Setting => ({ rules: options.rules, round, points, deposit });
/** The seats from the first place to the last. */
export const ranking = ({ points, first }: Pick<Match, 'points' | 'first'>): Seat[] =>
  [...SEATS].sort((a, b) => points[b]! - points[a]! || (a - first + 4) % 4 - (b - first + 4) % 4);

/** The dealer goes on after a win, after a drawn hand when ready, and when a hand was ended early. */
const staysDealer = (result: Result, dealer: Seat) =>
  result.kind === 'win' ? result.wins.some(w => w.winner === dealer) : result.reason !== 'wall' || result.ready.includes(dealer);
/** Takes over a finished hand, and says what comes next. */
export function settle(match: Match, game: Game): Match {
  const { result, round } = game;
  if (!result || match.over) throw new Error('The hand is not finished');
  const who = (is: (p: Player) => boolean) => SEATS.filter(seat => is(game.players[seat]!));
  const played = [...match.played, { round, result, points: game.points, riichi: who(p => p.riichi !== null), open: who(p => !isClosed(p)) }], stays = staysDealer(result, round.dealer);
  const honba = stays || result.kind === 'draw' ? round.honba + 1 : 0;
  const next: Round = stays ? { ...round, honba }
    : { wind: round.wind + Number(round.number === 3), number: (round.number + 1) % 4, dealer: ((round.dealer + 1) % 4) as Seat, honba };
  const after: Match = { ...match, round: next, points: game.points, deposit: game.deposit, played };
  return isOver(after, round, stays, result) ? finish(after) : after;
}
function isOver(after: Match, round: Round, stays: boolean, result: Result): boolean {
  const { points, options } = after, last = options.length === 'east' ? 0 : 1, leader = ranking(after)[0]!, reached = points[leader]! >= GOAL;
  // Somebody has less than nothing.
  if (points.some(p => p < 0)) return true;
  // Nobody had enough in the last round, and the one after it ends as soon as somebody has.
  if (round.wind > last) return reached || (!stays && round.number === 3);
  if (round.wind < last || round.number < 3) return false;
  if (!stays) return reached;
  // A dealer who goes on and is in front has won, unless the hand was ended early.
  return reached && leader === round.dealer && !(result.kind === 'draw' && result.reason !== 'wall');
}
/** What is left on the table goes to the first place. */
function finish(match: Match): Match {
  const leader = ranking(match)[0]!;
  return { ...match, points: match.points.map((p, seat) => seat === leader ? p + match.deposit : p), deposit: 0, over: true };
}
export type Standing = Readonly<{ seat: Seat; place: number; points: number; total: number }>;
/** The places at the end, with the points that count: thousands won or lost, and what the place is worth. */
export const standings = (match: Match): Standing[] => ranking(match).map((seat, i) =>
  ({ seat, place: i + 1, points: match.points[seat]!, total: Math.round((match.points[seat]! - START_POINTS) / 100 + PLACE_WORTH[i]! * 10) / 10 }));
