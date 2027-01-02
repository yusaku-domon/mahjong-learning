import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { botCall, botThrow } from '../src/core/bot';
import { call, claim, DEAD_WALL, discard, doraIndicators, draw, emptied, kan, newGame, ownKans, pass, type Game, type Seat } from '../src/core/game';
import { atSeat, CONSOLE, handPose, INDICATOR_SLOT, meldPoses, opening, RIM, riverPose, SMALL, TILE, wallPose, type Place } from '../src/scene/layout';
import { aim, ROBOT } from '../src/scene/view';

const seats: Seat[] = [0, 1, 2, 3];
/** Turns from one place to the next, seen from above; negative is clockwise. */
const turnBetween = (a: number, b: number) => {
  const angle = (slot: number) => { const [x, , z] = wallPose(slot, 0).position; return Math.atan2(x, z); };
  return ((angle(b) - angle(a) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
};

describe('3D table layout', () => {
  it('rotates coordinates around the center for all four seats', () => {
    const expected = [[1, 2, 3], [3, 2, -1], [-1, 2, -3], [-3, 2, 1]];
    for (const seat of seats) atSeat(seat, 1, 2, 3).forEach((n, i) => expect(n).toBeCloseTo(expected[seat]![i]!));
  });
  it('places 136 wall tiles in 68 two-high stacks', () => {
    const stacks = new Set<string>();
    for (let i = 0; i < 136; i += 2) {
      const upper = wallPose(i, 0), lower = wallPose(i + 1, 0);
      expect(upper.position[0]).toBeCloseTo(lower.position[0]);
      expect(upper.position[2]).toBeCloseTo(lower.position[2]);
      expect(upper.position[1]).toBeGreaterThan(lower.position[1]);
      stacks.add(upper.position.filter((_, j) => j !== 1).map(n => n.toFixed(3)).join(','));
    }
    expect(stacks.size).toBe(68);
    expect(() => wallPose(136, 0)).toThrow();
  });
  it('draws the wall clockwise all the way round', () => {
    for (let slot = 0; slot < 134; slot += 2) expect(turnBetween(slot, slot + 2)).toBeLessThan(0);
  });
  it('shows the indicator on top of the third pile from the break', () => {
    expect(Math.floor((135 - INDICATOR_SLOT) / 2)).toBe(2);
    expect(wallPose(INDICATOR_SLOT, 0).position[1]).toBeGreaterThan(wallPose(INDICATOR_SLOT + 1, 0).position[1]);
    const up = Array.from({ length: 136 }, (_, slot) => slot).filter(slot => wallPose(slot, 0).lean < 0);
    expect(up).toEqual([INDICATOR_SLOT]);
    const game = newGame(5);
    expect(doraIndicators(game)[0]).toBe(game.dead[INDICATOR_SLOT - 122]);
  });
  it('separates the drawn tile, keeps the hand in the middle and raises only the selected tile', () => {
    const game = draw(newGame(42, 'riichi')), id = game.drawnId!;
    const xs = game.players[0]!.hand.map(t => handPose(game, 0, t.id).position[0]).sort((a, b) => a - b);
    expect(xs[13]! - xs[12]!).toBeGreaterThan(xs[12]! - xs[11]! + .1);
    expect(xs[0]! + xs[13]!).toBeCloseTo(0);
    expect(handPose(game, 0, id, id).position[1]).toBeGreaterThan(handPose(game, 0, id).position[1]);
    const other = game.players[0]!.hand[0]!.id;
    expect(handPose(game, 0, other, id).position[1]).toBe(handPose(game, 0, other).position[1]);
    expect(() => handPose(game, 0, 999)).toThrow();
  });
  it('starts the discards next to the center, in rows of six toward the player', () => {
    const first = riverPose(0, 0, 0).position, sixth = riverPose(0, 5, 5).position, seventh = riverPose(0, 6, 6).position;
    expect(sixth[2]).toBeCloseTo(first[2]);
    expect(sixth[0]).toBeGreaterThan(first[0]);
    expect(seventh[0]).toBeCloseTo(first[0]);
    expect(seventh[2]).toBeGreaterThan(first[2]);
  });
  it('puts a tile down the same way each time, and never quite straight', () => {
    expect(riverPose(2, 3, 40)).toEqual(riverPose(2, 3, 40));
    const angles = Array.from({ length: 136 }, (_, id) => riverPose(0, 0, id).angle);
    expect(new Set(angles).size).toBeGreaterThan(100);
    expect(Math.max(...angles.map(Math.abs))).toBeLessThan(.02);
  });
  it('keeps called sets apart, and the picture of the own hand where the thumbs are', () => {
    let most = 0, kans = 0;
    for (let seed = 1; seed < 25; seed++) {
      let game = newGame(seed), move = 0;
      // Players who call whatever they can.
      while (game.phase !== 'finished') {
        const asked = claim(game), calls = asked?.calls ?? [], option = calls.find(c => c.type === 'kan') ?? calls[seed % 3 ? 0 : calls.length - 1], own = ownKans(game)[0];
        game = game.phase === 'draw' ? draw(game) : game.phase === 'claim' ? (option && !(asked!.ron && claim(pass(game))?.ron) ? call(game, option) : pass(game)) : own ? kan(game, own) : discard(game, botThrow(game).id);
        if (game.phase !== 'finished' && move++ % 15 === 0) check(game);
      }
      check({ ...game, result: { kind: 'draw', reason: 'wall', mangan: [], by: null, ready: [1, 2, 3], changes: [0, 0, 0, 0] } });
      most = Math.max(most, ...game.players.map(p => p.melds.length)); kans += game.kans;
      for (const { place, size } of meldPoses(game, 0)) expect(Math.abs(place.position[0]) + TILE[1] * size / 2).toBeLessThan(2.27);
    }
    expect([most, kans > 5]).toEqual([4, true]);
  });
  it('shows by the tile on its side whom a set was taken from', () => {
    const game = newGame(3), tiles = [0, 1, 2].map(id => ({ id, kind: 0 }));
    const placeOf = (from: Seat) => {
      const meld = { type: 'pon', tiles, taken: tiles[1]!, from, added: null } as const;
      const row = meldPoses({ ...game, players: game.players.map((p, s) => s === 0 ? { ...p, hand: p.hand.slice(0, 10), melds: [meld] } : p) }, 0);
      return row.sort((a, b) => a.place.position[0] - b.place.position[0]).findIndex(t => t.id === 1);
    };
    expect([1, 2, 3].map(from => placeOf(from as Seat))).toEqual([2, 1, 0]);
  });
  it('lets no tile run into another, the console, the rim or the cloth in whole games', () => {
    let declared = 0;
    for (const seed of [2027, 5, 8, 11, 12]) {
      let game = draw(newGame(seed, seed === 2027 ? 'riichi' : null));
      for (let move = 0; game.phase !== 'finished'; move++) {
        // A draw and a discard of each seat in turn, and the last tiles of the wall.
        if (move % 10 < 2 || game.live.length < 2) check(game);
        if (game.players.some(p => p.riichi)) declared++;
        game = game.phase === 'discard' ? throwAs(game) : game.phase === 'claim' ? answer(game) : draw(game);
      }
      // The hands that are shown at the end lie flat.
      check({ ...game, result: { kind: 'draw', reason: 'wall', mangan: [], by: null, ready: [1, 2, 3], changes: [0, 0, 0, 0] } });
    }
    expect(declared).toBeGreaterThan(20);
  });
});

const answer = (game: Game) => { const asked = claim(game)!, option = asked.ron ? null : botCall(game, asked); return option ? call(game, option) : pass(game); };
const throwAs = (game: Game) => { const { id, riichi } = botThrow(game); return discard(game, id, riichi); };
/** A tile as a box, pulled in by a hair, as neighbors stand close. */
type Solid = { name: string; center: Vector3; axes: Vector3[]; half: number[] };
function solid(name: string, { position, angle, lean }: Place, scale: number): Solid {
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), lean));
  return {
    name, center: new Vector3(...position), half: TILE.map(size => size * scale / 2 - .0005),
    axes: [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map(axis => axis.applyQuaternion(turn)),
  };
}
const reach = (s: Solid, line: Vector3) => s.axes.reduce((sum, axis, i) => sum + Math.abs(axis.dot(line)) * s.half[i]!, 0);
/** Two boxes are apart if their shadows on one of these lines are. */
function meet(a: Solid, b: Solid): boolean {
  const way = b.center.clone().sub(a.center), lines = [...a.axes, ...b.axes];
  for (const i of a.axes) for (const j of b.axes) { const c = i.clone().cross(j); if (c.lengthSq() > 1e-6) lines.push(c.normalize()); }
  return lines.every(line => Math.abs(way.dot(line)) < reach(a, line) + reach(b, line));
}
/** As it comes back when the page is opened again. */
const kept = (game: Game): Game => JSON.parse(JSON.stringify(game));
function check(played: Game) {
  const game = kept(played);
  for (const seat of seats) expect(meldPoses(game, seat).map(t => t.id).sort()).toEqual(game.players[seat]!.melds.flatMap(m => m.tiles.map(t => t.id)).sort());
  const all = Array.from({ length: 136 - game.wallOffset }, (_, i) => solid(`wall ${game.wallOffset + i}`, wallPose(game.wallOffset + i, opening(game)), SMALL));
  const gone = emptied(game).map(i => `wall ${DEAD_WALL + i}`);
  for (const name of gone) { const i = all.findIndex(s => s.name === name); if (i >= 0) all.splice(i, 1); }
  for (const seat of seats) {
    for (const { id, place, size } of meldPoses(game, seat)) all.push(solid(`${id === game.players[seat]!.melds.find(m => m.added?.id === id)?.added!.id ? 'top of ' : ''}meld ${seat} ${id}`, place, size));
    for (const t of game.players[seat]!.hand) all.push(solid(`hand ${seat} ${t.id}`, handPose(game, seat, t.id), seat === 0 ? 1 : SMALL));
    game.players[seat]!.river.forEach((t, i) => all.push(solid(`river ${seat} ${i}`, riverPose(seat, i, t.id, game.players[seat]!.riichi?.at), SMALL)));
  }
  const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
  const wrong: string[] = [];
  all.forEach((a, i) => {
    const x = Math.abs(a.center.x), z = Math.abs(a.center.z);
    if (a.center.y - reach(a, Y) < -.001) wrong.push(a.name + ' in the cloth');
    if (!/^(wall|top)/.test(a.name) && a.center.y - reach(a, Y) > .01) wrong.push(a.name + ' over the cloth');
    if (Math.max(x + reach(a, X), z + reach(a, Z)) > RIM.inner) wrong.push(a.name + ' in the rim');
    if (Math.max(x - reach(a, X), z - reach(a, Z)) < CONSOLE) wrong.push(a.name + ' in the console');
    for (const b of all.slice(i + 1)) if (a.center.distanceTo(b.center) < .6 && meet(a, b)) wrong.push(a.name + ' in ' + b.name);
  });
  expect(wrong).toEqual([]);
}

