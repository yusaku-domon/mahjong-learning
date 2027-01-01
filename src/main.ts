import './style.css';
import { displayHand, doraIndicator, doraOf, wallOwner, KIND_COUNT, SEAT_NAMES, tileName, tileReading, type Seat } from './core/game';
import { Practice } from './core/practice';
import { mountScorePreview, SCORE_PANEL } from './scorePreview';
import { TableScene } from './scene/table';
import { loadTileFont } from './scene/tileFont';
import { tileArt } from './tile-art';

const LESSON_SEED = 2027;
const ICONS = {
  throw: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  rivers: [[3, 4], [9.5, 4], [16, 4], [3, 13], [9.5, 13]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="7" rx="1"/>`).join(''),
  undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/>',
  reading: '<text x="12" y="19" text-anchor="middle" font-size="19" font-weight="700" fill="currentColor" stroke="none">ア</text>',
  score: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 9.5h7M8.5 14.5h7M12 7v10"/>',
  deal: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4.5V11h-6.5"/>',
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
    <div id="over"></div>${SCORE_PANEL}
    <p id="news" class="unseen" aria-live="polite"></p>
  </main>
  <p class="turn-device">横長の画面で使います。<br>iPhoneは横に、Macは窓を横に広げてください。</p>`;
const stage = find<HTMLElement>('#stage'), over = find<HTMLElement>('#over');

let practice = new Practice(LESSON_SEED, true);
let panel: 'rivers' | 'deal' | null = null;
let showReadings = true;
/** Grows with each jump, so that moves that were under way stop. */
let run = 0;
/** What is said while the tiles are dealt. */
let dealing: string | null = null;
let doraHidden = false;

const score = mountScorePreview(() => render());
const font = loadTileFont();
let scene: TableScene | null = null;
try {
  scene = new TableScene(find<HTMLCanvasElement>('#table'), () => {
    const rail = (side: string) => over.querySelector<HTMLElement>('.rail.' + side)?.offsetWidth ?? 64;
    const safe = parseFloat(getComputedStyle(stage).paddingBottom) || 0;
    return { side: Math.max(rail('left'), rail('right')) + 14, top: 6, bottom: 17 + .018 * stage.clientWidth + safe * .5 };
  }, font);
  scene.onPaint = place;
} catch { scene = null; }

const news = (text: string) => { find('#news').textContent = text; };
function message(): string {
  const { game, chosen } = practice;
  if (dealing !== null) return dealing;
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
  // The console on the table shows these, but only as a picture.
  const inConsole = scene ? ' class="unseen"' : '';
  over.innerHTML = `
    <button class="felt" data-action="felt" data-key="felt" aria-label="${canAct || practice.finished ? '捨て牌を大きく見る' : dealing === null ? '自分の番まで早送り' : '配り終わるまで早送り'}"></button>
    <p class="message" ${panel || score.open ? 'hidden' : ''}><span>${message()}</span></p>
    ${scene ? ([1, 2, 3] as const).map(seat => `<span class="name${score.open ? ' scored' : game.turn === seat && !practice.finished ? ' on' : ''}" data-seat="${seat}">${score.open ? score.badge(seat) : SEAT_NAMES[seat]}</span>`).join('') : '<p class="no-scene">3Dを表示できません。下の手牌で操作できます。</p>'}
    <div class="hand${scene ? '' : ' flat'}" ${dealing === null ? '' : 'hidden'} role="group" aria-label="手牌">${displayHand(game, 0).map(t => {
      const reading = tileReading(t.kind), drawn = t.id === game.drawnId;
      return `<button class="held${drawn ? ' drawn' : ''}" data-action="tile" data-id="${t.id}" data-key="tile-${t.id}" aria-pressed="${t.id === selected}" aria-label="${tileName(t.kind)}、${reading}${drawn ? '、引いた牌' : ''}" ${canAct ? '' : 'disabled'}>${scene ? '' : tile(t.kind)}<small${reading.length > 4 ? ' class="long"' : ''}>${reading}</small></button>`;
    }).join('')}</div>
    <div class="rail left"><div class="info${doraHidden ? ' secret' : ''}"><span${inConsole}>東1局</span><span${inConsole}>残り${game.live.length}枚</span><span>ドラ表示牌</span>${tile(indicator)}<span>ドラは${tileName(doraOf(indicator))}</span></div>${action('deal', '配り直す', `aria-expanded="${panel === 'deal'}"`)}${action('score', '点数', `aria-expanded="${score.open}"`)}</div>
    <div class="rail right">${action('throw', '捨てる', canAct && selected !== null ? '' : 'disabled')}${action('rivers', '捨て牌', `aria-expanded="${panel === 'rivers'}"`)}${action('undo', '戻す', practice.canUndo ? '' : 'disabled')}${action('reading', '読み', `aria-pressed="${showReadings}"`)}</div>
    ${panel === 'rivers' ? riversPanel() : panel === 'deal' ? dealPanel() : ''}`;
  if (focused) over.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  // While the tiles are dealt, the table runs by itself.
  if (dealing !== null) { place(); return; }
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
  hand.style.setProperty('--reading', Math.min(15, width * .212) + 'px');
  hand.classList.toggle('no-readings', !showReadings || width < 36);
  hand.querySelectorAll<HTMLElement>('.held').forEach(button => {
    const box = scene!.boxOf('hand-' + button.dataset.id);
    if (box) for (const side of ['left', 'top', 'width', 'height'] as const) button.style[side] = box[side] + 'px';
  });
  const free = score.open ? find<HTMLElement>('#score-panel').offsetTop - 2 : Infinity;
  over.querySelectorAll<HTMLElement>('.name').forEach(label => {
    const seat = Number(label.dataset.seat) as Exclude<Seat, 0>, { x, y } = scene!.nameSpot(seat);
    label.style.left = Math.max(96, Math.min(stage.clientWidth - 96, x)) + 'px';
    // Over the heads at the sides, and on the chest of the far one, whose head is right below the message.
    label.style.top = (seat === 2 ? Math.min(y, free - label.offsetHeight / 2) : Math.max(label.offsetHeight + 4, y) - label.offsetHeight / 2) + 'px';
  });
}
/** How a discard is put down. */
const PUT_DOWN = { duration: 260, arc: .26 };
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
/** Plays the others, one move after the other, until the learner can choose. */
async function play(token: number) {
  while (token === run && !practice.canAct && !practice.finished) {
    const before = practice.game, draws = before.phase === 'draw';
    if (draws && before.turn !== 0) scene?.reach(before.turn);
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
      await Promise.all([scene?.fly(hands!.get(thrown.id) ?? null, 'river-' + thrown.id, PUT_DOWN), pause(400)]);
    }
  }
  if (token === run) news(message().replace(/<[^>]*>/g, ''));
}
/** The same shape of window in which the style sheet hides the table. */
const upright = window.matchMedia('(max-aspect-ratio: 5/4)');
const landscape = () => new Promise<void>(done => {
  if (upright.matches) upright.addEventListener('change', () => done(), { once: true }); else done();
});
/** Rolls the dice, opens the wall where they say, and deals: three times four tiles each, then one. */
async function deal(token: number) {
  if (!scene || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { game } = practice, [a, b] = game.dice, total = a + b, owner = SEAT_NAMES[wallOwner(game.dice)], stage = scene;
  const say = (text: string) => { dealing = text; render(); };
  const over = () => token !== run;
  doraHidden = true;
  say('サイコロを振ります。（卓を押すと飛ばせます）');
  stage.setUp(game);
  await landscape();
  await pause(350);
  if (over()) return;
  await stage.rollDice(game.dice);
  if (over()) return;
  say(`${a}と${b}で、${total}。${owner}の山です。`);
  await pause(600);
  // The piles that are counted end up as the last ones of the wall.
  for (let n = 1; n <= total; n++) {
    if (over()) return;
    say(`${owner}の山を、右から ${n}`);
    stage.lift(136 - (total - n + 1) * 2, .07);
    await pause(n === total ? 380 : 120);
  }
  if (over()) return;
  for (let n = 1; n <= total; n++) stage.lift(136 - n * 2, -.07);
  say('ここで山を切ります。ドラ表示牌をめくります。');
  await pause(160);
  if (over()) return;
  await stage.turnIndicator(game);
  if (over()) return;
  doraHidden = false;
  render();
  await pause(350);
  if (over()) return;
  say('4枚ずつ、3回取ります。');
  const hands = ([0, 1, 2, 3] as const).map(seat => displayHand(game, seat)), sorted = hands[0]!.map(t => t.id);
  // The tiles come in no order, and are sorted in the hand.
  hands[0] = [5, 11, 2, 8, 0, 12, 6, 3, 9, 1, 7, 10, 4].map(i => hands[0]![i]!);
  const taken: Promise<void>[] = [];
  for (let round = 0; round < 4; round++) {
    const size = round < 3 ? 4 : 1;
    if (round === 3) { await pause(200); say('最後に1枚ずつ取ります。'); }
    for (const seat of [0, 1, 2, 3] as const) {
      if (over()) return;
      const first = round < 3 ? round * 16 + seat * 4 : 48 + seat;
      const slots = Array.from({ length: size }, (_, i) => first + i), at = slots.map((_, i) => round * 4 + i);
      if (seat) stage.reach(seat);
      taken.push(stage.take(game, seat, slots, at.map(i => hands[seat]![i]!), at.map(i => seat ? hands[seat]![i]!.id : sorted[i]!)));
      await pause(185);
    }
  }
  await Promise.all(taken);
  await pause(300);
  if (over()) return;
  say('種類ごとに並べます。（理牌）');
  stage.sync(game, null);
  await pause(420);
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
  await Promise.all([scene?.fly(from, 'river-' + chosen.id, PUT_DOWN), pause(400)]);
  if (token === run) await play(token);
}
function endDeal() {
  dealing = null;
  doraHidden = false;
  render();
}
function start(lesson: boolean) {
  practice = new Practice(lesson ? LESSON_SEED : crypto.getRandomValues(new Uint32Array(1))[0]!, lesson);
  panel = null;
  scene?.lookAhead();
  const token = ++run;
  void deal(token).then(() => {
    if (token !== run) return;
    endDeal();
    void play(token);
  });
}
const actions: Record<string, (button: HTMLElement) => void> = {
  tile(button) {
    if (practice.press(Number(button.dataset.id)) === 'throw') void throwChosen(); else render();
  },
  throw() { void throwChosen(); },
  score() { panel = null; score.toggle(); },
  felt() {
    if (score.open) { score.close(); return; }
    if (panel) panel = null;
    else if (dealing !== null) { endDeal(); void play(++run); return; }
    else if (practice.canAct || practice.finished) panel = 'rivers';
    else {
      run++;
      practice.skip();
      if (practice.finished) panel = 'deal';
      news(message().replace(/<[^>]*>/g, ''));
    }
    render();
  },
  rivers() { score.close(); panel = panel === 'rivers' ? null : 'rivers'; render(); },
  deal() { score.close(); panel = panel === 'deal' ? null : 'deal'; render(); },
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
  if (event.key === 'Escape') { score.close(); panel = null; practice.selected = null; render(); return; }
  if (!practice.canAct || score.open) return;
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
