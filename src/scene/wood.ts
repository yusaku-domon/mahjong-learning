/** Numbers for a kind of wood. Colors are sRGB, from the pale early wood to the dark late wood. */
export type Wood = {
  pale: Rgb; dark: Rgb; pore: Rgb;
  /** Growth rings across a board, how much they wander, and how sharp the dark line is. */
  rings: number; wander: number; sharp: number;
  /** How many pores there are. */
  pores: number;
  /** Slow changes of color along the board. */
  shade: number;
};
type Rgb = readonly [number, number, number];
export const WALNUT: Wood = { pale: [112, 72, 46], dark: [46, 27, 18], pore: [24, 14, 9], rings: 15, wander: 2.3, sharp: 1.5, pores: .8, shade: .26 };

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1);
  return p + (q - p) * a + (r - p + (p - q - r + s) * a) * b;
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/**
 * Two boards, one above the other, each `w` by `h / 2`, with the grain from left to right.
 * `relief` is light where the surface is high; the pores are low and dull.
 */
export function boards(wood: Wood, w = 1024, h = 1024) {
  const color = canvas(w, h), relief = canvas(w, h);
  const cg = color.getContext('2d')!, rg = relief.getContext('2d')!;
  const ci = cg.createImageData(w, h), ri = rg.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const board = y < h / 2 ? 0 : 1, v = (y % (h / 2)) / (h / 2), seed = board * 57 + 11;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      // A board sawn beside the heart of the tree: the rings open into long arches.
      const middle = (board ? .36 : .6) + (noise(u * 2.2, seed) - .5) * .28;
      const depth = .12 + (board ? 1 - u : u) * .55 + (noise(u * 3, seed + 9) - .5) * .16;
      const ring = Math.hypot((v - middle) * 1.5, depth) * wood.rings
        + ((noise(u * 5, v * 3 + seed) - .5) + (noise(u * 16, v * 9 + seed) - .5) * .32) * wood.wander;
      const year = Math.floor(ring), phase = ring - year;
      // Good and lean years: no two lines are alike.
      const weight = .35 + .65 * hash(year, seed), edge = 5 + 12 * hash(year, seed + 1);
      // Early wood darkens slowly toward the late wood, then the next year starts at once.
      const late = Math.pow(phase, wood.sharp) * clamp((1 - phase) * edge) * weight;
      const fiber = noise(u * 30, v * 170 + seed) * .5 + noise(u * 95, v * 470 + seed) * .5 - .5;
      const broad = noise(u * 3.4, v * 1.6 + seed + 30) - .5;
      const t = clamp(late * .8 + .14 + fiber * .34 + broad * wood.shade * 2);
      const streak = noise(u * 92, v * 430 + seed + 70);
      const room = .55 + .25 * (1 - phase);
      const pore = clamp((streak - (1 - wood.pores * .36 * room)) * 5);
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const c = wood.pale[k]! + (wood.dark[k]! - wood.pale[k]!) * t;
        ci.data[o + k] = c + (wood.pore[k]! - c) * pore * .62;
        ri.data[o + k] = 205 - pore * 110 + fiber * 30 - late * 12;
      }
      ci.data[o + 3] = ri.data[o + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  rg.putImageData(ri, 0, 0);
  return { color, relief };
}
/** Short fibers of wool pressed flat, to be repeated. */
export function cloth(base: Rgb, size = 512) {
  const color = canvas(size, size), relief = canvas(size, size);
  const cg = color.getContext('2d')!, rg = relief.getContext('2d')!;
  cg.fillStyle = `rgb(${base})`; cg.fillRect(0, 0, size, size);
  rg.fillStyle = '#808080'; rg.fillRect(0, 0, size, size);
  for (const g of [cg, rg]) g.lineWidth = 1.1;
  for (let i = 0; i < 15000; i++) {
    const x = hash(i, 1) * size, y = hash(i, 2) * size, a = hash(i, 3) * 6.283, l = 3 + hash(i, 4) * 8, bend = (hash(i, 5) - .5) * 5;
    const up = hash(i, 6) > .5, dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    cg.strokeStyle = up ? 'rgba(190,235,205,.085)' : 'rgba(0,22,12,.13)';
    rg.strokeStyle = up ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.3)';
    // A fiber over the edge comes in again on the other side.
    const across = x + dx < 0 ? [0, size] : x + dx > size ? [0, -size] : [0];
    const down = y + dy < 0 ? [0, size] : y + dy > size ? [0, -size] : [0];
    for (const sx of across) for (const sy of down) for (const g of [cg, rg]) {
      g.beginPath();
      g.moveTo(x + sx, y + sy);
      g.quadraticCurveTo(x + sx + dx / 2 - bend, y + sy + dy / 2 + bend, x + sx + dx, y + sy + dy);
      g.stroke();
    }
  }
  return { color, relief };
}
