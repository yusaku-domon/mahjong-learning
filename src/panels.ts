import { SEAT_NAMES, type Game } from './core/game';
import { ranking, type Match, type Options } from './core/match';
import type { Device } from './offline';
import { summaryOf, type Entry } from './records';
import { SPEED, SPEEDS, type Session, type Settings } from './store';
import { button, change, frame, LENGTHS, LEVELS, points, roundText, tone, windName, type Draw } from './words';
import { kindsOf, YAKU } from './yaku';

/** The pages around the table: what to play, how it is played, and what was played. */
type Choice<T> = readonly [value: T, label: string];
/** A row of buttons of which one is on. */
export const choose = <T extends string | boolean | number>(name: string, label: string, now: T, all: readonly Choice<T>[], note = '') =>
  `<div class="choice"><span id="of-${name}">${label}${note && `<small>${note}</small>`}</span><div class="options" role="group" aria-labelledby="of-${name}">${all.map(([value, text]) =>
    `<button data-action="set" data-key="${name}-${value}" data-name="${name}" data-value="${value}" aria-pressed="${value === now}">${text}</button>`).join('')}</div></div>`;
export const speedText = (speed: number): string => `${speed.toFixed(2).replace(/0$/, '')}倍`;
/** How far along the slider a speed is. */
export const speedPlace = (speed: number): string => `${(speed - SPEED.min) / (SPEED.max - SPEED.min) * 100}%`;
/** The settings that all games share. */
export const speedPanel = (speed: number): string => frame('settings', '設定', speedChoice(speed));
/** Any speed by the slider, or one of the usual ones by its button. */
export function speedChoice(speed: number): string {
  const step = (by: number, sign: string, name: string) => `<button class="step" data-action="faster" data-key="faster-${by}" data-by="${by}" aria-label="${name}" ${speed === (by < 0 ? SPEED.min : SPEED.max) ? 'disabled' : ''}>${sign}</button>`;
  return `<div class="choice speed" role="group" aria-labelledby="of-speed"><span><span id="of-speed">ロボットの速さ</span><b>${speedText(speed)}</b><small>3人の番の速さです。</small></span><div>
    <div class="slide">${step(-1, '−', '遅くする')}<input type="range" data-key="speed" min="${SPEED.min}" max="${SPEED.max}" step="${SPEED.step}" value="${speed}" style="--at: ${speedPlace(speed)}" aria-labelledby="of-speed" aria-valuetext="${speedText(speed)}">${step(1, '+', '速くする')}</div>
    <div class="speeds">${SPEEDS.map(s => `<button data-action="set" data-key="speed-${s}" data-name="speed" data-value="${s}" aria-label="${speedText(s)}${s === 1 ? '、標準' : ''}" aria-pressed="${s === speed}">${speedText(s).slice(0, -1)}${s === 1 ? '<small>標準</small>' : ''}</button>`).join('')}</div></div></div>`;
}
const entry = (panel: string, label: string, note: string) => `<button class="entry" data-action="open" data-key="open-${panel}" data-panel="${panel}"><b>${label}</b><small>${note}</small></button>`;

