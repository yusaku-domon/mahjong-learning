import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';

/** The way of a rail, seen from above: points on it, and the direction there. */
export type Track = readonly Readonly<{ x: number; z: number; angle: number }>[];
/** What a part is made of: color, metalness and roughness. */
/** `matte` is for what lies deep between other parts: a smooth metal there would mirror a light that cannot reach it. */
export const PAINTS = { black: [0x171a20, .65, .3], edge: [0x30353d, .65, .3], matte: [0x30353d, .05, .85], dark: [0x0b0e12, .35, .42], steel: [0x656c75, .8, .28], rubber: [0x171b20, .05, .8] } as const;
export type Paint = keyof typeof PAINTS;
/** A part hangs on one bone, or each of its points on its own (`bones`). */
export type Part = Readonly<{ bone: string; bones?: readonly string[]; paint: Paint; geometry: BufferGeometry }>;
export type Point = readonly [number, number, number];

export const V = (x: number, y: number, z: number) => new Vector3(x, y, z), UP = V(0, 1, 0);
export const along = (a: Vector3, b: Vector3) => new Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1));

/** Collects parts. What is added lies in `frame` within the bone. */
export class Kit {
  readonly parts: Part[] = [];
  bone = 'body';
  frame = new Matrix4();
  add(paint: Paint, geometry: BufferGeometry, at = new Matrix4()) { this.parts.push({ bone: this.bone, paint, geometry: geometry.applyMatrix4(at).applyMatrix4(this.frame) }); }
  box(w: number, h: number, d: number, paint: Paint, x: number, y: number, z: number) { this.add(paint, new BoxGeometry(w, h, d), new Matrix4().makeTranslation(x, y, z)); }
  rounded(w: number, h: number, d: number, r: number, paint: Paint, x: number, y: number, z: number, at = new Matrix4()) {
    const s = new Shape(), a = -w / 2, b = -h / 2;
    s.moveTo(a + r, b); s.lineTo(a + w - r, b); s.quadraticCurveTo(a + w, b, a + w, b + r);
    s.lineTo(a + w, b + h - r); s.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
    s.lineTo(a + r, b + h); s.quadraticCurveTo(a, b + h, a, b + h - r);
    s.lineTo(a, b + r); s.quadraticCurveTo(a, b, a + r, b);
    // Nobody sees how round a tiny corner is.
    const fine = r > .024, g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSegments: fine ? 2 : 1, steps: 1, bevelSize: Math.min(.025, r / 3), bevelThickness: Math.min(.025, d / 4), curveSegments: fine ? 5 : 2 });
    this.add(paint, g.translate(x, y, z - d / 2), at);
  }
  rod(a: Vector3, b: Vector3, r: number, paint: Paint, round = 16) { this.add(paint, new CylinderGeometry(r, r, a.distanceTo(b), round), along(a, b)); }
  ball(r: number, paint: Paint, at = V(0, 0, 0), round = 24) { this.add(paint, new SphereGeometry(r, round, Math.round(round * .7)).translate(at.x, at.y, at.z)); }
  cable(points: readonly Point[], r = .035, steps = 28) { this.add('rubber', new TubeGeometry(new CatmullRomCurve3(points.map(p => V(...p))), steps, r, 6, false)); }
  /** A cable that bends, `r` thick: a ring of points on each of its bones, `deep` in front of the bone. */
  flexible(bones: readonly string[], r: number, deep = 0) {
    const sides = 7, points: number[] = [], normals: number[] = [], index: number[] = [];
    bones.forEach((_, i) => { for (let j = 0; j < sides; j++) {
      const a = j / sides * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), here = i * sides + j, next = i * sides + (j + 1) % sides;
      points.push(r * x, 0, r * z + deep); normals.push(x, 0, z);
      if (i) index.push(here - sides, here, next, here - sides, next, next - sides);
    } });
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(points), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3)).setAttribute('uv', new BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
    this.parts.push({ bone: bones[0]!, bones: bones.flatMap(b => Array<string>(sides).fill(b)), paint: 'rubber', geometry: g.setIndex(index) });
  }
  /** A bar `w` wide and `h` high along a track, `aside` of it and around the height `y`. */
  along(track: Track, w: number, h: number, paint: Paint, aside: number, y: number) {
    const points: number[] = [], normals: number[] = [], index: number[] = [];
    // Each side has its own two edges, so that the corners of the bar stay sharp.
    for (const [a, b, up, out] of [[[-1, 1], [1, 1], 1, 0], [[1, 1], [1, -1], 0, 1], [[1, -1], [-1, -1], -1, 0], [[-1, -1], [-1, 1], 0, -1]] as const) track.forEach(({ x, z, angle }, i) => {
      const sin = Math.sin(angle), cos = Math.cos(angle), here = points.length / 3;
      for (const [s, t] of [a, b]) { const off = aside + s * w / 2; points.push(x + off * sin, y + t * h / 2, z + off * cos); normals.push(out * sin, up, out * cos); }
      if (i) index.push(here - 2, here - 1, here + 1, here - 2, here + 1, here);
    });
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(points), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3)).setAttribute('uv', new BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
    this.add(paint, g.setIndex(index));
  }
  /** The plug from which a cable comes, `r` thick, with its end at `at`. */
  plug(at: Vector3, to: Vector3, r: number) { const from = (d: number) => at.clone().addScaledVector(to, d / to.length()); this.rod(from(-.05), from(-.012), r * 1.7, 'steel', 6); this.rod(from(-.012), from(.012), r * 1.3, 'rubber', 10); }
  /** A hexagon bolt on its washer, at `at` and sticking out toward `out`. */
  bolt(at: Vector3, out: Vector3, r: number) {
    const to = (d: number) => at.clone().addScaledVector(out, d * r);
    this.rod(at, to(.25), r * 1.5, 'edge', r > .033 ? 24 : 14); this.rod(to(.25), to(.9), r, 'steel', 6); this.rod(to(.9), to(.92), r * .5, 'dark', 6);
  }
  /** A ring that holds a cable which runs along `way`. */
  clip(at: Vector3, way: Vector3, r: number) { this.add('edge', new TorusGeometry(r + .012, .014, 6, 16), new Matrix4().compose(at, new Quaternion().setFromUnitVectors(V(0, 0, 1), way), V(1, 1, 1))); }
  /** A turned part around y: how far from the middle it reaches, and where. */
  turned(paint: Paint, profile: readonly (readonly [number, number])[], round = 32) { this.add(paint, new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), round)); }
  /** One cheek of a fork, in one piece: round above the bolt (x), and straight down to `long` below it. It reaches from `x` away from the middle, `thick` far. */
  cheek(side: number, x: number, thick: number, r: number, long: number) {
    const s = new Shape(), edge = .006, w = r - edge, low = edge - long;
    s.moveTo(w, 0); s.absarc(0, 0, w, 0, Math.PI, false); s.lineTo(-w, low + .02); s.lineTo(.02 - w, low); s.lineTo(w - .02, low); s.lineTo(w, low + .02);
    const g = new ExtrudeGeometry(s, { depth: thick - 2 * edge, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: edge, bevelThickness: edge, curveSegments: 10 }).translate(0, 0, edge - thick / 2);
    this.add('black', g, new Matrix4().makeBasis(V(0, 0, -1), UP, V(1, 0, 0)).setPosition(side * (x + thick / 2), 0, 0));
  }
  screw(x: number, y: number, z: number) { this.rod(V(x, y, z), V(x, y, z - .025), .048, 'steel', 12); this.box(.054, .009, .009, 'dark', x, y, z - .028); }
}
/** The tube of a link, upright: it begins at `from` beside a ball, and ends at `to`, where the rod comes out. */
export function tube(k: Kit, from: number, to: number, r: number) {
  const wide = r * 1.155, ring = (a: number, b: number, mouth: number) => k.turned('edge', [[r * .98, a], [wide - .005, a], [wide, a + .005], [wide, b - .008], [wide - .008, b], [mouth, b]], 28);
  k.turned('black', [[r * .53, from], [r * .69, from + .07], [r, from + .17], [r, to - .10]], 28);
  ring(from + .19, from + .23, r * .98);
  // The mouth, with a rubber lip that keeps the rod clean.
  ring(to - .12, to, r * .8);
  k.turned('rubber', [[r * .86, to - .002], [r * .8, to + .011], [r * .64, to + .009]], 28);
}
/** The rod that comes out of a tube, and the cap at its `end`, which is `cap` long and never gets into the tube. */
export function piston(k: Kit, from: number, end: number, r: number, cap: number) {
  k.rod(V(0, from, 0), V(0, end - .08, 0), r * .645, 'steel', 28);
  k.rod(V(0, end - .08 - cap, 0), V(0, end - .08, 0), r * .867, 'black', 28);
}
/**
 * A joint that bends around a bolt (x). The cheeks turn on the end of one link (y), with their root `from` to `to` below the bolt, and the next link turns on the neck.
 * `gap` is from the middle to a cheek, and `r` is how round its end is.
 */
export function fork(on: (bone: string) => Kit, yoke: string, neck: string, { gap, thick, r, from, to, root }: Readonly<Record<'gap' | 'thick' | 'r' | 'from' | 'to' | 'root', number>>) {
  const k = on(yoke), out = gap + thick, long = from + .03;
  k.rod(V(0, -to, 0), V(0, -from, 0), root, 'edge', 32);
  for (const side of [-1, 1]) {
    k.cheek(side, gap, thick, r, long);
    k.bolt(V(side * out, 0, 0), V(side, 0, 0), r * .407);
  }
  on(neck).rod(V(.004 - gap, 0, 0), V(gap - .004, 0, 0), r * .852, 'edge', 32);
  k.rod(V(0, -.18, 0), V(0, 0, 0), gap * .568, 'steel', 20);
  k.rod(V(0, -.19, 0), V(0, -.15, 0), gap - .004, 'edge', 32);
}
