import './style.css';
import { newGame, draw, discard, botDiscard, displayHand, tileName, tileReading, SEAT_NAMES, type Game } from './core/game';
import { TableScene } from './scene/table';
import { loadTileFont } from './scene/tileFont';
import { mountScorePreview } from './scorePreview';

async function start() {
await loadTileFont();
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar"><div class="brand"><span class="mark" aria-hidden="true">🀄</span><div><strong>麻雀の学び場</strong><small>MAHJONG LEARNING</small></div></div><span class="badge">着席対局 · 3D プレビュー</span></header>
  <main>
    <section class="intro"><div><p class="eyebrow">TABLE PRACTICE</p><h1>卓に座って練習</h1><p>牌を選んで捨てる流れを、一人称の卓で体験します。</p></div><button id="reset-view" class="secondary">視点を戻す</button></section>
    <section class="stage" aria-label="一人称の麻雀卓">
      <canvas id="table" aria-label="3D麻雀卓。ドラッグで視点を動かせます。牌は下の一覧からも選べます。"></canvas>
      <span class="seat-label" aria-hidden="true">下家</span><span class="seat-label" aria-hidden="true">対面</span><span class="seat-label" aria-hidden="true">上家</span>
      <div id="self-score" class="self-score" hidden></div>
      <div class="stage-tip">ドラッグで視点移動 · 牌をクリックして選択</div>
      <div id="webgl-error" hidden>3D表示を利用できません。下の牌一覧から練習できます。</div>
    </section>
    <section class="control-panel">
      <div class="status-row"><div><p class="eyebrow">現在の手番</p><h2 id="status" aria-live="polite"></h2></div><div class="remaining">山の残り <strong id="remaining"></strong> 枚</div></div>
      <div id="hand" class="hand" aria-label="手牌を選択"></div>
      <div class="action-row"><p id="selection" aria-live="polite"></p><button id="discard" class="primary">選んだ牌を捨てる</button></div>
    </section>
    <details class="score-preview" id="score-preview">
      <summary>点数の動きを学ぶ</summary>
      <p>ロン・ツモと親・子を切り替え、卓の持ち点と支払いを確認できます。</p>
      <div class="score-controls">
        <label>和了り方<select id="score-method"><option value="ron">ロン</option><option value="tsumo">ツモ</option></select></label>
        <label>あなたの立場<select id="score-position"><option value="child">子</option><option value="dealer">親</option></select></label>
        <label>点数の例<select id="score-example"><option value="mangan">満貫（5翻）</option><option value="simple">3翻30符</option></select></label>
      </div>
      <div class="score-details">
        <div><p id="score-state" aria-live="polite"></p><strong id="score-total"></strong><ul id="score-routes"></ul><p id="score-explain"></p><ul id="score-balances" aria-label="4人の持ち点"></ul></div>
        <div class="buttons"><button id="score-apply" class="primary">点数を移動</button><button id="score-reset" class="secondary">リセット</button></div>
      </div>
      <p class="notice">学習用の例です。本場と供託は省略しています。対局の持ち点には反映されません。</p>
    </details>
    <section class="bottom-grid"><div class="panel"><h2>練習を始め直す</h2><div class="buttons"><button id="lesson" class="secondary">練習用の配牌</button><button id="random" class="secondary">ランダムな配牌</button></div><p>練習用の配牌では最初の手牌が毎回同じです。</p></div>
    <div class="panel"><h2>対局の記録</h2><ol id="log"></ol></div></section>
    <p class="notice">操作確認用の試作です。鳴き・和了判定・役・実対局の点数計算はまだ実装していません。</p>
  </main>`;
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
mountScorePreview();
const canvas = el<HTMLCanvasElement>('table');
let scene: TableScene | null = null;
try { scene = new TableScene(canvas, [...document.querySelectorAll<HTMLElement>('.seat-label')]); }
catch { el('webgl-error').hidden = false; }

let game: Game = newGame(2027, true);
let selected: number | null = null;
let busy = true;
let generation = 0;
let lookX = 0, lookY = 0;
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const canAct = () => !busy && game.turn === 0 && game.phase === 'discard';
function render() {
  el('status').textContent = game.phase === 'finished' ? '練習終了' : game.turn === 0 ? 'あなたの打牌' : SEAT_NAMES[game.turn] + 'の手番';
  el('remaining').textContent = String(game.live.length);
  const hand = displayHand(game, 0);
  el('hand').innerHTML = hand.map(t => `<button class="tile ${selected === t.id ? 'selected' : ''} ${game.drawnId === t.id && game.turn === 0 ? 'drawn' : ''}" data-id="${t.id}" aria-pressed="${selected === t.id}" aria-label="${tileName(t.kind)}、${tileReading(t.kind)}" ${canAct() ? '' : 'disabled'}><strong>${tileName(t.kind)}</strong><small>${tileReading(t.kind)}</small></button>`).join('');
  const tile = hand.find(t => t.id === selected);
  el('selection').textContent = tile ? '選択中：' + tileName(tile.kind) + '（' + tileReading(tile.kind) + '）' : '牌を選んでください。';
  el<HTMLButtonElement>('discard').disabled = !canAct() || !tile;
  el('log').innerHTML = game.events.slice(0, 5).map(s => '<li>' + s + '</li>').join('');
}
function select(id: number) {
  if (!canAct() || !game.players[0]!.hand.some(t => t.id === id)) return;
  selected = id; scene?.sync(game, selected); render();
}
async function advance(token: number) {
  if (token !== generation) return;
  busy = true;
  if (game.phase === 'draw') {
    if (game.turn !== 0) scene?.playAvatar(game.turn);
    const source = scene?.snapshot('wall-' + game.wallOffset);
    game = draw(game);
    if (game.phase === 'finished') { selected = null; busy = false; scene?.sync(game, null); render(); return; }
    selected = game.turn === 0 ? game.drawnId : null;
    scene?.sync(game, selected); render();
    await scene?.animate(source, 'hand-' + game.drawnId, true);
    if (token !== generation) return;
  }
  if (game.turn !== 0) {
    render(); await delay(450);
    if (token !== generation) return;
    await playDiscard(botDiscard(game), token);
  } else { busy = false; render(); }
}
async function playDiscard(id: number, token: number) {
  if (token !== generation || game.phase !== 'discard') return;
  busy = true;
  const seat = game.turn, index = game.players[seat]!.river.length;
  const source = scene?.snapshot('hand-' + id);
  game = discard(game, id); selected = null;
  scene?.sync(game, null); render();
  await scene?.animate(source, 'river-' + seat + '-' + index);
  if (token !== generation) return;
  await delay(150);
  if (token === generation) await advance(token);
}
function restart(lesson: boolean) {
  generation++; scene?.cancelAnimation();
  game = newGame(lesson ? 2027 : crypto.getRandomValues(new Uint32Array(1))[0]!, lesson);
  selected = null; busy = true; scene?.sync(game, null); render();
  void advance(generation);
}
el('hand').addEventListener('click', e => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-id]');
  if (button) select(Number(button.dataset.id));
});
el('discard').addEventListener('click', () => { if (canAct() && selected !== null) void playDiscard(selected, generation); });
el('lesson').addEventListener('click', () => restart(true));
el('random').addEventListener('click', () => restart(false));
el('reset-view').addEventListener('click', () => { lookX = lookY = 0; scene?.setView(0, 0); });
let drag: { x: number; y: number; startX: number; startY: number; moved: boolean } | null = null;
canvas.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5) drag.moved = true;
  if (drag.moved) {
    lookX = Math.max(-.25, Math.min(.25, lookX - (e.clientX - drag.x) * .0015));
    lookY = Math.max(-.2, Math.min(.2, lookY + (e.clientY - drag.y) * .0015));
    scene?.setView(lookX, lookY);
  }
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener('pointerup', e => {
  if (drag && !drag.moved) { const id = scene?.pick(e.clientX, e.clientY); if (id != null) select(id); }
  drag = null;
});
canvas.addEventListener('pointercancel', () => { drag = null; });
restart(true);

}
void start();