/** Where a hand that was left can be gone on with. */
export function whereLeft({ match, hand }: Session): string {
  if (!match) return hand.lesson === 'calls' ? '鳴きの練習' : 'リーチの練習';
  const { game } = hand;
  return `${LENGTHS[match.options.length]}　${roundText(game.round)}　${ranking({ points: game.points, first: match.first }).indexOf(0) + 1}位 ${points(game.points[0]!)}点`;
}
/** What the home page has to tell: a new version lies ready, or the app could be put on the home screen. */
export type Hint = 'fresh' | Device | null;
const WHERE: Record<Device, string> = { phone: 'ホーム画面に', safari: 'Dockに', other: 'アプリとして' };
/** One game on the page of all games: its name, what it is like, and some of its tiles. */
export type Offer = Readonly<{ name: string; label: string; note: string; left: string; faces: readonly number[] }>;
/** All games, and what there is to know before one is chosen. */
export function shelfPage(offers: readonly Offer[], hint: Hint, tile: Draw): string {
  return `<section class="home shelf" aria-label="ゲームを選ぶ"><div class="title"><h2>ゲームを選ぶ</h2>${hint === 'fresh' ? button('switch', '新しい版があります。押すと切り替わります') : hint ? button('open', `${WHERE[hint]}追加すると、電波がなくても遊べます`, { data: { panel: 'install' } }) : '<p>ロボット3人と、同じ卓で遊びます。</p>'}</div>
    <div class="games">${offers.map(({ name, label, note, left, faces }) => `<button class="entry game" data-action="game" data-key="game-${name}" data-name="${name}"><span class="row" aria-hidden="true">${faces.map(f => tile(f)).join('')}</span><b>${label}</b><small>${note}</small>${left ? `<em>${left}</em>` : ''}</button>`).join('')}</div>
    ${button('open', '設定', { data: { panel: 'settings' } })}</section>`;
}
export function homePage(left: Session | null, entries: readonly Entry[]): string {
  const sum = summaryOf(entries);
  return `<section class="home" aria-label="ホーム"><div class="title"><h2>麻雀</h2><p>ロボット3人と打つ、四人麻雀です。</p></div>
    <div class="main-entries">${left ? `<button class="entry strong" data-action="resume" data-key="resume"><b>続きから</b><small>${whereLeft(left)}</small></button>` : ''}
      <button class="entry${left ? '' : ' strong'}" data-action="open" data-key="open-setup" data-panel="setup"><b>対局する</b><small>東風戦・半荘戦</small></button></div>
    <div class="entries">${entry('practice', '練習', 'リーチ・鳴き')}${entry('help', '遊び方', '流れと操作')}${entry('yaku', '役の一覧', `${YAKU.length}の役と例`)}${entry('record', '戦績', sum ? `${sum.matches}戦　平均${sum.place.toFixed(2)}位` : 'まだありません')}${entry('settings', '設定', '速さ・表示')}</div>${button('shelf', 'ゲームを選ぶ')}</section>`;
}
export function setupPanel({ length, level, rules }: Options): string {
  return frame('setup', '対局する', `
    ${choose('length', '長さ', length, [['east', '東風戦'], ['south', '半荘戦']], length === 'east' ? '全員が1回ずつ親をします。' : '全員が2回ずつ親をします。')}
    ${choose('level', '相手の強さ', level, [['easy', 'やさしい'], ['normal', 'ふつう'], ['hard', 'つよい']], { easy: '自分の手だけを見て打ちます。', normal: '危ないときは降ります。', hard: '点数と危険を比べて打ちます。' }[level])}
    ${choose('red', '赤ドラ', rules.red, [[false, 'なし'], [true, 'あり']], '各種類の5のうち1枚がドラになります。')}
    ${choose('doubleRon', '同時のロン', rules.doubleRon, [[false, '1人だけ'], [true, '全員']], '同じ牌を2人以上が待っていたとき。')}
    <footer>${button('begin', '始める', { strong: true })}</footer>`, { close: '戻る' });
}
export const practicePanel = (): string => frame('practice', '練習', `<p>1局だけの練習です。最初の手牌と山は毎回同じで、点数は戦績に残りません。</p>
  <div class="row">${button('lesson', 'リーチの練習', { strong: true, data: { lesson: 'riichi' } })}${button('lesson', '鳴きの練習', { strong: true, data: { lesson: 'calls' } })}</div>`, { close: '戻る' });
/** Starting something new gives up what was left. */
export const replacePanel = (left: Session): string => frame('replace', '途中の対局があります', `<p>「${whereLeft(left)}」は消えて、続きから打てなくなります。</p>
  <div class="row">${button('close', 'やめておく')}${button('replace', '新しく始める', { strong: true })}</div>`, { close: null });
