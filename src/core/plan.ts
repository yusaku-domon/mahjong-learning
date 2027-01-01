import { isClosed, mostOf, windsOf, type Game, type Meld, type Player, type Seat, type Winds } from './game';
import { countKinds, isEdge, isHonor, shanten, type Counts } from './shape';

/** A yaku that an open hand can go for, and how many tiles are missing until it is ready with it. */
export type Plan = Readonly<{ name: string; away: number }>;

/** Triplets of these kinds are a yaku for a player with these winds. */
export const isValued = (kind: number, winds: Winds) => kind >= 31 || winds.includes(kind);
const only = (most: Counts, allowed: (kind: number) => boolean): Counts => most.map((n, k) => allowed(k) ? n : 0);

/** Four triplets and a pair, out of the kinds of which there are the most. */
function tripletsAway(counts: Counts, most: Counts, sets: number): number {
  const held = counts.map((n, k) => ({ n: Math.min(n, 3), room: most[k]! })).filter(({ n, room }) => n && room > 1).sort((a, b) => b.n - a.n);
  let missing = -1, left = 4 - sets;
  for (const { n, room } of held) {
    if (left && room > 2) { missing += 3 - n; left--; } else if (!left) { missing += Math.max(0, 2 - n); return missing; }
  }
  return missing + left * 3 + 2;
}
/** The ways to a yaku for a hand that is, or would be, open. `counts` is what it holds besides the called sets. */
export function plans(counts: Counts, melds: readonly Meld[], most: Counts, winds: Winds): Plan[] {
  const lying = melds.flatMap(m => m.tiles.map(t => t.kind)), found: Plan[] = [];
  const add = (name: string, away: number) => { if (away < 9) found.push({ name, away }); };
  const sure = melds.some(m => m.type !== 'chi' && isValued(m.tiles[0]!.kind, winds)) || counts.some((n, k) => n > 2 && isValued(k, winds));
  if (sure) add('役牌', shanten(counts, most));
  else counts.forEach((n, k) => {
    if (n !== 2 || !isValued(k, winds) || most[k]! < 3 || melds.length > 3) return;
    // The pair becomes a set of its own, for which one tile is missing.
    const rest = counts.map((m, i) => i === k ? 0 : m);
    if (rest.reduce((a, b) => a + b, 0) > 0) add('役牌', 1 + shanten(rest, most.map((m, i) => i === k ? 0 : m)));
  });
  if (lying.every(k => !isEdge(k))) add('断么九', shanten(counts, only(most, k => !isEdge(k))));
  for (const suit of [0, 1, 2]) {
    const fits = (k: number) => isHonor(k) || Math.floor(k / 9) === suit;
    if (lying.every(fits)) add('混一色', shanten(counts, only(most, fits)));
  }
  if (melds.every(m => m.type !== 'chi')) add('対々和', tripletsAway(counts, most, melds.length));
  return found.sort((a, b) => a.away - b.away);
}
export const nearest = (all: readonly Plan[]): Plan | null => all[0] ?? null;
/** How far a player is from a hand that can be won. A closed one needs no plan, as riichi is a yaku. */
export function awayOf(counts: Counts, player: Player, winds: Winds, most: Counts = mostOf(player)): number {
  return isClosed(player) ? shanten(counts, most) : nearest(plans(counts, player.melds, most, winds))?.away ?? 9;
}
/** What a call leads to: the best that is left after the discard that follows, with the yaku it goes for. */
export type Prospect = Readonly<{ away: number; plans: readonly Plan[]; kind: number }>;
export function prospect(after: Game, seat: Seat): Prospect | null {
  const player = after.players[seat]!, counts = countKinds(player.hand.map(t => t.kind)), most = mostOf(player), winds = windsOf(after, seat);
  // A kan draws a tile first, and is looked at as it is.
  if (after.phase !== 'discard') { const all = plans(counts, player.melds, most, winds); return { away: all[0]?.away ?? 9, plans: all, kind: -1 }; }
  let best: Prospect | null = null;
  counts.forEach((n, kind) => {
    if (!n || after.barred.includes(kind)) return;
    const all = plans(counts.map((m, k) => k === kind ? m - 1 : m), player.melds, most, winds), away = all[0]?.away ?? 9;
    if (!best || away < best.away) best = { away, plans: all, kind };
  });
  return best;
}
