import * as THREE from 'three';
import { RIM } from './layout';

/** The cross-section of the frame, from the cloth over the top to the outer side: how far out (0 to 1), and the height. */
function section(): [number, number][] {
  const p: [number, number][] = [[0, -.03], [0, .02]];
  for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2; p.push([.07 * (1 - Math.cos(a)), .02 + (RIM.top - .02) * Math.sin(a)]); }
  p.push([.3, RIM.top + .004], [.55, RIM.top + .004], [.78, RIM.top]);
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; p.push([.78 + .22 * Math.sin(a), RIM.top - .11 * (1 - Math.cos(a))]); }
  p.push([1, -.2], [.93, -.26]);
  return p;
}
/** The path of one side around half of its two corners, for a square with rounded corners. */
function side(half: number, r: number): [number, number][] {
  const p: [number, number][] = [], n = 8;
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 4 + i / n * Math.PI / 4; p.push([-(half - r) + Math.sin(a) * r, half - r + Math.cos(a) * r]); }
  for (let i = 1; i < 12; i++) p.push([-(half - r) + (half - r) * 2 * i / 12, half]);
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 4; p.push([half - r + Math.sin(a) * r, half - r + Math.cos(a) * r]); }
  return p;
}
/** Four boards, mitered at the corners, each with its own piece of the grain along its length. */
export function rimGeometry(): THREE.BufferGeometry {
  const inner = side(RIM.inner, .1), outer = side(RIM.outer, .3), cut = section();
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let seat = 0; seat < 4; seat++) {
    const a = seat * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), start = at.length / 3;
    inner.forEach(([ix, iz], i) => {
      const [ox, oz] = outer[i]!;
      let walked = 0;
      cut.forEach(([d, y], j) => {
        if (j) walked += Math.hypot((d - cut[j - 1]![0]) * (RIM.outer - RIM.inner), y - cut[j - 1]![1]);
        const x = ix + (ox - ix) * d, z = iz + (oz - iz) * d;
        at.push(x * c + z * s, y, -x * s + z * c);
        // The grain runs along x, and the saw cuts it at the corners.
        const along = (x / RIM.outer + 1) / 2, across = (RIM.outer - z + Math.max(0, walked - .5)) / 1.02;
        uv.push(seat < 2 ? along : 1 - along, (seat % 2) / 2 + .01 + Math.min(.97, across + (seat > 1 ? .18 : 0)) / 2);
      });
    });
    for (let i = 0; i < inner.length - 1; i++) for (let j = 0; j < cut.length - 1; j++) {
      const p = start + i * cut.length + j, q = p + cut.length;
      index.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
