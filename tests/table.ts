import { claim, createTiles, discard, draw, newGame, pass, type Game, type Seat, type Tile } from '../src/core/game';
import { kinds } from './hands';

/** Nothing that is ready, for players who only throw what they draw. */
const DULL = ['147m258p369s1234z', '147m258p369s1567z', '258m369p147s2345z', '369m147p258s3467z'];
/** A game with these hands, in which these tiles are drawn in turn. The dora is the red dragon. */
export function table(hands: Partial<Record<Seat, string>>, live: string, rest = 60): Game {
  const tiles = createTiles();
  const take = (kind: number) => { const i = tiles.findIndex(t => t.kind === kind); if (i < 0) throw new Error('No tile left'); return tiles.splice(i, 1)[0]!; };
  const named = ([0, 1, 2, 3] as const).map(seat => hands[seat] ? kinds(hands[seat]).map(take) : null), next = kinds(live).map(take), dora = take(32), ura = take(30);
  /** The dull tile, or if all of it is in use, another one that goes with nothing. */
  const dull = (seat: number) => kinds(DULL[seat]!).reduce<Tile[]>((hand, kind) => {
    const apart = (t: Tile) => hand.every(h => h.kind !== t.kind && (t.kind > 26 || h.kind > 26 || Math.abs(h.kind - t.kind) > 2));
    return [...hand, take((tiles.find(t => t.kind === kind) ?? tiles.find(apart))!.kind)];
  }, []);
  const players = named.map((hand, seat) => ({ hand: hand ?? dull(seat), melds: [], river: [], riichi: null, missed: false }));
  const dead = tiles.splice(-14);
  dead[8] = dora; dead[9] = ura;
  return { ...newGame(1), players, live: [...next, ...tiles.splice(0, rest)], dead };
}
/** These tiles are drawn next. */
export const giving = (game: Game, live: string): Game => ({ ...game, live: [...kinds(live).map((kind, i) => ({ id: 900 + game.thrown.length * 10 + i, kind })), ...game.live] });
/** Who can win with the last discard. */
export const claimant = (game: Game) => { const asked = claim(game); return asked?.ron ? asked.seat : null; };
/** The player in turn draws and throws the drawn tile, or another one. Nobody calls it. */
export function turn(game: Game, kind?: number, declare = false): Game {
  let next = draw(game), tile = kind === undefined ? next.drawnId! : next.players[next.turn]!.hand.find(t => t.kind === kind)!.id;
  next = discard(next, tile, declare);
  while (claim(next)?.ron === false) next = pass(next);
  return next;
}
/** The same without the offers to call. */
export const quietly = (game: Game): Game => claim(game)?.ron === false ? quietly(pass(game)) : game;
export const k = (tile: string) => kinds(tile)[0]!;
export const READY = '234m345p67s88s456p'; // waits for 5 and 8 of sou
export const yaku = (game: Game) => game.result?.kind === 'win' ? game.result.wins[0]!.score.yaku.map(y => y.name) : null;

