import * as THREE from 'three';
import { DEAD_WALL, displayHand, doraIndicators, emptied, faceOf, isOpen, type Game, type Seat, type Tile } from '../core/game';
import { atSeat, handPose, INDICATOR_SLOT, isIndicator, meldPoses, opening, riverPose, SEATS, SMALL, TILE, wallPose } from './layout';
import { carry, LIFT, pose, REACH, type Pose } from './flight';
import { DicePair, ROLL_MS } from './dice';
import { SeatRobots } from './robots';
import { Room } from './room';
import { TileMaterials, tileGeometry } from './tiles';
import { aim, LOOK_LIMIT, ROBOT, type Margins } from './view';

export type Box = { left: number; top: number; width: number; height: number };
type Flight = { from: Pose; to: Pose; started: number; duration: number; arc: number; held: boolean; done: () => void };
/** `arc` is how high the tile is carried, and `by` who carries it: the hand of a robot first goes to the tile. */
export type Move = { delay?: number; duration?: number; arc?: number; by?: Seat };

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function selectionOutline(): THREE.Group {
  const group=new THREE.Group();
  const material=new THREE.MeshBasicMaterial({color:0x00d9ff,toneMapped:false});
  const edge=new THREE.CylinderGeometry(.009,.009,1,8);
  const corner=new THREE.SphereGeometry(.009,8,6);
  const points:THREE.Vector3[]=[];
  for(let i=0;i<8;i++){
    const p=new THREE.Vector3((i&1) ? .158 : -.158,(i&2) ? .208 : -.208,(i&4) ? .129 : -.129);
    points.push(p);
    const joint=new THREE.Mesh(corner,material);joint.position.copy(p);group.add(joint);
  }
  const axis=new THREE.Vector3(0,1,0);
  for(let i=0;i<8;i++) for(const bit of [1,2,4]){
    if(i&bit)continue;
    const a=points[i]!,b=points[i|bit]!,direction=b.clone().sub(a);
    const line=new THREE.Mesh(edge,material);
    line.position.copy(a).add(b).multiplyScalar(.5);
    line.scale.y=direction.length();
    line.quaternion.setFromUnitVectors(axis,direction.normalize());
    group.add(line);
  }
  return group;
}
/** Draws the table. It paints only when something changed, to spare the battery. */
export class TableScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 2, .05, 40);
  private tileRoot = new THREE.Group();
  private tiles = new Map<string, THREE.Mesh>();
  private geometry = tileGeometry();
  private materials: TileMaterials;
  private robots = new SeatRobots();
  private alarm = 0;
  private idled = 0;
  private tempo = 1;
  /** How long the robots take for everything, as the learner likes it. */
  get pace() { return this.tempo; }
  set pace(pace: number) { this.tempo = this.robots.pace = pace; }
  private outline = selectionOutline();
  private room: Room;
  private observer: ResizeObserver;
  private flights = new Map<THREE.Mesh, Flight>();
  private dice = new DicePair();
  private roll: { started: number; done: () => void } | null = null;
  private rolled: Game['dice'] = [1, 1];
  private raised: { tile: THREE.Mesh; y: number; scale: number } | null = null;
  private frame = 0;
  private width = 0;
  private height = 0;
  private look = { x: 0, y: 0 };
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
    this.scene.add(this.tileRoot, this.robots.group, this.dice.group);
    this.room = new Room(this.scene, this.renderer);
    this.observer = new ResizeObserver(() => this.paint());
    this.observer.observe(canvas);
    canvas.addEventListener('webglcontextrestored', this.restore);
    void this.materials.drawn.then(() => this.paint());
  }
  /** A phone may take the graphics away while another app is open. */
  private restore = () => { this.room.reflect(); this.paint(); };
  /** A tile without a face is turned over. */
  private addTile(key: string, shown: Pick<Tile, 'kind' | 'red'> | null, p: Pose, rim?: THREE.Material) {
    const tile = new THREE.Mesh(this.geometry, this.materials.materials(shown && faceOf(shown)));
    tile.castShadow = tile.receiveShadow = true;
    tile.position.copy(p.position);
    tile.quaternion.copy(p.rotation);
    tile.scale.copy(p.scale);
    if (rim) {
      const shell = new THREE.Mesh(this.geometry, rim);
      shell.scale.set(1.13, 1.1, 1.02);
      tile.add(shell);
    }
    this.tileRoot.add(tile);
    this.tiles.set(key, tile);
  }
  sync(game: Game, selected: number | null) {
    this.room.show(game);
    // A tile keeps its number when it goes from a hand or a river to a called set.
    const before = new Map([...this.tiles.keys()].map(key => [key.replace(/^(hand|river|meld)/, 'tile'), { key, pose: this.poseOf(key)! }]));
    this.clear();
    this.dice.group.visible = true;
    this.dice.at(this.rolled = game.dice, 1);
    const start = opening(game), chosen = game.players[0]!.hand.find(t => t.id === selected)?.kind, doras = doraIndicators(game), gone = new Set(emptied(game).map(i => DEAD_WALL + i));
    const alike = (kind: number) => kind === chosen ? this.materials.alike : undefined;
    for (let slot = game.wallOffset; slot < 136; slot++) {
      if (gone.has(slot)) continue;
      const key = 'wall-' + slot, dora = isIndicator(slot, doras.length) ? doras[(INDICATOR_SLOT - slot) / 2]! : null;
      this.addTile(key, dora, pose(wallPose(slot, start, doras.length), SMALL), dora === null ? undefined : alike(dora.kind));
      // An indicator of a kan is turned over.
      const from = before.get(key)?.pose;
      if (dora !== null && from && from.rotation.angleTo(this.poseOf(key)!.rotation) > 1) void this.fly(from, key, { duration: 320, arc: .22 });
    }
    const { last } = game;
    for (const seat of SEATS) {
      for (const t of displayHand(game, seat)) {
        const own = seat === 0, key = 'hand-' + t.id;
        this.addTile(key, own || isOpen(game, seat) ? t : null, pose(handPose(game, seat, t.id, selected), own ? 1 : SMALL));
        if (own && t.id === selected) this.tiles.get(key)!.add(this.outline);
        // The tiles of a hand close the gap, or rise when they are chosen.
        const from = before.get('tile-' + t.id)?.pose, to = this.poseOf(key)!;
        if (from && from.position.distanceTo(to.position) > .002) {
          // One that goes far to the left is lifted over the others.
          const way = to.position.x - from.position.x, far = own && Math.abs(way) > .5;
          void this.fly(from, key, far ? { duration: 340, arc: way < 0 ? .46 : .02 } : { duration: 130, arc: 0 });
        }
      }
      // A robot takes the claimed tile, or one of its own, and the others come along.
      const sets = meldPoses(game, seat), moved = sets.filter(({ id }) => { const was = before.get('tile-' + id); return was && !was.key.startsWith('meld'); });
      const lead = seat === 0 ? undefined : moved.find(({ id }) => before.get('tile-' + id)!.key.startsWith('river')) ?? moved[0];
      for (const { id, kind, red, place, size } of sets) {
        const key = 'meld-' + id, from = before.get('tile-' + id);
        this.addTile(key, kind === null ? null : { kind, ...(red && { red }) }, pose(place, size), kind === null ? undefined : alike(kind));
        if (from && from.pose.position.distanceTo(this.poseOf(key)!.position) > .002) void this.fly(from.pose, key, from.key === key ? { duration: 130, arc: 0 } : { duration: 380, arc: .34, ...(lead && (lead.id === id ? { by: seat } : { delay: REACH * this.pace })) });
      }
      const { river, riichi } = game.players[seat]!;
      river.forEach((t, i) => this.addTile('river-' + t.id, t, pose(riverPose(seat, i, t.id, riichi?.at), SMALL),
        alike(t.kind) ?? (last?.seat === seat && last.index === i ? this.materials.latest : undefined)));
    }
    this.paint();
  }
  private clear() {
    this.land();
    this.outline.removeFromParent();
    this.tileRoot.clear();
    this.tiles.clear();
  }
  /** The whole wall, before the dice. */
  setUp(game: Game) {
    this.room.show(game, true);
    this.clear();
    this.dice.group.visible = false;
    const start = opening(game);
    for (let slot = 0; slot < 136; slot++) {
      const place = wallPose(slot, start);
      this.addTile('wall-' + slot, slot === INDICATOR_SLOT ? doraIndicators(game)[0]! : null, pose({ ...place, lean: Math.PI / 2 }, SMALL));
    }
    this.paint();
  }
  rollDice(numbers: Game['dice']): Promise<void> {
    this.rolled = numbers;
    this.dice.group.visible = true;
    return new Promise(done => { this.roll = { started: performance.now(), done }; this.keepMoving(); });
  }
  /** Lifts or lowers a pile of the wall, to count it. */
  lift(slot: number, height: number) {
    for (const key of ['wall-' + slot, 'wall-' + (slot + 1)]) {
      const from = this.poseOf(key);
      if (!from) continue;
      const to = this.poseOf(key)!;
      to.position.y += height;
      this.tiles.get(key)!.position.copy(to.position);
      void this.fly(from, key, { duration: 90, arc: 0 });
    }
  }
  /** Turns the dora indicator over. */
  turnIndicator(game: Game): Promise<void> {
    const key = 'wall-' + INDICATOR_SLOT, from = this.poseOf(key), tile = this.tiles.get(key);
    if (!from || !tile) return Promise.resolve();
    tile.quaternion.copy(pose(wallPose(INDICATOR_SLOT, opening(game)), SMALL).rotation);
    return this.fly(from, key, { duration: 320, arc: .22 });
  }
  /** Brings tiles from the wall to the places of a hand. `places` are the tiles that will stand there in the end. */
  async take(game: Game, seat: Seat, slots: readonly number[], tiles: readonly Tile[], places: readonly number[]): Promise<void> {
    const wait = seat === 0 ? 0 : REACH;
    const flights = slots.map((slot, i) => {
      const from = this.poseOf('wall-' + slot), old = this.tiles.get('wall-' + slot), t = tiles[i]!, own = seat === 0;
      if (!from || !old) return;
      old.removeFromParent();
      this.tiles.delete('wall-' + slot);
      this.addTile('hand-' + t.id, own ? t : null, pose(handPose(game, seat, places[i]!), own ? 1 : SMALL));
      return this.fly(from, 'hand-' + t.id, { duration: 250, delay: wait + (seat === 0 ? Math.floor(i / 2) * 25 : 0), arc: .3 });
    });
    this.carry(seat, tiles.map(t => 'hand-' + t.id), wait);
    await Promise.all(flights);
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
  fly(from: Pose | null, key: string, { delay = 0, duration = 300, arc = .2, by = 0 }: Move = {}): Promise<void> {
    const tile = this.tiles.get(key);
    if (!from || !tile || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    this.flights.get(tile)?.done();
    // A tile that is still moving keeps its goal.
    const to = this.flights.get(tile)?.to ?? this.poseOf(key)!;
    const wait = by === 0 ? delay : REACH * this.pace;
    return new Promise(done => {
      this.flights.set(tile, { from, to, started: performance.now() + wait, duration: by === 0 ? duration : duration * this.pace, arc: by === 0 ? arc : LIFT, held: by !== 0, done });
      this.move(performance.now());
      if (by !== 0) this.carry(by, [key], wait);
      this.keepMoving();
    });
  }
  /** Lets the hand of a robot go to tiles that are about to move, and along with them. */
  private carry(seat: Seat, keys: readonly string[], lasts: number) {
    const tiles = keys.flatMap(key => this.tiles.get(key) ?? []), to = tiles.flatMap(tile => this.flights.get(tile)?.to ?? []);
    if (seat === 0 || !to.length || to.length < tiles.length) return;
    this.robots.take(seat, tiles, to.map(p => ({ position: p.position, quaternion: p.rotation, scale: p.scale })), performance.now(), lasts);
  }
  private get still() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  /** Whether there is a match on the table, and not the home page before it. */
  set playing(on: boolean) { if (this.room.light(on)) this.paint(); }
  /** The robots wait for the learner, and pass the time. */
  wait(on: boolean) {
    this.robots.wait(on && !this.still, performance.now());
    this.keepMoving();
  }
  /** The learner has won: applause from everybody. */
  cheer(times = 4) { if (!this.still) { this.robots.cheer(times, 1.25 / Math.min(1, this.pace), performance.now()); this.keepMoving(); } }
  glad(seat: Seat) { if (!this.still) { this.robots.glad(seat, performance.now()); this.keepMoving(); } }
  ready(seat: Seat) { if (!this.still) { this.robots.ready(seat, performance.now()); this.keepMoving(); } }
  lost(seat: Seat) { if (!this.still) { this.robots.lost(seat, performance.now()); this.keepMoving(); } }
  private keepMoving() { if (!this.frame) this.frame = requestAnimationFrame(this.step); }
  private step = (now: number) => {
    this.frame = 0;
    clearTimeout(this.alarm);
    const moving = this.flights.size > 0 || this.roll !== null;
    this.move(now);
    // The hands follow the tiles. What the robots do by themselves is shown at half the rate.
    if (!moving && this.robots.idle(now) && now - this.idled < 25) { this.keepMoving(); return; }
    this.idled = now;
    const { more, changed } = this.robots.update(now), { due } = this.robots;
    if (moving || changed) this.paint();
    if (this.flights.size || this.roll || more) this.keepMoving();
    else if (due !== null) this.alarm = window.setTimeout(() => this.keepMoving(), Math.max(0, due - performance.now()));
  };
  private move(now: number) {
    for (const [tile, f] of [...this.flights]) {
      const u = Math.min(1, Math.max(0, (now - f.started) / f.duration));
      if (u === 1) this.settle(tile, f); else carry(tile, f.from, f.to, f.arc, u, f.held);
    }
    const r = this.roll;
    if (!r) return;
    const u = Math.min(1, Math.max(0, (now - r.started) / ROLL_MS));
    this.dice.at(this.rolled, u);
    if (u === 1) { this.roll = null; r.done(); }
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
    const r = this.roll;
    this.roll = null;
    r?.done();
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
    aim(this.camera, width, height, this.margins(), this.look.x, this.look.y);
    this.renderer.render(this.scene, this.camera);
    this.onPaint();
  }
  private spot(point: THREE.Vector3): { x: number; y: number } {
    point.project(this.camera);
    return { x: (point.x + 1) / 2 * this.width, y: (1 - point.y) / 2 * this.height };
  }
  /** The box around the front of a tile, in CSS pixels of the canvas. */
  boxOf(key: string): Box | null {
    const tile = this.tiles.get(key);
    if (!tile) return null;
    tile.updateMatrixWorld();
    const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) =>
      this.spot(new THREE.Vector3(x! * TILE[0] / 2, y! * TILE[1] / 2, TILE[2] / 2).applyMatrix4(tile.matrixWorld)));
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
    this.dice.dispose();
    this.outline.traverse(o => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
    this.geometry.dispose();
    this.materials.dispose();
    this.renderer.dispose();
  }
}
