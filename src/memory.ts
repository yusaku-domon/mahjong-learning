import type { Seat } from './core/game';
import { canTurn, choose, COLUMNS, isOver, isPair, newBoard, pairsOf, ranks, settle, SIZES, turnUp, type Board, type Size, type Wits } from './core/memory';
import { choose as options, speedChoice } from './panels';
import { pose } from './scene/flight';
import { SMALL } from './scene/layout';
import { EYE, OVER } from './scene/view';
import { spreadPlace, spreadSize, TURN, wonPlace } from './scene/spread';
import { action, beat, change, glimpse, landscape, news, over, pace, scene, settings, show, stage, tile, title, write, type Screen } from './stage';
import { addPlayed, loadBoard, loadPlayed, saveBoard, SPEED, speedOf } from './store';
import { button, frame } from './words';

/** Concentration on the table of the robots. */
const NAMES = ['あなた', '右のロボット', '向かいのロボット', '左のロボット'] as const;
const WITS: Readonly<Record<Wits, readonly [label: string, note: string]>> = {
  easy: ['忘れっぽい', '少し前の牌も、すぐ忘れます。'], normal: ['ふつう', 'ときどき忘れます。'], hard: ['よく覚える', 'めくった牌を、ほとんど忘れません。'],
};
type Panel = 'start' | 'menu' | 'help' | 'replace' | 'end';
let panels: Panel[] = ['start'];
let board: Board = newBoard(1, 24, 'normal');
/** What lies on the table in the picture. */
let laid: Board | null = null;
let playing = false;
/** Grows with each jump, so that moves that were under way stop. */
let run = 0;
/** The place that is pointed at. */
let pointed: number | null = null;
/** Whether the second tile has come to lie, so that it can be told what it is. */
let told = false;
let leave = () => {};

const spot = (place: number) => 'spot-' + place;
const mine = () => playing && board.turn === 0 && board.open.length < 2 && !isOver(board);
/** Lays all tiles down as they are now, without any movement. */
function lay() {
  if (!scene || laid === board) return;
  const table = scene;
  laid = board;
  table.clear();
  board.kinds.forEach((kind, place) => {
    const won = board.taken[place];
    if (!won) { table.put(spot(place), kind, pose(spreadPlace(place, board.kinds.length, board.open.includes(place)), spreadSize(board.kinds.length))); return; }
    const before = board.taken.filter(t => t?.seat === won.seat && t.pair < won.pair).length / 2;
    table.put(spot(place), kind, pose(wonPlace(won.seat, before, board.taken.findIndex(t => t?.pair === won.pair) !== place), SMALL));
  });
  point(pointed);
  table.paint();
}
function point(place: number | null) {
  pointed = place;
  scene?.mark(place !== null && mine() && canTurn(board, place) ? spot(place) : null);
}