export function settingsPanel({ readings, tips, deal, speed }: Settings): string {
  return frame('settings', '設定', `
    ${speedChoice(speed)}
    ${choose('tips', 'おすすめ', tips, [[true, '出す'], [false, '出さない']], '次の一手の見本を、金色の印で示します。')}
    ${choose('readings', '牌の読み', readings, [[true, '出す'], [false, '出さない']], '手牌の下の読みがなです。')}
    ${choose('deal', '配牌', deal, [[true, '見せる'], [false, '省く']], 'サイコロから配り終わるまでの約8秒。')}`);
}
/** How the app is put where other apps are. */
export function installPanel(device: Device, matches: number): string {
  const steps = { phone: ['Safariの「共有」を押します。なければ「…」の中です。', '「ホーム画面に追加」を選び、「追加」を押します。', '次からは、ホーム画面のアイコンで開きます。'],
    safari: ['Safariのメニューの「ファイル」を開きます。', '「Dockに追加」を選び、「追加」を押します。'], other: ['アドレス欄の右端の、追加の印を押します。', '「インストール」を押します。'] }[device];
  return frame('install', WHERE[device] + '追加', `<ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    ${device === 'other' ? '' : `<p>戦績と途中の対局は、自動では引き継がれません。${matches ? '戦績は、先にここで書き出し、追加したほうで読み込むと移せます。' : ''}</p>`}
    ${matches && device !== 'other' ? `<div class="row">${button('records', '麻雀の戦績を開く')}</div>` : ''}`);
}
/** `said` is what came of writing or reading a file. */
export function recordPanel(entries: readonly Entry[], said = ''): string {
  const sum = summaryOf(entries), percent = (n: number) => (n * 100).toFixed(1) + '%', most = Math.max(1, ...sum?.places ?? []);
  const told = `<p class="told" role="status">${said}</p>`, read = button('read', '読み込む');
  if (!sum) return frame('record', '戦績', `<p>対局を最後まで打つと、ここに残ります。書き出したファイルがあれば、読み込めます。</p><footer>${told}${read}</footer>`);
  const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(1), day = (at: number) => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const facts: [string, string][] = [['対局', `${sum.matches}回`], ['平均順位', sum.place.toFixed(2)], ['成績の合計', signed(sum.total)], ['和了率', percent(sum.wins)], ['ロンされた率', percent(sum.dealt)], ['リーチ率', percent(sum.riichi)], ['鳴いた局', percent(sum.open)], ['平均の和了', sum.gained ? points(sum.gained) + '点' : '—']];
  return frame('record', '戦績', `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <div class="columns"><div><h3>順位の回数</h3><ol class="bars">${sum.places.map((n, i) => `<li><span>${i + 1}位</span><i style="width: calc((100% - 6.5em) * ${n / most})"></i><b>${n}回</b></li>`).join('')}</ol></div>
    <div><h3>最近の対局</h3><ol class="recent">${entries.slice(-10).reverse().map(e => `<li><span>${day(e.at)}</span><span>${LENGTHS[e.length]}・${LEVELS[e.level]}</span><b>${e.place}位</b><span>${points(e.points)}</span><span class="${tone(e.total)}">${signed(e.total)}</span></li>`).join('')}</ol></div></div>
    <footer>${told}${button('write', '書き出す')}${read}${button('open', '消す', { data: { panel: 'forget' } })}</footer>`);
}
export const forgetPanel = (count: number): string => frame('forget', '戦績を消しますか', `<p>${count}回分の戦績が消えます。元に戻せません。</p>
  <div class="row">${button('close', 'やめておく')}${button('forget', '消す', { strong: true })}</div>`, { close: null });

