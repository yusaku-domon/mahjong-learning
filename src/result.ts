import { doraIndicators, doraOf, SEAT_NAMES, uraIndicators, waitsOf, type Game, type Result, type Seat } from './core/game';
import { ranking, standings, type Match } from './core/match';
import { entryOf } from './records';
import { button, change, frame, LENGTHS, LEVELS, meldRow, points, REASONS, roundText, row, SEATS, tone, type Draw } from './words';

const WHY: Record<Exclude<Extract<Result, { kind: 'draw' }>['reason'], 'wall'>, string> = {
  nine: '最初の番で、1・9・字牌が9種類以上ありました。', winds: '最初の一巡で、4人が同じ風牌を捨てました。',
  riichi: '4人全員がリーチしました。', kans: '2人以上で、合わせて4回カンしました。',
};
/** One who won: the hand, the yaku, and the points. */
function winPage(game: Game, page: number, tile: Draw): { title: string; aside: string; body: string } {
  const result = game.result as Extract<Result, { kind: 'win' }>, { winner, score, changes, liable } = result.wins[page]!, { from } = result, player = game.players[winner]!;
  const shown = (tiles: readonly { kind: number }[]) => tiles.map(t => tile(doraOf(t.kind))).join('');
  const sticks = changes.reduce((a, b) => a + b, 0), extra = page === 0 ? game.round.honba * 300 : 0;
  const hand = player.hand.filter(t => t.id !== result.tile.id).sort((a, b) => a.kind - b.kind);
  return {
    title: `${SEAT_NAMES[winner]}の${from === null ? 'ツモ' : 'ロン'}`,
    aside: `<p class="sum">${score.yakuman ? '' : `${score.han}翻${score.han < 5 ? `${score.fu}符` : ''}`}${score.limit ? ` <b>${score.yakuman > 1 ? `${score.yakuman}倍` : ''}${score.limit}</b>` : ''} <strong>${points(changes[winner]! - sticks - extra)}点</strong>${extra ? ` <small>＋ ${game.round.honba}本場 ${points(extra)}点</small>` : ''}${sticks ? ` <small class="sticks">＋ リーチ棒 ${points(sticks)}点</small>` : ''}</p>`,
    body: `<div class="won"><div class="row">${row(hand, tile)}<span class="gap"></span>${tile(result.tile.red ? 34 + Math.floor(result.tile.kind / 9) : result.tile.kind, true)}${meldRow(player.melds, tile)}</div>
      <p class="signs">ドラ${shown(doraIndicators(game))}${player.riichi ? `裏ドラ${shown(uraIndicators(game))}` : ''}</p></div>
      <ul class="yaku">${score.yaku.map(y => `<li><span>${y.name}${y.reading ? ` <small>${y.reading}</small>` : ''}</span><b>${score.yakuman ? '役満' : `${y.han}翻`}</b></li>`).join('')}</ul>
      ${liable === null ? '' : `<p class="fu">${SEAT_NAMES[liable]}は、役満を確定させる牌を鳴かせたので、その分を支払います（責任払い）。</p>`}
      ${score.fuParts.length ? `<p class="fu">符　${score.fuParts.map(f => `${f.name} ${f.fu}`).join(' ＋ ')}${score.fuParts.reduce((a, f) => a + f.fu, 0) === score.fu ? '' : ` → 切り上げて ${score.fu}`}</p>` : ''}`,
  };
}
function drawPage(game: Game, tile: Draw): { title: string; aside: string; body: string } {
  const result = game.result as Extract<Result, { kind: 'draw' }>, { reason, ready, mangan, by, changes } = result;
  const hand = (seat: Seat) => `<div class="row">${row([...game.players[seat]!.hand].sort((a, b) => a.kind - b.kind), tile)}${meldRow(game.players[seat]!.melds, tile)}</div>`;
  const why = reason !== 'wall' ? `${WHY[reason]}点数は動かず、同じ親でもう一度です。`
    : mangan.length ? `${mangan.map(s => SEAT_NAMES[s]).join('と')}の捨て牌が1・9・字牌だけで、1枚も鳴かれませんでした。満貫の点数を受け取ります。`
    : changes.some(Boolean) ? '聴牌でない人が、聴牌の人に払います（合わせて3,000点）。' : '点数は動きません。';
  return {
    title: mangan.length ? '流し満貫' : REASONS[reason], aside: `<p class="sum">${why}</p>`,
    body: reason !== 'wall' && !ready.length && by === null ? '' : `<ul class="ready">${SEATS.filter(seat => reason === 'wall' || ready.includes(seat) || seat === by).map(seat => `<li><b>${SEAT_NAMES[seat]}</b>${ready.includes(seat)
      ? `<span>聴牌　待ち ${waitsOf(game, seat).map(k => tile(k)).join('')}</span>${hand(seat)}` : seat === by ? hand(seat) : '<span class="no">ノーテン</span>'}</li>`).join('')}</ul>`,
  };
}
/** How a hand ended, and the points that were moved. `after` is the match once it is over; `null` for a practice hand. */
export function resultPanel(game: Game, after: Match | null, page: number, tile: Draw): string {
  const { result } = game;
  if (!result) return '';
  const { title, aside, body } = result.kind === 'win' ? winPage(game, page, tile) : drawPage(game, tile), more = result.kind === 'win' && page < result.wins.length - 1;
  const places = after && ranking(after);
  const next = more ? button('page', '次の和了へ', { strong: true }) : !after ? button('home', 'ホームへ') + button('again', 'もう一度', { strong: true })
    : button('next', after.over ? '最終結果へ' : `次へ（${roundText(after.round)}）`, { strong: true });
  return frame('result', title, `${body}
    <footer><ol class="totals">${SEATS.map(seat => `<li class="${seat === 0 ? 'me' : ''}"><span>${places ? `${places.indexOf(seat) + 1}位 ` : ''}${SEAT_NAMES[seat]}${seat === game.round.dealer ? ' 親' : ''}</span><strong>${points(game.points[seat]!)}</strong><small class="${tone(result.changes[seat]!)}">${change(result.changes[seat]!)}</small></li>`).join('')}</ol>${next}</footer>`, { aside, close: '卓を見る' });
}
/** The places at the end of a match. */
export function finalPanel(match: Match): string {
  const all = standings(match), own = all.find(s => s.seat === 0)!, { hands, wins, dealt, riichi, open } = entryOf(match, 0);
  const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(1);
  return frame('final', `${own.place}位でした`, `
    <ol class="places">${all.map(({ seat, place, points: p, total }) => `<li class="${seat === 0 ? 'me' : ''}"><b>${place}位</b><span>${SEAT_NAMES[seat]}</span><strong>${points(p)}点</strong><span class="${tone(total)}">${signed(total)}</span></li>`).join('')}</ol>
    <p class="tally">全${hands}局　和了 ${wins}回　ロンされた ${dealt}回　リーチ ${riichi}回　鳴いた局 ${open}回</p>
    <footer><p class="note">右の数字は成績の点。25,000点との差（1,000点で1）に、順位の点（+15・+5・−5・−15）を足します。</p>${button('home', 'ホームへ')}${button('rematch', 'もう一度', { strong: true })}</footer>`,
    { aside: `<p class="sum">${LENGTHS[match.options.length]}・相手 ${LEVELS[match.options.level]}</p>`, close: null });
}
