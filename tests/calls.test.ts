import { describe, expect, it } from 'vitest';
import { botCall, botKan, botThrow } from '../src/core/bot';
import { call, canThrow, claim, discard, doraIndicators, draw, isFuriten, kan, newGame, ownKans, pass, riichiChoices, ron, seenBy, tsumo, tsumoScore, waitsOf, type Call, type Game, type Seat } from '../src/core/game';
import { plans, prospect } from '../src/core/plan';
import { Practice } from '../src/core/practice';
import { countKinds } from '../src/core/shape';
import { kinds } from './hands';
import { giving, k, quietly, READY, table, turn, yaku } from './table';

/** The player in turn draws and throws this kind, and the others can answer. */
const offer = (game: Game, kind?: string) => { const next = draw(game); return discard(next, kind ? next.players[next.turn]!.hand.find(t => t.kind === k(kind))!.id : next.drawnId!); };
const find = (game: Game, type: Call['type'], low?: string) => claim(game)!.calls.find(c => c.type === type && (!low || c.use[0]!.kind === k(low)))!;
const tilesOf = (game: Game, seat: Seat) => game.players[seat]!.hand.map(t => t.kind);
const PAIRS = '234m55p678s99m55z1s'; // ready for nothing, with pairs of 5p, 9m and white

