import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bored, BORED, clap, clapLength, glad, GLAD, glance, GLANCE, lost, LOST, nod, NOD, ponder, PONDER, ready, READY, rest, ride, RIDE, slide, SLIDE, turn, wrist, WRIST, type Eyes, type Pose } from '../src/robot/motion';
import { Robot, RobotLook } from '../src/robot/robot';
import { blinkAt, Screen } from '../src/robot/screen';
import { straight } from '../src/robot/shape';
import { SEATED } from '../src/scene/robots';
import { ROBOT } from '../src/scene/view';
import { carryCard, CARRY_LENGTH, Cards, fan, FAN_LENGTH, type Trial } from './cards';
import { HANGING } from './hanging';
import { HOLDS } from './holds';
import { relaxed } from './poses';
import { PLACES } from './seats';
import './robots.css';

/** A page to look at the model of one robot, with nothing around it. The game does not use it, and it is not published. */
const CLAPS = 6, TURN = 6, PAUSE = .8;
type Gestures = typeof SEATED;
/** In the game the hands are smaller, and the gestures pass over the tiles. */
const HANDS = { game: { label: '対局と同じ', size: ROBOT.hand, gestures: SEATED }, full: { label: '元のデザイン', size: 1, gestures: { clap } } } as const;
/** With `beside` the picture has two halves, and the right one shows that pose. `cards` also tells what the cards do, and goes on between two rounds. */
const MOVES: Record<string, { label: string; length: number; at?: (t: number, g: Gestures) => Pose; beside?: Pose; cards?: (t: number, hand: number) => Trial }> = {
  rest: { label: '止まる', length: 0, at: () => rest },
  poses: { label: 'ポーズ比べ', length: 0, at: () => rest, beside: relaxed },
  ...HANGING,
  nod: { label: '頷く', length: NOD, at: t => nod(t) },
  glance: { label: '見る', length: GLANCE, at: t => glance(t, 1) },
  glad: { label: '喜ぶ', length: GLAD, at: t => glad(t) },
  ponder: { label: '悩む', length: PONDER, at: t => ponder(t) },
  ready: { label: 'リーチ', length: READY, at: t => ready(t) },
  lost: { label: '負けた', length: LOST, at: t => lost(t) },
  bored: { label: '退屈', length: BORED, at: t => bored(t) },
  wrist: { label: '手首を回す', length: WRIST, at: t => wrist(t) },
  slide: { label: '肩のスライド', length: SLIDE, at: t => slide(t) },
  ride: { label: '天井を移動', length: RIDE, at: t => ride(t) },
  turn: { label: '牌を取る', length: TURN, at: t => turn(t, TURN, 'right', PLACES).pose },
  carry: { label: 'カードを運ぶ', length: CARRY_LENGTH, cards: carryCard },
  fan: { label: '扇形に持つ', length: FAN_LENGTH, cards: fan },
  clap: { label: '拍手', length: clapLength(CLAPS), at: (t, g) => g.clap(t, CLAPS) },
};
/** What to look at, from where, and how much of it has to fit. With `follow` it is a part that moves. */
const VIEWS: Record<string, { label: string; at: readonly [number, number, number]; yaw: number; pitch: number; size: readonly [number, number]; follow?: string }> = {
  slant: { label: '斜め', at: [.1, .55, -.5], yaw: .6, pitch: .12, size: [7, 7.4] },
  front: { label: '正面', at: [0, .6, 0], yaw: 0, pitch: 0, size: [6.8, 6] },
  side: { label: '横', at: [0, .6, -1], yaw: Math.PI / 2, pitch: 0, size: [5, 7.4] },
  back: { label: '背面', at: [0, .6, -.8], yaw: Math.PI, pitch: 0, size: [6.8, 6] },
  top: { label: '上', at: [0, 0, -1.7], yaw: 0, pitch: Math.PI / 2 - .001, size: [6.8, 5] },
  face: { label: '顔', at: [0, -.92, .1], yaw: 0, pitch: 0, size: [5.2, 3] },
  hand: { label: '手元', at: [2.85, -.75, .7], yaw: .5, pitch: .1, size: [1.5, 1.5] },
  shoulder: { label: '肩の付け根', at: [0, 0, 0], yaw: 2.2, pitch: .15, size: [1.5, 1.3], follow: 'right.first' },
  middle: { label: '肩とひじの間', at: [0, 0, 0], yaw: .9, pitch: .15, size: [1.7, 1.5], follow: 'right.mid' },
  elbow: { label: 'ひじ', at: [0, 0, 0], yaw: .9, pitch: .15, size: [1.7, 1.5], follow: 'right.elbow' },
  wrist: { label: '手首', at: [1.7, -1.05, 2.1], yaw: .5, pitch: .1, size: [1.7, 1.5] },
  cards: { label: 'カード', at: [0, -1.95, 2], yaw: .35, pitch: .42, size: [5.6, 3.4] },
  rail: { label: '肩のレール', at: [0, -1.25, -.7], yaw: Math.PI, pitch: -.1, size: [4.2, 2.6] },
  ceiling: { label: '天井の台車', at: [.83, 3.2, -.8], yaw: .6, pitch: -.2, size: [3, 1.8] },
  support: { label: '支持アーム', at: [-.05, .05, -1.5], yaw: Math.PI, pitch: .05, size: [3.4, 3] },
  joint: { label: '支えの継ぎ目', at: [0, -.75, -1.7], yaw: Math.PI, pitch: .1, size: [2.4, 1.6] },
  cables: { label: 'ケーブル', at: [.05, -1.6, -.9], yaw: Math.PI, pitch: 0, size: [2.6, 1.7] },
};
const EYES: Record<string, { label: string; eyes: Partial<Eyes> | null; blink: number | null }> = {
  auto: { label: '動きに合わせる', eyes: null, blink: null }, open: { label: 'ふつう', eyes: { happy: 0 }, blink: 1 }, happy: { label: '笑顔', eyes: { happy: 1 }, blink: 1 }, shut: { label: '閉じる', eyes: { happy: 0 }, blink: .06 },
};
/** The robot is black, so that even the dark one is not too dark. */
const GROUNDS = { light: { label: '明るい', color: '#cfd8dc' }, dark: { label: '暗い', color: '#35454e' } } as const;
/** What holds the head. With `all` they hang side by side. */
const HUNG = { all: { label: '4つ並べる' }, ...HOLDS };
const SETS = { hold: ['支え', HUNG], move: ['動き', MOVES], view: ['見る所', VIEWS], eyes: ['目', EYES], hand: ['手の大きさ', HANDS], ground: ['背景', GROUNDS] } as const;
type Row = readonly [set: string, label: string, all: Readonly<Record<string, { readonly label: string }>>];
/** The rows of buttons. What the support does has one of its own. */
const ROWS: readonly Row[] = Object.entries(SETS).flatMap(([name, [label, all]]): Row[] => name === 'move'
  ? [[name, '支えの動き', HANGING], [name, label, Object.fromEntries(Object.entries(all).filter(([value]) => !(value in HANGING)))]] : [[name, label, all]]);
