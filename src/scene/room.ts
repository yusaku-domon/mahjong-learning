import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { roundName, type Game } from '../core/game';
import { atSeat, CONSOLE, RIM, SEATS } from './layout';
import { rimGeometry } from './rim';
import { boards, cloth, WALNUT } from './wood';

function square(half: number, r: number, s: THREE.Path) {
  s.moveTo(-half + r, -half); s.lineTo(half - r, -half); s.absarc(half - r, -half + r, r, -Math.PI / 2, 0, false);
  s.lineTo(half, half - r); s.absarc(half - r, half - r, r, 0, Math.PI / 2, false);
  s.lineTo(-half + r, half); s.absarc(-half + r, half - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-half, -half + r); s.absarc(-half + r, -half + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** What the varnish and the tiles mirror: a dark room with a lamp overhead and a pale window behind the seat. */
function surroundings(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const room = new THREE.Scene(), things: { dispose(): void }[] = [];
  const panel = (w: number, h: number, color: number, power: number, x: number, y: number, z: number) => {
    const g = new THREE.PlaneGeometry(w, h), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.lookAt(0, 0, 0); room.add(o); things.push(g, m);
  };
  const g = new THREE.SphereGeometry(20, 24, 16), m = new THREE.MeshBasicMaterial({ color: 0x3a342e, side: THREE.BackSide });
  room.add(new THREE.Mesh(g, m)); things.push(g, m);
  panel(5, 5, 0xffe2b8, 14, -.7, 9, .5);
  panel(9, 4, 0xe6e2da, 1.4, 3, 5, 13);
  panel(12, 3, 0xffd9a8, 1.1, -2, 4, -14);
  const maker = new THREE.PMREMGenerator(renderer), result = maker.fromScene(room, .03);
  maker.dispose(); things.forEach(t => t.dispose());
  return result;
}
/** The table, the lamp over it and the room around it. */
export class Room {
  readonly group = new THREE.Group();
  private things: { dispose(): void }[] = [];
  private screen = document.createElement('canvas');
  private screenMap = new THREE.CanvasTexture(this.screen);
  private console: THREE.MeshStandardMaterial;
  private bets: THREE.Mesh[];
  private keep<T extends { dispose(): void }>(x: T): T { this.things.push(x); return x; }
  private mirror: THREE.WebGLRenderTarget | null = null;
  /** What only mahjong needs: the trays with the sticks, and the console. */
  private mahjong = new THREE.Group();
  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    const standard = (o: THREE.MeshStandardMaterialParameters) => this.keep(new THREE.MeshStandardMaterial(o));
    const add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(this.keep(g), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; into.add(o); return o;
    };
    let into = this.group;
    const map = (c: HTMLCanvasElement, color: boolean, repeat = 1) => {
      const t = this.keep(new THREE.CanvasTexture(c));
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      if (repeat > 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
      t.anisotropy = 16;
      return t;
    };
    this.reflect();
    scene.environmentIntensity = .42;
    const felt = cloth([27, 88, 60]), dark = standard({ color: 0x1c211f, roughness: .5 });
    add(new THREE.PlaneGeometry(5.1, 5.1), standard({ map: map(felt.color, true, 6), bumpMap: map(felt.relief, false, 6), bumpScale: 1.1, roughness: 1, envMapIntensity: .35 })).rotation.x = -Math.PI / 2;
    // The rim: oiled wood under a thin coat of varnish. The pores stay dull.
    const wood = boards(WALNUT), relief = map(wood.relief, false);
    add(rimGeometry(), this.keep(new THREE.MeshPhysicalMaterial({
      map: map(wood.color, true), bumpMap: relief, bumpScale: .6, roughness: .55, clearcoat: .6, clearcoatRoughness: .22, envMapIntensity: .75,
    })));
    add(new THREE.BoxGeometry(5.3, .5, 5.3), dark, 0, -.42);
    add(new THREE.BoxGeometry(1.5, 1.1, 1.5), dark, 0, -1.1);
    into = this.mahjong;
    // A tray with point sticks on the right of each player, let into the wood.
    const hollow = document.createElement('canvas');
    hollow.width = 256;
    hollow.height = 64;
    const hg = hollow.getContext('2d')!;
    hg.fillStyle = '#2b2521';
    hg.beginPath();
    hg.roundRect(2, 2, 252, 60, 12);
    hg.fill();
    hg.clip();
    Object.assign(hg, { shadowColor: '#000', shadowBlur: 12, shadowOffsetY: 5, lineWidth: 7, strokeStyle: '#0d0a08' });
    hg.beginPath();
    hg.roundRect(-1, -1, 258, 66, 14);
    hg.stroke();
    const tray = this.keep(new THREE.PlaneGeometry(.86, .215)), trayMat = standard({ map: map(hollow, true), transparent: true, roughness: .95, envMapIntensity: .3 });
    const stick = this.keep(new RoundedBoxGeometry(.7, .018, .028, 2, .008)), plain = standard({ color: 0xf2ecdc, roughness: .3 });
    // 100, 1,000, 5,000 and 10,000 points.
    const marks = ['#22262b:-3,-1,1,3|-1,1', '#c3342b:0|0', '#c3342b:-4,-2,0,2,4|0', '#2c56a0:-4,-2,2,4|-1,1'].map((mark, i) => {
      const [ink, places] = mark.split(':'), [xs, ys] = places!.split('|').map(t => t.split(',').map(Number));
      const c = document.createElement('canvas'); c.width = 512; c.height = 24;
      const g = c.getContext('2d')!; g.fillStyle = '#f2ecdc'; g.fillRect(0, 0, 512, 24); g.fillStyle = ink!;
      for (const x of xs!) for (const y of ys!) { g.beginPath(); g.arc(256 + x * 9, 12 + y * 5, ys!.length > 1 ? 3 : 5.5, 0, 7); g.fill(); }
      if (i === 3) { g.fillStyle = '#c3342b'; g.beginPath(); g.arc(256, 12, 6, 0, 7); g.fill(); }
      return standard({ map: map(c, true), roughness: .3 });
    });
    for (const seat of SEATS) {
      const a = seat * Math.PI / 2, t = add(tray, trayMat, ...atSeat(seat, 1.5, RIM.top + .0055, 2.73));
      t.rotation.set(-Math.PI / 2, 0, a); t.castShadow = false;
      marks.forEach((m, i) => { add(stick, [plain, plain, m, plain, plain, plain], ...atSeat(seat, 1.5 + [.01, -.012, .006, -.004][i]!, RIM.top + .012, 2.665 + i * .043)).rotation.y = a + [.006, -.01, .004, .008][i]!; });
    }
    // A thousand points before each player who declared riichi.
    this.bets = SEATS.map(seat => {
      const bet = add(stick, [plain, plain, marks[1]!, plain, plain, plain], ...atSeat(seat, 0, .012, CONSOLE + .034));
      bet.rotation.y = seat * Math.PI / 2;
      bet.visible = false;
      return bet;
    });
    // The console in the middle.
    const plate = square(CONSOLE - .015, .09, new THREE.Shape()) as THREE.Shape;
    const base = add(new THREE.ExtrudeGeometry(plate, { depth: .085, bevelSize: .015, bevelThickness: .015, bevelSegments: 3, curveSegments: 8 }), dark);
    base.rotation.x = -Math.PI / 2; base.position.y = .015;
    this.screen.width = this.screen.height = 1024;
    this.screenMap.colorSpace = THREE.SRGBColorSpace; this.screenMap.anisotropy = 16; this.things.push(this.screenMap);
    const top = add(new THREE.PlaneGeometry(1.14, 1.14), standard({ color: 0x050706, emissive: 0xffffff, emissiveMap: this.screenMap, roughness: .2, envMapIntensity: .3, toneMapped: false }), 0, .117);
    top.rotation.x = -Math.PI / 2; top.castShadow = false;
    this.console = top.material as THREE.MeshStandardMaterial;
    into = this.group;
    this.group.add(this.mahjong);
    // A dim room: what the lamp does not reach stays quiet.
    const floor = add(new THREE.CircleGeometry(14, 48), standard({ color: 0x4a3a2e, roughness: .95 }), 0, -1.65);
    floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d')!, fade = g.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, '#171a1b'); fade.addColorStop(.45, '#2b2a28'); fade.addColorStop(1, '#1a1715');
    g.fillStyle = fade; g.fillRect(0, 0, 64, 256);
    const back = this.keep(new THREE.CanvasTexture(c)); back.colorSpace = THREE.SRGBColorSpace; scene.background = back;
    scene.fog = new THREE.Fog(0x24211f, 7, 15);
    const lamp = new THREE.SpotLight(0xffe6c2, 125, 0, .62, .75, 2);
    lamp.position.set(-.7, 7, .9); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.camera.near = 3; lamp.shadow.camera.far = 10; lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .012; lamp.shadow.radius = 4;
    const fill = new THREE.DirectionalLight(0xfff0dc, 1.7); fill.position.set(1.2, 2.6, 6);
    this.group.add(lamp, lamp.target, fill, new THREE.HemisphereLight(0xfff6ea, 0x6a5a48, .95));
    this.things.push(lamp);
    scene.add(this.group);
  }
  /** Makes the reflections. They live on the graphics chip only, so they are gone when it was taken away. */
  reflect() {
    this.mirror?.dispose();
    this.mirror = surroundings(this.renderer);
    this.scene.environment = this.mirror.texture;
  }
  /** Whether the things for mahjong are on the table. */
  set forMahjong(on: boolean) { this.mahjong.visible = on; }
  /** The console is dark while nobody plays. Tells whether that is new. */
  light(on: boolean): boolean {
    const was = this.console.emissiveIntensity;
    return (this.console.emissiveIntensity = Number(on)) !== was;
  }
  /** Writes the round, the tiles left, and each player's wind and points. */
  show(game: Game, dealing = false) {
    const g = this.screen.getContext('2d')!, over = game.phase === 'finished';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#070b0a'; g.fillRect(0, 0, 1024, 1024);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const sans = '"Hiragino Sans", "Yu Gothic", system-ui, sans-serif';
    // Seen from the seat the plate is flat, so what faces the seat is written tall.
    g.setTransform(1, 0, 0, 1.45, 512, 512);
    g.fillStyle = '#f2ead6'; g.font = `700 150px ${sans}`; g.fillText(roundName(game.round), 0, -58);
    g.fillStyle = '#9fd8bd'; g.font = `600 104px ${sans}`; g.fillText(dealing ? '配牌' : `残り ${game.live.length}`, 0, 70);
    // The extra for repeated hands, and what was paid for riichi.
    const sticks = Math.round(game.deposit / 1000), notes = [game.round.honba ? `${game.round.honba}本場` : '', sticks ? `供託 ${sticks}` : ''].filter(Boolean);
    if (notes.length) { g.fillStyle = '#e8c98e'; g.font = `600 66px ${sans}`; g.fillText(notes.join('　'), 0, 164); }
    for (const seat of SEATS) {
      const on = !over && !dealing && game.turn === seat, tall = seat % 2 === 0 ? 1.3 : 1;
      g.setTransform(1, 0, 0, 1, 512, 512); g.rotate(-seat * Math.PI / 2);
      g.fillStyle = on ? '#ffb84d' : '#26332d'; g.beginPath(); g.roundRect(-330, 470, 660, 24, 12); g.fill();
      g.translate(0, 388); g.scale(1, tall);
      g.fillStyle = seat === game.round.dealer ? '#c2392f' : '#2d3d36'; g.beginPath(); g.roundRect(-286, -48, 104, 96, 16); g.fill();
      g.fillStyle = '#fff'; g.font = `700 80px ${sans}`; g.fillText('東南西北'[(seat - game.round.dealer + 4) % 4]!, -234, 4);
      g.fillStyle = on ? '#ffd28a' : '#dfe8e2'; g.font = `600 112px ${sans}`; g.fillText(String(game.points[seat]), 62, 6);
    }
    this.screenMap.needsUpdate = true;
    this.bets.forEach((bet, seat) => { bet.visible = game.players[seat]!.riichi !== null; });
  }
  dispose() {
    this.mirror?.dispose();
    this.things.forEach(t => t.dispose());
  }
}
