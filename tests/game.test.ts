import { describe, expect, it } from 'vitest';
import { botThrow } from '../src/core/bot';
import { newGame, pass, draw, discard, displayHand, createTiles, shuffledTiles, tileName, tileReading } from '../src/core/game';

const all = (g: ReturnType<typeof newGame>) => [...g.live, ...g.dead, ...g.players.flatMap(p => [...p.hand, ...p.river])];
describe('table state', () => {
  it('has 136 unique tiles and four copies of every kind', () => {
    const tiles = createTiles();
    expect(new Set(tiles.map(t => t.id)).size).toBe(136);
    for (let k = 0; k < 34; k++) expect(tiles.filter(t => t.kind === k)).toHaveLength(4);
  });
  it('deals 13 to each seat, 70 live and 14 dead', () => {
    const g = newGame(42);
    expect(g.players.map(p => p.hand.length)).toEqual([13,13,13,13]);
    expect(g.live).toHaveLength(70); expect(g.dead).toHaveLength(14);
    expect(new Set(all(g).map(t => t.id)).size).toBe(136);
  });
  it('is reproducible and reserves the lesson draw', () => {
    expect(shuffledTiles(9)).toEqual(shuffledTiles(9));
    for (let seed = 0; seed < 100; seed++) {
      const g = newGame(seed, 'riichi');
      expect(g.live[0]?.kind).toBe(8);
      expect(new Set(all(g).map(t => t.id)).size).toBe(136);
    }
  });
  it('draws and discards without losing tiles', () => {
    let g = draw(newGame(1, 'riichi'));
    expect(g.players[0]!.hand).toHaveLength(14);
    expect(g.live).toHaveLength(69);
    const tile = displayHand(g,0).at(-1)!;
    expect(tile.kind).toBe(8);
    g = discard(g, tile.id);
    expect(g.players[0]!.hand).toHaveLength(13);
    expect(g.players[0]!.river[0]?.id).toBe(tile.id);
    expect(g.turn).toBe(1);
    expect(new Set(all(g).map(t => t.id)).size).toBe(136);
  });
  it('runs a full wall of turns and ends cleanly', () => {
    let g = newGame(77);
    while (g.phase !== 'finished') {
      if (g.phase === 'draw') g = draw(g);
      else if (g.phase === 'claim') g = pass(g);
      else g = discard(g, botThrow(g).id);
      expect(new Set(all(g).map(t => t.id)).size).toBe(136);
    }
    expect(g.live).toHaveLength(0);
    expect(g.players.reduce((n,p) => n+p.river.length,0)).toBe(70);
  });
  it('rejects invalid transitions', () => {
    const g = newGame(1);
    expect(() => discard(g, 0)).toThrow();
    expect(() => draw(draw(g))).toThrow();
    expect(() => discard(draw(g), 999)).toThrow();
  });
  it('names the tile and its reading', () => {
    expect(tileName(0)).toBe('一萬'); expect(tileReading(33)).toBe('チュン');
  });
});
