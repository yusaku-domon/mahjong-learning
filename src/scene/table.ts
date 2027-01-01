import * as THREE from 'three';
import { displayHand, doraIndicator, lastDiscard, type Game, type Seat } from '../core/game';
import { SeatAvatars } from './avatars';
import { atSeat, handPose, INDICATOR_SLOT, riverPose, SEATS, wallPose, type Place } from './layout';
import { TileMaterials, tileGeometry, TILE_SIZE } from './tiles';
import { aim, LOOK_LIMIT, ROBOT, type Margins } from './view';

type Size = readonly [number, number, number];
type Pose = { position: THREE.Vector3; rotation: THREE.Quaternion; scale: THREE.Vector3 };
export type Box = { left: number; top: number; width: number; height: number };
type Flight = { tile: THREE.Mesh; from: Pose; to: Pose; started: number; duration: number; done: () => void };

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const OTHER: Size = [.245, .41, .13];
// Dimensions of a tile that lies flat, as if it stood.
const FLAT: Size = [.215, .27, .08];
const WALL: Size = [.193, .22, .071];

function pose({ position, angle, lean }: Place, size: Size): Pose {
  return {
    position: new THREE.Vector3(...position),
    rotation: new THREE.Quaternion().setFromAxisAngle(UP, angle).multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, lean)),
    scale: new THREE.Vector3(size[0] / TILE_SIZE[0], size[1] / TILE_SIZE[1], size[2] / TILE_SIZE[2]),
  };
}
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function noiseTexture(base: [number,number,number], wood: boolean): THREE.CanvasTexture {
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d')!,im=g.createImageData(256,256);
  let seed=391;
  for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const rnd=(seed>>>24)/255-.5;
    const v=wood ? Math.sin(y*.48+Math.sin(x*.036)*2)*9+Math.sin(y*1.8+x*.012)*3+rnd*5
      : rnd*15+((x+y)%2 ? 2 : -2);
    const i=(y*256+x)*4;
    for(let k=0;k<3;k++) im.data[i+k]=Math.max(0,Math.min(255,base[k]!+v));
    im.data[i+3]=255;
  }
  g.putImageData(im,0,0);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(wood?2:7,wood?2:7);return tex;
}
function selectionOutline(): THREE.Group {
  const group=new THREE.Group();
  const material=new THREE.MeshBasicMaterial({color:0x00d9ff,toneMapped:false});
  const edge=new THREE.CylinderGeometry(.009,.009,1,8);
  const corner=new THREE.SphereGeometry(.009,8,6);
  const points:THREE.Vector3[]=[];
  for(let i=0;i<8;i++){
    const p=new THREE.Vector3((i&1) ? .1425 : -.1425,(i&2) ? .2365 : -.2365,(i&4) ? .087 : -.087);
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
  private resources: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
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
    this.scene.background = new THREE.Color(0x182921);
    this.scene.add(new THREE.HemisphereLight(0xd9edda, 0x3b3928, 2.1));
    const sun = new THREE.DirectionalLight(0xffe5b3, 3.1);
    sun.position.set(-3.5, 8, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
    sun.shadow.bias = -.0003;
    sun.shadow.normalBias = .015;
    const fill = new THREE.DirectionalLight(0xb9e1db, 1);
    fill.position.set(4, 4, -4);
    this.avatars.group.position.y = ROBOT.drop;
    this.scene.add(sun, fill, this.tileRoot, this.avatars.group);
    this.makeTable();
    this.observer = new ResizeObserver(() => this.paint());
    this.observer.observe(canvas);
    void this.materials.drawn.then(() => this.paint());
  }
  private makeTable() {
    const felt=noiseTexture([42,107,79],false),wood=noiseTexture([119,76,43],true);
    const feltMat=new THREE.MeshStandardMaterial({map:felt,roughness:.94});
    const woodMat=new THREE.MeshStandardMaterial({map:wood,roughness:.38});
    const trim=new THREE.MeshStandardMaterial({color:0xb18a55,roughness:.34,metalness:.35});
    const center=new THREE.MeshStandardMaterial({color:0x24523d,roughness:.72});
    const addBox=(w:number,h:number,d:number,y:number,mat:THREE.Material)=>{
      const geo=new THREE.BoxGeometry(w,h,d,1,1,1);
      const mesh=new THREE.Mesh(geo,mat);mesh.position.y=y;mesh.receiveShadow=true;mesh.castShadow=true;
      this.scene.add(mesh);this.resources.push(geo);return mesh;
    };
    addBox(5.3,.22,5.3,-.23,woodMat);
    addBox(5.27,.018,5.27,-.11,trim);
    addBox(5.23,.085,5.23,-.065,woodMat);
    addBox(4.84,.032,4.84,-.016,feltMat);
    addBox(.84,.018,.84,.004,trim);
    addBox(.80,.02,.80,.015,center);
    // Small inset border around the playing surface.
    for (const s of [-1,1]) {
      const a=addBox(4.78,.004,.012,.002,trim);a.position.z=s*2.39;
      const b=addBox(.012,.004,4.78,.002,trim);b.position.x=s*2.39;
    }
    this.resources.push(felt,wood,feltMat,woodMat,trim,center);
  }
  private addTile(key: string, kind: number | null, p: Pose, rim?: THREE.Material) {
    const tile = new THREE.Mesh(this.geometry, this.materials.materials(kind));
    tile.castShadow = tile.receiveShadow = true;
    tile.position.copy(p.position);
    tile.quaternion.copy(p.rotation);
    tile.scale.copy(p.scale);
    if (rim) {
      const shell = new THREE.Mesh(this.geometry, rim);
      shell.scale.set(1 + .086 / p.scale.x, 1 + .057 / p.scale.y, 1.02);
      tile.add(shell);
    }
    this.tileRoot.add(tile);
    this.tiles.set(key, tile);
  }
  sync(game: Game, selected: number | null) {
    this.land();
    this.outline.removeFromParent();
    this.tileRoot.clear();
    this.tiles.clear();
    for (let slot = game.wallOffset; slot < 136; slot++) {
      this.addTile('wall-' + slot, slot === INDICATOR_SLOT ? doraIndicator(game).kind : null, pose(wallPose(slot), WALL));
    }
    const last = lastDiscard(game);
    for (const seat of SEATS) {
      for (const t of displayHand(game, seat)) {
        const own = seat === 0;
        this.addTile('hand-' + t.id, own ? t.kind : null, pose(handPose(game, seat, t.id, selected), own ? TILE_SIZE : OTHER),
          undefined);
        if (own && t.id === selected) this.tiles.get('hand-' + t.id)!.add(this.outline);
      }
      game.players[seat]!.river.forEach((t, i) => this.addTile('river-' + t.id, t.kind, pose(riverPose(seat, i), FLAT),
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
      this.spot(new THREE.Vector3(x! * TILE_SIZE[0] / 2, y! * TILE_SIZE[1] / 2, TILE_SIZE[2] / 2).applyMatrix4(tile.matrixWorld)));
    const left = Math.min(...spots.map(p => p.x)), top = Math.min(...spots.map(p => p.y));
    return { left, top, width: Math.max(...spots.map(p => p.x)) - left, height: Math.max(...spots.map(p => p.y)) - top };
  }
  /** The place of the name: over the head of a robot at the side, on the chest of the far one. */
  nameSpot(seat: Exclude<Seat, 0>): { x: number; y: number } {
    return this.spot(new THREE.Vector3(...atSeat(seat, 0, seat === 2 ? .7 : ROBOT.head, ROBOT.z)));
  }
  dispose() {
    this.land();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.avatars.dispose();
    this.outline.traverse(o => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
    this.geometry.dispose();
    this.materials.dispose();
    this.resources.forEach(r => r.dispose());
    this.renderer.dispose();
  }
}
