import { describe, expect, it } from 'vitest';
import { botCall, botEnds, botKan, botThrow, type Level } from '../src/core/bot';
import { call, canEnd, claim, createTiles, discard, draw, endByNine, faceOf, kan, newGame, ownKans, pass, ron, tsumo, tsumoScore, windsOf, type Game, type Result, type Round, type Seat } from '../src/core/game';
import { GOAL, handSeed, newMatch, ranking, settingOf, settle, standings, type Match, type Options } from '../src/core/match';
import { Practice } from '../src/core/practice';
import { settlement } from '../src/core/score';
import { giving, k, quietly, READY, table, turn, yaku } from './table';

const RULES = { red: false, doubleRon: false }, EAST: Options = { length: 'east', level: 'normal', rules: RULES }, SOUTH: Options = { ...EAST, length: 'south' };
const round = (wind: number, number: number, honba = 0, dealer: Seat = number as Seat): Round => ({ wind, number, honba, dealer });
/** Everyone has thrown a tile, so nothing counts as the first turn any more. */
const later = (game: Game): Game => ({ ...game, thrown: ([0, 1, 2, 3] as const).map(seat => ({ seat, kind: k('1z') })) });
const offer = (game: Game) => { const next = draw(game); return discard(next, next.drawnId!); };

describe('the points that move', () => {
  const bill = { winner: 1, dealer: 0, from: null, base: 2000, honba: 0, deposit: 0 };
  it('come from everyone for a drawn tile, and more from the dealer', () => {
    expect(settlement(bill)).toEqual([-4000, 8000, -2000, -2000]);
    expect(settlement({ ...bill, winner: 0 })).toEqual([12000, -4000, -4000, -4000]);
  });
  it('grow by 300 for each repeat, and the sticks go along', () => {
    expect(settlement({ ...bill, honba: 2, deposit: 1000 })).toEqual([-4200, 9600, -2200, -2200]);
    expect(settlement({ ...bill, from: 3, honba: 2, deposit: 2000 })).toEqual([0, 10600, 0, -8600]);
  });
  it('for a yakuman come from whoever made it certain', () => {
    expect(settlement({ ...bill, base: 8000, honba: 1, liable: 2 })).toEqual([0, 32300, -32300, 0]);
    expect(settlement({ ...bill, base: 8000, honba: 1, from: 3, liable: 2 })).toEqual([0, 32300, -16300, -16000]);
    expect(settlement({ ...bill, base: 8000, from: 2, liable: 2 })).toEqual([0, 32000, -32000, 0]);
    // The other yakuman of the same hand is paid as usual.
    expect(settlement({ ...bill, base: 16000, liable: 2 })).toEqual([-16000, 64000, -40000, -8000]);
  });
});
describe('winds', () => {
  it('follow the dealer', () => {
    const game = newGame(1, null, { round: round(1, 2) });
    expect([game.turn, ...[0, 1, 2, 3].map(s => windsOf(game, s as Seat)[0])]).toEqual([2, 29, 30, 27, 28]);
    expect(windsOf(game, 0)[1]).toBe(28);
  });
  it('make a triplet a yaku for the right player only', () => {
    const hand = (dealer: Seat, wind: number) => { const g = later(draw(table({ 0: '222z234m567p78s99s' }, '9s'))); return tsumoScore({ ...g, round: round(wind, 0, 0, dealer) })!.yaku.map(y => y.name); };
    expect(hand(3, 0)).toContain('自風 南');
    expect(hand(0, 1)).toContain('場風 南');
    expect(hand(0, 0).some(n => n.includes('南'))).toBe(false);
    expect(hand(3, 1).filter(n => n.includes('南'))).toHaveLength(2);
  });
});
describe('red fives', () => {
  it('are one of each suit, and only if wanted', () => {
    expect(createTiles(true).filter(t => t.red).map(t => t.kind)).toEqual([k('5m'), k('5p'), k('5s')]);
    expect(createTiles().some(t => t.red)).toBe(false);
    expect(createTiles(true).filter(t => t.red).map(faceOf)).toEqual([34, 35, 36]);
  });
  const redden = (game: Game): Game => ({ ...game, players: game.players.map((p, s) => s === 1 ? { ...p, hand: p.hand.map((t, i) => t.kind === k('5p') && p.hand[i - 1]?.kind !== t.kind ? { ...t, red: true as const } : t) } : p) });
  it('count as dora, but are no yaku', () => {
    const win = tsumo(later(draw(redden({ ...table({ 1: '555p234m67s88s456p' }, '5s'), turn: 1 }))));
    expect(yaku(win)).toContain('赤ドラ');
    const open = redden(table({ 1: '455p234m678s119s9m' }, '3p')), game = offer(open), option = claim(game)!.calls.find(c => c.use.some(t => t.red))!;
    expect(call(game, option).players[1]!.melds[0]!.tiles.filter(t => t.red)).toHaveLength(1);
  });
  it('can be kept in the hand when another five will do', () => {
    const game = offer(redden(table({ 1: '4555p234m678s19s' }, '5p'))), pons = claim(game)!.calls.filter(c => c.type === 'pon').map(c => c.use.filter(t => t.red).length);
    expect(pons.sort()).toEqual([0, 1]);
  });
  it('are not thrown by a robot that has another one', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const game = draw(redden({ ...table({ 1: '55p234m678s456s99m' }, '1z'), turn: 1 })), without = { ...game, players: game.players.map((p, s) => s === 1 ? { ...p, hand: p.hand.filter(t => t.kind !== k('1z')) } : p) };
      const thrown = game.players[1]!.hand.find(t => t.id === botThrow(without, level).id)!;
      expect(thrown.red).toBeUndefined();
    }
  });
});
describe('a hand that ends without a winner', () => {
  const reason = (game: Game) => game.result?.kind === 'draw' ? game.result.reason : null;
  it('with nine kinds of ones, nines and honors in the first turn', () => {
    const game = draw(table({ 0: '19m19p19s123z2345m' }, '6m'));
    expect(canEnd(game)).toBe(true);
    expect(reason(endByNine(game))).toBe('nine');
    expect(canEnd(draw(table({ 0: '19m19p19s12z23456m' }, '7m')))).toBe(false);
    expect(canEnd(draw(turn(turn(turn(turn(table({ 0: '19m19p19s123z2345m' }, '6m'))))))) ).toBe(false);
    expect([botEnds(game), botEnds(draw(table({ 0: '19m19p19s12345z23m' }, '4m')))]).toEqual([true, false]);
  });
  const windy = { 0: '1z147m258p369s667z', 1: '1z147m258p369s557z', 2: '1z258m369p147s55z2m', 3: '1z369m147p258s2z4z3m' };
  it('with the same wind from all four in the first turn', () => {
    let game = table(windy, '3z4z9s9p');
    for (let i = 0; i < 4; i++) { const next = draw(game); game = discard(next, next.players[next.turn]!.hand.find(t => t.kind === k('1z'))!.id); if (i < 3) game = quietly(game); }
    expect(reason(game)).toBe('winds');
    let other = table(windy, '3z4z9s9p');
    for (let i = 0; i < 4; i++) { const next = draw(other); other = quietly(discard(next, next.players[next.turn]!.hand.find(t => t.kind === k(i === 3 ? '9p' : '1z'))!.id)); }
    expect(reason(other)).toBeNull();
  });
  const stick = { at: 0, since: 0, double: false, oneShot: false, paid: true };
  it('with riichi from all four, unless the last tile wins', () => {
    const with3 = (game: Game): Game => ({ ...game, players: game.players.map((p, s) => s ? { ...p, riichi: stick } : p) });
    const last = with3(draw(table({ 0: '234m345p67s88s456p' }, '9m'))), game = discard(last, last.drawnId!, true);
    expect([reason(game), game.deposit, game.points[0]]).toEqual(['riichi', 1000, 24000]);
    expect(game.result).toMatchObject({ ready: [0, 1, 2, 3], changes: [0, 0, 0, 0] });
    const given = with3(draw(table({ 0: '234m345p67s88s456p', 2: '234m567p11s456s78m' }, '9m')));
    expect(claim(discard(given, given.drawnId!, true))).toMatchObject({ seat: 2, ron: true });
  });
  it('with four kans of more than one player, after the discard', () => {
    const set = (n: number) => Array.from({ length: n }, (_, i) => ({ type: 'closed kan' as const, tiles: [{ id: 500 + i, kind: 0 }], taken: null, from: null, added: null }));
    const kans = (own: number, others: number): Game => { const g = draw(table({}, '9m')); return { ...g, kans: 4, players: g.players.map((p, s) => ({ ...p, melds: set(s === 0 ? own : s === 1 ? others : 0) })) }; };
    const thrown = (game: Game) => reason(quietly(discard(game, game.drawnId!)));
    expect([thrown(kans(3, 1)), thrown(kans(4, 0))]).toEqual(['kans', null]);
  });
  it('pays a mangan to who threw only ones, nines and honors', () => {
    const end = (live: string) => draw(quietly(turn(table({}, live, 0)))).result!;
    expect(end('9m')).toMatchObject({ mangan: [0], changes: [12000, -4000, -4000, -4000] });
    expect(end('5m')).toMatchObject({ mangan: [], changes: [0, 0, 0, 0] });
    // Not with a discard that was called.
    const last = quietly(turn(table({}, '9m', 0))), called: Game = { ...last, thrown: [{ seat: 0, kind: k('1z') }, ...last.thrown] };
    expect(draw(called).result).toMatchObject({ mangan: [], changes: [0, 0, 0, 0] });
  });
});
describe('one tile and two winners', () => {
  const both = (doubleRon: boolean) => offer({ ...table({ 1: READY, 2: '234m345p67s99s456p' }, '5s'), rules: { red: false, doubleRon }, deposit: 1000, points: [24000, 25000, 25000, 25000], round: round(0, 0, 1) });
  it('is for the next in turn, or for both', () => {
    expect(ron(both(false)).result).toMatchObject({ wins: [{ winner: 1 }] });
    const second = ron(both(true));
    expect([second.phase, claim(second)]).toMatchObject(['claim', { seat: 2, ron: true }]);
    const { result, points } = ron(second);
    expect(result).toMatchObject({ kind: 'win', wins: [{ winner: 1 }, { winner: 2 }] });
    const [one, two] = result!.kind === 'win' ? result!.wins.map(w => w.changes) : [];
    // The stick and the extra for the repeat go to the first one only.
    expect([one!.reduce((a, b) => a + b), two!.reduce((a, b) => a + b)]).toEqual([1000, 0]);
    expect(points.reduce((a, b) => a + b)).toBe(100000);
  });
  it('is for the first one alone when the other lets it go', () => {
    const game = pass(ron(both(true)));
    expect(game.result).toMatchObject({ wins: [{ winner: 1 }] });
  });
});
describe('thirteen orphans', () => {
  const orphans = { 1: '11m19p19s1234567z' };
  it('can take the tile of a closed kan, and nothing else can', () => {
    const game = draw(table({ 0: '9999m234p567p888s', ...orphans, 2: '78m234s567s99p345p' }, '2s'));
    const made = kan(game, ownKans(game)[0]!);
    expect(claim(made)).toMatchObject({ seat: 1, ron: true });
    expect(yaku(ron(made))).toContain('国士無双');
    const gone = pass(made);
    expect([gone.phase, gone.shown, gone.players[2]!.missed]).toEqual(['draw', 2, false]);
    const other = draw(table({ 0: '9999m234p567p888s', 2: '78m234s567s99p345p' }, '2s'));
    expect(kan(other, ownKans(other)[0]!).phase).toBe('draw');
  });
});
describe('who made a yakuman certain', () => {
  it('pays for it', () => {
    let game = table({ 1: '55z66z77z234m99p55s' }, '5z'), seats = 0;
    for (const dragon of ['5z', '6z', '7z']) {
      game = offer(giving({ ...game, turn: 0, phase: 'draw', drawnId: null } as Game, dragon)); seats++;
      game = call(game, claim(game)!.calls.find(c => c.type === 'pon')!);
      expect(game.players[1]!.liable).toEqual(seats === 3 ? { seat: 0, yaku: '大三元' } : undefined);
      if (seats < 3) game = quietly(discard(game, game.players[1]!.hand.find(t => t.kind < 27)!.id));
      if (game.phase === 'finished') throw new Error('over');
    }
  });
});