type State = { hold: keyof typeof HUNG; move: string; view: string; eyes: string; hand: keyof typeof HANDS; ground: keyof typeof GROUNDS; yaw: number; pitch: number; near: number; time: number; playing: boolean };

/** Kept over a reload, as the page is loaded anew whenever the model is changed. */
const KEPT = 'robot-model-page', USUAL: State = { hold: 'all', move: 'rest', view: 'slant', eyes: 'auto', hand: 'game', ground: 'light', yaw: 0, pitch: 0, near: 1, time: 0, playing: true };
function kept(): State {
  try {
    const state = { ...USUAL, ...JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') as Partial<State> };
    return (Object.keys(SETS) as (keyof typeof SETS)[]).every(name => state[name] in SETS[name][1]) ? state : USUAL;
  } catch { return USUAL; }
}
const state: State = { ...kept() };
addEventListener('pagehide', () => { try { sessionStorage.setItem(KEPT, JSON.stringify(state)); } catch { /* A private window may not keep anything. */ } });

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `<main id="stage"><canvas aria-label="ロボット1体。ドラッグで回り、ホイールで大きさが変わります"></canvas><span id="load">ドラッグで回転、ホイールで拡大</span></main><div class="bar"><div class="set time"><button id="play"></button><input type="range" min="0" step="0.01" aria-label="時間"><span id="clock"></span></div>${ROWS.map(([name, label, all]) =>
  `<div class="set" role="group" aria-label="${label}"><span>${label}</span>${Object.entries(all).map(([value, one]) => `<button data-set="${name}" data-value="${value}">${one.label}</button>`).join('')}</div>`).join('')}</div>`;
const stage = app.querySelector<HTMLElement>('#stage')!, canvas = app.querySelector('canvas')!, bar = app.querySelector<HTMLElement>('.bar')!, slider = bar.querySelector('input')!, play = bar.querySelector<HTMLButtonElement>('#play')!, clock = bar.querySelector('#clock')!;

const world = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 120), renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
// The metal needs something to mirror.
world.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
world.environmentIntensity = 1.6;
for (const [x, y, z, strength] of [[3, 6, 5, 2.4], [-5, 3, 2, 1.2], [0, 4, -6, 2.4]] as const) { const l = new THREE.DirectionalLight(0xffffff, strength); l.position.set(x, y, z); world.add(l); }
type Hung = keyof typeof HOLDS;
/** Each robot is made when it is first looked at. */
const looks = new Map<Hung, RobotLook>(), robots = new Map<string, Robot>();
const lookOf = (hold: Hung) => { let look = looks.get(hold); if (!look) looks.set(hold, look = new RobotLook(0, HOLDS[hold].hold)); return look; };
function robotOf(hold: Hung): Robot {
  const key = `${hold} ${state.hand}`;
  let robot = robots.get(key);
  if (!robot) { robots.set(key, robot = new Robot(lookOf(hold), new Screen(), HANDS[state.hand].size)); world.add(robot.group); }
  return robot;
}
world.add(lookOf('usual').rail(straight(7)));
/** The parts of the picture, from left to right. */
type Pane = Readonly<{ hold: Hung; label?: string; pose?: Pose }>;
function panes(): readonly Pane[] {
  const { beside } = MOVES[state.move]!, hold = state.hold === 'all' ? 'usual' : state.hold;
  if (beside) return [{ hold, label: '今のポーズ' }, { hold, label: 'ひじの低いポーズ', pose: beside }];
  return state.hold === 'all' ? (Object.keys(HOLDS) as Hung[]).map(one => ({ hold: one, label: HOLDS[one].label })) : [{ hold }];
}
const cards = new Cards();
world.add(cards.group);

