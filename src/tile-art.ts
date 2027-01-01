import { KIND_COUNT, tileName } from './core/game';
import { TILE_FONT } from './scene/tileFont';

/** Our own drawings of the 34 kinds and of the three red fives after them, on a field of 60 by 80. The table and the flat tiles share them. */
type Dot = [x: number, y: number, radius: number, color: string];
type Rod = [x: number, y: number, color: string, tilt: number, length: number];
const R = '#b3261e', G = '#1d6f4a', B = '#1f4f86', K = '#24231f';
const row = (y: number, length: number, colors: [string, string, string] = [G, G, G]): Rod[] =>
  [[13, y, colors[0], 0, length], [30, y, colors[1], 0, length], [47, y, colors[2], 0, length]];

const DOTS: Dot[][] = [
  [[30, 40, 21, B]],
  [[30, 21, 11, G], [30, 59, 11, B]],
  [[15, 17, 9, B], [30, 40, 9, R], [45, 63, 9, G]],
  [[17, 21, 10, B], [43, 21, 10, G], [17, 59, 10, G], [43, 59, 10, B]],
  [[15, 18, 9, B], [45, 18, 9, G], [30, 40, 9, R], [15, 62, 9, G], [45, 62, 9, B]],
  [[18, 16, 9, G], [42, 16, 9, G], [18, 42, 9, R], [42, 42, 9, R], [18, 64, 9, R], [42, 64, 9, R]],
  [[13, 12, 7.5, G], [30, 20, 7.5, G], [47, 28, 7.5, G], [18, 47, 8.5, R], [42, 47, 8.5, R], [18, 67, 8.5, R], [42, 67, 8.5, R]],
  [13,31,49,67].flatMap((y): Dot[] => [[19, y, 8, B], [41, y, 8, B]]),
  ([[16, G], [40, R], [64, B]] as const).flatMap(([y, c]): Dot[] => [[12, y, 8, c], [30, y, 8, c], [48, y, 8, c]]),
];
const RODS: Rod[][] = [
  [],
  [[30, 22, G, 0, 26], [30, 58, G, 0, 26]],
  [[30, 22, G, 0, 26], [16, 58, G, 0, 26], [44, 58, G, 0, 26]],
  [[17, 22, G, 0, 26], [43, 22, B, 0, 26], [17, 58, B, 0, 26], [43, 58, G, 0, 26]],
  [[14, 20, G, 0, 24], [46, 20, B, 0, 24], [30, 40, R, 0, 26], [14, 60, B, 0, 24], [46, 60, G, 0, 24]],
  [...row(22, 26), ...row(58, 26, [B, B, B])],
  [[30, 14, R, 0, 18], ...row(39, 20), ...row(63, 20, [B, B, B])],
  [[10, 22, G, 0, 25], [23, 22, G, 32, 23], [37, 22, G, -32, 23], [50, 22, G, 0, 25], [10, 58, B, 0, 25], [23, 58, B, -32, 23], [37, 58, B, 32, 23], [50, 58, B, 0, 25]],
  [...row(15, 19, [G, R, B]), ...row(40, 19, [G, R, B]), ...row(65, 19, [G, R, B])],
];
const BIRD = `<path d="M25 44C10 50 9 64 12 73c5-3 8-8 10-14-1 7 0 12 2 16 4-4 6-10 6-17 2 5 5 9 9 11 1-8-1-15-5-21z" fill="${G}"/>
  <path d="M19 32c0-9 8-14 15-12 8 3 11 12 7 20-4 9-15 12-21 6-3-4-3-9-1-14z" fill="${B}"/>
  <path d="M24 34c6-1 12 2 14 8-6 4-13 2-15-3z" fill="#5d93c4"/><circle cx="38" cy="16" r="7.5" fill="${R}"/>
  <path d="M44 14l9 3-9 3z" fill="#d08a1d"/><circle cx="40" cy="14.5" r="1.6" fill="#fff"/>
  <path d="M36 9l-4-6M39 8l0-6" stroke="${R}" stroke-width="2" stroke-linecap="round"/>
  <path d="M36 46v9M31 47l-1 9" stroke="#d08a1d" stroke-width="2" stroke-linecap="round"/>`;

const dot = ([x, y, r, color]: Dot) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
  + `<circle cx="${x}" cy="${y}" r="${r * .62}" fill="none" stroke="#fffdf3" stroke-width="${r * .2}"/>`
  + `<circle cx="${x}" cy="${y}" r="${r * .2}" fill="#fffdf3"/>`;
const rod = ([x, y, color, tilt, length]: Rod) => `<g transform="translate(${x} ${y}) rotate(${tilt})" fill="${color}">`
  + `<rect x="-3" y="${-length / 2}" width="6" height="${length}" rx="2.6"/>`
  + [-length / 2, -1.5, length / 2 - 3].map(top => `<rect x="-4.3" y="${top}" width="8.6" height="3" rx="1.5"/>`).join('') + '</g>';
const text = ({ text, y, size, color }: Letter) => `<text x="30" y="${y + size * .36}" text-anchor="middle" font-size="${size}" `
  + `fill="${color}" font-family="${LETTER_FONTS.replaceAll('"', "'")}">${text}</text>`;

/** A character written with the brush, with its middle at `y`. */
export type Letter = { text: string; y: number; size: number; color: string };
export const LETTER_FONTS = `"${TILE_FONT}", "Yu Mincho", "Hiragino Mincho ProN", serif`;
/** What is written on a tile: characters and honors, but not circles and bamboo. White is traditionally unmarked. */
export function letters(face: number): Letter[] {
  if (face > KIND_COUNT) return [];
  const red = face === KIND_COUNT, kind = red ? 4 : face;
  const name = tileName(kind);
  if (kind < 9) return [{ text: kind === 4 ? '伍' : name[0]!, y: 22, size: 33, color: red ? R : K }, { text: '萬', y: 58, size: 33, color: R }];
  if (kind < 27 || kind === 31) return [];
  return [{ text: name, y: 40, size: 49, color: kind === 32 ? G : kind === 33 ? R : K }];
}

/** The red fives are all in red, and marked with a dot in case the color cannot be told. */
const MARK = `<circle cx="53" cy="74" r="3" fill="${R}"/>`;
export function tileArt(kind: number): string {
  if (kind === KIND_COUNT) return letters(kind).map(text).join('') + MARK;
  if (kind === KIND_COUNT + 1) return DOTS[4]!.map(([x, y, r]) => dot([x, y, r, R])).join('') + MARK;
  if (kind === KIND_COUNT + 2) return RODS[4]!.map(([x, y, , tilt, length]) => rod([x, y, R, tilt, length])).join('') + MARK;
  const n = kind % 9;
  if (kind >= 9 && kind < 18) return DOTS[n]!.map(dot).join('');
  if (kind >= 18 && kind < 27) return n === 0 ? BIRD : RODS[n]!.map(rod).join('');
  return letters(kind).map(text).join('');
}
export const tileSvg = (kind: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 60 80">${tileArt(kind)}</svg>`;