const startPanel = () => {
  const { size, wits } = settings.memory, left = loadBoard(), played = loadPlayed(), wins = played.filter(p => p.place === 1).length;
  return frame('start', '神経衰弱', `<p>順番に牌を2枚めくり、同じ絵なら取って、もう一度めくれます。たくさん取った人の勝ちです。</p>
    ${options('size', '牌の枚数', size, SIZES.map(n => [n, `${n}枚`] as const), size === 24 ? '12組です。短めに遊べます。' : '18組です。じっくり遊べます。')}
    ${options('wits', '相手の記憶力', wits, (['easy', 'normal', 'hard'] as const).map(w => [w, WITS[w][0]] as const), WITS[wits][1])}
    <footer><p class="told">${played.length ? `これまで${played.length}回、1位は${wins}回` : ''}</p>${left ? button('resume', '続きから', { strong: true }) : ''}${button('begin', left ? '新しく始める' : '始める', { strong: !left })}</footer>`, { close: 'ゲームを選ぶ' });
};
const places = () => `<ol class="places">${ranks(board).map(({ seat, pairs, place }) => `<li class="${seat === 0 ? 'me' : ''}"><b>${place}位</b><span>${NAMES[seat]}</span><strong>${pairs}組</strong><span></span></li>`).join('')}</ol>`;
const pages: Readonly<Record<Panel, () => string>> = {
  start: startPanel,
  menu: () => frame('menu', '神経衰弱', `${places()}${speedChoice(settings.speed)}
    <div class="row">${button('help', '遊び方')}${button('again', '新しく始める')}${button('home', 'やめる')}</div><p class="note">やめても、続きから遊べます。</p>`),
  help: () => frame('help', '遊び方', `<div class="help"><h3>進め方</h3><p>伏せた牌を2枚めくります。同じ絵なら自分のものになり、もう一度めくれます。違えば元に戻し、右の人の番です。</p>
    <h3>勝ち</h3><p>全部の牌がなくなったとき、いちばん多く取った人の勝ちです。同じ数なら同じ順位です。</p>
    <h3>操作</h3><p>自分の番に、牌を押してめくります。キーボードでは矢印で選び、Enter でめくります。牌のない所をドラッグすると、少し見回せます。</p>
    <h3>ロボット</h3><p>めくられた牌だけを覚えています。伏せた牌の中身は見ていません。</p></div>`),
  replace: () => frame('replace', '途中のゲームがあります', `<p>新しく始めると、途中のゲームは消えます。</p><div class="row">${button('close', 'やめておく')}${button('fresh', '新しく始める', { strong: true })}</div>`, { close: null }),
  end: () => {
    const all = ranks(board), own = all.find(r => r.seat === 0)!, best = all.filter(r => r.place === 1);
    return frame('end', own.place > 1 ? `${best.map(r => NAMES[r.seat]).join('と')}の勝ち` : best.length > 1 ? '同点で1位です' : 'あなたの勝ち', `${places()}<div class="row">${button('home', '設定を変える')}${button('shelf', 'ゲームを選ぶ')}${button('fresh', 'もう一度', { strong: true })}</div>`, { close: null });
  },
};
function message(): string {
  const { turn, open, kinds, streak } = board;
  if (isOver(board)) return '全部取り終わりました。';
  if (open.length === 2 && told) return isPair(board) ? `そろいました。${turn === 0 ? 'あなた' : NAMES[turn]}が取ります。` : '違う絵でした。元に戻します。';
  if (turn !== 0) return `${NAMES[turn]}の番です。`;
  if (open.length === 1) return `${title({ kind: kinds[open[0]!]! })}です。同じ絵の牌を探してください。`;
  if (open.length) return '同じ絵でしょうか。';
  return streak ? 'もう一度、あなたの番です。1枚目をめくってください。' : 'あなたの番です。1枚目をめくってください。';
}
function render() {
  const panel = panels.at(-1), left = board.kinds.length / 2 - ([0, 1, 2, 3] as const).reduce<number>((sum, seat) => sum + pairsOf(board, seat), 0);
  stage.classList.toggle('at-home', !playing);
  if (scene) scene.pace = pace();
  scene?.wait(mine() && !panel);
  if (!playing) { write(`<div class="veil"></div>${panel ? pages[panel]() : ''}`); lay(); return; }
  const name = (seat: Seat) => `<span class="name${board.turn === seat && !isOver(board) ? ' on' : ''}" data-seat="${seat}">${NAMES[seat]}　<b>${pairsOf(board, seat)}組</b></span>`;
  write(`<button class="felt" data-action="felt" data-key="felt" tabindex="-1" aria-hidden="true"></button>
    <p class="message" ${panel ? 'hidden' : ''}><span>${message()}</span></p>
    ${([1, 2, 3, 0] as const).map(seat => name(seat)).join('')}
    <div class="spots${scene ? '' : ' flat-spots'}" role="group" aria-label="牌">${board.kinds.map((kind, place) => {
      if (board.taken[place]) return scene ? '' : '<span></span>';
      const open = board.open.includes(place);
      return `<button class="spot" data-action="spot" data-key="${spot(place)}" data-place="${place}" aria-label="${Math.floor(place / COLUMNS) + 1}段目の${place % COLUMNS + 1}枚目、${open ? title({ kind }) : '伏せた牌'}" ${mine() && !open ? '' : 'disabled'}>${scene ? '' : open ? tile(kind) : '<span class="tile back"></span>'}</button>`;
    }).join('')}</div>
    <div class="rail left"><div class="info"><span>残り</span><b>${left}組</b></div>${action('menu', 'メニュー', `aria-expanded="${panel === 'menu'}"`)}</div>
    ${panel ? pages[panel]() : ''}`);
  lay();
  place();
}
/** Lays the buttons over the tiles, and the names beside their players. */
function place() {
  if (!scene || !playing) return;
  const table = scene;
  over.querySelectorAll<HTMLElement>('.spot').forEach(b => {
    const box = table.boxOf(spot(Number(b.dataset.place)));
    if (box) for (const side of ['left', 'top', 'width', 'height'] as const) b.style[side] = box[side] + 'px';
  });
  over.querySelectorAll<HTMLElement>('.name:not([data-seat="0"])').forEach(label => {
    const { x, y } = table.nameSpot(Number(label.dataset.seat) as Exclude<Seat, 0>);
    label.style.left = Math.max(80 + label.offsetWidth / 2, Math.min(stage.clientWidth - 12 - label.offsetWidth / 2, x)) + 'px';
    label.style.top = y + 'px';
  });
}