describe('calling', () => {
  it('makes a run only from the player before, and a triplet from anyone', () => {
    const run = offer(table({ 1: '234m55p678s99m12s5z' }, '3s'));
    expect(claim(run)).toMatchObject({ seat: 1, ron: false });
    expect(claim(run)!.calls.map(c => c.type)).toEqual(['chi']);
    expect(claim(offer(table({ 2: '234m55p678s99m12s5z' }, '3s')))).toBeNull();
    const three = offer(table({ 3: PAIRS }, '5z'));
    expect(claim(three)!.seat).toBe(3);
    const next = call(three, find(three, 'pon'));
    expect([next.turn, next.phase, next.drawnId]).toEqual([3, 'discard', null]);
    expect(next.players[3]!.melds[0]).toMatchObject({ type: 'pon', from: 0 });
    expect([next.players[0]!.river.length, next.thrown.length, next.last]).toEqual([0, 1, null]);
    expect(tilesOf(next, 3)).toHaveLength(11);
    expect(quietly(discard(next, next.players[3]!.hand[0]!.id)).turn).toBe(0); // the two between are passed over
  });
  it('offers each way to make a run', () => {
    const game = offer(table({ 1: '2356p11m789s19m1z5z' }, '4p'));
    expect(claim(game)!.calls.map(c => c.use.map(t => t.kind))).toEqual([[k('2p'), k('3p')], [k('3p'), k('5p')], [k('5p'), k('6p')]]);
  });
  it('gives a triplet before a run, and a win before both', () => {
    const hands = { 1: '234m55p678s99m12s5z', 3: '678p33s123m456m7z1p' } as const;
    const game = offer(table(hands, '3s'));
    expect([claim(game)!.seat, claim(game)!.calls[0]!.type]).toEqual([3, 'pon']);
    expect(claim(pass(game))).toMatchObject({ seat: 1, ron: false });
    expect(pass(pass(game)).phase).toBe('draw');
    const won = offer(table({ ...hands, 2: '234m345p45s99s456p' }, '3s'));
    expect(claim(won)).toMatchObject({ seat: 2, ron: true });
  });
  it('lets another winner go first when one calls instead of winning', () => {
    const game = offer(table({ 1: '234m345p45s66s456p', 2: '567m234p45s22p678p' }, '6s'));
    expect(claim(game)).toMatchObject({ seat: 1, ron: true });
    const next = call(game, find(game, 'pon'));
    expect(claim(next)).toMatchObject({ seat: 2, ron: true });
    expect(next.players[1]!.melds).toHaveLength(0);
  });
  it('does not let the set only change places', () => {
    const game = offer(table({ 1: '1456p234m678s11z5z' }, '4p')), low = call(game, find(game, 'chi', '5p')), can = (g: Game) => new Set(g.players[1]!.hand.filter(t => canThrow(g, t)).map(t => t.kind));
    expect(low.barred).toEqual([k('4p'), k('7p')]);
    expect(can(low).has(k('4p'))).toBe(false);
    expect(() => discard(low, low.players[1]!.hand.find(t => t.kind === k('4p'))!.id)).toThrow();
    const high = offer(table({ 1: '4556p234m678s1z5z9s' }, '7p'));
    expect(call(high, find(high, 'chi')).barred).toEqual([k('7p'), k('4p')]);
    const middle = offer(table({ 1: '4556p234m678s1z5z9s' }, '5p'));
    expect(call(middle, find(middle, 'chi')).barred).toEqual([k('5p')]);
    const edge = offer(table({ 1: '124p234m678s119s5z' }, '3p'));
    expect(call(edge, find(edge, 'chi', '1p')).barred).toEqual([k('3p')]); // there is nothing below 1
    const three = offer(table({ 1: '555z234m678s119s2p' }, '5z')), pair = call(three, find(three, 'pon'));
    expect([pair.barred, can(pair).has(k('5z')), can(pair).has(k('2p'))]).toEqual([[k('5z')], false, true]);
    const after = discard(low, low.players[1]!.hand.find(t => t.kind === k('5z'))!.id);
    expect(after.barred).toEqual([]);
  });
  it('is over with the last tile of the wall, and after riichi', () => {
    expect(claim(offer(table({ 3: PAIRS }, '5z', 0)))).toBeNull();
    const game = turn(table({ 0: '234m345p67s55z456p' }, '9m5z'), k('9m'), true);
    expect(claim(offer(game))).toBeNull();
  });
  it('ends the first round of riichi, and keeps the riichi tile of who was called', () => {
    let game = turn(table({ 0: '234m345p67s88s456p', 3: PAIRS }, '9m1z5z'), k('9m'), true);
    game = offer(game, '1z');
    expect([game.phase, game.turn]).toEqual(['draw', 2]);
    expect(game.players[0]!.riichi!.oneShot).toBe(true);
    const from3 = offer(game);
    expect(call(from3, find(from3, 'pon')).players[0]!.riichi).toMatchObject({ oneShot: false, paid: true });
    const riichi = draw(table({ 0: '234m345p67s88s456p', 3: PAIRS }, '5z')), said = discard(riichi, riichi.drawnId!, true), taken = call(said, find(said, 'pon'));
    expect([taken.deposit, taken.points[0], taken.players[0]!.river.length]).toEqual([1000, 24000, 0]);
    // The next own discard lies on its side in its place, and nothing is paid again.
    let later = quietly(discard(taken, taken.players[3]!.hand[0]!.id));
    later = quietly(discard(draw(later), draw(later).drawnId!));
    expect([later.players[0]!.riichi!.at, later.players[0]!.river.length, later.deposit]).toEqual([0, 1, 1000]);
  });
  it('remembers called discards for furiten', () => {
    // The own 5s was called away, and it is waited for.
    let game = offer(table({ 0: '234m345p67s88s456p', 1: '55s123m789p1234z7m' }, '5s'));
    game = call(game, find(game, 'pon'));
    expect(game.players[0]!.river).toHaveLength(0);
    expect(isFuriten(game, 0)).toBe(true);
  });
  it('keeps who lets a win go from the next one', () => {
    const game = offer(table({ 0: '9m1z2z3z5z6z1p4p7p2s5s8s9s', 1: READY }, '5s'));
    expect([claim(game)!.ron, isFuriten(game, 1), isFuriten(pass(game), 1)]).toEqual([true, false, true]);
  });
  it('opens the hand for good', () => {
    const game = offer(turn(turn(turn(table({ 0: PAIRS }, '1z2z3z5z')))));
    const next = call(game, find(game, 'pon'));
    expect(next.turn).toBe(0);
    expect(riichiChoices(next)).toEqual([]);
    expect(seenBy(next, 2)[k('5z')]).toBe(3);
  });
  it('wins with a yaku only', () => {
    const open = (hand: string, set: string) => { const game = offer(table({ 1: hand }, set)); return call(game, find(game, 'pon')); };
    const white = open('234m55p67s55z345p9m', '5z'), throwing = (g: Game, t: string) => quietly(discard(g, g.players[1]!.hand.find(x => x.kind === k(t))!.id));
    const ready = throwing(white, '9m');
    expect(waitsOf(ready, 1)).toEqual([k('5s'), k('8s')]);
    expect(yaku(ron(offer(giving(ready, '8s'))))).toEqual(['役牌 白']);
    const none = throwing(open('234m55p67s99m345p1m', '9m'), '1m');
    expect(claim(offer(giving(none, '8s')))?.ron ?? false).toBe(false);
  });
});
describe('a kan', () => {
  const FOUR = '5555z234m678s123p';
  it('draws from the dead wall, and the wall gets shorter', () => {
    const before = draw(table({ 0: FOUR }, '9m')), made = kan(before, ownKans(before)[0]!);
    expect([made.phase, made.live.length, made.shown, made.kans]).toEqual(['draw', before.live.length - 1, 2, 1]);
    const after = draw(made);
    expect([after.drawnId, after.wallOffset, after.turn]).toEqual([before.dead[12]!.id, before.wallOffset, 0]);
    expect(doraIndicators(after)).toEqual([before.dead[8], before.dead[6]]);
    expect(after.players[0]!.hand).toHaveLength(11);
    expect(riichiChoices(after).length >= 0 && after.players[0]!.melds[0]!.type).toBe('closed kan');
  });
  it('from a discard turns its indicator with the next discard', () => {
    const game = offer(table({ 2: '555z234m678s1239p' }, '5z')), made = call(game, find(game, 'kan'));
    expect([made.turn, made.phase, made.shown, made.due]).toEqual([2, 'draw', 1, true]);
    const thrown = discard(draw(made), draw(made).drawnId!);
    expect([thrown.shown, thrown.due]).toEqual([2, false]);
  });
  it('can be added to a triplet, and robbed', () => {
    const start = offer(table({ 0: '234m345p79s99s456p', 1: '88s123m789p1235z9m' }, '8s'));
    // Seat 1 takes the 8s that seat 0 throws, and draws the last one later.
    let game = call(start, find(start, 'pon'));
    game = quietly(discard(game, game.players[1]!.hand.find(t => t.kind === k('5z'))!.id));
    game = { ...giving(game, '1z2z3z8s'), thrown: [] }; // as if seat 0 had not thrown the 8s itself
    game = draw(turn(turn(turn(game))));
    expect(ownKans(game)).toEqual([{ kind: k('8s'), added: true }]);
    const adding = kan(game, ownKans(game)[0]!);
    expect(adding.players[1]!.melds[0]).toMatchObject({ type: 'kan', added: { kind: k('8s') } });
    expect(claim(adding)).toMatchObject({ seat: 0, ron: true, calls: [] });
    const end = ron(adding);
    expect(yaku(end)).toContain('槍槓');
    expect(end.result).toMatchObject({ wins: [{ winner: 0 }], from: 1 });
    const let_go = pass(adding);
    expect([let_go.phase, let_go.turn, let_go.kans, let_go.due]).toEqual(['draw', 1, 1, true]);
    expect(isFuriten(let_go, 0)).toBe(true);
  });
  it('gives a yaku to who wins with the extra tile', () => {
    let game = draw(table({ 0: '5555z234m678s99p5p' }, '6p'));
    game = { ...game, dead: game.dead.map((t, i) => i === 12 ? { id: 900, kind: k('7p') } : t) };
    const end = tsumo(draw(kan(game, ownKans(game)[0]!)));
    expect(yaku(end)).toEqual(['門前清自摸和', '嶺上開花', '役牌 白']);
  });
  it('after riichi needs the drawn tile and the same wait', () => {
    const riichi = (hand: string, tiles: string) => draw(turn(turn(turn(turn(table({ 0: hand }, tiles), k('9m'), true)))));
    expect(ownKans(riichi('234m345p67s88s555z', '9m1z1z2z5z'))).toEqual([{ kind: k('5z'), added: false }]);
    // 3334 waits for 2, 4 and 5; without the 3s only the 4 is left.
    expect(ownKans(riichi('3334p678s234m555z', '9m1z1z2z3p'))).toEqual([]);
    expect(ownKans(riichi('555z234m678s12p99s', '9m1z1z2z3z'))).toEqual([]);
    // The four were there before, and the drawn tile would take the place of one of them.
    expect(ownKans(riichi('222234m567p99s55s', '9m1z1z2z5m'))).toEqual([]);
  });
  it('is not possible right after a call, without a wall, or a fifth time', () => {
    const game = draw(table({ 0: FOUR }, '9m'));
    expect(ownKans({ ...game, drawnId: null })).toEqual([]);
    expect(ownKans({ ...game, live: [] })).toEqual([]);
    expect(ownKans({ ...game, kans: 4 })).toEqual([]);
    const four = Array.from({ length: 4 }, () => ({ type: 'closed kan', tiles: [], taken: null, from: null, added: null } as const)), game5 = offer(table({ 2: '555z234m678s1239p' }, '5z'));
    const fifth = { ...game5, kans: 4, players: game5.players.map((p, s) => s === 0 ? { ...p, melds: four } : p) };
    expect(claim(fifth)!.calls.map(c => c.type)).toEqual(['pon']);
  });
  it('ends the first round of riichi', () => {
    const game = draw(turn(table({ 0: READY, 1: FOUR }, '9m9m'), k('9m'), true)), made = kan(game, ownKans(game)[0]!);
    expect([game, made].map(g => g.players[0]!.riichi!.oneShot)).toEqual([true, false]);
  });
});
describe('the way to a yaku', () => {
  const plan = (hand: string, seat: Seat = 1) => plans(countKinds(kinds(hand)), [], Array<number>(34).fill(4), [27 + seat, 27]).map(p => p.name + p.away);
  it('sees triplets that count, and pairs that can become one', () => {
    expect(plan('234m55p67s555z345p')[0]).toBe('役牌0');
    expect(plan('234m55p678s55z345p')[0]).toBe('役牌0');
    expect(plan('234m55p678s33z345p', 1).some(n => n.startsWith('役牌'))).toBe(false); // the west is of no use to the south
  });
  it('does not count on a discard that is not allowed', () => {
    const game = offer(table({ 1: '4p56p234m678s99m55z' }, '4p')), after = call(game, find(game, 'chi'));
    expect(after.barred).toContain(prospect({ ...after, barred: [] }, 1)!.kind);
    expect(after.barred).not.toContain(prospect(after, 1)!.kind);
  });
  it('sees simple tiles, one suit and triplets', () => {
    expect(plan('234m55p67s345p678p')[0]).toBe('断么九0');
    expect(plan('123m456m99m78m33z2z')[0]).toBe('混一色1');
    expect(plan('111m222p44s66s77s9p')[0]).toBe('対々和1');
  });
});
describe('robots that call', () => {
  it('do not break a hand for a kan', () => {
    const kanOf = (hand: string) => { const game = draw(table({ 0: hand }, '1z')); return [ownKans(game).length, botKan(game)?.kind ?? null]; };
    expect(kanOf('333345m678s12p99s')).toEqual([1, null]);
    expect(kanOf('3333m456m678s12p9s')).toEqual([1, k('3m')]);
  });
  const chosen = (hand: string, tile: string) => { const game = offer(table({ 1: hand }, tile)), asked = claim(game); return asked && asked.seat === 1 ? botCall(game, asked)?.type ?? null : 'nothing'; };
  it('take a triplet that is a yaku, and no run that leads to none', () => {
    expect(chosen('234m56p678s99m55z1s', '5z')).toBe('pon');
    expect(chosen('123m56p678s99m123z', '4p')).toBeNull();
    expect(chosen('234m56p67s88s456p3m', '4p')).toBe('chi');
  });
  it('do not open a closed hand that is far from ready', () => expect(chosen('234m56p13579s2m4p8p', '4p')).toBeNull());
  it('always have a yaku, or a way to one, once they are open', () => {
    let open = 0;
    for (let seed = 0; seed < 40; seed++) {
      let game = newGame(seed);
      while (game.phase !== 'finished') {
        if (game.phase === 'draw') game = draw(game);
        else if (game.phase === 'claim') { const asked = claim(game)!, option = asked.ron ? null : botCall(game, asked); game = asked.ron ? ron(game) : option ? call(game, option) : pass(game); if (option) expect(prospect(game, asked.seat)!.plans.length).toBeGreaterThan(0); }
        else if (tsumoScore(game)) game = tsumo(game);
        else { const option = botKan(game), t = botThrow(game); game = option ? kan(game, option) : discard(game, t.id, t.riichi); }
      }
      if (game.result!.kind === 'win' && game.players[game.result!.wins[0]!.winner]!.melds.length) open++;
    }
    expect(open).toBeGreaterThan(5);
  });
});
describe('a hand that is opened again', () => {
  it('goes on in the same way after each move', () => {
    const kept = (game: Game): Game => JSON.parse(JSON.stringify(game));
    let sets = 0;
    for (let seed = 1; seed < 11; seed++) {
      let game = newGame(seed);
      const both = (step: (game: Game) => Game) => { const next = step(game); expect(kept(step(kept(game)))).toEqual(kept(next)); game = next; };
      while (game.phase !== 'finished') both(g => {
        if (g.phase === 'draw') return draw(g);
        // Players who call whatever they can.
        if (g.phase === 'claim') { const { ron: wins, calls } = claim(g)!; return wins ? ron(g) : call(g, calls.at(-1)!); }
        if (tsumoScore(g)) return tsumo(g);
        const own = ownKans(g)[0], t = botThrow(g);
        return own ? kan(g, own) : discard(g, t.id, t.riichi);
      });
      sets += game.players.reduce((sum, p) => sum + p.melds.length, 0);
    }
    expect(sets).toBeGreaterThan(25);
  });
});
describe('practice with calls', () => {
  const asked = (hand: string, tile: string) => { const p = new Practice(1, null); p.game = turn(turn(table({ 0: hand }, '9m1z'))); p.game = offer(giving(p.game, tile)); while (p.game.phase === 'claim' && !p.claim) p.advance(); return p; };
  it('stops for a call, says what it leads to, and can be taken back', () => {
    const p = asked('234m56p678s99m55z1s', '5z');
    expect([p.canRon, p.canAct, p.calls.map(c => c.type)]).toEqual([false, false, ['pon']]);
    expect(p.prospect(p.calls[0]!)).toMatchObject({ away: 0, kind: k('1s') });
    const before = p.game;
    p.call(p.calls[0]!);
    expect([p.canAct, p.canTsumo, p.game.players[0]!.melds.length]).toEqual([true, false, 1]);
    expect(p.allows(p.game.players[0]!.hand.find(t => t.kind === k('1s'))!.id)).toBe(true);
    expect(p.undo() && p.game).toBe(before);
    expect(p.pass()).toBe(true);
    expect(p.game.players[0]!.missed).toBe(false);
  });
  it('tells which yaku an open hand has left', () => {
    const p = asked('234m56p678s99m55z1s', '5z');
    p.call(p.calls[0]!);
    expect(p.outlook(p.game.players[0]!.hand.find(t => t.kind === k('1s'))!.id).yaku).toEqual(['役牌']);
  });
  it('can leave out the calls, but not the wins', () => {
    const p = asked('234m56p678s99m55z1s', '5z');
    p.quiet = true;
    expect([p.claim, p.calls]).toEqual([null, []]);
    expect(p.advance()).toBe(true);
    expect(p.game.players[0]!.melds).toHaveLength(0);
  });
});
