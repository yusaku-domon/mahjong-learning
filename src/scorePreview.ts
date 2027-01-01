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

export function mountScorePreview() {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const details = el<HTMLDetailsElement>('score-preview');
  const labels = [...document.querySelectorAll<HTMLElement>('.seat-label')];
  const self = el<HTMLElement>('self-score');
  const method = el<HTMLSelectElement>('score-method');
  const position = el<HTMLSelectElement>('score-position');
  const example = el<HTMLSelectElement>('score-example');
  let applied = false;
  function render() {
    const result = scoreExample(method.value as Method, position.value as Position, example.value as Example);
    const badge = (i: number) => {
      const delta = i === 0 ? result.total : -result.payments[i]!;
      const score = 25000 + (applied ? delta : 0);
      const change = delta === 0 ? '移動なし' : (applied ? '' : '予定 ') + (delta > 0 ? '+' : '−') + fmt(Math.abs(delta));
      return '<span>' + names[i] + ' · ' + (i === result.dealer ? '親' : '子') + '</span><strong>' +
        fmt(score) + '</strong><small class="' + (delta > 0 ? 'score-gain' : delta < 0 ? 'score-loss' : '') + '">' + change + '</small>';
    };
    el('score-balances').innerHTML = names.map((name,i)=>{
      const delta = i === 0 ? result.total : -result.payments[i]!;
      return '<li>'+name+' '+fmt(25000 + (applied ? delta : 0))+'点</li>';
    }).join('');
    labels.forEach((label,i) => { label.innerHTML = details.open ? badge(i+1) : names[i+1]!; });
    self.hidden = !details.open;
    self.innerHTML = badge(0);
    el('score-total').textContent = '+' + fmt(result.total) + ' 点';
    el('score-routes').innerHTML = result.payments.map((p,i)=>p ? '<li>'+names[i]+' → あなた　'+fmt(p)+'点</li>' : '').join('');
    el('score-explain').textContent = method.value === 'ron'
      ? '下家が和了り牌を捨てた例です。下家が全額を支払います。'
      : 'ほかの3人がそれぞれ支払います。';
    el('score-state').textContent = applied ? '持ち点に反映しました。' : '全員25,000点からの移動予定です。';
    el<HTMLButtonElement>('score-apply').disabled = applied;
  }
  details.addEventListener('toggle',()=>{ applied=false;render(); });
  [method,position,example].forEach(control=>control.addEventListener('change',()=>{applied=false;render();}));
  el('score-apply').addEventListener('click',()=>{applied=true;render();});
  el('score-reset').addEventListener('click',()=>{applied=false;render();});
  render();
}
