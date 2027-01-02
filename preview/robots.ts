import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HOLD } from '../src/robot/arm';
import { clap, clapLength, ponder, PONDER, rest, ride, RIDE, turn, WAITING, type Pose } from '../src/robot/motion';
import { Robot, RobotLook } from '../src/robot/robot';
import { blinkAt, Screen } from '../src/robot/screen';
import { POLE } from '../src/robot/hold';
import { around } from '../src/robot/shape';
import './robots.css';
import { LYING, PLACES, SEATS, TABLE, TILE } from './seats';

/** A page to look at the robots by themselves. The game does not use it, and it is not published. */
const WAIT = 30, CLAPS = 12, WIN = clapLength(CLAPS) + 1;
const SPEEDS = [[12, 'ゆっくり'], [6, 'ふつう'], [3, '速い']] as const, SCENES = [['all', '通し'], ['turns', '手番'], ['wait', '待つ'], ['ponder', '悩む'], ['win', '拍手'], ['ride', '天井を移動']] as const;
const VIEWS = [['all', '全体'], ['player', '自分の席'], ['one', '1体'], ['hand', '手元'], ['back', '背面'], ['rail', '天井のレール']] as const;
type Name = typeof SCENES[number][0];
let scene: Name = 'all', view: typeof VIEWS[number][0] = 'all', seat = 0, length: number = 6, playing = true, time = 0, turned = { x: 0, y: 0 }, near = 1;

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `<main id="stage"><canvas aria-label="3体のロボット"></canvas><strong id="now" aria-live="off"></strong><span id="load"></span></main><div class="bar"></div>`;
const stage = app.querySelector<HTMLElement>('#stage')!, canvas = app.querySelector('canvas')!, bar = app.querySelector<HTMLElement>('.bar')!;
const choices = (name: string, label: string, all: readonly (readonly [string | number, string])[]) => `<div class="set" role="group" aria-label="${label}"><span>${label}</span>${all.map(([value, text]) => `<button data-set="${name}" data-value="${value}">${text}</button>`).join('')}</div>`;
bar.innerHTML = `<div class="set time"><button id="play"></button><input type="range" min="0" step="0.01" aria-label="時間"><span id="clock"></span></div>${choices('scene', '場面', SCENES)}${choices('view', '見る所', VIEWS)}${choices('seat', '席', SEATS.map((s, i) => [i, s.name] as const))}${choices('length', '手番の速さ', SPEEDS)}`;
const slider = bar.querySelector('input')!, play = bar.querySelector<HTMLButtonElement>('#play')!, now = app.querySelector('#now')!, clock = bar.querySelector('#clock')!, load = app.querySelector('#load')!;

const world = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .1, 120), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
world.add(new THREE.HemisphereLight(0xc4e8ff, 0x45414a, 2.1));
for (const [x, y, z, color, strength] of [[3, 6, 5, 0xffffff, 3], [-4, 2, 1, 0x72d6ff, 2], [0, 3, -5, 0xa5bfff, 3]] as const) { const l = new THREE.DirectionalLight(color, strength); l.position.set(x, y, z); world.add(l); }
const block = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, .05), new THREE.MeshStandardMaterial({ color, roughness: .85 })); o.position.set(x, y, z); world.add(o); };
block(TABLE.width, .32, TABLE.depth, 0x5b3823, 0, -3.03, TABLE.z);
block(TABLE.width - .45, .12, TABLE.depth - .45, 0x286852, 0, TABLE.top - .06, TABLE.z);
for (const x of [-4, 4]) for (const z of [-.8, 3.5]) block(.22, 1.3, .22, 0x20242a, x, -3.8, z);

