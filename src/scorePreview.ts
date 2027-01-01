/** A separate teaching example. It never changes the practice game's state. */
type Method = 'ron' | 'tsumo';
type Position = 'child' | 'dealer';
type Example = 'mangan' | 'simple';
const names = ['あなた','下家','対面','上家'] as const;
const fmt = (n: number) => n.toLocaleString('ja-JP');

export function scoreExample(method: Method, position: Position, example: Example) {
  const dealer = position === 'dealer' ? 0 : 1;
  const mangan = example === 'mangan';
  const payments = [0,0,0,0];
  if (method === 'ron') payments[1] = mangan ? (dealer === 0 ? 12000 : 8000) : (dealer === 0 ? 5800 : 3900);
  else for (let i=1; i<4; i++) {
    payments[i] = mangan ? (dealer === 0 ? 4000 : i === dealer ? 4000 : 2000)
      : (dealer === 0 ? 2000 : i === dealer ? 2000 : 1000);
  }
  return { dealer, payments, total: payments.reduce((a,b)=>a+b,0) };
}

const gained = (result: ReturnType<typeof scoreExample>, seat: number) => seat === 0 ? result.total : -result.payments[seat]!;
const points = (delta: number) => (delta > 0 ? '+' : '−') + fmt(Math.abs(delta));

export const SCORE_PANEL = `
  <section class="panel score-panel" id="score-panel" aria-label="点数の動きを学ぶ" hidden>
    <h2 class="unseen">点数の動きを学ぶ</h2>
    <div class="score-controls">
      <label>和了り方<select id="score-method"><option value="ron">ロン</option><option value="tsumo">ツモ</option></select></label>
      <label>あなたの立場<select id="score-position"><option value="child">子</option><option value="dealer">親</option></select></label>
      <label>点数の例<select id="score-example"><option value="mangan">満貫（5翻）</option><option value="simple">3翻30符</option></select></label>
      <button id="score-close" class="plain">閉じる</button>
    </div>
    <div class="score-result">
      <div id="score-self" class="score-self"></div>
      <div class="score-details"><p><strong id="score-total"></strong> <span id="score-explain"></span></p><ul id="score-routes"></ul></div>
      <button id="score-apply" class="plain strong">点数を移動</button><button id="score-reset" class="plain">リセット</button>
    </div>
    <p id="score-state" class="score-state" aria-live="polite"></p>
  </section>`;

export type ScoreLesson = { readonly open: boolean; toggle(): void; close(): void; badge(seat: number): string };
/** Runs the panel. `changed` is called when the scores beside the players are to be drawn again. */
export function mountScorePreview(changed: () => void): ScoreLesson {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const panel = el('score-panel');
  const method = el<HTMLSelectElement>('score-method');
  const position = el<HTMLSelectElement>('score-position');
  const example = el<HTMLSelectElement>('score-example');
  let applied = false;
  const current = () => scoreExample(method.value as Method, position.value as Position, example.value as Example);
  function badge(seat: number): string {
    const result = current(), delta = gained(result, seat);
    const change = delta === 0 ? '移動なし' : (applied ? '' : '予定 ') + points(delta);
    return `<span>${names[seat]} · ${seat === result.dealer ? '親' : '子'}</span><strong>${fmt(25000 + (applied ? delta : 0))}</strong>`
      + `<small class="${delta > 0 ? 'score-gain' : delta < 0 ? 'score-loss' : ''}">${change}</small>`;
  }
  function render() {
    const result = current();
    el('score-self').innerHTML = badge(0);
    el('score-total').textContent = '+' + fmt(result.total) + ' 点';
    el('score-routes').innerHTML = result.payments.map((p, i) => p ? `<li>${names[i]} → あなた　${fmt(p)}点</li>` : '').join('');
    el('score-explain').textContent = method.value === 'ron' ? '下家が和了り牌を捨てた例です。下家が全額を支払います。' : 'ほかの3人がそれぞれ支払います。';
    el('score-state').textContent = (applied ? '持ち点に反映しました。' : '全員25,000点からの移動予定です。')
      + '学習用の例で、本場と供託は省略しています。対局の持ち点には反映されません。';
    el<HTMLButtonElement>('score-apply').disabled = applied;
    changed();
  }
  const set = (value: boolean) => { applied = value; render(); };
  const show = (open: boolean) => { panel.hidden = !open; set(false); };
  for (const control of [method, position, example]) control.addEventListener('change', () => set(false));
  el('score-apply').addEventListener('click', () => set(true));
  el('score-reset').addEventListener('click', () => set(false));
  el('score-close').addEventListener('click', () => show(false));
  return { get open() { return !panel.hidden; }, toggle: () => show(Boolean(panel.hidden)), close: () => { if (!panel.hidden) show(false); }, badge };
}
