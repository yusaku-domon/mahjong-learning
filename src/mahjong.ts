import { CALL_NAMES, displayHand, doraIndicators, doraOf, faceName, faceOf, isFuriten, newGame, nextSlot, offered, payers, waitsOf, wallOwner, withoutYaku, SEAT_NAMES, tileName, tileReading, type Call, type Game, type Lesson, type Seat } from './core/game';
import type { Level } from './core/bot';
import { handSeed, newMatch, settingOf, settle, type Match, type Options } from './core/match';
import { Practice, type Advice, type Wait } from './core/practice';
import { autoPanel, forgetPanel, helpPanel, homePage, menuPanel, practicePanel, recordPanel, replacePanel, settingsPanel, setupPanel, yakuPanel } from './panels';
import { entryOf } from './records';
import { backupName, handOver, merge, MOST_BYTES, readBackup, writeBackup } from './backup';
import { finalPanel, resultPanel } from './result';
import { addRecord, clearRecords, loadRecords, loadSession, saveRecords, saveSession, SPEED, speedOf, type Session } from './store';
import { mountScorePreview, SCORE_PANEL } from './scorePreview';
import { NEXT, PAUSE } from './scene/flight';
import { MahjongScene } from './scene/mahjong';
import { action, beat, change, find, glimpse, landscape, news, over, pace, pause, scene, settings, show, stage, tile, title, write, type Screen } from './stage';
import { ending, LENGTHS, meldRow, points, REASONS, roundText, row, windName } from './words';

const LESSON_SEEDS = { riichi: 2027, calls: 170 } as const;
/** Mahjong: its own pages, and a match on the table. */
over.insertAdjacentHTML('afterend', SCORE_PANEL + '<input id="file" type="file" accept=".json,application/json" hidden>');
const tiles = scene && new MahjongScene(scene);

type Panel = 'rivers' | 'auto' | 'menu' | 'result' | 'final' | 'yaku' | 'help' | 'record' | 'settings' | 'setup' | 'practice' | 'replace' | 'forget';
let practice = new Practice(1, null);
/** The match that the hand belongs to, as it was before the hand. A practice hand has none. */
let match: Match | null = null;
let view: 'home' | 'table' = 'home';
/** The panels that are open, each over the one it was opened from. */
let panels: Panel[] = [];
/** Which of several winners is shown, and which part of the list of yaku. */
let page = 0, group = 1;
/** What is started once the learner gives up what was left. */
let pending: (() => void) | null = null;
/** What is said in the middle of the table. */
let banner: { title: string; text: string } | null = null;
/** Several runs can be made, and one is to be chosen. */
let choosing = false;
/** What a player calls out. */
let shout: { seat: Seat; text: string } | null = null;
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
/** What came of writing or reading the record. */
let said = '';

const score = mountScorePreview(() => render());
/** The match after this hand. */
const after = (): Match | null => match && practice.finished ? settle(match, practice.game) : null;
/** Keeps what is being played. */
const keep = () => saveSession({ match, hand: practice.saved, autoWin: practice.autoWin, quiet: practice.quiet });
const waitList = (waits: readonly Wait[]) => waits.length < 4 ? waits.map(({ kind, left }) => `${tile(kind)}残り${left}枚`).join(' ')
  : `<span class="many">${waits.map(({ kind }) => tile(kind)).join('')}</span>合わせて残り${waits.reduce((sum, { left }) => sum + left, 0)}枚`;