const look = new RobotLook(), robots = SEATS.map(({ at, turn: angle }) => { const r = new Robot(look, new Screen()); r.group.position.set(...at); r.group.rotation.y = angle; world.add(r.group); return r; });
/** All three hang from one rail. */
world.add(look.rail(around({ wide: SEATS[2]!.at[0] - POLE.z, back: SEATS[0]!.at[2] + POLE.z, front: 5, bend: 1.6 })));
/** All tiles of all seats: one shape for the blocks and one for the faces. */
const face = document.createElement('canvas'), ink = face.getContext('2d')!;
face.width = 128; face.height = 180;
ink.fillStyle = '#f4ecd2'; ink.fillRect(0, 0, 128, 180); ink.fillStyle = '#a92d37'; ink.font = '700 104px "Hiragino Mincho ProN", serif'; ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillText('中', 64, 96);
const picture = new THREE.CanvasTexture(face);
picture.colorSpace = THREE.SRGBColorSpace;
const MOST = SEATS.length * (LYING.length + 2), blocks = new THREE.InstancedMesh(new RoundedBoxGeometry(TILE.w, TILE.h, TILE.d, 3, .035), new THREE.MeshStandardMaterial({ color: 0xf0e7c9, roughness: .4 }), MOST);
const faces = new THREE.InstancedMesh(new THREE.PlaneGeometry(.26, .38).rotateX(-Math.PI / 2).translate(0, TILE.h / 2 + .003, 0), new THREE.MeshStandardMaterial({ map: picture, roughness: .4 }), MOST);
blocks.frustumCulled = faces.frustumCulled = false;
world.add(blocks, faces);

type Moment = { poses: Pose[]; says: string; tiles: THREE.Vector3[][]; cheer: number | null; busy: number };
const over = (v: THREE.Vector3, s: number) => new THREE.Vector3(v.x * (SEATS[s]!.side === 'right' ? 1 : -1), v.y, v.z);
/** Everything at a time within a scene. */
function momentAt(name: Name, t: number): Moment {
  const calm = (tiles = SEATS.map(() => [...LYING, PLACES.wall, PLACES.chosen])): Moment => ({ poses: SEATS.map(() => rest), says: '', tiles, cheer: null, busy: seat });
  const done = () => SEATS.map(() => [...LYING, PLACES.drawn, PLACES.river]);
  if (name === 'all') {
    if (t < 3 * length) return momentAt('turns', t);
    t -= 3 * length;
    return { ...(t < WAIT ? momentAt('wait', t) : momentAt('win', t - WAIT)), tiles: done() };
  }
  const all = calm();
  if (name === 'turns') {
    const who = Math.min(2, Math.floor(t / length));
    SEATS.forEach(({ side }, s) => {
      const { pose, held, drawn, thrown, says } = turn(t - s * length, length, side, PLACES), carried = pose.arms[side].wrist.clone().sub(new THREE.Vector3(0, HOLD, 0));
      all.poses[s] = pose;
      all.tiles[s] = [...LYING, held === 'drawn' ? carried : drawn ? PLACES.drawn : PLACES.wall, held === 'thrown' ? carried : thrown ? PLACES.river : PLACES.chosen];
      if (s === who) all.says = `${SEATS[s]!.name}　${says}`;
    });
    return { ...all, busy: who };
  }
  if (name === 'wait') {
    // The seats of the game go from the learner's right to the left.
    const now = WAITING.find(w => t >= w.from && t < w.from + w.length), who = now ? [2, 3, 1].indexOf(now.seat) : -1;
    return { ...all, poses: SEATS.map((_, s) => s === who ? now!.at(t - now!.from) : rest), says: `あなたの番を待つ　${now ? `${SEATS[who]!.name}が${now.says}` : ''}` };
  }
  if (name === 'ponder') return { ...all, poses: SEATS.map((_, s) => s === seat ? ponder(t) : rest), says: `${SEATS[seat]!.name}　悩む` };
  if (name === 'ride') return { ...all, poses: SEATS.map((_, s) => ride(t - s * .25)), says: '天井のレールを移動' };
  return { ...all, poses: SEATS.map((_, s) => clap(t - s * .09, CLAPS)), says: '勝利　拍手', cheer: Math.max(0, t - .6) };
}
const lengthOf = (name: Name): number => ({ all: 3 * length + WAIT + WIN, turns: 3 * length, wait: WAIT, ponder: PONDER + .6, win: WIN, ride: RIDE + 1.3 })[name];

