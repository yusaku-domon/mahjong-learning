import * as THREE from 'three';
import type { Seat } from '../core/game';
import { atSeat, TILE } from './layout';
import { carry, LIFT, onTop, REACH, turnOver, type Pose, type Turning } from './flight';
import { SeatRobots, type Motions } from './robots';
import { Room } from './room';
import { TileMaterials, tileGeometry } from './tiles';
import { aim, EYE, LOOK_LIMIT, ROBOT, type Margins } from './view';

export type Box = { left: number; top: number; width: number; height: number };
type Flight = { from: Pose; to: Pose; started: number; duration: number; arc: number; held: boolean; turning: Turning | null; done: () => void };
/** Anything else that moves for a while; it is shown from 0 to 1. */
type Motion = { started: number; lasts: number; show: (u: number) => void; done: () => void };
/** `arc` is how high the tile is carried, and `by` who carries it: the hand of a robot first goes to the tile, which takes it `reach`. */
export type Move = { delay?: number; duration?: number; arc?: number; by?: Seat; reach?: number; held?: boolean };

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** Draws the table, the robots and the tiles on it, whatever is played. It paints only when something changed, to spare the battery. */
export class TableScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 2, .05, 40);
  private tileRoot = new THREE.Group();
  private tiles = new Map<string, THREE.Mesh>();
  private geometry = tileGeometry();
  readonly materials: TileMaterials;
  private robots = new SeatRobots();
  private alarm = 0;
  private idled = 0;
  private tempo = 1;
  /** How long the robots take for everything, as the learner likes it. */
  get pace() { return this.tempo; }
  set pace(pace: number) { this.tempo = this.robots.pace = pace; }
  readonly room: Room;
  private observer: ResizeObserver;
  private flights = new Map<THREE.Mesh, Flight>();
  private motions = new Set<Motion>();
  private raised: { tile: THREE.Mesh; y: number; scale: number } | null = null;
  private frame = 0;
  private width = 0;
  private height = 0;
  private look = { x: 0, y: 0 };
  /** Where the player looks from. */
  eye = EYE;
  /** Called after each picture, when the places on the screen may have changed. */
  onPaint: () => void = () => {};

  constructor(private canvas: HTMLCanvasElement, private margins: () => Margins, font: Promise<unknown>) {
    this.materials = new TileMaterials(font);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.scene.add(this.tileRoot, this.robots.group);
    this.room = new Room(this.scene, this.renderer);
    this.observer = new ResizeObserver(() => this.paint());
    this.observer.observe(canvas);
    canvas.addEventListener('webglcontextrestored', this.restore);
    void this.materials.drawn.then(() => this.paint());
  }
  /** A phone may take the graphics away while another app is open. */
  private restore = () => { this.room.reflect(); this.paint(); };
  /** What else a game has on the table. */
  add(thing: THREE.Object3D) { this.scene.add(thing); }
  get keys(): string[] { return [...this.tiles.keys()]; }
  /** What a tile wears goes along with it. */
  dress(key: string, thing: THREE.Object3D) { this.tiles.get(key)?.add(thing); }
  /** Lays a tile down. One without a face is turned over. */
  put(key: string, face: number | null, p: Pose, rim?: THREE.Material) {
    const tile = new THREE.Mesh(this.geometry, this.materials.materials(face));
    tile.castShadow = tile.receiveShadow = true;
    tile.position.copy(p.position);
    tile.quaternion.copy(p.rotation);
    tile.scale.copy(p.scale);
    if (rim) tile.add(this.shell(rim));
    this.tileRoot.add(tile);
    this.tiles.set(key, tile);
  }
  private shell(rim: THREE.Material) {
    const shell = new THREE.Mesh(this.geometry, rim);
    shell.scale.set(1.13, 1.1, 1.02);
    return shell;
  }
  private marked: THREE.Mesh | null = null;
  /** Puts a rim around the tile that is pointed at. */
  mark(key: string | null) {
    const tile = key === null ? undefined : this.tiles.get(key);
    if (!tile && !this.marked?.parent) return;
    this.marked ??= this.shell(this.materials.alike);
    if (tile) tile.add(this.marked); else this.marked.removeFromParent();
    this.paint();
  }
  remove(key: string) { this.tiles.get(key)?.removeFromParent(); this.tiles.delete(key); }
  place(key: string, { position, rotation }: Pose) { const tile = this.tiles.get(key); tile?.position.copy(position); tile?.quaternion.copy(rotation); }
  clear() {
    this.land();
    this.marked?.removeFromParent();
    this.tileRoot.clear();
    this.tiles.clear();
  }
  /** Lifts a tile of the own hand with the finger, which has moved up by so many pixels. */
  raise(key: string, pixels: number) {
    this.land();
    const tile = this.tiles.get(key), box = this.boxOf(key);
    if (!tile || !box) return;
    const from = this.raised?.tile === tile ? this.raised : this.raised = { tile, y: tile.position.y, scale: TILE[1] / box.height };
    tile.position.y = from.y + Math.max(0, Math.min(.5, pixels * from.scale));
    this.paint();
  }
  /** Where a tile is now, to let it start from there after the next `sync`. */
  poseOf(key: string): Pose | null {
    const tile = this.tiles.get(key);
    return tile ? { position: tile.position.clone(), rotation: tile.quaternion.clone(), scale: tile.scale.clone() } : null;
  }
  get moving(): boolean { return this.flights.size > 0; }
  /** Moves a tile to where it was put, from another place. */
  fly(from: Pose | null, key: string, { delay = 0, duration = 300, arc = .2, by = 0, reach = REACH, held = by !== 0 }: Move = {}, turning: Turning | null = null): Promise<void> {
    const tile = this.tiles.get(key);
    if (!from || !tile || this.still) return Promise.resolve();
    this.flights.get(tile)?.done();
    // A tile that is still moving keeps its goal.
    const to = this.flights.get(tile)?.to ?? this.poseOf(key)!;
    const wait = by === 0 ? delay : reach * this.pace;
    return new Promise(done => {
      this.flights.set(tile, { from, to, started: performance.now() + wait, duration: by === 0 ? duration : duration * this.pace, arc: by === 0 ? arc : LIFT, held, turning, done });
      this.move(performance.now());
      if (by !== 0) this.carried(by, [key], wait);
      this.keepMoving();
    });
  }
  /** Turns a tile over where it lies, which has its new face already. The hand of a robot turns it between two fingers, and one that is too far away comes up to the hand. */
  turn(key: string, { by = 0, ...move }: Move = {}): Promise<void> {
    const to = this.poseOf(key);
    if (!to) return Promise.resolve();
    const axis = by % 2 ? new THREE.Vector3(1, 0, 0) : by ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-1, 0, 0);
    const from = { ...to, rotation: to.rotation.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(axis, -Math.PI)) };
    const short = by ? this.robots.short(by, { position: to.position, quaternion: to.rotation, scale: to.scale }, (move.arc ?? 0) + .1) : 0;
    return this.fly(from, key, { ...move, by }, { axis, toward: new THREE.Vector3(...atSeat(by, 0, 0, short)) });
  }
  /** Puts a tile on top of another one. */
  stack(key: string, lower: string, move: Move = {}): Promise<void> {
    const from = this.poseOf(key), on = this.poseOf(lower);
    if (!from || !on) return Promise.resolve();
    this.place(key, { ...on, position: onTop(on) });
    return this.fly(from, key, move);
  }
  /** The hand of a robot takes several tiles at once. They are where they will be already, and come from `from`. */
  async bring(by: Seat, from: ReadonlyMap<string, Pose>, { duration = 300, reach = REACH }: Move = {}): Promise<void> {
    const wait = by === 0 ? 0 : reach * this.pace, all = [...from].map(([key, pose]) => this.fly(pose, key, { delay: wait, duration: by === 0 ? duration : duration * this.pace, arc: LIFT, held: true }));
    this.carried(by, [...from.keys()], wait);
    await Promise.all(all);
  }
  /** Whether the robots lean over the table for what is far away. */
  set leaning(on: boolean) { this.robots.leaning = on; }
  /** Shows something from 0 to 1 in so many ms. */
  run(lasts: number, show: (u: number) => void): Promise<void> {
    return new Promise(done => { this.motions.add({ started: performance.now(), lasts, show, done }); this.keepMoving(); });
  }
  /** Lets the hand of a robot go to tiles that are about to move, and along with them. */
  carried(seat: Seat, keys: readonly string[], lasts: number) {
    const tiles = keys.flatMap(key => this.tiles.get(key) ?? []), to = tiles.flatMap(tile => this.flights.get(tile)?.to ?? []);
    if (seat === 0 || !to.length || to.length < tiles.length) return;
    this.robots.take(seat, tiles, to.map(p => ({ position: p.position, quaternion: p.rotation, scale: p.scale })), performance.now(), lasts);
  }
  get still() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  /** The robots wait for the learner, and pass the time. */
  wait(on: boolean) {
    this.robots.wait(on && !this.still, performance.now());
    this.keepMoving();
  }
  /** The learner has won: applause from everybody. */
  cheer(times = 4) { if (!this.still) { this.robots.cheer(times, 1.25 / Math.min(1, this.pace), performance.now()); this.keepMoving(); } }
  glad(seat: Seat) { if (!this.still) { this.robots.glad(seat, performance.now()); this.keepMoving(); } }
  ready(seat: Seat) { if (!this.still) { this.robots.ready(seat, performance.now()); this.keepMoving(); } }
  act(seat: Seat, motion: Motions, delay = 0) { if (!this.still) { this.robots.act(seat, motion, performance.now() + delay); this.keepMoving(); } }
  lost(seat: Seat) { if (!this.still) { this.robots.lost(seat, performance.now()); this.keepMoving(); } }
  private keepMoving() { if (!this.frame) this.frame = requestAnimationFrame(this.step); }
  private step = (now: number) => {
    this.frame = 0;
    clearTimeout(this.alarm);
    const moving = this.flights.size > 0 || this.motions.size > 0;
    this.move(now);
    // The hands follow the tiles. What the robots do by themselves is shown at half the rate.
    if (!moving && this.robots.idle(now) && now - this.idled < 25) { this.keepMoving(); return; }
    this.idled = now;
    const { more, changed } = this.robots.update(now), { due } = this.robots;
    if (moving || changed) this.paint();
    if (this.flights.size || this.motions.size || more) this.keepMoving();
    else if (due !== null) this.alarm = window.setTimeout(() => this.keepMoving(), Math.max(0, due - performance.now()));
  };
  private move(now: number) {
    for (const [tile, f] of [...this.flights]) {
      const u = Math.min(1, Math.max(0, (now - f.started) / f.duration));
      if (u === 1) this.settle(tile, f); else if (f.turning) turnOver(tile, f.to, f.turning, f.arc, u); else carry(tile, f.from, f.to, f.arc, u, f.held);
    }
    for (const m of [...this.motions]) {
      const u = Math.min(1, Math.max(0, (now - m.started) / m.lasts));
      m.show(u);
      if (u === 1) { this.motions.delete(m); m.done(); }
    }
  }
  private settle(tile: THREE.Mesh, f: Flight) {
    this.flights.delete(tile);
    tile.position.copy(f.to.position);
    tile.quaternion.copy(f.to.rotation);
    tile.scale.copy(f.to.scale);
    this.robots.release(tile, performance.now());
    f.done();
  }
  /** Ends all movements at once. */
  private land() {
    for (const [tile, f] of [...this.flights]) this.settle(tile, f);
    for (const m of [...this.motions]) { this.motions.delete(m); m.done(); }
  }
  /** Turns the head a little; the arguments are added to where it looks now. */
  lookBy(x: number, y: number) {
    this.look = { x: clamp(this.look.x + x, LOOK_LIMIT.x), y: clamp(this.look.y + y, LOOK_LIMIT.y) };
    this.paint();
  }
  lookAhead() { this.look = { x: 0, y: 0 }; this.paint(); }
  paint() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height) return;
    if (width !== this.width || height !== this.height) {
      this.renderer.setSize(width, height, false);
      this.width = width;
      this.height = height;
    }
    aim(this.camera, width, height, this.margins(), this.look.x, this.look.y, this.eye);
    this.renderer.render(this.scene, this.camera);
    this.onPaint();
  }
  private spot(point: THREE.Vector3): { x: number; y: number } {
    point.project(this.camera);
    return { x: (point.x + 1) / 2 * this.width, y: (1 - point.y) / 2 * this.height };
  }
  /** The box around the side of a tile that looks up, in CSS pixels of the canvas: the front, or the back of one that is turned over. */
  boxOf(key: string): Box | null {
    const tile = this.tiles.get(key);
    if (!tile) return null;
    tile.updateMatrixWorld();
    const side = new THREE.Vector3(0, 0, 1).applyQuaternion(tile.quaternion).y < -.5 ? -1 : 1;
    const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) =>
      this.spot(new THREE.Vector3(x! * TILE[0] / 2, y! * TILE[1] / 2, side * TILE[2] / 2).applyMatrix4(tile.matrixWorld)));
    const left = Math.min(...spots.map(p => p.x)), top = Math.min(...spots.map(p => p.y));
    return { left, top, width: Math.max(...spots.map(p => p.x)) - left, height: Math.max(...spots.map(p => p.y)) - top };
  }
  /** The place of the name: on the lower edge of the screen. */
  nameSpot(seat: Exclude<Seat, 0>): { x: number; y: number } {
    return this.spot(new THREE.Vector3(...atSeat(seat, 0, ROBOT.name.y, ROBOT.name.z)));
  }
  dispose() {
    this.land();
    this.room.dispose();
    cancelAnimationFrame(this.frame);
    clearTimeout(this.alarm);
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextrestored', this.restore);
    this.robots.dispose();
    this.geometry.dispose();
    this.materials.dispose();
    this.renderer.dispose();
  }
}
