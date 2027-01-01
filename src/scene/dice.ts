import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const SIZE = .15;
/** Pips on a grid of 3 by 3, from the top left. */
const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 3, 6, 2, 5, 8]];
/** The number on each side of the box: right, left, top, bottom, front, back. Opposite sides make seven. */
const SIDES = [3, 4, 1, 6, 2, 5];
const UP: Record<number, THREE.Euler> = {
  1: new THREE.Euler(), 6: new THREE.Euler(Math.PI, 0, 0), 2: new THREE.Euler(-Math.PI / 2, 0, 0),
  5: new THREE.Euler(Math.PI / 2, 0, 0), 3: new THREE.Euler(0, 0, Math.PI / 2), 4: new THREE.Euler(0, 0, -Math.PI / 2),
};
export type Dice = readonly [number, number];
/** How a die lies when it shows `n`, turned by `twist` on the table. */
export const facing = (n: number, twist: number) =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), twist).multiply(new THREE.Quaternion().setFromEuler(UP[n]!));
/** The number on top of a die. */
export function shown(turn: THREE.Quaternion): number {
  const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
  const heights = axes.map(a => new THREE.Vector3(...a).applyQuaternion(turn).y);
  return SIDES[heights.indexOf(Math.max(...heights))]!;
}
/** Where each die comes to rest: the free corner between the discards of the dealer and of the next player. */
const REST = [[.98, 1.06, .5], [1.2, .93, -.25]] as const;
const FROM = [[.1, 1.75], [.32, 1.8]] as const;
/** The bounces: when each ends, as a part of the whole roll, and how high it goes. */
const BOUNCES = [[.3, .5], [.56, .2], [.74, .08], [.86, .025]] as const;
export const ROLL_MS = 950;

/** Two dice. They tumble along a fixed path and always end on the numbers that they were given. */
export class DicePair {
  readonly group = new THREE.Group();
  private geometry = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 3, .024);
  private textures = PIPS.map((pips, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f7f2e6';
    g.fillRect(0, 0, 96, 96);
    // The one is red and large, as on Japanese dice.
    g.fillStyle = i === 0 ? '#c3342b' : '#24272b';
    for (const p of pips) { g.beginPath(); g.arc(24 + (p % 3) * 24, 24 + Math.floor(p / 3) * 24, i === 0 ? 15 : 8.5, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
  private materials = SIDES.map(n => new THREE.MeshStandardMaterial({ map: this.textures[n - 1]!, roughness: .25 }));
  private dice = [0, 1].map(() => { const d = new THREE.Mesh(this.geometry, this.materials); d.castShadow = d.receiveShadow = true; this.group.add(d); return d; });

  /** Shows the dice at a moment of the roll, from 0 to 1. */
  at(numbers: Dice, u: number) {
    this.dice.forEach((die, i) => {
      const [x, z, twist] = REST[i]!, [fx, fz] = FROM[i]!, e = 1 - (1 - u) ** 2.2;
      const axis = new THREE.Vector3(z - fz, 0, fx - x).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), i ? .5 : -.3);
      const turn = new THREE.Quaternion().setFromAxisAngle(axis, (1 - e) * (i ? 15 : 13)).multiply(facing(numbers[i]!, twist));
      let start = 0, hop = 0;
      for (const [end, high] of BOUNCES) { if (u >= start && u < end) { const v = (u - start) / (end - start); hop = start ? high * 4 * v * (1 - v) : high * (1 - v * v); } start = end; }
      // The lowest corner touches the cloth between the hops.
      let low = 0;
      for (let k = 0; k < 8; k++) low = Math.min(low, new THREE.Vector3(k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1).multiplyScalar(SIZE / 2 - .006).applyQuaternion(turn).y);
      die.position.set(fx + (x - fx) * e, hop - low + .001, fz + (z - fz) * e);
      die.quaternion.copy(turn);
    });
  }
  dispose() { for (const t of [this.geometry, ...this.textures, ...this.materials]) t.dispose(); }
}
