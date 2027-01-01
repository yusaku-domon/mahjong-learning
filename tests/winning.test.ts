import { describe, expect, it } from 'vitest';
import { botThrow } from '../src/core/bot';
import { claimant, createTiles, discard, draw, isFuriten, newGame, pass, riichiChoices, ron, tsumo, tsumoScore, waitsOf, type Game, type Seat } from '../src/core/game';
import { Practice } from '../src/core/practice';
import { kinds } from './hands';

/** Nothing that is ready, for players who only throw what they draw. */
const DULL = ['147m258p369s1234z', '147m258p369s1567z', '258m369p147s2345z', '369m147p258s3467z'];
/** A game with these hands, in which these tiles are drawn in turn. The dora is the red dragon. */
function table(hands: Partial<Record<Seat, string>>, live: string, rest = 60): Game {
  const tiles = createTiles();
  const take = (kind: number) => { const i = tiles.findIndex(t => t.kind === kind); if (i < 0) throw new Error('No tile left'); return tiles.splice(i, 1)[0]!; };
  const named = ([0, 1, 2, 3] as const).map(seat => hands[seat] ? kinds(hands[seat]).map(take) : null), next = kinds(live).map(take), dora = take(32), ura = take(30);
  const players = named.map((hand, seat) => ({ hand: hand ?? kinds(DULL[seat]!).map(take), river: [], riichi: null, missed: false }));
  const dead = tiles.splice(-14);
  dead[8] = dora; dead[9] = ura;
  return { ...newGame(1), players, live: [...next, ...tiles.splice(0, rest)], dead };
}
/** The player in turn draws and throws the drawn tile, or another one. */
function turn(game: Game, kind?: number, declare = false): Game {
  const next = draw(game), tile = kind === undefined ? next.drawnId! : next.players[next.turn]!.hand.find(t => t.kind === kind)!.id;
  return discard(next, tile, declare);
}
const k = (tile: string) => kinds(tile)[0]!;
const READY = '234m345p67s88s456p'; // waits for 5 and 8 of sou
const yaku = (game: Game) => game.result?.kind === 'win' ? game.result.score.yaku.map(y => y.name) : null;