const keep = () => saveBoard(isOver(board) ? null : board);
/** Turns a tile over, and shows it. */
async function open(place: number) {
  const by = board.turn;
  board = turnUp(board, place);
  told = false;
  keep();
  render();
  news(`${NAMES[by]}、${title({ kind: board.kinds[place]! })}`);
  await scene?.turn(spot(place), by === 0 ? TURN.own : { ...TURN.robot, by });
}
/** What comes after two tiles: the pair goes to its player, or both are turned back. */
async function close(token: number) {
  const { open: [a, b], turn: by } = board, pair = isPair(board);
  told = true;
  render();
  await glimpse(pair ? 400 : 1100);
  if (token !== run) return;
  // They lie on top of each other before a hand takes them.
  if (pair) { await scene?.stack(spot(Math.max(a!, b!)), spot(Math.min(a!, b!)), TURN.stack); if (token !== run) return; }
  const before = new Map([a!, b!].flatMap(place => { const from = scene?.poseOf(spot(place)); return from ? [[spot(place), from] as const] : []; }));
  board = settle(board);
  keep();
  render();
  if (!pair) {
    if (by !== 0 && board.shown.length % 3 === 0) scene?.act(by, 'sorry', 700);
    // The hand is at the second tile still. The next one begins to think before it is done.
    void scene?.turn(spot(a!), TURN.own);
    void scene?.turn(spot(b!), by === 0 ? TURN.own : { ...TURN.robot, by, reach: 200 });
    await beat(330);
    return;
  }
  news(`${NAMES[by]}が取りました。${pairsOf(board, by)}組。`);
  await scene?.bring(by, before, TURN.take);
  if (token !== run || isOver(board)) return;
  // A robot is pleased, and the others are startled by somebody who goes on and on.
  if (board.streak === 2 || board.streak === 4) for (const seat of [1, 2, 3] as const) if (seat !== by) scene?.act(seat, 'startle', seat * 70);
  if (by !== 0) { scene?.act(by, 'pleased'); await beat(700); }
}
/** Goes on until the player has to choose, or all is taken. */
async function play(token: number) {
  while (token === run) {
    if (board.open.length === 2) { await close(token); continue; }
    if (isOver(board)) { await end(token); return; }
    if (board.turn === 0) { render(); news(message()); return; }
    const { place, sure } = choose(board), by = board.turn;
    if (!sure && !board.open.length && board.shown.length % 2 === 0) { scene?.act(by, 'think'); await beat(650); } else await beat(300);
    if (token !== run) return;
    await open(place);
  }
}
async function end(token: number) {
  const all = ranks(board), own = all.find(r => r.seat === 0)!;
  addPlayed({ at: Date.now(), size: board.kinds.length as Size, wits: board.wits, place: own.place, pairs: own.pairs });
  render();
  if (own.place === 1) scene?.cheer(); else for (const { seat, place } of all) if (place === 1) scene?.glad(seat);
  await glimpse(own.place === 1 ? 2600 : 2200);
  if (token !== run) return;
  panels = ['end'];
  render();
}
async function start(next: Board) {
  board = next;
  playing = true;
  panels = [];
  pointed = null;
  keep();
  const token = ++run;
  render();
  await landscape();
  if (token === run) await play(token);
}
const fresh = () => start(newBoard(crypto.getRandomValues(new Uint32Array(1))[0]!, settings.memory.size, settings.memory.wits));
/** The page before a game, with the tiles on the table behind it. */
function home() {
  run++;
  playing = false;
  panels = ['start'];
  pointed = null;
  board = newBoard(2027, settings.memory.size, settings.memory.wits);
  render();
}
const actions: Screen['actions'] = {
  felt() { if (panels.length && panels.at(-1) !== 'end') { panels = []; render(); } },
  spot(b) {
    const at = Number(b.dataset.place);
    if (!mine() || !canTurn(board, at)) return;
    const token = ++run;
    void open(at).then(() => { if (token === run) void play(token); });
  },
  menu() { if (panels.at(-1) === 'end') return; panels = panels.length ? [] : ['menu']; render(); },
  help() { panels.push('help'); render(); },
  close() { panels.pop(); if (!playing && !panels.length) { run++; leave(); } else render(); },
  set({ dataset: { name, value } }) {
    if (name === 'speed') { change({ speed: speedOf(Number(value)) }); return; }
    const next = name === 'size' ? { size: Number(value) as Size } : { wits: value as Wits };
    if (!playing && name === 'size') board = newBoard(2027, Number(value) as Size, 'normal');
    change({ memory: { ...settings.memory, ...next } });
  },
  faster(b) { change({ speed: speedOf(settings.speed + Number(b.dataset.by) * SPEED.step) }); },
  begin() { if (loadBoard()) { panels.push('replace'); render(); } else void fresh(); },
  again() { panels.push('replace'); render(); },
  fresh() { void fresh(); },
  resume() { const left = loadBoard(); if (left) void start(left); },
  home,
  shelf() { run++; leave(); },
};
/** With the arrows, from tile to tile over the gaps of those that are gone. */
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') { if (playing && panels.length && panels.at(-1) !== 'end') { panels.pop(); render(); } return; }
  const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, readonly [number, number]>)[event.key];
  if (!way || panels.length || !mine()) return;
  event.preventDefault();
  const free = board.kinds.flatMap((_, place) => canTurn(board, place) ? [place] : []), now = Number((document.activeElement as HTMLElement | null)?.dataset.place ?? NaN);
  const ahead = (place: number) => { const dx = place % COLUMNS - now % COLUMNS, dy = Math.floor(place / COLUMNS) - Math.floor(now / COLUMNS), on = dx * way[0] + dy * way[1], aside = Math.abs(dx * way[1]) + Math.abs(dy * way[0]); return on > 0 ? on + 2.1 * aside : Infinity; };
  const next = Number.isNaN(now) ? free[0]! : free.reduce((best, place) => ahead(place) < ahead(best) ? place : best, now);
  over.querySelector<HTMLElement>(`[data-place="${next}"]`)?.focus({ preventScroll: true });
}
const placeOf = (target: EventTarget | null) => { const b = target instanceof Element ? target.closest<HTMLElement>('.spot') : null; return b ? Number(b.dataset.place) : null; };
for (const type of ['pointerover', 'focusin'] as const) over.addEventListener(type, event => { if (playing) { const at = placeOf(event.target); if (at !== pointed) point(at); } });
const screen: Screen = { actions, render, place, key };
/** Opens the game. `back` leads to where it was opened. */
export function openMemory(back: () => void) {
  leave = () => { if (scene) { scene.leaning = false; scene.eye = EYE; } laid = null; back(); };
  if (scene) { scene.room.forMahjong = false; scene.leaning = true; scene.eye = OVER; }
  show(screen);
  home();
}
