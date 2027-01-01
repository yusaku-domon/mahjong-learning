import './style.css';
import { CALL_NAMES, displayHand, doraIndicators, doraOf, isFuriten, nextSlot, offered, waitsOf, wallOwner, withoutYaku, KIND_COUNT, SEAT_NAMES, tileName, tileReading, type Call, type Game, type Lesson, type Seat } from './core/game';
import { Practice, type Wait } from './core/practice';
import { ending, meldRow, resultPanel } from './result';
import { isQuiet, keepQuiet, load, save } from './store';
import { mountScorePreview, SCORE_PANEL } from './scorePreview';
import { TableScene } from './scene/table';
import { loadTileFont } from './scene/tileFont';
import { tileArt } from './tile-art';

const LESSON_SEEDS = { riichi: 2027, calls: 170 } as const;
const ICONS = {
  throw: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  rivers: [[3, 4], [9.5, 4], [16, 4], [3, 13], [9.5, 13]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="7" rx="1"/>`).join(''),
  undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/>',
  reading: '<text x="12" y="19" text-anchor="middle" font-size="19" font-weight="700" fill="currentColor" stroke="none">ア</text>',
  quiet: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/>',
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

const kept = load();
let practice = kept ? Practice.resume(kept) : new Practice(LESSON_SEEDS.riichi, 'riichi');
practice.quiet = isQuiet();
let panel: 'rivers' | 'deal' | 'result' | null = null;
/** Several runs can be made, and one is to be chosen. */
let choosing = false;
/** What a player calls out. */
let shout: { seat: Seat; text: string } | null = null;
let showReadings = true;
/** Grows with each jump, so that moves that were under way stop. */
let run = 0;
/** The run in which tiles are on their way. What can be called is shown once they lie still. */
let moving = 0;
/** What can be called, and since when. */
let up = { calls: '', since: 0 };
/** A button that comes up under a finger on its way down is not meant, in ms. */
const TOO_SOON = 300;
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

/** For a screen reader, tiles are told by their names. */
const news = (html: string) => {
  find('#news').textContent = html.replace(/<span class="tile[^>]*aria-label="([^"]*)".*?<\/span>/g, '$1').replace(/<[^>]*>/g, ' ');
};
const waitList = (waits: readonly Wait[]) => waits.length < 4 ? waits.map(({ kind, left }) => `${tile(kind)}残り${left}枚`).join(' ')
  : `<span class="many">${waits.map(({ kind }) => tile(kind)).join('')}</span>合わせて残り${waits.reduce((sum, { left }) => sum + left, 0)}枚`;
function message(): string {
  const { game, chosen } = practice;
  if (dealing !== null) return dealing;
  if (practice.finished) return `${ending(game)}卓を押すと結果が出ます。`;
  const offer = practice.claim && offered(game);
  if (offer) {
    const from = `${SEAT_NAMES[offer.seat]}の${title(offer.tile.kind)}`;
    if (choosing) return `${from}でチーします。組み合わせを選んでください。`;
    if (practice.canRon) return `${from}でロンできます。${game.robbing ? '（槍槓）' : ''}`;
    return `${from}を鳴けます。<br>${callHint()}`;
  }
  if (!practice.canAct) return practice.inRiichi && game.turn === 0 ? 'リーチ中は、引いた牌をそのまま捨てます。' : `${SEAT_NAMES[game.turn]}の番です。`;
  const drawn = game.players[0]!.hand.find(t => t.id === game.drawnId);
  if (chosen) {
    const { away, waits, furiten, yaku, bare } = practice.outlook(chosen.id);
    return `<b>${title(chosen.kind)}</b> もう一度押すと${practice.declaring ? 'リーチします' : '捨てます'}。<br>${away > 0 ? `切ると、聴牌まであと${away}枚です。${yaku ? aims(yaku) : ''}`
      : `切ると聴牌。待ちは ${waits.length < 4 ? waitList(waits) : `${waits.length}種、合わせて残り${waits.reduce((sum, { left }) => sum + left, 0)}枚`}${furiten ? ' <em>フリテン</em>' : ''}${practice.declaring ? '' : lacking(waits.length, bare.length)}`}`;
  }
  if (!drawn) return `捨てる牌を選んでください。${game.barred.length ? '暗い牌は、鳴いた直後には捨てられません。' : ''}`;
  if (practice.canTsumo) return `${title(drawn.kind)}で和了できます。`;
  if (practice.inRiichi) return `${title(drawn.kind)}でカンできます。しないときは、引いた牌を捨ててください。`;
  if (practice.declaring) return 'リーチです。明るい牌から、捨てる牌を選んでください。';
  return `${title(drawn.kind)}を${game.afterKan ? '嶺上牌から' : ''}引きました。捨てる牌を選んでください。`;
}
const aims = (yaku: readonly string[]) => yaku.length ? `ねらえる役は ${yaku.slice(0, 3).join('・')}` : '<em>ねらえる役が見つかりません。</em>';
/** Waits that give no win from a discard. */
const lacking = (all: number, bare: number) => !bare ? '' : ` <em>${bare < all ? '一部は役なし' : '役なし'}</em>`;
/** What the best call would lead to, next to what the hand is now. */
function callHint(): string {
  const all = practice.calls.map(option => ({ option, look: practice.prospect(option) })).sort((a, b) => (a.look?.away ?? 9) - (b.look?.away ?? 9));
  const { option, look } = all[0]!, now = practice.away;
  if (!look?.plans.length) return '<em>鳴くと、ねらえる役が見つかりません。</em>';
  const names = [...new Set(look.plans.filter(p => p.away === look.away).map(p => p.name))];
  const say = CALL_NAMES[option.type], far = (n: number) => n < 1 ? '聴牌' : `聴牌まであと${n}枚`;
  const change = look.away < now ? `${say}すると${far(look.away)}（今はあと${now}枚）。` : look.away === now ? `${say}しても${far(now)}のまま。` : `${say}すると遠回り。${far(look.away)}（今は${now < 1 ? '聴牌' : `${now}枚`}）。`;
  return `<span class="part">${change}</span><span class="part">${aims(names)}</span>`;
}
function riversPanel(): string {
  const { players, last } = practice.game;
  return `<section class="panel rivers-panel" aria-label="捨て牌"><header><h2>捨て牌</h2><button class="plain" data-action="rivers" data-key="close">閉じる</button></header>
    <div class="four">${[3, 2, 1, 0].map(seat => { const river = players[seat]!.river;
      return `<div><h3>${SEAT_NAMES[seat]}${players[seat]!.riichi ? `　リーチ（${players[seat]!.riichi!.at + 1}枚目）` : ''}</h3><div class="row">${river.map((t, i) => tile(t.kind, seat === last?.seat && i === last.index)).join('') || 'まだありません。'}</div>${players[seat]!.melds.length ? `<div class="row sets">${meldRow(players[seat]!.melds, tile)}</div>` : ''}</div>`; }).join('')}</div></section>`;
}
function dealPanel(): string {
  return `<section class="panel deal-panel" aria-label="配り直す"><header><h2>配り直す</h2><button class="plain" data-action="deal" data-key="close">閉じる</button></header>
    <p>練習用は、最初の手牌と山が毎回同じです。</p><div class="row"><button class="plain strong" data-action="lesson" data-key="lesson">リーチの練習</button><button class="plain strong" data-action="callLesson" data-key="callLesson">鳴きの練習</button><button class="plain" data-action="random" data-key="random">ランダム</button></div></section>`;
}
/** What can be called now, over the right thumb. */
function calls(): string {
  const call = (name: string, label: string, state = '', key = name) => `<button class="call ${name}" data-action="${name}" data-key="${key}" ${state}>${label}</button>`;
  const set = (tiles: readonly { kind: number }[]) => `<span class="with">${tiles.map(t => tile(t.kind)).join('')}</span>`, offer = offered(practice.game);
  /** The set as it would lie there, with the taken tile marked. */
  const whole = ({ use }: Call) => `<span class="with">${[...use, offer!.tile].sort((a, b) => a.kind - b.kind).map(t => tile(t.kind, t === offer!.tile)).join('')}</span>`;
  const own = practice.kans.map(k => call('kan', `カン${set([k, k, k, k])}`, `data-kind="${k.kind}"`, 'kan-' + k.kind)).join('');
  if (dealing !== null || panel || score.open || shout || moving === run) return '';
  if (practice.claim) {
    const all = practice.calls.map((option, i) => ({ option, i })), runs = all.filter(({ option }) => option.type === 'chi');
    const button = ({ option, i }: typeof all[number]) => call('call-it', CALL_NAMES[option.type] + whole(option), `data-option="${i}"`, 'call-' + i);
    if (choosing && runs.length > 1) return call('back', '戻る') + runs.map(button).join('');
    return call('pass', '見送る') + (runs.length > 1 ? call('choose', `チー<small>${runs.length}通り</small>`) : runs.map(button).join(''))
      + all.filter(({ option }) => option.type !== 'chi').map(button).join('') + (practice.canRon ? call('win', 'ロン') : '');
  }
  if (practice.canTsumo) return own + call('win', 'ツモ');
  return own + (practice.riichiChoices.length ? call('riichi', practice.declaring ? 'やめる' : 'リーチ', `aria-pressed="${practice.declaring}"`) : '');
}
function waiting(): string {
  const waits = dealing === null && !practice.finished ? waitsOf(practice.game, 0) : [];
  if (!waits.length) return '';
  const { hand } = practice.game.players[0]!, bare = practice.inRiichi ? 0 : withoutYaku(practice.game, 0, hand.filter(t => t.id !== practice.game.drawnId)).length;
  return `<p class="waiting">待ち ${waitList(practice.count(waits))}${isFuriten(practice.game, 0) ? ' <em>フリテン</em>' : ''}${lacking(waits.length, bare)}</p>`;
}
function render() {
  const { game, canAct, selected } = practice;
  const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  const indicators = doraIndicators(game).map(t => t.kind);
  if (!practice.claim) choosing = false;
  // The console on the table shows these, but only as a picture.
  const inConsole = scene ? ' class="unseen"' : '';
  over.innerHTML = `
    <button class="felt" data-action="felt" data-key="felt" aria-label="${practice.finished ? '結果を見る' : canAct || practice.claim ? '捨て牌を大きく見る' : dealing === null ? '自分の番まで早送り' : '配り終わるまで早送り'}"></button>
    <p class="message" ${panel || score.open ? 'hidden' : ''}><span>${message()}</span></p>
    ${scene ? ([1, 2, 3] as const).map(seat => `<span class="name${score.open ? ' scored' : game.turn === seat && !practice.finished ? ' on' : ''}" data-seat="${seat}">${score.open ? score.badge(seat) : SEAT_NAMES[seat]}</span>`).join('') : `<div class="no-scene"><p>3Dを表示できません。下の手牌で操作できます。</p><div class="row sets">${meldRow(game.players[0]!.melds, tile)}</div></div>`}
    <div class="hand${scene ? '' : ' flat'}" ${dealing === null ? '' : 'hidden'} role="group" aria-label="手牌">${displayHand(game, 0).map(t => {
      const reading = tileReading(t.kind), drawn = t.id === game.drawnId;
      return `<button class="held${drawn ? ' drawn' : ''}${canAct && !practice.inRiichi && !practice.allows(t.id) ? ' off' : ''}" data-action="tile" data-id="${t.id}" data-key="tile-${t.id}" aria-pressed="${t.id === selected}" aria-label="${tileName(t.kind)}、${reading}${drawn ? '、引いた牌' : ''}" ${practice.allows(t.id) ? '' : 'disabled'}>${scene ? '' : tile(t.kind)}<small${reading.length > 4 ? ' class="long"' : ''}>${reading}</small></button>`;
    }).join('')}</div>
    ${panel || score.open ? '' : waiting()}<div class="calls">${calls()}</div>${shout ? `<p class="shout" data-seat="${shout.seat}">${shout.text}</p>` : ''}
    <div class="rail left"><div class="info${doraHidden ? ' secret' : ''}"><span${inConsole}>東1局</span><span${inConsole}>残り${game.live.length}枚</span>${indicators.length > 1 ? `<span>ドラ</span><span class="doras">${indicators.map(k => tile(doraOf(k))).join('')}</span>` : `<span>ドラ表示牌</span><span class="doras">${tile(indicators[0]!)}</span><span>ドラは${tileName(doraOf(indicators[0]!))}</span>`}</div>${action('deal', '配り直す', `aria-expanded="${panel === 'deal'}"`)}${action('score', '点数', `aria-expanded="${score.open}"`)}${action('quiet', '鳴き', `aria-pressed="${!practice.quiet}"`)}</div>
    <div class="rail right">${action('throw', '捨てる', canAct && selected !== null ? '' : 'disabled')}${action('rivers', '捨て牌', `aria-expanded="${panel === 'rivers'}"`)}${action('undo', '戻す', practice.canUndo ? '' : 'disabled')}${action('reading', '読み', `aria-pressed="${showReadings}"`)}</div>
    ${panel === 'rivers' ? riversPanel() : panel === 'deal' ? dealPanel() : panel === 'result' ? resultPanel(game, tile) : ''}`;
  const now = [...over.querySelectorAll<HTMLElement>('.call')].map(call => call.dataset.action).join();
  if (now !== up.calls) up = { calls: now, since: performance.now() };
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
  const own = displayHand(practice.game, 0), width = scene.boxOf('hand-' + own[own.length >> 1]!.id)?.width ?? 0;
  hand.style.setProperty('--reading', Math.min(15, width * .212) + 'px');
  hand.classList.toggle('no-readings', !showReadings || width < 36);
  hand.querySelectorAll<HTMLElement>('.held').forEach(button => {
    const box = scene!.boxOf('hand-' + button.dataset.id);
    if (box) for (const side of ['left', 'top', 'width', 'height'] as const) button.style[side] = box[side] + 'px';
  });
  // Over the hand, and a tile that is lifted does not take them along.
  const boxes = displayHand(practice.game, 0).flatMap(t => scene!.boxOf('hand-' + t.id) ?? []), above = stage.clientHeight - Math.max(...boxes.map(b => b.top));
  const calls = over.querySelector<HTMLElement>('.calls'), wait = over.querySelector<HTMLElement>('.waiting');
  if (calls) calls.style.bottom = above + stage.clientHeight * .06 + 'px';
  if (wait) {
    const left = Math.max(boxes[0]!.left, over.querySelector<HTMLElement>('.rail.left')!.offsetWidth + 4);
    // Where the buttons need the room beside it, it moves over them.
    const meets = calls?.childElementCount && left + wait.offsetWidth + 8 > calls.offsetLeft;
    wait.style.left = left + 'px';
    wait.style.bottom = above + (meets ? stage.clientHeight * .06 + calls.offsetHeight + 8 : stage.clientHeight * .02 + 6) + 'px';
  }
  const call = over.querySelector<HTMLElement>('.shout');
  if (call) {
    const seat = Number(call.dataset.seat) as Seat, spot = seat === 0 ? { x: stage.clientWidth / 2, y: stage.clientHeight * .6 } : scene.nameSpot(seat);
    const room = call.offsetWidth / 2 + 8, [from, to] = (['left', 'right'] as const).map(side => over.querySelector<HTMLElement>('.rail.' + side)!.offsetWidth);
    call.style.left = Math.max(from! + room, Math.min(stage.clientWidth - to! - room, spot.x)) + 'px';
    call.style.top = Math.max(70, spot.y + (seat === 0 ? 0 : 46)) + 'px';
  }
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
/** Shows what a player calls out for a moment. */
async function callOut(seat: Seat, text: string, ms: number) {
  const said = shout = { seat, text };
  render();
  news(`${SEAT_NAMES[seat]}、${text}`);
  await pause(ms);
  if (shout === said) shout = null;
}
/** Lets the last move be seen, and then shows the result. */
async function end(token: number) {
  const { result } = practice.game;
  if (result?.kind === 'win') await callOut(result.winner, result.from === null ? 'ツモ' : 'ロン', 1300); else await pause(900);
  if (token !== run) return;
  panel = 'result';
  render();
}
/** The set that was made by a move, and who made it. */
function newSet(before: Game, game: Game): { seat: Seat; text: string } | null {
  const seat = ([0, 1, 2, 3] as const).find(s => game.players[s]!.melds.some((m, i) => m.type !== before.players[s]!.melds[i]?.type));
  if (seat === undefined) return null;
  const { melds } = game.players[seat]!, meld = melds.find((m, i) => m.type !== before.players[seat]!.melds[i]?.type)!;
  return { seat, text: CALL_NAMES[meld.type] };
}
/** The tiles go to the table by themselves, while the call is shown. */
async function showSet({ seat, text }: { seat: Seat; text: string }, token: number) {
  if (seat !== 0) scene?.reach(seat);
  await callOut(seat, text, 1000);
  if (token === run) render();
}
/** Plays the others, one move after the other, until the learner can choose. */
async function play(token: number) {
  moving = token;
  while (token === run && !practice.canAct && !practice.claim && !practice.finished) {
    const before = practice.game, draws = before.phase === 'draw';
    // After riichi the own tile goes by itself, but not before it was seen.
    if (before.phase === 'discard' && before.turn === 0) { await pause(420); if (token !== run) return; }
    if (draws && before.turn !== 0) scene?.reach(before.turn);
    const from = draws ? scene?.poseOf('wall-' + nextSlot(before)) : null;
    const hands = draws ? null : new Map(before.players[before.turn]!.hand.map(t => [t.id, scene?.poseOf('hand-' + t.id) ?? null]));
    practice.advance();
    const made = newSet(before, practice.game);
    if (made) { await showSet(made, token); continue; }
    // Someone let the discard go, and nothing is to be seen.
    if (!draws && practice.game.thrown.length === before.thrown.length && !practice.finished) continue;
    const { game } = practice, declared = !draws && !practice.finished && game.players[before.turn]!.riichi !== null && before.players[before.turn]!.riichi === null;
    if (declared) shout = { seat: before.turn, text: 'リーチ' };
    render();
    if (practice.finished) break;
    if (draws) {
      await scene?.fly(from ?? null, 'hand-' + game.drawnId);
      // A tile that is pressed on its way goes on from there.
      while (token === run && scene?.moving) await pause(40);
      if (token === run && !practice.canAct && !practice.finished) await pause(90);
    } else {
      const thrown = game.players[before.turn]!.river.at(-1)!;
      await Promise.all([scene?.fly(hands!.get(thrown.id) ?? null, 'river-' + thrown.id, PUT_DOWN), pause(declared ? 1000 : 400)]);
      if (declared) { shout = null; if (token === run) render(); }
    }
  }
  if (token !== run) return;
  moving = 0;
  save(practice.saved);
  if (practice.finished) await end(token); else { render(); news(message()); }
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
/** The learner makes a set. */
async function make(move: () => void) {
  const before = practice.game;
  move();
  const token = ++run, made = newSet(before, practice.game);
  panel = null;
  choosing = false;
  save(practice.saved);
  if (made) await showSet(made, token);
  if (token === run) await play(token);
}
async function throwChosen() {
  const chosen = practice.chosen;
  if (!chosen) return;
  const from = scene?.poseOf('hand-' + chosen.id) ?? null, declares = practice.declaring;
  if (!practice.throwChosen()) return;
  const token = ++run;
  panel = null;
  shout = declares ? { seat: 0, text: 'リーチ' } : null;
  save(practice.saved);
  render();
  news(`${title(chosen.kind)}を捨て${declares ? 'てリーチし' : ''}ました。`);
  await Promise.all([scene?.fly(from, 'river-' + chosen.id, PUT_DOWN), pause(declares ? 900 : 400)]);
  if (token !== run) return;
  shout = null;
  await play(token);
}
function endDeal() {
  dealing = null;
  doraHidden = false;
  render();
}
function start(lesson: Lesson, seed: number = lesson ? LESSON_SEEDS[lesson] : crypto.getRandomValues(new Uint32Array(1))[0]!) {
  practice = new Practice(seed, lesson);
  practice.quiet = isQuiet();
  save(practice.saved);
  panel = null;
  shout = null;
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
  riichi() { practice.declare(); render(); news(message()); },
  choose() { choosing = true; render(); news(message()); },
  back() { choosing = false; render(); },
  'call-it'(button) { const option = practice.calls[Number(button.dataset.option)]; if (option) void make(() => practice.call(option)); },
  kan(button) { const option = practice.kans.find(k => k.kind === Number(button.dataset.kind)); if (option) void make(() => practice.kan(option)); },
  quiet() {
    practice.quiet = !practice.quiet;
    keepQuiet(practice.quiet);
    news(practice.quiet ? '鳴けるときも止まりません。' : '鳴けるときに止まります。');
    render();
    if (dealing === null && practice.quiet) void play(++run);
  },
  win() {
    if (!practice.win()) return;
    const token = ++run;
    save(practice.saved);
    void end(token);
  },
  pass() {
    if (!practice.pass()) return;
    save(practice.saved);
    render();
    void play(++run);
  },
  result() { score.close(); panel = panel === 'result' ? null : 'result'; render(); },
  again() { start(practice.lesson, practice.seed); },
  score() { panel = null; score.toggle(); },
  felt() {
    if (score.open) { score.close(); return; }
    if (panel) panel = null;
    else if (dealing !== null) { endDeal(); void play(++run); return; }
    else if (practice.finished) { run++; shout = null; panel = 'result'; }
    else if (practice.canAct || practice.claim) panel = 'rivers';
    else {
      const token = ++run;
      shout = null;
      practice.skip();
      save(practice.saved);
      if (practice.finished) { void end(token); return; }
      news(message());
    }
    render();
  },
  rivers() { score.close(); panel = panel === 'rivers' ? null : 'rivers'; render(); },
  deal() { score.close(); panel = panel === 'deal' ? null : 'deal'; render(); },
  reading() { showReadings = !showReadings; render(); },
  undo() { if (practice.undo()) { run++; panel = null; shout = null; save(practice.saved); render(); } },
  lesson() { start('riichi'); },
  callLesson() { start('calls'); },
  random() { start(null); },
};

let drag: { x: number; y: number; moved: boolean } | null = null;
let dragged = false;
/** A finger on a tile of the hand, and how far it has moved up. */
let flick: { id: number; y: number; up: number } | null = null;
const FLICK = 34;
/** The button under the finger. Browsers send no click if the page is drawn anew before the finger is lifted. */
let pressed: HTMLButtonElement | null = null;
/** That press was answered already, in case a browser does send a click. */
let answered = false;
const buttonAt = (target: EventTarget | null) => target instanceof Element ? target.closest<HTMLButtonElement>('[data-action]') : null;
function act(button: HTMLButtonElement | null) {
  if (button?.classList.contains('call') && performance.now() - up.since < TOO_SOON) return;
  if (button && !button.disabled) actions[button.dataset.action!]?.(button);
}
over.addEventListener('click', event => {
  if (dragged) { dragged = false; return; }
  if (!answered) act(buttonAt(event.target));
});
over.addEventListener('pointerdown', event => {
  dragged = answered = false;
  pressed = event.isPrimary ? buttonAt(event.target) : null;
  if ((event.target as HTMLElement).closest('.felt')) drag = { x: event.clientX, y: event.clientY, moved: false };
  const held = (event.target as HTMLElement).closest<HTMLButtonElement>('.held:not(:disabled)');
  if (held && event.isPrimary) flick = { id: Number(held.dataset.id), y: event.clientY, up: 0 };
});
window.addEventListener('pointermove', event => {
  if (flick && event.isPrimary) {
    flick.up = flick.y - event.clientY;
    if (flick.up > 6) dragged = true;
    if (dragged) scene?.raise('hand-' + flick.id, flick.up);
    return;
  }
  if (!drag) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag = { x: event.clientX, y: event.clientY, moved: true };
  scene?.lookBy(-dx * .0015, dy * .0015);
});
/** A tile that is pushed up far enough is thrown, and otherwise goes back. */
function letGo(thrown: boolean) {
  const { id, up } = flick!;
  flick = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; });
  if (thrown && up > FLICK && practice.allows(id)) { practice.selected = id; void throwChosen(); } else render();
}
window.addEventListener('pointerup', event => {
  const before = pressed, moved = dragged || drag?.moved;
  pressed = null;
  if (before && !before.isConnected && !moved) {
    // The same button in the new page, if it still means the same.
    const button = buttonAt(document.elementFromPoint(event.clientX, event.clientY));
    flick = drag = null;
    answered = true;
    setTimeout(() => { answered = false; }, 400);
    if (button?.dataset.key === before.dataset.key && button?.ariaLabel === before.ariaLabel) act(button!);
    return;
  }
  if (flick) { letGo(true); return; }
  dragged = drag?.moved ?? false;
  drag = null;
  if (dragged) scene?.lookAhead();
  // The click of this press comes first; one that never comes must not eat the next.
  if (dragged) setTimeout(() => { dragged = false; });
});
window.addEventListener('pointercancel', () => { pressed = null; if (flick) letGo(false); drag = null; scene?.lookAhead(); });
document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'Escape') { score.close(); panel = null; practice.selected = null; practice.declaring = false; render(); return; }
  if (score.open || panel) return;
  const free = !(document.activeElement instanceof HTMLButtonElement);
  if (event.key === 'Enter' && free && !practice.chosen && (practice.canRon || practice.canTsumo)) { actions.win!(over); return; }
  if (!practice.canAct) return;
  const hand = displayHand(practice.game, 0).filter(t => practice.allows(t.id)), now = hand.findIndex(t => t.id === practice.selected);
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    const next = now < 0 ? hand.length - 1 : (now + (event.key === 'ArrowLeft' ? -1 : 1) + hand.length) % hand.length;
    practice.selected = hand[next]!.id;
    render();
    over.querySelector<HTMLElement>(`[data-id="${practice.selected}"]`)?.focus({ preventScroll: true });
  } else if (event.key === 'Enter' && free) void throwChosen();
});
// A hand that was not finished goes on where it was left.
if (!kept) start('riichi');
else if (practice.finished) start(null);
else { render(); void play(++run); }
