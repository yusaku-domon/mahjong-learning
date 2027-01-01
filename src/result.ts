import { doraIndicators, doraOf, SEAT_NAMES, uraIndicators, waitsOf, type Game, type Meld, type Seat } from './core/game';

const points = (n: number) => n.toLocaleString('ja-JP');
const change = (n: number) => n === 0 ? '±0' : (n > 0 ? '+' : '−') + points(Math.abs(n));
type Draw = (kind: number, last?: boolean) => string;
/** The called sets of a player, each with a little space before it. */
export const meldRow = (melds: readonly Meld[], tile: Draw) => melds.map(m => `<span class="set">${m.tiles.map(t => tile(t.kind)).join('')}</span>`).join('');

/** What ended the hand, in one line. */
export function ending({ result }: Game): string {
  if (!result) return '';
  if (result.kind === 'draw') return '流局です。山がなくなりました。';
  const { winner, from } = result;
  return from === null ? `${SEAT_NAMES[winner]}のツモ和了です。` : `${SEAT_NAMES[winner]}のロン和了です。${SEAT_NAMES[from]}が捨てた牌でした。`;
}
/** The hand, the yaku, and the points that were moved. */
export function resultPanel(game: Game, tile: Draw): string {
  const { result, players } = game;
  if (!result) return '';
  let title: string, sum = '', body: string;
  const row = (tiles: readonly { kind: number }[]) => tiles.map(t => tile(t.kind)).join('');
  if (result.kind === 'win') {
    const { winner, from, score } = result, player = players[winner]!, shown = (tiles: readonly { kind: number }[]) => tiles.map(t => tile(doraOf(t.kind))).join('');
    const gain = result.changes[winner]!, sticks = gain + result.changes.reduce((a, n, seat) => seat === winner ? a : a + n, 0);
    title = `${SEAT_NAMES[winner]}の${from === null ? 'ツモ' : 'ロン'}`;
    sum = `<p class="sum">${score.yakuman ? '' : `${score.han}翻${score.han < 5 ? `${score.fu}符` : ''}`}${score.limit ? ` <b>${score.yakuman > 1 ? `${score.yakuman}倍` : ''}${score.limit}</b>` : ''} <strong>${points(gain - sticks)}点</strong>${sticks ? ` <small class="sticks">＋ リーチ棒 ${points(sticks)}点</small>` : ''}</p>`;
    const hand = player.hand.filter(t => t.id !== result.tile.id).sort((a, b) => a.kind - b.kind);
    body = `<div class="won"><div class="row">${row(hand)}<span class="gap"></span>${tile(result.tile.kind, true)}${meldRow(player.melds, tile)}</div>
      <p class="signs">ドラ${shown(doraIndicators(game))}${player.riichi ? `裏ドラ${shown(uraIndicators(game))}` : ''}</p></div>
      <ul class="yaku">${score.yaku.map(y => `<li><span>${y.name}${y.reading ? ` <small>${y.reading}</small>` : ''}</span><b>${score.yakuman ? '役満' : `${y.han}翻`}</b></li>`).join('')}</ul>
      ${score.fuParts.length ? `<p class="fu">符　${score.fuParts.map(f => `${f.name} ${f.fu}`).join(' ＋ ')}${score.fuParts.reduce((a, f) => a + f.fu, 0) === score.fu ? '' : ` → 切り上げて ${score.fu}`}</p>` : ''}`;
  } else {
    title = '流局';
    sum = `<p class="sum">${result.changes.some(Boolean) ? '聴牌でない人が、聴牌の人に払います（合わせて3,000点）。' : '点数は動きません。'}</p>`;
    body = `<ul class="ready">${([0, 1, 2, 3] as const).map(seat => `<li><b>${SEAT_NAMES[seat]}</b>${result.ready.includes(seat)
      ? `<span>聴牌　待ち ${waitsOf(game, seat).map(k => tile(k)).join('')}</span><div class="row">${row(players[seat]!.hand)}${meldRow(players[seat]!.melds, tile)}</div>` : '<span class="no">ノーテン</span>'}</li>`).join('')}</ul>`;
  }
  const seats: readonly Seat[] = [0, 1, 2, 3];
  return `<section class="panel result-panel" aria-label="結果"><header><h2>${title}</h2>${sum}<button class="plain" data-action="result" data-key="close">卓を見る</button></header>
    ${body}
    <footer><ol class="totals">${seats.map(seat => { const n = result.changes[seat]!; return `<li><span>${SEAT_NAMES[seat]}</span><strong>${points(game.points[seat]!)}</strong><small class="${n > 0 ? 'score-gain' : n < 0 ? 'score-loss' : ''}">${change(n)}</small></li>`; }).join('')}</ol>
      <button class="plain" data-action="again" data-key="again">同じ配牌で</button><button class="plain strong" data-action="random" data-key="random">次の局へ</button></footer></section>`;
}
