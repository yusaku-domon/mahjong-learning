import './style.css';
import { displayHand, doraIndicator, doraOf, KIND_COUNT, SEAT_NAMES, tileName, tileReading, type Seat } from './core/game';
import { Practice } from './core/practice';
import { TableScene } from './scene/table';
import { tileArt } from './tile-art';

const LESSON_SEED = 2027;
const ICONS = {
  throw: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  rivers: [[3, 4], [9.5, 4], [16, 4], [3, 13], [9.5, 13]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="7" rx="1"/>`).join(''),
  undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/>',
  reading: '<text x="12" y="19" text-anchor="middle" font-size="19" font-weight="700" fill="currentColor" stroke="none">ア</text>',
  deal: '<path d="M20 11a8 8 0 1 0-2.300 6.300M20 4.500V11h-6.500"/>',
};
const find = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const tile = (kind: number, last = false) =>
  `<span class="tile${last ? ' last' : ''}" role="img" aria-label="${tileName(kind)}"><svg aria-hidden="true"><use href="#tile-${kind}"/></svg></span>`;
const action = (name: keyof typeof ICONS, label: string, state = '') =>
  `<button class="action ${name}" data-action="${name}" data-key="${name}" ${state}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>${label}</button>`;
const title = (kind: number) => `${tileName(kind)}（${tileReading(kind)}）`;

find('#app').innerHTML = `
  <svg class="drawings" aria-hidden="true">${Array.from({ length: KIND_COUNT }, (_, k) => `<symbol id="tile-${k}" viewBox="0 0 60 80">${tileArt(k)}</symbol>`).join('')}</svg>
  <main id="stage" aria-label="麻雀の卓">
    <h1 class="unseen">麻雀の学び場</h1>
    <canvas id="table" aria-hidden="true"></canvas>
    <div id="over"></div>
    <p id="news" class="unseen" aria-live="polite"></p>
  </main>
  <p class="turn-device">横長の画面で使います。<br>iPhoneは横に、Macは窓を横に広げてください。</p>`;
const stage = find<HTMLElement>('#stage'), over = find<HTMLElement>('#over');

let practice = new Practice(LESSON_SEED, true);
let panel: 'rivers' | 'deal' | null = null;
let showReadings = true;
/** Grows with each jump, so that moves that were under way stop. */
let run = 0;

let scene: TableScene | null = null;
try {
  scene = new TableScene(find<HTMLCanvasElement>('#table'), () => {
    const rail = (side: string) => over.querySelector<HTMLElement>('.rail.' + side)?.offsetWidth ?? 64;
    const safe = parseFloat(getComputedStyle(stage).paddingBottom) || 0;
    return { side: Math.max(rail('left'), rail('right')) + 14, top: 42, bottom: 17 + .018 * stage.clientWidth + safe * .5 };
  });
  scene.onPaint = place;
} catch { scene = null; }

const news = (text: string) => { find('#news').textContent = text; };
function message(): string {
  const { game, chosen } = practice;
  if (practice.finished) return '山がなくなりました。練習は終わりです。';
  if (!practice.canAct) return `${SEAT_NAMES[game.turn]}の番です。`;
  if (chosen) return `<b>${title(chosen.kind)}</b> もう一度押すと捨てます。`;
  const drawn = game.players[0]!.hand.find(t => t.id === game.drawnId)!;
  return `${title(drawn.kind)}を引きました。捨てる牌を選んでください。`;
}
function riversPanel(): string {
  const { players, turn } = practice.game;
  const last = (turn + 3) % 4;
  return `<section class="panel rivers-panel" aria-label="捨て牌"><header><h2>捨て牌</h2><button class="plain" data-action="rivers" data-key="close">閉じる</button></header>
    <div class="four">${[3, 2, 1, 0].map(seat => { const river = players[seat]!.river;
      return `<div><h3>${SEAT_NAMES[seat]}</h3><div class="row">${river.map((t, i) => tile(t.kind, seat === last && i === river.length - 1)).join('') || 'まだありません。'}</div></div>`; }).join('')}</div></section>`;
}
function dealPanel(): string {
  return `<section class="panel deal-panel" aria-label="配り直す"><header><h2>${practice.finished ? '練習が終わりました' : '配り直す'}</h2><button class="plain" data-action="deal" data-key="close">閉じる</button></header>
    <p>練習用は、最初の手牌が毎回同じです。</p><div class="row"><button class="plain strong" data-action="lesson" data-key="lesson">練習用の配牌</button><button class="plain" data-action="random" data-key="random">ランダムな配牌</button></div></section>`;
}
function render() {
  const { game, canAct, selected } = practice;
  const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  const indicator = doraIndicator(game).kind;
  over.innerHTML = `
    <button class="felt" data-action="felt" data-key="felt" aria-label="${canAct || practice.finished ? '捨て牌を大きく見る' : '自分の番まで早送り'}"></button>
    <div class="info"><span>東1局</span><span>残り${game.live.length}枚</span><span>ドラ表示 ${tile(indicator)}</span><span>ドラは${tileName(doraOf(indicator))}</span></div>
    <p class="message" ${panel ? 'hidden' : ''}><span>${message()}</span></p>
    ${scene ? ([1, 2, 3] as const).map(seat => `<span class="name${game.turn === seat && !practice.finished ? ' on' : ''}" data-seat="${seat}">${SEAT_NAMES[seat]}</span>`).join('') : '<p class="no-scene">3Dを表示できません。下の手牌で操作できます。</p>'}
    <div class="hand${scene ? '' : ' flat'}" role="group" aria-label="手牌">${displayHand(game, 0).map(t => {
      const reading = tileReading(t.kind), drawn = t.id === game.drawnId;
      return `<button class="held${drawn ? ' drawn' : ''}" data-action="tile" data-id="${t.id}" data-key="tile-${t.id}" aria-pressed="${t.id === selected}" aria-label="${tileName(t.kind)}、${reading}${drawn ? '、引いた牌' : ''}" ${canAct ? '' : 'disabled'}>${scene ? '' : tile(t.kind)}<small${reading.length > 4 ? ' class="long"' : ''}>${reading}</small></button>`;
    }).join('')}</div>
    <div class="rail left">${action('deal', '配り直す', `aria-expanded="${panel === 'deal'}"`)}</div>
    <div class="rail right">${action('throw', '捨てる', canAct && selected !== null ? '' : 'disabled')}${action('rivers', '捨て牌', `aria-expanded="${panel === 'rivers'}"`)}${action('undo', '戻す', practice.canUndo ? '' : 'disabled')}${action('reading', '読み', `aria-pressed="${showReadings}"`)}</div>
    ${panel === 'rivers' ? riversPanel() : panel === 'deal' ? dealPanel() : ''}`;
  if (focused) over.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  if (scene) scene.sync(game, selected); else place();
}
/** Lays the buttons of the hand and the names over their places in the picture. */
function place() {
  const hand = over.querySelector<HTMLElement>('.hand');
  if (!hand) return;
  hand.classList.toggle('no-readings', !showReadings);
  if (!scene) return;
  // The readings are as wide as the tiles. Where that is too small to read, only the chosen tile has one.
  const width = scene.boxOf('hand-' + displayHand(practice.game, 0)[6]!.id)?.width ?? 0;
  hand.style.setProperty('--reading', Math.min(15, width * .23) + 'px');
  hand.classList.toggle('no-readings', !showReadings || width < 36);
  hand.querySelectorAll<HTMLElement>('.held').forEach(button => {
    const box = scene!.boxOf('hand-' + button.dataset.id);
    if (box) for (const side of ['left', 'top', 'width', 'height'] as const) button.style[side] = box[side] + 'px';
  });
  over.querySelectorAll<HTMLElement>('.name').forEach(label => {
    const seat = Number(label.dataset.seat) as Exclude<Seat, 0>, { x, y } = scene!.nameSpot(seat);
    label.style.left = Math.max(96, Math.min(stage.clientWidth - 96, x)) + 'px';
    label.style.top = Math.max(seat === 2 ? 50 : 56, y) + 'px';
  });
}
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
/** Plays the others, one move after the other, until the learner can choose. */
async function play(token: number) {
  while (token === run && !practice.canAct && !practice.finished) {
    const before = practice.game, draws = before.phase === 'draw';
    const from = draws ? scene?.poseOf('wall-' + before.wallOffset) : null;
    const hands = draws ? null : new Map(before.players[before.turn]!.hand.map(t => [t.id, scene?.poseOf('hand-' + t.id) ?? null]));
    practice.advance();
    const { game } = practice;
    if (practice.finished) panel = 'deal';
    render();
    if (draws) {
      await scene?.fly(from ?? null, 'hand-' + game.drawnId);
      if (token === run && !practice.canAct && !practice.finished) await pause(90);
    } else {
      const thrown = game.players[before.turn]!.river.at(-1)!;
      await Promise.all([scene?.fly(hands!.get(thrown.id) ?? null, 'river-' + thrown.id), pause(400)]);
    }
  }
  if (token === run) news(message().replace(/<[^>]*>/g, ''));
}
async function throwChosen() {
  const chosen = practice.chosen;
  if (!chosen) return;
  const from = scene?.poseOf('hand-' + chosen.id) ?? null;
  if (!practice.throwChosen()) return;
  const token = ++run;
  panel = null;
  render();
  news(`${title(chosen.kind)}を捨てました。`);
  await Promise.all([scene?.fly(from, 'river-' + chosen.id), pause(400)]);
  if (token === run) await play(token);
}
function start(lesson: boolean) {
  practice = new Practice(lesson ? LESSON_SEED : crypto.getRandomValues(new Uint32Array(1))[0]!, lesson);
  panel = null;
  scene?.lookAhead();
  render();
  void play(++run);
}
const actions: Record<string, (button: HTMLElement) => void> = {
  tile(button) {
    if (practice.press(Number(button.dataset.id)) === 'throw') void throwChosen(); else render();
  },
  throw() { void throwChosen(); },
  felt() {
    if (panel) panel = null;
    else if (practice.canAct || practice.finished) panel = 'rivers';
    else {
      run++;
      practice.skip();
      if (practice.finished) panel = 'deal';
      news(message().replace(/<[^>]*>/g, ''));
    }
    render();
  },
  rivers() { panel = panel === 'rivers' ? null : 'rivers'; render(); },
  deal() { panel = panel === 'deal' ? null : 'deal'; render(); },
  reading() { showReadings = !showReadings; render(); },
  undo() { if (practice.undo()) { run++; panel = null; render(); } },
  lesson() { start(true); },
  random() { start(false); },
};

let drag: { x: number; y: number; moved: boolean } | null = null;
let dragged = false;
over.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
  if (dragged) { dragged = false; return; }
  if (button && !button.disabled) actions[button.dataset.action!]?.(button);
});
over.addEventListener('pointerdown', event => {
  dragged = false;
  if ((event.target as HTMLElement).closest('.felt')) drag = { x: event.clientX, y: event.clientY, moved: false };
});
window.addEventListener('pointermove', event => {
  if (!drag) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag = { x: event.clientX, y: event.clientY, moved: true };
  scene?.lookBy(-dx * .0015, dy * .0015);
});
window.addEventListener('pointerup', () => {
  dragged = drag?.moved ?? false;
  drag = null;
  if (dragged) scene?.lookAhead();
  // The click of this press comes first; one that never comes must not eat the next.
  if (dragged) setTimeout(() => { dragged = false; });
});
window.addEventListener('pointercancel', () => { drag = null; scene?.lookAhead(); });
document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'Escape') { panel = null; practice.selected = null; render(); return; }
  if (!practice.canAct) return;
  const hand = displayHand(practice.game, 0), now = hand.findIndex(t => t.id === practice.selected);
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    const next = now < 0 ? hand.length - 1 : (now + (event.key === 'ArrowLeft' ? -1 : 1) + hand.length) % hand.length;
    practice.selected = hand[next]!.id;
    render();
    over.querySelector<HTMLElement>(`[data-id="${practice.selected}"]`)?.focus({ preventScroll: true });
  } else if (event.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) void throwChosen();
});
start(true);
