import * as THREE from 'three';
import type { Game } from '../core/game';
import { atSeat, CONSOLE, RIM, SEATS } from './layout';

function grain(base: [number, number, number], wood: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, im = g.createImageData(256, 256); let seed = 391;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const r = (seed >>> 24) / 255 - .5, w = Math.PI * 2 / 256;
    // Whole waves only, so that the edges of the picture meet.
    const v = wood ? Math.sin(y * w * 14 + Math.sin(x * w) * 2.2) * 5 + Math.sin(y * w * 47 + Math.sin(x * w * 2)) * 2.5 + r * 5 : r * 13;
    for (let k = 0; k < 3; k++) im.data[(y * 256 + x) * 4 + k] = base[k]! + v;
    im.data[(y * 256 + x) * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function square(half: number, r: number, s: THREE.Path) {
  s.moveTo(-half + r, -half); s.lineTo(half - r, -half); s.absarc(half - r, -half + r, r, -Math.PI / 2, 0, false);
  s.lineTo(half, half - r); s.absarc(half - r, half - r, r, 0, Math.PI / 2, false);
  s.lineTo(-half + r, half); s.absarc(-half + r, half - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-half, -half + r); s.absarc(-half + r, -half + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** The table, the lamp over it and the room around it. */
export class Room {
  readonly group = new THREE.Group();
  private things: { dispose(): void }[] = [];
  private screen = document.createElement('canvas');
  private screenMap = new THREE.CanvasTexture(this.screen);
  private keep<T extends { dispose(): void }>(x: T): T { this.things.push(x); return x; }
  constructor(scene: THREE.Scene) {
    const standard = (o: THREE.MeshStandardMaterialParameters) => this.keep(new THREE.MeshStandardMaterial(o));
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(this.keep(g), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; this.group.add(o); return o;
    };
    const felt = this.keep(grain([35, 104, 74], false)), wood = this.keep(grain([104, 66, 40], true));
    felt.repeat.set(7, 7); wood.repeat.set(.45, .9);
    const woodMat = standard({ map: wood, roughness: .5 }), dark = standard({ color: 0x1c211f, roughness: .55 });
    add(new THREE.PlaneGeometry(5.1, 5.1), standard({ map: felt, roughness: .96 })).rotation.x = -Math.PI / 2;
    // The rim: a rounded frame that stands a little over the cloth.
    const frame = square(RIM.outer - .03, .3, new THREE.Shape()) as THREE.Shape;
    frame.holes.push(square(RIM.inner + .03, .1, new THREE.Path()));
    const rim = add(new THREE.ExtrudeGeometry(frame, { depth: .24, bevelSize: .03, bevelThickness: .03, bevelSegments: 4, curveSegments: 10 }), woodMat);
    rim.rotation.x = -Math.PI / 2; rim.position.y = RIM.top - .27;
    add(new THREE.BoxGeometry(5.3, .5, 5.3), dark, 0, -.42);
    add(new THREE.BoxGeometry(1.5, 1.1, 1.5), dark, 0, -1.1);
    // A tray with point sticks on the right of each player.
    const tray = this.keep(new THREE.BoxGeometry(.82, .006, .2)), stick = this.keep(new THREE.BoxGeometry(.66, .016, .022));
    const sticks = [0xf1ead8, 0xf1ead8, 0xd6e3ee, 0xe9c9c4].map(color => standard({ color, roughness: .4 }));
    for (const seat of SEATS) {
      const a = seat * Math.PI / 2;
      add(tray, dark, ...atSeat(seat, 1.5, RIM.top + .001, 2.7)).rotation.y = a;
      sticks.forEach((m, i) => { add(stick, m, ...atSeat(seat, 1.5 + (i % 2) * .02, RIM.top + .012, 2.64 + i * .04)).rotation.y = a; });
    }
    // The console in the middle.
    const plate = square(CONSOLE - .015, .09, new THREE.Shape()) as THREE.Shape;
    const base = add(new THREE.ExtrudeGeometry(plate, { depth: .085, bevelSize: .015, bevelThickness: .015, bevelSegments: 3, curveSegments: 8 }), dark);
    base.rotation.x = -Math.PI / 2; base.position.y = .015;
    this.screen.width = this.screen.height = 1024;
    this.screenMap.colorSpace = THREE.SRGBColorSpace; this.screenMap.anisotropy = 16; this.things.push(this.screenMap);
    const top = add(new THREE.PlaneGeometry(1.14, 1.14), this.keep(new THREE.MeshBasicMaterial({ map: this.screenMap, toneMapped: false })), 0, .117);
    top.rotation.x = -Math.PI / 2; top.castShadow = false;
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
    lamp.shadow.camera.near = 3; lamp.shadow.camera.far = 10; lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .012; lamp.shadow.radius = 5;
    const fill = new THREE.DirectionalLight(0xfff0dc, 1.7); fill.position.set(1.2, 2.6, 6);
    this.group.add(lamp, lamp.target, fill, new THREE.HemisphereLight(0xfff6ea, 0x6a5a48, 1.35));
    this.things.push(lamp);
    scene.add(this.group);
  }
  /** Writes the round, the tiles left, and each player's wind and points. */
  show(game: Game) {
    const g = this.screen.getContext('2d')!, over = game.phase === 'finished';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#101614'; g.fillRect(0, 0, 1024, 1024);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const sans = '"Hiragino Sans", "Yu Gothic", system-ui, sans-serif';
    // Seen from the seat the plate is flat, so what faces the seat is written tall.
    g.setTransform(1, 0, 0, 1.45, 512, 512);
    g.fillStyle = '#f2ead6'; g.font = `700 150px ${sans}`; g.fillText('東1局', 0, -58);
    g.fillStyle = '#9fd8bd'; g.font = `600 104px ${sans}`; g.fillText(`残り ${game.live.length}`, 0, 84);
    for (const seat of SEATS) {
      const on = !over && game.turn === seat, tall = seat % 2 === 0 ? 1.3 : 1;
      g.setTransform(1, 0, 0, 1, 512, 512); g.rotate(-seat * Math.PI / 2);
      g.fillStyle = on ? '#ffb84d' : '#26332d'; g.beginPath(); g.roundRect(-330, 470, 660, 24, 12); g.fill();
      g.translate(0, 388); g.scale(1, tall);
      g.fillStyle = seat === 0 ? '#c2392f' : '#2d3d36'; g.beginPath(); g.roundRect(-286, -48, 104, 96, 16); g.fill();
      g.fillStyle = '#fff'; g.font = `700 80px ${sans}`; g.fillText('東南西北'[seat]!, -234, 4);
      g.fillStyle = on ? '#ffd28a' : '#dfe8e2'; g.font = `600 112px ${sans}`; g.fillText('25000', 62, 6);
    }
    this.screenMap.needsUpdate = true;
  }
  dispose() { this.things.forEach(t => t.dispose()); }
}
