import { describe, expect, it } from 'vitest';
import { canTurn, choose, isOver, isPair, newBoard, pairsOf, ranks, remembered, settle, SIZES, turnUp, type Board, type Wits } from '../src/core/memory';

const WITS = ['easy', 'normal', 'hard'] as const, SEATS = [0, 1, 2, 3] as const;
const pairPlaces = ({ kinds }: Board, n = 0) => { const kind = [...new Set(kinds)][n]!; return kinds.flatMap((k, place) => k === kind ? [place] : []); };
const apart = (board: Board) => [0, board.kinds.findIndex(k => k !== board.kinds[0])] as const;
const both = (board: Board, [a, b]: readonly number[]) => turnUp(turnUp(board, a!), b!);
/** Everybody plays as a robot does. */
function whole(board: Board, each: (board: Board) => void = () => {}): Board {
  for (let n = 0; !isOver(board); n++) {
    if (n > 5000) throw new Error('This never ends');
    board = board.open.length === 2 ? settle(board) : turnUp(board, choose(board).place);
    each(board);
  }
  return board;
}
describe('concentration', () => {
  it('has each picture twice, in another order for each seed, and never the blank tile', () => {
    for (const size of SIZES) for (let seed = 0; seed < 50; seed++) {
      const { kinds } = newBoard(seed, size, 'normal');
      expect(kinds).toHaveLength(size);
      for (const kind of kinds) expect(kinds.filter(k => k === kind)).toHaveLength(2);
      expect(kinds).not.toContain(31);
      expect(kinds.every(k => k >= 0 && k < 34)).toBe(true);
    }
    expect(new Set(Array.from({ length: 50 }, (_, seed) => newBoard(seed, 24, 'easy').kinds.join())).size).toBe(50);
    // Each place is as likely as any other to have its like beside it.
    const beside = Array.from({ length: 2000 }, (_, seed) => newBoard(seed, 24, 'easy').kinds).filter(k => k[0] === k[1]).length;
    expect(beside / 2000).toBeGreaterThan(.025);
    expect(beside / 2000).toBeLessThan(.065);
  });
  it('gives a pair to who found it, who goes on', () => {
    const before = newBoard(7, 24, 'normal'), places = pairPlaces(before), open = both(before, places);
    expect(isPair(open)).toBe(true);
    const after = settle(open);
    expect([after.turn, after.streak, after.open, pairsOf(after, 0)]).toEqual([0, 1, [], 1]);
    for (const place of places) expect(canTurn(after, place)).toBe(false);
  });
  it('turns two that are not alike back, and goes on to the right', () => {
    let board = newBoard(7, 24, 'normal');
    for (const turn of [1, 2, 3, 0]) {
      board = settle(both(board, apart(board)));
      expect([board.turn, board.streak, board.open, board.taken.filter(Boolean)]).toEqual([turn, 0, [], []]);
    }
  });
  it('lets nobody turn the same tile twice, a third one, or one that is gone', () => {
    const board = newBoard(3, 24, 'normal');
    expect(() => both(board, [4, 4])).toThrow();
    expect(() => turnUp(both(board, [4, 5]), 6)).toThrow();
    expect(() => settle(turnUp(board, 4))).toThrow();
    expect(() => turnUp(settle(both(board, pairPlaces(board))), pairPlaces(board)[0]!)).toThrow();
  });
  it('ends when all is taken, and gives those with as many pairs the same place', () => {
    for (let seed = 0; seed < 30; seed++) {
      const all = ranks(whole(newBoard(seed, SIZES[seed % 2]!, WITS[seed % 3]!)));
      expect(all.reduce((sum, r) => sum + r.pairs, 0)).toBe(SIZES[seed % 2]! / 2);
      for (const { pairs, place } of all) expect(place).toBe(1 + all.filter(o => o.pairs > pairs).length);
    }
  });
  it('is the same after it was kept', () => {
    const board = settle(both(newBoard(9, 36, 'hard'), [0, 9]));
    expect(whole(JSON.parse(JSON.stringify(board)) as Board)).toEqual(whole(board));
  });
});
describe('the memory of the robots', () => {
  it('knows nothing that was not turned over', () => {
    let asked = 0;
    for (let seed = 0; seed < 20; seed++) whole(newBoard(seed, 24, WITS[seed % 3]!), board => {
      if (isOver(board) || board.open.length === 2) return;
      // The same table with the tiles that nobody has seen in another order.
      const unseen = board.kinds.flatMap((_, place) => board.shown.includes(place) ? [] : [place]);
      const other = { ...board, kinds: board.kinds.map((k, place) => { const i = unseen.indexOf(place); return i < 0 ? k : board.kinds[unseen[(i + 1) % unseen.length]!]!; }) };
      expect(choose(other)).toEqual(choose(board));
      for (const seat of SEATS) for (const place of remembered(board, seat).keys()) expect(board.shown).toContain(place);
      asked++;
    });
    expect(asked).toBeGreaterThan(300);
  });
  it('takes a pair that it remembers, and says so', () => {
    const start = newBoard(5, 24, 'hard'), [a, b] = pairPlaces(start), other = start.kinds.findIndex((_, place) => place !== a && place !== b);
    const third = start.kinds.findIndex((k, place) => ![a, b, other].includes(place) && k !== start.kinds[b!] && k !== start.kinds[other]);
    let board = settle(both(settle(both(start, [a!, other])), [b!, third]));
    const first = choose(board);
    expect(first.sure).toBe(true);
    board = turnUp(board, first.place);
    expect([first.place, choose(board).place].sort()).toEqual([a, b].sort());
  });
  it('is better the better it is meant to be', () => {
    /** One robot of a kind against three of another: how many of all pairs it takes. */
    const share = (one: Wits, others: Wits) => {
      let pairs = 0;
      const games = 300;
      for (let seed = 0; seed < games; seed++) {
        let board = newBoard(seed, 24, others);
        const seat = seed % 4;
        while (!isOver(board)) board = board.open.length === 2 ? settle(board) : turnUp(board, choose({ ...board, wits: board.turn === seat ? one : others }).place);
        pairs += pairsOf(board, seat as 0 | 1 | 2 | 3);
      }
      return pairs / games / 12;
    };
    const even = share('normal', 'normal');
    expect(even).toBeGreaterThan(.21); expect(even).toBeLessThan(.29);
    expect(share('normal', 'easy')).toBeGreaterThan(.29);
    expect(share('hard', 'normal')).toBeGreaterThan(.29);
  });
  it('forgets for good what it does not see again', () => {
    for (const wits of WITS) for (let seed = 0; seed < 10; seed++) {
      const lost = new Set<string>();
      let seen = 0;
      whole(newBoard(seed, 36, wits), board => {
        if (board.shown.length > seen) { seen = board.shown.length; lost.forEach(key => { if (key.endsWith('-' + board.shown.at(-1))) lost.delete(key); }); }
        for (const seat of SEATS) { const known = remembered(board, seat); for (const place of board.shown) if (board.taken[place] === null) { const key = `${seat}-${place}`; if (known.has(place)) expect(lost.has(key)).toBe(false); else lost.add(key); } }
      });
    }
  });
});
