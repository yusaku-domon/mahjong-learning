import * as THREE from 'three';
import { displayHand, doraIndicator, lastDiscard, type Game, type Seat } from '../core/game';
import { SeatAvatars } from './avatars';
import { atSeat, handPose, INDICATOR_SLOT, riverPose, SEATS, SMALL, TILE, wallPose, type Place } from './layout';
import { Room } from './room';
import { TileMaterials, tileGeometry } from './tiles';
import { aim, LOOK_LIMIT, ROBOT, type Margins } from './view';

type Pose = { position: THREE.Vector3; rotation: THREE.Quaternion; scale: THREE.Vector3 };
export type Box = { left: number; top: number; width: number; height: number };
type Flight = { tile: THREE.Mesh; from: Pose; to: Pose; started: number; duration: number; done: () => void };

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

function pose({ position, angle, lean }: Place, scale: number): Pose {
  return {
    position: new THREE.Vector3(...position),
    rotation: new THREE.Quaternion().setFromAxisAngle(UP, angle).multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, lean)),
    scale: new THREE.Vector3(scale, scale, scale),
  };
}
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
  private avatars = new SeatAvatars();
  private outline = selectionOutline();
  private room: Room;
  private observer: ResizeObserver;
  private flight: Flight | null = null;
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
    this.scene.add(this.tileRoot, this.avatars.group);
    this.avatars.group.children.forEach((p, i) => p.position.set(...atSeat((i + 1) as Seat, 0, 0, ROBOT.z)));
    this.avatars.group.position.y = ROBOT.drop;
    this.room = new Room(this.scene, this.renderer);
    this.observer = new ResizeObserver(() => this.paint());
    this.observer.observe(canvas);
    canvas.addEventListener('webglcontextrestored', this.restore);
    void this.materials.drawn.then(() => this.paint());
  }
  /** A phone may take the graphics away while another app is open. */
  private restore = () => { this.room.reflect(); this.paint(); };
  private addTile(key: string, kind: number | null, p: Pose, rim?: THREE.Material) {
    const tile = new THREE.Mesh(this.geometry, this.materials.materials(kind));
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
    this.land();
    this.outline.removeFromParent();
    this.tileRoot.clear();
    this.tiles.clear();
    for (let slot = game.wallOffset; slot < 136; slot++) {
      this.addTile('wall-' + slot, slot === INDICATOR_SLOT ? doraIndicator(game).kind : null, pose(wallPose(slot), SMALL));
    }
    const last = lastDiscard(game);
    for (const seat of SEATS) {
      for (const t of displayHand(game, seat)) {
        const own = seat === 0;
        this.addTile('hand-' + t.id, own ? t.kind : null, pose(handPose(game, seat, t.id, selected), own ? 1 : SMALL),
          undefined);
        if (own && t.id === selected) this.tiles.get('hand-' + t.id)!.add(this.outline);
      }
      game.players[seat]!.river.forEach((t, i) => this.addTile('river-' + t.id, t.kind, pose(riverPose(seat, i, t.id), SMALL),
        last?.seat === seat && last.index === i ? this.materials.latest : undefined));
    }
    this.paint();
  }
  /** Where a tile is now, to let it start from there after the next `sync`. */
  poseOf(key: string): Pose | null {
    const tile = this.tiles.get(key);
    return tile ? { position: tile.position.clone(), rotation: tile.quaternion.clone(), scale: tile.scale.clone() } : null;
  }
  fly(from: Pose | null, key: string, duration = 300): Promise<void> {
    this.land();
    const tile = this.tiles.get(key), to = this.poseOf(key);
    if (!from || !tile || !to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    return new Promise(done => {
      this.flight = { tile, from, to, started: performance.now(), duration, done };
      this.move(this.flight.started);
      this.keepMoving();
    });
  }
  /** Lets the robot of a seat reach out with its arm. */
  reach(seat: Seat) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.avatars.play(seat);
    this.keepMoving();
  }
  private keepMoving() { if (!this.frame) this.frame = requestAnimationFrame(this.step); }
  private step = (now: number) => {
    this.frame = 0;
    const reaching = this.avatars.update(now);
    if (this.flight) this.move(now); else if (reaching) this.paint();
    if (this.flight || reaching) this.keepMoving();
  };
  private move(now: number) {
    const f = this.flight!;
    const u = Math.min(1, Math.max(0, (now - f.started) / f.duration)), e = u * u * (3 - 2 * u);
    f.tile.position.lerpVectors(f.from.position, f.to.position, e);
    f.tile.position.y += Math.sin(Math.PI * u) * .2;
    f.tile.quaternion.slerpQuaternions(f.from.rotation, f.to.rotation, e);
    f.tile.scale.lerpVectors(f.from.scale, f.to.scale, e);
    if (u === 1) this.land();
    this.paint();
  }
  private land() {
    const f = this.flight;
    if (!f) return;
    this.flight = null;
    f.tile.position.copy(f.to.position);
    f.tile.quaternion.copy(f.to.rotation);
    f.tile.scale.copy(f.to.scale);
    f.done();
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
  /** The place of the name: over the head of a robot at the side, on the chest of the far one. */
  nameSpot(seat: Exclude<Seat, 0>): { x: number; y: number } {
    return this.spot(new THREE.Vector3(...atSeat(seat, 0, seat === 2 ? .7 : ROBOT.head, ROBOT.z)));
  }
  dispose() {
    this.land();
    this.room.dispose();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextrestored', this.restore);
    this.avatars.dispose();
    this.outline.traverse(o => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
    this.geometry.dispose();
    this.materials.dispose();
    this.renderer.dispose();
  }
}
