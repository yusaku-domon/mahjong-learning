import { call, canThrow, claim, doraIndicators, doraOf, isClosed, kan, mostOf, ownKans, riichiChoices, seenBy, waitsWithout, type Call, type Claim, type Game, type OwnKan, type Seat, type Tile } from './game';
import { awayOf, isValued, prospect } from './plan';
import { countKinds, isEdge, isHonor } from './shape';

/** What a robot throws. It only looks at what its player can see, and does the same thing in the same place. */
export type Throw = Readonly<{ id: number; riichi: boolean }>;
/** How near to ready a hand must be to go on when another player has declared riichi. */
const BRAVE = 1;
/** How near to ready a closed hand must come to be opened, and with a triplet that is a yaku. */
const WORTH_OPENING = 1, WORTH_A_TRIPLET = 3;

const rivalsOf = (game: Game, seat: Seat) => ([0, 1, 2, 3] as const).filter(s => s !== seat && game.players[s]!.riichi);
/** How dangerous a kind is against one player after riichi: 0 is safe. */
function danger(game: Game, rival: Seat, kind: number, seen: readonly number[]): number {
  const { since } = game.players[rival]!.riichi!;
  // What went by after riichi is as safe as what the player has thrown.
  if (game.thrown.some((t, i) => t.kind === kind && (t.seat === rival || i > since))) return 0;
  if (isHonor(kind)) return 4 - Math.min(3, seen[kind]!);
  const rank = kind % 9, thrown = (r: number) => r < 0 || r > 8 || game.thrown.some(t => t.seat === rival && t.kind === kind - rank + r);
  const suji = thrown(rank - 3) && thrown(rank + 3);
  return (isEdge(kind) ? 5 : rank === 1 || rank === 7 ? 7 : 9) - (suji ? 3 : 0);
}
export function botThrow(game: Game): Throw {
  if (game.phase !== 'discard') throw new Error('No tile to discard');
  const seat = game.turn, player = game.players[seat]!, { hand, riichi } = player;
  if (riichi) return { id: game.drawnId!, riichi: false };
  const seen = seenBy(game, seat), doras = doraIndicators(game).map(t => doraOf(t.kind)), counts = countKinds(hand.map(t => t.kind)), most = mostOf(player);
  const without = (kind: number) => counts.map((n, k) => k === kind ? n - 1 : n), away = (c: readonly number[]) => awayOf(c, player, seat, most);
  // Of equal tiles the last one goes, as it may be the drawn one.
  const choices = [...new Map(hand.filter(t => canThrow(game, t)).map(t => [t.kind, t])).values()].map(tile => ({ tile, far: away(without(tile.kind)) }));
  const nearest = Math.min(...choices.map(c => c.far));
  const best = (score: (tile: Tile, far: number) => readonly number[], among = choices) => among.map(({ tile, far }) => ({ tile, score: score(tile, far) }))
    .sort((a, b) => { const i = a.score.findIndex((n, at) => n !== b.score[at]); return i < 0 ? a.tile.id - b.tile.id : b.score[i]! - a.score[i]!; })[0]!.tile;
  const rivals = rivalsOf(game, seat);
  if (rivals.length && nearest > BRAVE) {
    const safety = (tile: Tile) => -Math.max(...rivals.map(r => danger(game, r, tile.kind, seen)));
    return { id: best((tile, far) => [safety(tile), -far]).id, riichi: false };
  }
  /** How many tiles that are left bring the hand nearer. */
  const room = (kind: number) => {
    const rest = [...without(kind)];
    return seen.reduce((sum, known, k) => {
      if (known >= 4 || rest[k]! >= most[k]!) return sum;
      rest[k]!++;
      const nearer = away(rest) < nearest;
      rest[k]!--;
      return nearer ? sum + 4 - known : sum;
    }, 0);
  };
  /** Tiles that are good to keep when everything else is equal. */
  const worth = ({ kind }: Tile) => (doras.includes(kind) ? 4 : 0) + (isHonor(kind) ? (isValued(kind, seat) ? 1 : 0) : isEdge(kind) ? 2 : 3);
  const tile = best(t => [room(t.kind), -worth(t)], choices.filter(c => c.far === nearest));
  const wait = nearest === 0 && isClosed(player) ? waitsWithout(player, tile.kind) : [];
  return { id: tile.id, riichi: wait.some(k => seen[k]! < 4) && riichiChoices(game).includes(tile.id) };
}
/** A kan that does not set the hand back, and not while another player is ready after riichi. */
export function botKan(game: Game): OwnKan | null {
  const seat = game.turn, player = game.players[seat]!, drawn = player.hand.find(t => t.id === game.drawnId);
  if (!drawn || (!player.riichi && rivalsOf(game, seat).length)) return null;
  const now = awayOf(countKinds(player.hand.filter(t => t !== drawn).map(t => t.kind)), player, seat);
  return ownKans(game).find(option => {
    if (player.riichi) return true;
    const next = kan(game, option).players[seat]!;
    return awayOf(countKinds(next.hand.map(t => t.kind)), next, seat) <= now;
  }) ?? null;
}
/** A robot calls if the hand comes nearer to ready and still has a way to a yaku. It never opens a hand for a kan. */
export function botCall(game: Game, { seat, calls }: Claim): Call | null {
  const player = game.players[seat]!, now = awayOf(countKinds(player.hand.map(t => t.kind)), player, seat), closed = isClosed(player);
  const limit = (option: Call) => rivalsOf(game, seat).length ? 0
    : !closed ? 9 : option.type === 'pon' && isValued(option.use[0]!.kind, seat) ? WORTH_A_TRIPLET : WORTH_OPENING;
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