describe('winning', () => {
  it('warns that the tile to be thrown is one that is waited for', () => {
    const p = Practice.resume({ seed: 1, lesson: false, game: draw(table({ 0: READY }, '5s')), history: [] });
    const { waits, furiten } = p.outlook(p.game.drawnId!);
    expect(waits.map(w => w.kind)).toEqual([k('5s'), k('8s')]);
    expect(furiten).toBe(true);
    const safe = Practice.resume({ seed: 1, lesson: false, game: draw(table({ 0: READY }, '9m')), history: [] });
    expect(safe.outlook(safe.game.drawnId!).furiten).toBe(false);
  });
  it('lets the discard be taken, and moves the points', () => {
    let game = turn(table({ 0: READY }, '9m1z5s'));
    expect(game.phase).toBe('draw');
    game = turn(turn(game));
    expect([game.phase, claimant(game)]).toEqual(['claim', 0]);
    expect(() => draw(game)).toThrow();
    const end = ron(game);
    expect(yaku(end)).toEqual(['断么九', '平和']);
    expect(end.result!.changes).toEqual([2900, 0, -2900, 0]);
    expect(end.points).toEqual([27900, 25000, 22100, 25000]);
    expect(end.phase).toBe('finished');
  });
  it('splits what a drawn tile costs, with the dealer paying double', () => {
    const game = draw(turn(table({ 1: READY }, '9m5s')));
    expect(tsumoScore(game)!.yaku.map(y => y.name)).toEqual(['地和']);
    const later = draw([0, 1, 2, 3, 0].reduce(g => turn(g), table({ 1: READY }, '9m1z2z3z9m5s')));
    const end = tsumo(later);
    expect(yaku(end)).toEqual(['門前清自摸和', '断么九', '平和']);
    expect(end.result!.changes).toEqual([-1300, 2700, -700, -700]);
  });
  it('needs a yaku for a discard', () => {
    const game = turn(turn(table({ 0: '123m456p567s79s22z' }, '1z8s')));
    expect(waitsOf(game, 0)).toEqual([k('8s')]);
    expect(game.phase).toBe('draw');
    expect(isFuriten(game, 0)).toBe(true); // but it went by all the same
  });
  it('gives a discard that two can take to the one who is next', () => {
    const game = turn(table({ 1: READY, 3: '567m234p67s22p678p' }, '5s'));
    expect(claimant(game)).toBe(1);
    expect((ron(game).result as { winner: number }).winner).toBe(1);
    const own = [0, 1].reduce(g => turn(g), table({ 0: READY, 2: '567m234p67s22p678p' }, '9m5s'));
    expect(claimant(own)).toBe(2);
    const first = [0, 1, 2].reduce(g => turn(g), table({ 0: READY, 1: '567m234p67s22p678p' }, '9m1z5s'));
    expect(claimant(first)).toBe(0);
    expect(claimant(pass(first))).toBe(1); // after a pass the next one may
  });
});
describe('furiten', () => {
  it('comes from an own discard, for every tile of the wait, and leaves tsumo', () => {
    let game = turn(table({ 0: READY }, '8s5s1z2z5s'));
    expect(isFuriten(game, 0)).toBe(true);
    game = turn(game);
    expect(game.phase).toBe('draw');
    game = draw(turn(turn(game)));
    expect(tsumoScore(game)).not.toBeNull();
  });
  it('lasts until the next draw after a tile was let go', () => {
    let game = turn(turn(table({ 0: READY }, '9m5s5s1z1z5s')));
    expect(claimant(game)).toBe(0);
    game = pass(game);
    expect([game.phase, isFuriten(game, 0)]).toEqual(['draw', true]);
    game = turn(game);
    expect(game.phase).toBe('draw'); // the second one in the same round
    game = turn(turn(game));
    expect(isFuriten(game, 0)).toBe(false);
    expect(claimant(turn(game))).toBe(0);
  });
  it('lasts to the end after riichi', () => {
    let game = pass(turn(turn(table({ 0: READY }, '9m5s1z1z1z5s'), k('9m'), true)));
    game = turn(turn(turn(game)));
    expect(isFuriten(game, 0)).toBe(true);
    expect(turn(game).phase).toBe('draw');
  });
});
describe('riichi', () => {
  it('is offered only where the hand stays ready', () => {
    const game = draw(table({ 0: '234m345p56s11z456p' }, '9m'));
    expect(riichiChoices(game).map(id => game.players[0]!.hand.find(t => t.id === id)!.kind)).toEqual([k('9m')]);
    expect(riichiChoices(draw(table({}, '9m')))).toEqual([]);
    expect(riichiChoices({ ...game, points: [900, 0, 0, 0] })).toEqual([]);
    expect(riichiChoices({ ...game, live: game.live.slice(0, 3) })).toEqual([]);
    expect(riichiChoices({ ...game, live: game.live.slice(0, 4) })).toHaveLength(1);
    expect(() => discard(game, game.players[0]!.hand[0]!.id, true)).toThrow();
  });
  it('costs 1,000 points once its tile went by, and the winner gets them', () => {
    let game = turn(table({ 0: READY }, '9m1z5s'), k('9m'), true);
    expect([game.points[0], game.deposit]).toEqual([24000, 1000]);
    game = ron(turn(turn(game)));
    expect(yaku(game)).toEqual(['ダブル立直', '一発', '断么九', '平和']);
    expect(game.result!.changes).toEqual([13000, 0, -12000, 0]);
    expect(game.points).toEqual([37000, 25000, 13000, 25000]);
  });
  it('costs nothing when its tile is won', () => {
    const game = ron(turn(table({ 0: '234m345p67s99s456p5s'.replace('67s', '6s'), 2: '567m234p34s22p678p' }, '5s'), k('5s'), true));
    expect(game.points.reduce((a, b) => a + b)).toBe(100000);
    expect([game.deposit, game.points[0]! + game.points[2]!]).toEqual([0, 50000]);
  });
  it('ties the hand, and ends the first round with the next own discard', () => {
    let game = turn(table({ 0: READY }, '9m1z1z1z1m5s'), k('9m'), true);
    game = draw(turn(turn(turn(game))));
    expect(game.players[0]!.riichi!.oneShot).toBe(true);
    expect(() => discard(game, game.players[0]!.hand[0]!.id)).toThrow();
    game = ron(turn(discard(game, game.drawnId!)));
    expect(yaku(game)).toEqual(['ダブル立直', '断么九', '平和']);
  });
  it('is double only with the very first discard', () => {
    const game = [0, 1, 2, 3].reduce(g => turn(g), table({ 0: READY }, '1m1z1z2z9m5s'));
    expect(yaku(ron(turn(turn(game, k('9m'), true))))).toEqual(['立直', '一発', '断么九', '平和']);
  });
  it('adds the ura dora', () => {
    const end = ron(turn(turn(table({ 0: '234m345p67s11z456p' }, '9m5s'), k('9m'), true)));
    expect(yaku(end)).toContain('裏ドラ'); // under the dora lies the north, so it is the east
  });
});
describe('an empty wall', () => {
  it('makes those who are not ready pay', () => {
    const end = (hands: Partial<Record<Seat, string>>) => draw(turn(table(hands, '9m', 0))).result!;
    expect(end({ 0: READY })).toEqual({ kind: 'draw', ready: [0], changes: [3000, -1000, -1000, -1000] });
    expect(end({ 0: READY, 1: '567m234p12s22p678p' }).changes).toEqual([1500, 1500, -1500, -1500]);
    expect(end({}).changes).toEqual([0, 0, 0, 0]);
  });
  it('makes its last tile a yaku', () => {
    expect(yaku(tsumo(draw(turn(table({ 1: READY }, '9m5s', 0)))))).toContain('地和');
    expect(yaku(ron(turn(table({ 1: READY }, '5s', 0))))).toContain('河底撈魚');
  });
});
describe('the robots', () => {
  const play = (seed: number, steps: (g: Game) => void = () => {}) => {
    let game = newGame(seed);
    while (game.phase !== 'finished') {
      steps(game);
      if (game.phase === 'draw') game = draw(game);
      else if (game.phase === 'claim') game = ron(game);
      else if (tsumoScore(game)) game = tsumo(game);
      else { const t = botThrow(game); game = discard(game, t.id, t.riichi); }
    }
    return game;
  };
  it('keep every tile and every point, and get somewhere', () => {
    let won = 0;
    for (let seed = 0; seed < 60; seed++) {
      const end = play(seed, g => {
        expect(new Set([...g.live, ...g.dead, ...g.players.flatMap(p => [...p.hand, ...p.river])].map(t => t.id)).size).toBe(136);
        expect(g.points.reduce((a, b) => a + b) + g.deposit).toBe(100000);
      });
      if (end.result!.kind === 'win') won++;
    }
    expect(won).toBeGreaterThan(40);
  });
  it('do not look at hidden tiles', () => {
    for (let seed = 0; seed < 10; seed++) play(seed, g => {
      if (g.phase !== 'discard') return;
      const hidden = { ...g, live: [...g.live].reverse(), players: g.players.map((p, s) => s === g.turn ? p : { ...p, hand: [] }) };
      expect(botThrow(hidden)).toEqual(botThrow(g));
    });
  });
  it('throw a safe tile against riichi when they are far from ready', () => {
    const game = draw(turn(table({ 0: READY, 1: '147m258p369s1237z' }, '9m8m'), k('9m'), true));
    const safe = draw({ ...game, phase: 'draw', drawnId: null, turn: 1, live: [game.players[1]!.hand.at(-1)!, ...game.live], players: game.players.map((p, s) => s === 1 ? { ...p, hand: [...p.hand.slice(1, 13), { id: 999, kind: k('9m') }] } : p) });
    expect(botThrow(safe).id).toBe(999);
  });
});
describe('practice with winning', () => {
  /** The learner has thrown, and the player across throws a tile to win with. */
  const claimed = (riichi: boolean) => {
    const p = ready();
    p.game = turn(turn(discard(p.game, p.game.drawnId!, riichi), k('1z')), k('5s'));
    return p;
  };
  const ready = () => { const p = new Practice(1, false); p.game = table({ 0: READY }, '9m1z5s2z1m'); p.skip(); return p; };
  it('says what a discard leads to', () => {
    const p = ready();
    expect(p.outlook(p.game.drawnId!)).toEqual({ away: 0, waits: [{ kind: k('5s'), left: 4 }, { kind: k('8s'), left: 2 }], furiten: false });
    expect(p.outlook(p.game.players[0]!.hand[0]!.id).away).toBe(1);
  });
  it('declares, throws for the player, and stops for a tile to win with', () => {
    const p = ready();
    p.declare();
    expect([p.declaring, p.selected]).toEqual([true, null]); // the 8s can go as well
    expect(p.press(p.game.players[0]!.hand[0]!.id)).toBe('ignored');
    p.press(p.game.drawnId!);
    p.throwChosen();
    expect([p.inRiichi, p.declaring, p.canAct]).toEqual([true, false, false]);
    p.game = claimed(true).game;
    expect([p.canRon, p.canAct]).toEqual([true, false]);
    expect(p.pass()).toBe(true);
    p.skip();
    expect(p.finished || p.canTsumo).toBe(true);
    const one = new Practice(1, false);
    one.game = draw(table({ 0: '234m345p56s11z456p' }, '9m'));
    one.declare();
    expect(one.selected).toBe(one.game.drawnId); // nothing else can go
    one.declare();
    expect([one.declaring, one.selected]).toEqual([false, null]);
  });
  it('wins, and cannot be taken back then', () => {
    const p = claimed(false);
    expect(p.canRon).toBe(true);
    expect(p.win()).toBe(true);
    expect([p.finished, p.canUndo, p.undo()]).toEqual([true, false, false]);
  });
  it('goes on from what was saved', () => {
    const p = claimed(false);
    const again = Practice.resume(JSON.parse(JSON.stringify(p.saved)));
    expect(again.game).toEqual(p.game);
    again.pass(); p.pass(); again.skip(); p.skip();
    expect(again.game).toEqual(p.game);
    expect(again.undo()).toBe(true);
  });
});