/** What a strong player would do, once the tiles lie still. */
const advice = (): Advice | null => settings.tips && dealing === null && !shout && moving !== run ? practice.advice : null;
function tip(): string {
  const best = advice();
  if (!best || best.do === 'win') return '';
  if (best.do === 'end') return 'おすすめは、流局です。';
  if (best.do === 'kan') return 'おすすめは、カンです。';
  if (best.do !== 'throw') return '';
  const t = practice.game.players[0]!.hand.find(t => t.id === best.id)!, { away } = practice.outlook(t.id);
  const why = practice.safe(t.kind) ? 'リーチの人に当たらない牌です。' : best.riichi ? '' : away < 1 ? '切ると聴牌です。' : `聴牌まであと${away}枚になります。`;
  return `<span class="part">おすすめは <b>${faceName(faceOf(t))}</b>${best.riichi ? ' でリーチ' : ''}。</span><span class="part">${why}</span>`;
}
function message(): string {
  const { game, chosen } = practice;
  if (dealing !== null) return dealing;
  if (practice.finished) return `${ending(game)}卓を押すと結果が出ます。`;
  const offer = practice.claim && offered(game);
  if (offer) {
    const from = `${SEAT_NAMES[offer.seat]}の${title(offer.tile)}`;
    if (choosing) return `${from}でチーします。組み合わせを選んでください。`;
    if (practice.canRon) return `${from}でロンできます。${game.robbing ? '（槍槓）' : ''}`;
    return `${from}を鳴けます。<br>${callHint()}`;
  }
  if (!practice.canAct) return game.turn !== 0 ? `${SEAT_NAMES[game.turn]}の番です。` : practice.inRiichi ? 'リーチ中は、引いた牌をそのまま捨てます。' : practice.autoThrow ? 'ツモ切り中です。「自動」で止められます。' : 'あなたの番です。';
  const drawn = game.players[0]!.hand.find(t => t.id === game.drawnId);
  if (chosen) {
    const { away, waits, furiten, yaku, bare } = practice.outlook(chosen.id), safe = practice.safe(chosen.kind);
    return `<b>${title(chosen)}</b> もう一度押すと${practice.declaring ? 'リーチします' : '捨てます'}。${safe === null ? '' : safe ? '<span class="safe">リーチに安全</span>' : '<em>リーチに当たるかも</em>'}<br>${away > 0 ? `切ると、聴牌まであと${away}枚。進む牌は残り${practice.useful(chosen.id)}枚です。${yaku ? aims(yaku) : ''}`
      : `切ると聴牌。待ちは ${waits.length < 4 ? waitList(waits) : `${waits.length}種、合わせて残り${waits.reduce((sum, { left }) => sum + left, 0)}枚`}${furiten ? ' <em>フリテン</em>' : ''}${practice.declaring ? '' : lacking(waits.length, bare.length)}`}`;
  }
  const hint = tip(), line = hint && `<br>${hint}`;
  if (!drawn) return `捨てる牌を選んでください。${game.barred.length ? '暗い牌は、鳴いた直後には捨てられません。' : ''}${line}`;
  if (practice.canTsumo) return `${title(drawn)}で和了できます。`;
  if (practice.inRiichi) return `${title(drawn)}でカンできます。しないときは、引いた牌を捨ててください。`;
  if (practice.declaring) return 'リーチです。明るい牌から、捨てる牌を選んでください。';
  return `${title(drawn)}を${game.afterKan ? '嶺上牌から' : ''}引きました。${practice.canEnd ? '流局にもできます。' : hint ? '' : '捨てる牌を選んでください。'}${line}`;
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
  const { players, last, round, points: held } = practice.game;
  return `<section class="panel rivers-panel" data-panel="rivers" aria-label="捨て牌"><header><h2>捨て牌</h2><button class="plain" data-action="close" data-key="close">閉じる</button></header>
    <div class="four">${([3, 2, 1, 0] as const).map(seat => { const { river, riichi, melds } = players[seat]!;
      return `<div><h3>${SEAT_NAMES[seat]}（${windName(round, seat)}）　${points(held[seat]!)}点${riichi ? `　リーチ（${riichi.at + 1}枚目）` : ''}</h3><div class="row">${river.map((t, i) => tile(faceOf(t), seat === last?.seat && i === last.index)).join('') || 'まだありません。'}</div>${melds.length ? `<div class="row sets">${meldRow(melds, tile)}</div>` : ''}</div>`; }).join('')}</div></section>`;
}
function panelPage(name: Panel): string {
  const { game } = practice, left = loadSession();
  switch (name) {
    case 'rivers': return riversPanel();
    case 'auto': return autoPanel(practice.autoWin, practice.quiet, practice.autoThrow);
    case 'menu': return menuPanel(game, match);
    case 'result': return resultPanel(game, after(), page, tile);
    case 'final': return finalPanel(after()!);
    case 'yaku': return yakuPanel(group, tile);
    case 'help': return helpPanel();
    case 'record': return recordPanel(loadRecords(), said);
    case 'settings': return settingsPanel(settings);
    case 'setup': return setupPanel(settings.options);
    case 'practice': return practicePanel();
    case 'replace': return left ? replacePanel(left) : '';
    case 'forget': return forgetPanel(loadRecords().length);
  }
}
/** What can be called now, over the right thumb. */
function calls(): string {
  const call = (name: string, label: string, state = '', key = name, good = false) => `<button class="call ${name}${good ? ' tip' : ''}" data-action="${name}" data-key="${key}" ${state}>${label}</button>`;
  const set = (tiles: readonly { kind: number }[]) => `<span class="with">${tiles.map(t => tile(t.kind)).join('')}</span>`, offer = offered(practice.game), best = advice();
  /** The set as it would lie there, with the taken tile marked. */
  const whole = ({ use }: Call) => `<span class="with">${[...use, offer!.tile].sort((a, b) => a.kind - b.kind).map(t => tile(faceOf(t), t === offer!.tile)).join('')}</span>`;
  const own = practice.kans.map(k => call('kan', `カン${set([k, k, k, k])}`, `data-kind="${k.kind}"`, 'kan-' + k.kind, best?.do === 'kan' && best.option.kind === k.kind)).join('');
  if (dealing !== null || panels.length || score.open || shout || banner || moving === run) return '';
  if (practice.claim) {
    const all = practice.calls.map((option, i) => ({ option, i })), runs = all.filter(({ option }) => option.type === 'chi');
    const button = ({ option, i }: typeof all[number]) => call('call-it', CALL_NAMES[option.type] + whole(option), `data-option="${i}"`, 'call-' + i, best?.do === 'call' && best.option === option);
    if (choosing && runs.length > 1) return call('back', '戻る') + runs.map(button).join('');
    return call('pass', '見送る', '', 'pass', best?.do === 'pass') + (runs.length > 1 ? call('choose', `チー<small>${runs.length}通り</small>`, '', 'choose', best?.do === 'call' && best.option.type === 'chi') : runs.map(button).join(''))
      + all.filter(({ option }) => option.type !== 'chi').map(button).join('') + (practice.canRon ? call('win', 'ロン') : '');
  }
  if (practice.canTsumo) return own + call('win', 'ツモ');
  return (practice.canEnd ? call('end', '流局<small>九種九牌</small>', '', 'end', best?.do === 'end') : '') + own
    + (practice.riichiChoices.length ? call('riichi', practice.declaring ? 'やめる' : 'リーチ', `aria-pressed="${practice.declaring}"`, 'riichi', best?.do === 'throw' && best.riichi && !practice.declaring) : '');
}
function waiting(): string {
  const waits = dealing === null && !practice.finished ? waitsOf(practice.game, 0) : [];
  if (!waits.length || banner) return '';
  const { hand } = practice.game.players[0]!, bare = practice.inRiichi ? 0 : withoutYaku(practice.game, 0, hand.filter(t => t.id !== practice.game.drawnId)).length;
  return `<p class="waiting">待ち ${waitList(practice.count(waits))}${isFuriten(practice.game, 0) ? ' <em>フリテン</em>' : ''}${lacking(waits.length, bare)}</p>`;
}
function render() {
  const { game, canAct, selected } = practice, panel = panels.at(-1);
  stage.classList.toggle('at-home', view === 'home');
  // The deal has its own time.
  if (scene) scene.pace = dealing === null ? pace() : 1;
  if (tiles) tiles.playing = view === 'table';
  scene?.wait(view === 'table' && dealing === null && !panel && !score.open && !shout && (canAct || !!practice.claim));
  if (view === 'home') { write(panel ? `<div class="veil"></div>${panelPage(panel)}` : `<div class="veil"></div>${homePage(loadSession(), loadRecords())}`); return; }
  const indicators = doraIndicators(game).map(t => t.kind), best = advice(), auto = practice.autoWin || practice.quiet || practice.autoThrow;
  if (!practice.claim) choosing = false;
  // The console on the table shows these, but only as a picture.
  const inConsole = scene ? ' class="unseen"' : '', ready = (seat: Seat) => game.players[seat]!.riichi ? '<i>リーチ</i>' : '';
  write(`
    <button class="felt" data-action="felt" data-key="felt" aria-label="${practice.finished ? '結果を見る' : canAct || practice.claim ? '捨て牌を大きく見る' : dealing === null ? '自分の番まで早送り' : '配り終わるまで早送り'}"></button>
    <p class="message" ${panel || score.open || banner || dealing === '' ? 'hidden' : ''}><span>${message()}</span></p>
    ${scene ? ([1, 2, 3] as const).map(seat => `<span class="name${score.open ? ' scored' : game.turn === seat && !practice.finished ? ' on' : ''}" data-seat="${seat}">${score.open ? score.badge(seat) : SEAT_NAMES[seat] + ready(seat)}</span>`).join('') : `<div class="no-scene"><p>3Dを表示できません。下の手牌で操作できます。</p><p>${([0, 1, 2, 3] as const).map(seat => `${SEAT_NAMES[seat]}（${windName(game.round, seat)}）${points(game.points[seat]!)}${ready(seat)}`).join('　')}</p><div class="row sets">${meldRow(game.players[0]!.melds, tile)}</div></div>`}
    <div class="hand${scene ? '' : ' flat'}" ${dealing === null ? '' : 'hidden'} role="group" aria-label="手牌">${displayHand(game, 0).map(t => {
      const reading = tileReading(t.kind), drawn = t.id === game.drawnId, good = best?.do === 'throw' && best.id === t.id;
      return `<button class="held${drawn ? ' drawn' : ''}${good ? ' tip' : ''}${canAct && !practice.inRiichi && !practice.allows(t.id) ? ' off' : ''}" data-action="tile" data-id="${t.id}" data-key="tile-${t.id}" aria-pressed="${t.id === selected}" aria-label="${faceName(faceOf(t))}、${reading}${drawn ? '、引いた牌' : ''}${good ? '、おすすめ' : ''}" ${practice.allows(t.id) ? '' : 'disabled'}>${scene ? '' : tile(faceOf(t))}<small${reading.length > 4 ? ' class="long"' : ''}>${reading}</small></button>`;
    }).join('')}</div>
    ${panel || score.open ? '' : waiting()}<div class="calls">${calls()}</div>${shout ? `<p class="shout" data-seat="${shout.seat}">${shout.text}</p>` : ''}${banner && !panel ? `<p class="banner"><b>${banner.title}</b><span>${banner.text}</span></p>` : ''}
    <div class="rail left"><div class="info${doraHidden ? ' secret' : ''}"><span${inConsole}>${roundText(game.round)}</span><span${inConsole}>残り${game.live.length}枚</span>${indicators.length > 1 ? `<span>ドラ</span><span class="doras">${indicators.map(k => tile(doraOf(k))).join('')}</span>` : `<span>ドラ表示牌</span><span class="doras">${tile(faceOf(doraIndicators(game)[0]!))}</span><span>ドラは${tileName(doraOf(indicators[0]!))}</span>`}</div>${action('auto', auto ? '自動中' : '自動', `aria-expanded="${panel === 'auto'}" aria-pressed="${auto}"`)}${action('book', '役', `aria-expanded="${panel === 'yaku'}"`)}${action('menu', 'メニュー', `aria-expanded="${panel === 'menu'}"`)}</div>
    <div class="rail right">${action('throw', '捨てる', canAct && selected !== null ? '' : 'disabled')}${action('rivers', '捨て牌', `aria-expanded="${panel === 'rivers'}"`)}${action('undo', '戻す', practice.canUndo && dealing === null ? '' : 'disabled')}${action('tips', 'おすすめ', `aria-pressed="${settings.tips}"`)}</div>
    ${panel ? panelPage(panel) : ''}`);
  const now = [...over.querySelectorAll<HTMLElement>('.call')].map(call => call.dataset.action).join();
  if (now !== up.calls) up = { calls: now, since: performance.now() };
  // While the tiles are dealt, the table runs by itself.
  if (dealing !== null) { place(); return; }
  if (tiles) tiles.sync(game, selected); else place();
}
/** Lays the buttons of the hand and the names over their places in the picture. */
function place() {
  const hand = over.querySelector<HTMLElement>('.hand');
  if (!hand) return;
  hand.classList.toggle('no-readings', !settings.readings);
  if (!scene) return;
  // The readings are as wide as the tiles. Where that is too small to read, only the chosen tile has one.
  const own = displayHand(practice.game, 0), width = scene.boxOf('hand-' + own[own.length >> 1]!.id)?.width ?? 0;
  hand.style.setProperty('--reading', Math.min(15, width * .212) + 'px');
  hand.classList.toggle('no-readings', !settings.readings || width < 36);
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
    label.style.top = (seat === 2 ? Math.min(y, free - label.offsetHeight / 2) : y) + 'px';
  });
}
/** How a discard is put down. */
const PUT_DOWN = { duration: 260, arc: .26 };
/** Until the robot has put down the tiles that it called. */
const settled = (ms: number) => pause(Math.max(ms * Math.min(1, pace()), 650 * pace()));
/** Shows what a player calls out for a moment. */
async function callOut(seat: Seat, text: string, ms: number, wait = glimpse) {
  const said = shout = { seat, text };
  render();
  news(`${SEAT_NAMES[seat]}、${text}`);
  await wait(ms);
  if (shout === said) shout = null;
}
/** Lets the last move be seen, and then shows the result, unless something else is being read. */
async function end(token: number) {
  const { result } = practice.game, done = after();
  if (done?.over) addRecord(entryOf(done, Date.now()));
  page = 0;
  if (result?.kind === 'win') {
    const sad = payers(result);
    for (const seat of sad) scene?.lost(seat);
    // The result hides the player across, so it comes later when a robot is glad or hangs its head. Two wins take long enough.
    for (const { winner } of result.wins) {
      if (winner === 0) scene?.cheer(); else scene?.glad(winner);
      await callOut(winner, result.from === null ? 'ツモ' : 'ロン', winner === 0 ? 2600 : result.wins.length === 1 ? 2000 : 1300);
      if (token !== run) return;
    }
  } else if (result) {
    banner = { title: result.mangan.length ? '流し満貫' : REASONS[result.reason], text: result.reason === 'wall' && !result.mangan.length ? '山がなくなりました' : '' };
    render();
    news(ending(practice.game));
    await glimpse(1300);
    if (token !== run) return;
    banner = null;
  }
  if (!panels.length && !score.open) panels = ['result'];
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
  await callOut(seat, text, 1000, seat === 0 ? glimpse : settled);
  if (token === run) render();
}
/** Plays the others, one move after the other, until the learner can choose. */
async function play(token: number) {
  moving = token;
  while (token === run && !practice.canAct && !practice.claim && !practice.finished) {
    const before = practice.game, draws = before.phase === 'draw';
    // After riichi the own tile goes by itself, but not before it was seen.
    if (before.phase === 'discard' && before.turn === 0) { await glimpse(420); if (token !== run) return; }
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
      await scene?.fly(from ?? null, 'hand-' + game.drawnId, { by: before.turn });
      // A tile that is pressed on its way goes on from there.
      while (token === run && scene?.moving) await pause(40);
      if (token === run && !practice.canAct && !practice.finished) await beat(90);
    } else {
      const thrown = game.players[before.turn]!.river.at(-1)!;
      const lands = scene?.fly(hands!.get(thrown.id) ?? null, 'river-' + thrown.id, { ...PUT_DOWN, by: before.turn });
      // The others are startled by riichi, and have a moment for it before the next one draws.
      const seen = declared ? lands?.then(() => { if (token === run) { scene?.ready(before.turn); return glimpse(900); } }) : lands;
      await Promise.all([seen, glimpse(declared ? 1000 : 400)]);
      if (before.turn !== 0 && token === run) await beat(PAUSE);
      if (declared) { shout = null; if (token === run) render(); }
    }
  }
  if (token !== run) return;
  moving = 0;
  keep();
  if (practice.finished) await end(token); else { render(); news(message()); }
}
/** Rolls the dice, opens the wall where they say, and deals: three times four tiles each, then one. */
async function deal(token: number) {
  const { game } = practice, [a, b] = game.dice, total = a + b, owner = SEAT_NAMES[wallOwner(game)], table = tiles;
  const say = (text: string) => { dealing = text; render(); };
  const gone = () => token !== run;
  const shown = table && settings.deal && !scene!.still;
  if (match) banner = { title: roundText(game.round), text: `あなたは${windName(game.round, 0)}家${game.round.dealer === 0 ? '（親）' : ''}${game.deposit ? `　供託 ${points(game.deposit)}点` : ''}` };
  doraHidden = true;
  say('');
  table?.setUp(game);
  if (banner) news(`${banner.title}、${banner.text}`);
  await landscape();
  await pause(banner ? 1200 : 350);
  if (gone()) return;
  banner = null;
  if (!shown) return;
  say(`${SEAT_NAMES[game.round.dealer]}がサイコロを振ります。（卓を押すと飛ばせます）`);
  await table.rollDice(game.dice);
  if (gone()) return;
  say(`${a}と${b}で、${total}。${owner}の山です。`);
  await pause(600);
  // The piles that are counted end up as the last ones of the wall.
  for (let n = 1; n <= total; n++) {
    if (gone()) return;
    say(`${owner}の山を、右から ${n}`);
    table.lift(136 - (total - n + 1) * 2, .07);
    await pause(n === total ? 380 : 120);
  }
  if (gone()) return;
  for (let n = 1; n <= total; n++) table.lift(136 - n * 2, -.07);
  say('ここで山を切ります。ドラ表示牌をめくります。');
  await pause(160);
  if (gone()) return;
  await table.turnIndicator(game);
  if (gone()) return;
  doraHidden = false;
  render();
  await pause(350);
  if (gone()) return;
  say('4枚ずつ、3回取ります。');
  const hands = ([0, 1, 2, 3] as const).map(seat => displayHand(game, seat)), sorted = hands[0]!.map(t => t.id);
  // The tiles come in no order, and are sorted in the hand.
  hands[0] = [5, 11, 2, 8, 0, 12, 6, 3, 9, 1, 7, 10, 4].map(i => hands[0]![i]!);
  const taken: Promise<void>[] = [];
  for (let round = 0; round < 4; round++) {
    const size = round < 3 ? 4 : 1;
    if (round === 3) { await pause(200); say('最後に1枚ずつ取ります。'); }
    for (const turn of [0, 1, 2, 3]) {
      if (gone()) return;
      const seat = ((game.round.dealer + turn) % 4) as Seat, first = round < 3 ? round * 16 + turn * 4 : 48 + turn;
      const slots = Array.from({ length: size }, (_, i) => first + i), at = slots.map((_, i) => round * 4 + i);
      taken.push(table.take(game, seat, slots, at.map(i => hands[seat]![i]!), at.map(i => seat ? hands[seat]![i]!.id : sorted[i]!)));
      await pause(NEXT);
    }
  }
  await Promise.all(taken);
  await pause(300);
  if (gone()) return;
  say('種類ごとに並べます。（理牌）');
  table.sync(game, null);
  await pause(420);
}
/** The learner makes a set. */
async function make(move: () => void) {
  const before = practice.game;
  move();
  const token = ++run, made = newSet(before, practice.game);
  panels = [];
  choosing = false;
  keep();
  if (made) await showSet(made, token);
  if (token === run) await play(token);
}
async function throwChosen() {
  const chosen = practice.chosen;
  if (!chosen) return;
  const from = scene?.poseOf('hand-' + chosen.id) ?? null, declares = practice.declaring;
  if (!practice.throwChosen()) return;
  const token = ++run;
  panels = [];
  shout = declares ? { seat: 0, text: 'リーチ' } : null;
  keep();
  render();
  news(`${title(chosen)}を捨て${declares ? 'てリーチし' : ''}ました。`);
  await Promise.all([scene?.fly(from, 'river-' + chosen.id, PUT_DOWN), glimpse(declares ? 900 : 400)]);
  if (token !== run) return;
  shout = null;
  await play(token);
}
function endDeal() {
  dealing = null;
  banner = null;
  doraHidden = false;
  render();
}
/** Puts a hand on the table, and deals it. */
function begin(next: Practice, of: Match | null) {
  next.quiet = of ? practice.quiet : false;
  next.autoWin = of ? practice.autoWin : false;
  practice = next;
  match = of;
  view = 'table';
  panels = [];
  shout = null;
  score.close();
  keep();
  scene?.lookAhead();
  const token = ++run;
  void deal(token).then(() => {
    if (token !== run) return;
    endDeal();
    void play(token);
  });
}
const anySeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
const startLesson = (lesson: Exclude<Lesson, null>) => begin(new Practice(LESSON_SEEDS[lesson], lesson), null);
const nextHand = (of: Match) => begin(new Practice(handSeed(of), null, settingOf(of), of.options.level), of);
function startMatch() {
  practice.quiet = practice.autoWin = false;
  nextHand(newMatch(anySeed(), settings.options));
}
/** Starts something new, but asks first if that gives up a match that was left. */
function instead(start: () => void) {
  if (!loadSession()) { start(); return; }
  pending = start;
  panels.push('replace');
  render();
}
/** The table before a match: the whole wall. */
const lay = () => tiles?.setUp(newGame(2027));
/** Stops the table, and shows what there is to do. A match that is over has been counted, and is not kept. */
function goHome() {
  run++;
  const done = practice.finished && (!match || after()!.over);
  if (view === 'table') { if (done) saveSession(null); else keep(); }
  view = 'home';
  panels = [];
  shout = dealing = banner = null;
  doraHidden = false;
  score.close();
  scene?.lookAhead();
  lay();
  render();
}
function resume({ match: of, hand, autoWin, quiet }: Session) {
  practice = Practice.resume(hand);
  Object.assign(practice, { autoWin, quiet });
  match = of;
  view = 'table';
  panels = practice.finished ? ['result'] : [];
  page = 0;
  const token = ++run;
  if (practice.finished) { const done = after(); if (done?.over) addRecord(entryOf(done, Date.now())); render(); return; }
  moving = token;
  render();
  void play(token);
}
/** Opens a panel from the side of the table, or closes it. */
function toggle(name: Panel) { score.close(); panels = panels.at(-1) === name ? [] : [name]; render(); }
/** What a setting is given by the button that was pressed. */
function choice(name: string, value: string) {
  const { options } = settings, yes = value === 'true';
  if (name === 'length') change({ options: { ...options, length: value as Options['length'] } });
  else if (name === 'level') change({ options: { ...options, level: value as Level } });
  else if (name === 'red' || name === 'doubleRon') change({ options: { ...options, rules: { ...options.rules, [name]: yes } } });
  else if (name === 'speed') change({ speed: speedOf(Number(value)) });
  else if (name === 'tips' || name === 'readings' || name === 'deal') change({ [name]: yes });
}
const actions: Screen['actions'] = {
  tile(button) {
    if (practice.press(Number(button.dataset.id)) === 'throw') void throwChosen(); else render();
  },
  throw() { void throwChosen(); },
  riichi() { practice.declare(); render(); news(message()); },
  choose() { choosing = true; render(); news(message()); },
  back() { choosing = false; render(); },
  'call-it'(button) { const option = practice.calls[Number(button.dataset.option)]; if (option) void make(() => practice.call(option)); },
  kan(button) { const option = practice.kans.find(k => k.kind === Number(button.dataset.kind)); if (option) void make(() => practice.kan(option)); },
  auto(button) {
    const { name } = button.dataset;
    if (!name) { toggle('auto'); return; }
    if (name === 'win') practice.autoWin = !practice.autoWin; else if (name === 'quiet') practice.quiet = !practice.quiet; else practice.autoThrow = !practice.autoThrow;
    render();
    // What was asked may go by itself now.
    if (dealing === null && !practice.finished) void play(++run);
  },
  book() { toggle('yaku'); },
  menu() { toggle('menu'); },
  tips() { change({ tips: !settings.tips }); news(settings.tips ? 'おすすめを出します。' : 'おすすめを出しません。'); },
  open(button) { said = ''; panels.push(button.dataset.panel as Panel); render(); },
  close() { panels.pop(); pending = null; render(); },
  set(button) { choice(button.dataset.name!, button.dataset.value!); },
  faster(button) { change({ speed: speedOf(settings.speed + Number(button.dataset.by) * SPEED.step) }); },
  group(button) { group = Number(button.dataset.han); render(); over.querySelector('.panel')!.scrollTop = 0; },
  page() { page++; render(); },
  resume() { const left = loadSession(); if (left) resume(left); },
  begin() { instead(startMatch); },
  lesson(button) { instead(() => startLesson(button.dataset.lesson as Exclude<Lesson, null>)); },
  replace() { pending?.(); pending = null; },
  rematch() { startMatch(); },
  next() { const of = after(); if (!of) return; if (of.over) { panels = ['final']; render(); } else nextHand(of); },
  home() { goHome(); },
  forget() { clearRecords(); said = '戦績を消しました。'; panels = ['record']; render(); },
  shelf() { leave(); },
  write() {
    const now = Date.now(), all = loadRecords();
    void handOver(backupName(now), writeBackup(all, now)).then(how => { if (how) tell(`${all.length}回分を書き出しました。${how === 'saved' ? '「ダウンロード」にあります。' : ''}`); });
  },
  read() { file.click(); },
  end() {
    if (!practice.end()) return;
    const token = ++run;
    keep();
    render();
    void end(token);
  },
  win() {
    if (!practice.win()) return;
    const token = ++run;
    keep();
    void end(token);
  },
  pass() {
    if (!practice.pass()) return;
    keep();
    render();
    void play(++run);
  },
  again() { const { lesson } = practice; if (lesson) startLesson(lesson); },
  score() { panels = []; score.toggle(); },
  felt() {
    if (score.open) { score.close(); return; }
    if (panels.length) panels = [];
    else if (dealing !== null) { endDeal(); void play(++run); return; }
    else if (practice.finished) { run++; shout = null; banner = null; panels = ['result']; }
    else if (practice.canAct || practice.claim) panels = ['rivers'];
    else {
      const token = ++run;
      shout = null;
      practice.skip();
      keep();
      if (practice.finished) { void end(token); return; }
      news(message());
    }
    render();
  },
  rivers() { toggle('rivers'); },
  undo() { if (dealing === null && practice.undo()) { practice.autoThrow = false; panels = []; shout = null; keep(); render(); void play(++run); } },
};