const over = (match: Match, result: Partial<Extract<Result, { kind: 'draw' }>> | { winner: Seat }, points = match.points): Match => {
  const full: Result = 'winner' in result ? { kind: 'win', wins: [{ winner: result.winner, score: {} as never, liable: null, changes: [0, 0, 0, 0] }], from: null, tile: { id: 0, kind: 0 }, changes: [0, 0, 0, 0] }
    : { kind: 'draw', reason: 'wall', ready: [], mangan: [], by: null, changes: [0, 0, 0, 0], ...result };
  return settle(match, { ...newGame(1, null, settingOf(match)), result: full, points, phase: 'finished' });
};
const at = (options: Options, r: Round, points = [25000, 25000, 25000, 25000]): Match => ({ ...newMatch(1, options), first: 0, round: r, points });
describe('a match', () => {
  it('starts with a dealer who is not always the same', () => {
    expect(new Set(Array.from({ length: 40 }, (_, seed) => newMatch(seed, EAST).round.dealer)).size).toBe(4);
    const m = newMatch(5, EAST);
    expect(newGame(handSeed(m), null, settingOf(m)).turn).toBe(m.first);
  });
  it('keeps the dealer after a win, when ready, and when a hand was ended early', () => {
    const m = at(SOUTH, round(0, 1, 2));
    expect(over(m, { winner: 1 }).round).toEqual(round(0, 1, 3));
    expect(over(m, { winner: 2 }).round).toEqual(round(0, 2, 0));
    expect(over(m, { ready: [1] }).round).toEqual(round(0, 1, 3));
    expect(over(m, { ready: [0, 2] }).round).toEqual(round(0, 2, 3));
    expect(over(m, { reason: 'nine' }).round).toEqual(round(0, 1, 3));
  });
  it('goes on to the south, and ends after its fourth hand', () => {
    const after = over(at(SOUTH, round(0, 3)), { winner: 0 }, [40000, 20000, 20000, 20000]);
    expect([after.over, after.round]).toEqual([false, round(1, 0)]);
    expect(over(at(SOUTH, round(1, 3)), { winner: 0 }, [40000, 20000, 20000, 20000]).over).toBe(true);
    expect(over(at(EAST, round(0, 3)), { winner: 0 }, [40000, 20000, 20000, 20000]).over).toBe(true);
  });
  it('goes on for another round until somebody has enough', () => {
    const close = [29900, 25100, 25000, 20000], more = over(at(EAST, round(0, 3)), { winner: 0 }, close);
    expect([more.over, more.round]).toEqual([false, round(1, 0)]);
    expect(over(more, { winner: 1 }, close).over).toBe(false);
    expect(over(more, { winner: 1 }, [25100, 30000, 24900, 20000]).over).toBe(true);
    expect(GOAL).toBe(30000);
    expect(over(at(EAST, round(1, 3)), { winner: 1 }, close).over).toBe(true);
  });
  it('ends when the last dealer goes on in front, but not further behind', () => {
    const last = at(EAST, round(0, 3)), front = [20000, 20000, 20000, 40000];
    expect(over(last, { winner: 3 }, front).over).toBe(true);
    expect(over(last, { ready: [3] }, front).over).toBe(true);
    expect(over(last, { winner: 3 }, [40000, 20000, 10000, 30000]).over).toBe(false);
    expect(over(last, { winner: 3 }, [25000, 24000, 22000, 29000]).over).toBe(false);
    expect(over(last, { reason: 'winds' }, front).over).toBe(false);
  });
  it('ends when somebody has less than nothing, but not at zero', () => {
    const m = at(SOUTH, round(0, 0));
    expect(over(m, { winner: 0 }, [60000, 20000, 20100, -100]).over).toBe(true);
    expect(over(m, { winner: 0 }, [60000, 20000, 20000, 0]).over).toBe(false);
  });
  it('gives what is left on the table to the first place, and counts the places', () => {
    const end = over({ ...at(EAST, round(0, 3)), deposit: 0 }, { winner: 0 }, [35000, 25000, 25000, 15000]);
    expect(standings(end)).toEqual([{ seat: 0, place: 1, points: 35000, total: 25 }, { seat: 1, place: 2, points: 25000, total: 5 }, { seat: 2, place: 3, points: 25000, total: -5 }, { seat: 3, place: 4, points: 15000, total: -25 }]);
    expect(ranking({ points: [25000, 25000, 25000, 25000], first: 2 })).toEqual([2, 3, 0, 1]);
    const left = settle(at(EAST, round(0, 3)), { ...newGame(1), round: round(0, 3), phase: 'finished', deposit: 2000, points: [34000, 24000, 25000, 15000], result: { kind: 'draw', reason: 'wall', ready: [0], mangan: [], by: null, changes: [0, 0, 0, 0] } });
    expect([left.over, left.points[0], left.deposit]).toEqual([true, 36000, 0]);
  });
  it('can be played to the end by robots, with every tile and point', () => {
    for (const [seed, level] of [[3, 'easy'], [4, 'normal'], [5, 'hard']] as [number, Level][]) {
      let m = newMatch(seed, { ...EAST, level, rules: { red: true, doubleRon: true } });
      while (!m.over) {
        expect(m.played.length).toBeLessThan(40);
        let g = newGame(handSeed(m), null, settingOf(m));
        while (g.phase !== 'finished') {
          if (g.phase === 'draw') g = draw(g);
          else if (g.phase === 'claim') { const asked = claim(g)!, option = asked.ron ? null : botCall(g, asked, level); g = asked.ron ? ron(g) : option ? call(g, option) : pass(g); }
          else if (tsumoScore(g)) g = tsumo(g);
          else if (botEnds(g)) g = endByNine(g);
          else { const option = botKan(g, level), t = botThrow(g, level); g = option ? kan(g, option) : discard(g, t.id, t.riichi); }
          expect(g.points.reduce((a, b) => a + b) + g.deposit).toBe(100000);
        }
        m = settle(m, g);
      }
      expect(m.points.reduce((a, b) => a + b)).toBe(100000);
    }
  });
});
describe('what goes by itself', () => {
  const of = (hand: string, live: string) => { const p = new Practice(1, null); p.game = table({ 0: hand }, live); return p; };
  it('wins at once if wanted', () => {
    const p = of(READY, '5s');
    p.skip();
    expect([p.canTsumo, p.finished]).toEqual([true, false]);
    p.autoWin = true;
    p.skip();
    expect(p.game.result).toMatchObject({ wins: [{ winner: 0 }] });
    const q = of(READY, '9m5s');
    q.autoWin = true;
    q.game = offer(turn(q.game));
    q.skip();
    expect(q.game.result).toMatchObject({ wins: [{ winner: 0 }], from: 1 });
  });
  it('goes on when others win with the same tile', () => {
    const p = of(READY, '9m'), game = offer({ ...table({ 0: READY, 1: '234m345p67s99s456p' }, '5s'), turn: 3, rules: { red: false, doubleRon: true } });
    p.game = game;
    expect(p.win()).toBe(true);
    expect(p.game.result).toMatchObject({ wins: [{ winner: 0 }, { winner: 1 }] });
  });
  it('throws each drawn tile, but not one that wins', () => {
    const p = of(READY, '9m1z2z3z5s');
    p.autoThrow = true;
    p.skip();
    expect([p.game.players[0]!.river.map(t => t.kind), p.canTsumo]).toEqual([[k('9m')], true]);
  });
  it('advises what a strong player would do', () => {
    const p = of(READY, '5s');
    p.skip();
    expect(p.advice).toEqual({ do: 'win' });
    const q = of('234m345p67s88s456p', '9m');
    q.skip();
    expect(q.advice).toMatchObject({ do: 'throw', id: q.game.drawnId, riichi: true });
  });
});
describe('what the learner is told about a tile', () => {
  it('counts the tiles that bring the hand nearer', () => {
    const p = new Practice(1, null);
    // Without the nine of man: 4 and 7 of man, 6 and 9 of sou, and the east, which makes a pair beside 7, 8 and 9 of sou.
    p.game = draw(table({ 0: '123456p56m78s99s1z' }, '9m'));
    expect([p.outlook(p.game.drawnId!).away, p.useful(p.game.drawnId!)]).toEqual([1, 4 + 4 + 4 + 2 + 3]);
  });
  it('says what is safe after a riichi', () => {
    const p = new Practice(1, null), game = draw(table({ 0: '1m159p258s1234z77z' }, '9s'));
    p.game = game;
    expect(p.safe(k('1m'))).toBeNull();
    p.game = { ...game, thrown: [{ seat: 2, kind: k('1m') }, { seat: 3, kind: k('5p') }, { seat: 1, kind: k('9p') }], players: game.players.map((q, s) => s === 2 ? { ...q, riichi: { at: 0, since: 1, double: false, oneShot: false, paid: true } } : q) };
    // The own discard, one that was thrown before the riichi, one that went by after it, and a tile that nobody threw.
    expect(['1m', '5p', '9p', '2s'].map(t => p.safe(k(t)))).toEqual([true, false, true, false]);
  });
});
describe('the strong robot', () => {
  it('declares riichi, and gives up a bad hand before a riichi', () => {
    const ready = draw({ ...table({ 1: '234m345p67s88s456p' }, '9m'), turn: 1 });
    expect(botThrow(ready, 'hard')).toEqual({ id: ready.drawnId, riichi: true });
    const start = table({ 1: '1258m147p369s55z2z' }, '3z'), bad = draw({ ...start, turn: 1, thrown: [{ seat: 2, kind: k('1m') }], players: start.players.map((p, s) => s === 2 ? { ...p, riichi: { at: 0, since: 0, double: false, oneShot: false, paid: true } } : p) });
    expect(bad.players[1]!.hand.find(t => t.id === botThrow(bad, 'hard').id)!.kind).toBe(k('1m'));
  });
  it('does not look at what it cannot see', () => {
    const game = draw(newGame(11)), other: Game = { ...game, live: [...game.live].reverse(), dead: game.dead.map((t, i) => i === 8 ? t : game.players[2]!.hand[i % 13]!), players: game.players.map((p, s) => s ? { ...p, hand: [...game.live.slice(s * 13, s * 13 + 13)] } : p) };
    expect(botThrow(other, 'hard')).toEqual(botThrow(game, 'hard'));
  });
});
