import { describe, expect, it } from 'vitest';
import { doraOf, newGame } from '../src/core/game';
import { Practice } from '../src/core/practice';

const toChoice = (p: Practice) => { p.skip(); return p; };
describe('practice', () => {
  it('chooses nothing by itself', () => {
    const p = toChoice(new Practice(2027, 'riichi'));
    expect(p.canAct).toBe(true);
    expect(p.selected).toBeNull();
    expect(p.throwChosen()).toBeNull();
  });
  it('chooses with the first press and throws with the second', () => {
    const p = toChoice(new Practice(2027, 'riichi')), [a, b] = p.game.players[0]!.hand;
    expect(p.press(a!.id)).toBe('chosen');
    expect(p.press(b!.id)).toBe('chosen');
    expect(p.press(b!.id)).toBe('throw');
    expect(p.throwChosen()).toBe(b);
    expect(p.game.players[0]!.river).toEqual([b]);
    expect(p.selected).toBeNull();
  });
  it('ignores presses out of turn and on tiles of others', () => {
    const p = toChoice(new Practice(2027, 'riichi'));
    expect(p.press(p.game.players[1]!.hand[0]!.id)).toBe('ignored');
    p.press(p.game.drawnId!);
    p.throwChosen();
    expect(p.press(p.game.players[0]!.hand[0]!.id)).toBe('ignored');
  });
  it('comes to the same game step by step and with a skip', () => {
    const a = toChoice(new Practice(7, null)), b = toChoice(new Practice(7, null));
    for (const p of [a, b]) { p.press(p.game.drawnId!); p.throwChosen(); }
    let steps = 0;
    while (a.advance()) steps++;
    b.skip();
    expect(steps).toBeGreaterThanOrEqual(7); // three times a draw and a discard, then the own draw, and who lets a discard go
    expect(a.game).toEqual(b.game);
  });
  it('takes back one choice at a time, also in the turn of another', () => {
    const p = toChoice(new Practice(2027, 'riichi')), first = p.game;
    expect(p.undo()).toBe(false);
    p.press(p.game.drawnId!); p.throwChosen(); p.skip();
    const second = p.game;
    p.press(p.game.drawnId!); p.throwChosen(); p.advance();
    expect(p.undo()).toBe(true); expect(p.game).toBe(second);
    expect(p.undo()).toBe(true); expect(p.game).toBe(first);
    expect(p.canUndo).toBe(false);
  });
  it('comes to an end in every hand, and stays there', () => {
    for (let seed = 1; seed < 15; seed++) {
      const p = toChoice(new Practice(seed, null));
      while (!p.finished) { if (!p.pass()) { p.press(p.game.drawnId!); p.throwChosen(); } p.skip(); }
      expect(p.game.result).not.toBeNull();
      expect(p.game.live.length === 0 || p.game.result!.kind === 'win').toBe(true);
      expect([p.advance(), p.undo()]).toEqual([false, false]);
    }
  });
  it('knows the discard that was made last', () => {
    const p = new Practice(2027, 'riichi');
    expect(newGame(1).last).toBeNull();
    toChoice(p);
    expect(p.game.last).toBeNull();
    p.press(p.game.drawnId!); p.throwChosen();
    expect(p.game.last).toEqual({ seat: 0, index: 0 });
    p.advance();
    expect(p.game.last).toEqual({ seat: 0, index: 0 });
    while (p.game.last!.seat === 0) p.advance();
    expect(p.game.last).toEqual({ seat: 1, index: 0 });
  });
  it('finds the dora after its indicator', () => {
    expect([0, 8, 12, 17, 26].map(doraOf)).toEqual([1, 0, 13, 9, 18]);
    expect([27, 28, 29, 30, 31, 32, 33].map(doraOf)).toEqual([28, 29, 30, 27, 32, 33, 31]);
    expect(() => doraOf(34)).toThrow();
  });
});