const GROUPS = [1, 2, 3, 6, 13] as const;
const hanName = (han: number) => han === 13 ? '役満' : `${han}翻`;
export function yakuPanel(group: number, tile: Draw): string {
  const show = (hand: string) => kindsOf(hand);
  return frame('yaku', '役の一覧', `<p class="note">役が1つもないと和了できません。ドラ・赤ドラ・裏ドラは点数を増やしますが、役ではありません。</p>
    <ul class="list">${YAKU.filter(y => y.han === group).map(y => { const kinds = show(y.hand), hand = kinds.slice(0, -1);
      return `<li><div><b>${y.name}</b> <small>${y.reading}</small><em class="${y.open ? '' : 'closed'}">${!y.open ? '鳴くと付きません' : y.open < y.han ? `鳴くと${hanName(y.open)}` : '鳴いても同じ'}</em></div><p>${y.text}</p>
      <div class="row">${hand.map(k => tile(k)).join('')}<span class="gap"></span>${tile(kinds.at(-1)!, true)}${(y.called ?? []).map(c => `<span class="set">${Array.from({ length: c.type.endsWith('kan') ? 4 : 3 }, (_, i) => tile(c.type === 'chi' ? c.kind + i : c.kind)).join('')}</span>`).join('')}</div></li>`; }).join('')}</ul>`,
    { aside: `<div class="options" role="group" aria-label="翻数">${GROUPS.map(g => `<button data-action="group" data-key="group-${g}" data-han="${g}" aria-pressed="${g === group}">${hanName(g)}</button>`).join('')}</div>` });
}
export const helpPanel = (): string => frame('help', '遊び方', `<div class="help">
  <h3>目的</h3><p>14枚で「3枚の組4つと、同じ牌2枚」を作ると和了です。3枚の組は、同じ種類で続いた数（順子）か、同じ牌（刻子）です。役が1つ以上要ります。</p>
  <h3>流れ</h3><p>自分の番に1枚引き、1枚捨てます。あと1枚で和了の形を聴牌といいます。自分で引いて和了するのがツモ、ほかの人の捨て牌で和了するのがロンです。</p>
  <h3>操作</h3><p>手牌を押すと選び、もう一度押すと捨てます。上へはじいても捨てられます。卓を押すと、自分の番なら全員の捨て牌が大きく出て、ほかの人の番なら自分の番まで進みます。</p>
  <h3>リーチ</h3><p>鳴かずに聴牌したら、1,000点を出して宣言できます。それだけで役になりますが、その後は手を変えられません。</p>
  <h3>鳴き</h3><p>ほかの人の捨て牌をもらって組を作ります。チーは左の人から順子を、ポンはだれからでも刻子を作れます。同じ牌4枚はカンです。鳴くと、リーチなど使えない役があります。</p>
  <h3>フリテン</h3><p>待っている牌を自分で捨てていると、ロンできません。ツモなら和了できます。</p>
  <h3>点数と順位</h3><p>25,000点から始め、役の翻数と符で決まる点をやり取りします。親の和了は1.5倍です。親が和了か聴牌で流局すると、同じ親がもう一度します。だれかが0点を下回るか、最後の局で30,000点以上の人がいれば終わりです。</p></div>`);
/** What goes by itself. */
export function autoPanel(autoWin: boolean, quiet: boolean, autoThrow: boolean): string {
  const turn = (name: string, label: string, note: string, on: boolean) => `<button class="switch" data-action="auto" data-key="auto-${name}" data-name="${name}" role="switch" aria-checked="${on}"><span><b>${label}</b><small>${note}</small></span><i></i></button>`;
  return frame('auto', '自動', turn('win', '自動で和了る', 'ツモもロンも、できるときに必ず和了します。', autoWin) + turn('quiet', '鳴かない', 'チー・ポン・カンを聞かれなくなります。', quiet) + turn('throw', 'ツモ切り', '引いた牌をそのまま捨て続けます。この局の間だけです。', autoThrow));
}
export function menuPanel(game: Game, match: Match | null): string {
  const order = match ? ranking({ points: game.points, first: match.first }) : [];
  return frame('menu', match ? `${LENGTHS[match.options.length]}　${roundText(game.round)}` : '練習', `
    ${match ? `<ol class="places">${order.map((seat, i) => `<li class="${seat === 0 ? 'me' : ''}"><b>${i + 1}位</b><span>${SEAT_NAMES[seat]}（${windName(game.round, seat)}）</span><strong>${points(game.points[seat]!)}点</strong><span>${seat === 0 ? '' : `差 ${change(game.points[seat]! - game.points[0]!)}`}</span></li>`).join('')}</ol>` : ''}
    <div class="row">${button('open', '遊び方', { data: { panel: 'help' } })}${button('score', '点数の見方')}${button('open', '設定', { data: { panel: 'settings' } })}${button('home', 'ホームへ戻る')}</div>
    <p class="note">ホームへ戻っても、続きから打てます。</p>`);
}