/** A motion is followed by a short rest before it starts again. */
const lengthOf = () => { const { length } = MOVES[state.move]!; return length && length + PAUSE; };
function show({ hold, pose: beside }: Pane) {
  const move = MOVES[state.move]!, { gestures } = HANDS[state.hand], robot = robotOf(hold), trial = move.cards?.(state.time < move.length ? state.time : 0, HANDS[state.hand].size) ?? null, pose = beside ?? trial?.pose ?? (move.at && state.time < move.length ? move.at(state.time, gestures) : rest), { eyes, blink } = EYES[state.eyes]!;
  for (const r of robots.values()) r.group.visible = r === robot;
  robot.rig.pose(pose);
  cards.show(trial, robot.rig);
  robot.screen.show({ ...pose.eyes, ...eyes }, blink ?? blinkAt(performance.now() / 1000, 1), state.move === 'clap' && state.time > .6 && state.time < move.length ? state.time - .6 : null);
  clock.textContent = move.length ? `${state.time.toFixed(1)} / ${lengthOf().toFixed(1)}秒` : '';
  slider.value = String(state.time);
}
function aim({ hold }: Pane) {
  const { at, yaw, pitch, size: [w, h], follow } = VIEWS[state.view]!, half = Math.tan(camera.fov * Math.PI / 360);
  const y = yaw + state.yaw, p = Math.max(-1.5, Math.min(Math.PI / 2 - .001, pitch + state.pitch)), far = (Math.max(h, w / camera.aspect) / 2 / half + 1) * state.near, to = new THREE.Vector3(...at);
  if (follow) robotOf(hold).rig.bones[follow]!.getWorldPosition(to);
  camera.position.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(far).add(to);
  camera.lookAt(to);
}
function press() {
  for (const b of bar.querySelectorAll<HTMLElement>('[data-set]')) b.ariaPressed = String(state[b.dataset.set as keyof typeof SETS] === b.dataset.value);
  play.textContent = state.playing ? '止める' : '動かす';
  play.disabled = slider.disabled = !lengthOf();
  slider.max = String(lengthOf());
  const all = panes();
  stage.querySelectorAll('.half').forEach(e => e.remove());
  all.forEach(({ label }, i) => { if (label) stage.insertAdjacentHTML('beforeend', `<strong class="half" style="left: ${(i + .5) / all.length * 100}%">${label}</strong>`); });
  world.background = new THREE.Color(GROUNDS[state.ground].color);
}
bar.addEventListener('click', event => {
  const b = (event.target as HTMLElement).closest('button');
  if (!b) return;
  if (b === play) state.playing = !state.playing;
  else {
    Object.assign(state, { [b.dataset.set!]: b.dataset.value });
    if (b.dataset.set === 'move') Object.assign(state, { time: 0, playing: true });
    if (b.dataset.set === 'view') Object.assign(state, { yaw: 0, pitch: 0, near: 1 });
  }
  press();
});
slider.addEventListener('input', () => { state.playing = false; state.time = Number(slider.value); press(); });

