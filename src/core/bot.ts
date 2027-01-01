import { doraIndicator, doraOf, riichiChoices, seenBy, waitsWithout, type Game, type Seat, type Tile } from './game';
import { countKinds, improving, isEdge, isHonor, shanten } from './shape';

/** What a robot throws. It only looks at what its player can see, and does the same thing in the same place. */
export type Throw = Readonly<{ id: number; riichi: boolean }>;
/** How near to ready a hand must be to go on when another player has declared riichi. */
const BRAVE = 1;

/** How dangerous a kind is against one player after riichi: 0 is safe. */
function danger(game: Game, seat: Seat, rival: Seat, kind: number, seen: readonly number[]): number {
  const { river, riichi } = game.players[rival]!, time = (s: number, i: number) => i * 4 + s;
  // Nobody has called, so the discards were made in turn. What went by after riichi is safe, too.
  const safe = river.some(t => t.kind === kind)
    || game.players.some((p, s) => p.river.some((t, i) => t.kind === kind && time(s, i) > time(rival, riichi!.at)));
  if (safe) return 0;
  if (isHonor(kind)) return 4 - Math.min(3, seen[kind]!);
  const rank = kind % 9, thrown = (r: number) => r < 0 || r > 8 || river.some(t => t.kind === kind - rank + r);
  const suji = thrown(rank - 3) && thrown(rank + 3);
  return (isEdge(kind) ? 5 : rank === 1 || rank === 7 ? 7 : 9) - (suji ? 3 : 0);
}
export function botThrow(game: Game): Throw {
  if (game.phase !== 'discard') throw new Error('No tile to discard');
  const seat = game.turn, { hand, riichi } = game.players[seat]!;
  if (riichi) return { id: game.drawnId!, riichi: false };
  const seen = seenBy(game, seat), dora = doraOf(doraIndicator(game).kind), counts = countKinds(hand.map(t => t.kind));
  const left = (kinds: readonly number[]) => kinds.reduce((sum, k) => sum + Math.max(0, 4 - seen[k]!), 0);
  const without = (kind: number) => counts.map((n, k) => k === kind ? n - 1 : n);
  // Of equal tiles the last one goes, as it may be the drawn one.
  const choices = [...new Map(hand.map(t => [t.kind, t])).values()].map(tile => ({ tile, far: shanten(without(tile.kind)) }));
  const nearest = Math.min(...choices.map(c => c.far));
  const best = (score: (tile: Tile) => readonly number[], among = choices) => among.map(({ tile }) => ({ tile, score: score(tile) }))
    .sort((a, b) => { const i = a.score.findIndex((n, at) => n !== b.score[at]); return i < 0 ? a.tile.id - b.tile.id : b.score[i]! - a.score[i]!; })[0]!.tile;
  const rivals = ([0, 1, 2, 3] as const).filter(s => s !== seat && game.players[s]!.riichi);
  if (rivals.length && nearest > BRAVE) {
    const safety = (tile: Tile) => -Math.max(...rivals.map(r => danger(game, seat, r, tile.kind, seen)));
    return { id: best(tile => [safety(tile), -shanten(without(tile.kind))]).id, riichi: false };
  }
  /** Tiles that are good to keep when everything else is equal. */
  const worth = ({ kind }: Tile) => (kind === dora ? 4 : 0) + (isHonor(kind) ? (kind >= 31 || kind === 27 || kind === 27 + seat ? 1 : 0) : isEdge(kind) ? 2 : 3);
  const tile = best(t => [left(improving(without(t.kind))), -worth(t)], choices.filter(c => c.far === nearest));
  const wait = nearest === 0 ? waitsWithout(hand, tile.kind) : [];
  return { id: tile.id, riichi: left(wait) > 0 && riichiChoices(game).includes(tile.id) };
}