/** Tells what came of a file, where the record is shown. */
function tell(text: string) { said = text; render(); news(text); }
const file = find<HTMLInputElement>('#file');
file.addEventListener('change', async () => {
  const [chosen] = file.files ?? [];
  if (!chosen) return;
  const more = chosen.size > MOST_BYTES ? null : readBackup(await chosen.text().catch(() => ''));
  // The same file can be chosen again.
  file.value = '';
  if (!more) { tell('読み込めませんでした。このアプリで書き出したファイルを選んでください。'); return; }
  const { all, added } = merge(loadRecords(), more);
  tell(!saveRecords(all) ? '保存できませんでした。' : added ? `${added}回分を読み込みました。` : '新しい対局はありませんでした。');
});

/** What the keys do besides the buttons. */
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') { score.close(); if (panels.at(-1) !== 'final') panels.pop(); pending = null; practice.selected = null; practice.declaring = false; render(); return; }
  if (view === 'home' || score.open || panels.length) return;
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
}
/** Goes back to all the games. */
let leave = () => {};
const screen: Screen = {
  actions, render, place, key,
  get dealing() { return dealing !== null; },
  tooSoon: button => button.classList.contains('call') && performance.now() - up.since < TOO_SOON,
  lift: (id, pixels) => scene?.raise('hand-' + id, pixels),
  drop(id, far) { if (far && practice.allows(id)) { practice.selected = id; void throwChosen(); } else render(); },
};
/** Lays the table for mahjong, as it is seen behind the pages. */
export function layMahjong() {
  if (tiles) { tiles.there = true; tiles.playing = false; }
  lay();
}
/** Opens the page of mahjong, or one of its panels. `back` leads to where it was opened. */
export function openMahjong(back: () => void, panel?: 'record') {
  leave = back;
  if (tiles) tiles.there = true;
  show(screen);
  goHome();
  if (panel) { panels = [panel]; render(); }
}