const fingers = new Map<number, { x: number; y: number }>(), closer = (by: number) => { state.near = Math.max(.05, Math.min(2.5, state.near * by)); };
canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], to = { x: e.clientX, y: e.clientY };
  if (other) closer(Math.hypot(was.x - other.x, was.y - other.y) / Math.max(1, Math.hypot(to.x - other.x, to.y - other.y)));
  else { const { pitch } = VIEWS[state.view]!; state.yaw -= (to.x - was.x) * .008; state.pitch = Math.max(-1.5 - pitch, Math.min(Math.PI / 2 - .001 - pitch, state.pitch + (to.y - was.y) * .006)); }
  fingers.set(e.pointerId, to);
});
for (const name of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(name, e => { fingers.delete(e.pointerId); });
canvas.addEventListener('wheel', e => { e.preventDefault(); closer(Math.exp(e.deltaY * .001)); }, { passive: false });
new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = stage; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); }).observe(stage);

let last = 0;
renderer.setAnimationLoop(t => {
  const dt = Math.min(.1, (t - last) / 1000), whole = lengthOf();
  last = t;
  if (state.playing && whole) state.time = (state.time + dt) % whole;
  const { clientWidth: w, clientHeight: h } = stage, halves = panes(), wide = w / halves.length;
  camera.aspect = wide / h;
  camera.updateProjectionMatrix();
  renderer.setScissorTest(halves.length > 1);
  halves.forEach((pane, i) => {
    renderer.setViewport(i * wide, 0, wide, h);
    renderer.setScissor(i * wide, 0, wide, h);
    show(pane);
    aim(pane);
    renderer.render(world, camera);
  });
});
press();