describe('the view from the seat', () => {
  const sizes = [[844, 390], [844, 330], [667, 320], [932, 430], [1180, 720], [1512, 860]] as const;
  for (const [width, height] of sizes) it(`shows the whole hand and the far side at ${width}x${height}`, () => {
    const camera = new PerspectiveCamera(), margins = { side: 78, top: 6, bottom: 32 };
    aim(camera, width, height, margins);
    const at = (x: number, y: number, z: number) => {
      const p = new Vector3(x, y, z).project(camera);
      return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height };
    };
    const game = draw(newGame(1, 'riichi'));
    const xs = game.players[0]!.hand.map(t => at(...handPose(game, 0, t.id).position).x).sort((a, b) => a - b);
    expect(xs[0]!).toBeGreaterThan(64 + 18);
    expect(xs[13]!).toBeLessThan(width - 64 - 18);
    expect(xs[1]! - xs[0]!).toBeGreaterThan(width >= 800 ? 39 : 33);
    // The middle of the eyes lies under the two lines of the message, and over the tiles of the far side.
    const { eyes, z } = ROBOT, far = at(0, eyes.y, -z + .2).y;
    expect(far).toBeGreaterThan(height < 360 ? 40 : 54);
    expect(far).toBeLessThan(at(0, .3, -2.3).y - 20);
    // Of a screen at the side, the eye that is farther away is not behind the buttons.
    for (const x of [-z + .2, z - .2]) {
      const eye = at(x, eyes.y, -eyes.x);
      expect(eye.y).toBeGreaterThan(54);
      expect(Math.abs(eye.x - width / 2)).toBeLessThan(width / 2 - 78);
    }
    expect(at(0, 0, 2.4).y).toBeCloseTo(height - 32, 0);
  });
  it('sees each of the own discards over the hand', () => {
    const camera = new PerspectiveCamera();
    aim(camera, 844, 390, { side: 78, top: 6, bottom: 32 });
    const top = (p: readonly [number, number, number]) => new Vector3(p[0], p[1] + TILE[1] / 2, p[2]).project(camera).y;
    const game = draw(newGame(1, 'riichi'));
    const handTop = top(handPose(game, 0, game.players[0]!.hand[0]!.id).position);
    for (let i = 0; i < 18; i++) {
      const [x, y, z] = riverPose(0, i, i).position;
      expect(new Vector3(x, y, z + TILE[1] * SMALL / 2).project(camera).y).toBeGreaterThan(handTop);
    }
    expect(discard(game, game.drawnId!).players[0]!.river).toHaveLength(1);
  });
  it('looks down far enough to read the discards', () => {
    const camera = new PerspectiveCamera();
    aim(camera, 844, 390, { side: 78, top: 6, bottom: 32 });
    const [x, y, z] = riverPose(0, 2, 2).position, half = TILE[1] * SMALL / 2;
    const at = (depth: number) => (1 - new Vector3(x, y, depth).project(camera).y) / 2 * 390;
    expect(at(z + half) - at(z - half)).toBeGreaterThan(13);
  });
});