const spot = new THREE.Matrix4(), turnOf = SEATS.map(s => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.turn)), ONE = new THREE.Vector3(1, 1, 1);
const fromSeat = (p: THREE.Vector3, s: number) => p.clone().applyQuaternion(turnOf[s]!).add(new THREE.Vector3(...SEATS[s]!.at));
let busy = 0;
function show(t: number) {
  const m = momentAt(scene, t);
  busy = m.busy;
  let n = 0;
  robots.forEach((r, s) => {
    r.rig.pose(m.poses[s]!);
    r.screen.show(m.poses[s]!.eyes, blinkAt(t, s), m.cheer);
    for (const p of m.tiles[s]!) { spot.compose(fromSeat(over(p, s), s), turnOf[s]!, ONE); blocks.setMatrixAt(n, spot); faces.setMatrixAt(n++, spot); }
  });
  blocks.instanceMatrix.needsUpdate = faces.instanceMatrix.needsUpdate = true;
  now.textContent = m.says;
  clock.textContent = `${t.toFixed(1)} / ${lengthOf(scene).toFixed(0)}秒`;
  if (document.activeElement !== slider || playing) slider.value = String(t);
}
/** Where the camera looks from: a place to look at, a direction, and what has to fit. */
function aim() {
  const portrait = Math.max(1, 1.5 / camera.aspect), s = view === 'hand' && (scene === 'all' || scene === 'turns') ? busy : seat, angle = SEATS[s]!.turn;
  const [at, yaw, pitch, far]: [THREE.Vector3, number, number, number] = {
    all: [new THREE.Vector3(0, -1.1, .2), .3, .3, 21 * portrait] as const, player: [new THREE.Vector3(0, -1.55, .4), 0, .32, 11.5 * portrait] as const,
    one: [fromSeat(new THREE.Vector3(0, -.95, .6), s), angle + .28, .16, 9.5 * portrait] as const,
    hand: [fromSeat(over(new THREE.Vector3(1.4, -2.3, 2.5), s), s), angle + .35, .6, 5.2 * portrait] as const, back: [fromSeat(new THREE.Vector3(0, -.2, -1), s), angle + Math.PI - .5, .15, 9 * portrait] as const,
    rail: [new THREE.Vector3(0, 1.6, .2), .45, .42, 22 * portrait] as const,
  }[view].slice() as [THREE.Vector3, number, number, number];
  const y = yaw + turned.x, p = Math.max(-1.2, Math.min(1.4, pitch + turned.y)), d = far * near;
  camera.position.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(d).add(at);
  camera.lookAt(at);
}
function press() {
  for (const b of bar.querySelectorAll<HTMLElement>('[data-set]')) b.setAttribute('aria-pressed', String(b.dataset.value === String({ scene, view, seat, length }[b.dataset.set as 'scene'])));
  play.textContent = playing ? '止める' : '動かす';
  slider.max = String(lengthOf(scene));
}
bar.addEventListener('click', event => {
  const b = (event.target as HTMLElement).closest('button');
  if (!b) return;
  const { set, value } = b.dataset;
  if (b === play) playing = !playing;
  else if (set === 'scene') { scene = value as Name; time = 0; playing = true; }
  else if (set === 'view') { view = value as typeof view; turned = { x: 0, y: 0 }; near = 1; }
  else if (set === 'seat') { seat = Number(value); if (view === 'all' || view === 'player') view = 'one'; turned = { x: 0, y: 0 }; if (scene === 'turns') time = seat * length; }
  else { const share = scene === 'turns' ? time / lengthOf(scene) : 0; length = Number(value); time = share * lengthOf(scene); }
  press();
});
slider.addEventListener('input', () => { playing = false; time = Number(slider.value); press(); });
const fingers = new Map<number, { x: number; y: number }>();
canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], to = { x: e.clientX, y: e.clientY };
  if (other) near = Math.max(.3, Math.min(2.5, near * Math.hypot(was.x - other.x, was.y - other.y) / Math.max(1, Math.hypot(to.x - other.x, to.y - other.y))));
  else turned = { x: turned.x - (to.x - was.x) * .008, y: turned.y + (to.y - was.y) * .006 };
  fingers.set(e.pointerId, to);
});
for (const name of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(name, e => { fingers.delete(e.pointerId); });
canvas.addEventListener('wheel', e => { e.preventDefault(); near = Math.max(.3, Math.min(2.5, near * Math.exp(e.deltaY * .001))); }, { passive: false });
new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = stage; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }).observe(stage);

let last = 0, since = 0, frames = 0, work = 0;
renderer.setAnimationLoop(t => {
  const begun = performance.now(), dt = Math.min(.1, (t - last) / 1000);
  last = t;
  if (playing) time = (time + dt) % lengthOf(scene);
  show(time);
  aim();
  renderer.render(world, camera);
  frames++; work += performance.now() - begun;
  if (t - since > 1000) { load.textContent = `毎秒${Math.round(frames * 1000 / (t - since))}コマ　計算 ${(work / frames).toFixed(1)}ミリ秒　${Math.round(renderer.info.render.triangles / 1000)}千三角形`; since = t; frames = work = 0; }
});
press();
