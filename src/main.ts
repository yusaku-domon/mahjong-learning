import './style.css';
import { layMahjong, openMahjong } from './mahjong';
import { openMemory } from './memory';
import { addableOn, keepOffline, switchOver } from './offline';
import { installPanel, shelfPage, speedPanel, whereLeft } from './panels';
import { change, news, over, scene, settings, show, tile, write, type Screen } from './stage';
import { loadBoard, loadRecords, loadSession, SPEED, speedOf } from './store';

/** The first page: all games there are. */
type Panel = 'settings' | 'install';
let panel: Panel | null = null;
/** A newer version lies ready. It is told on this page only, so that no game is cut off. */
let fresh = false;
const addable = addableOn();
const GAMES: Readonly<Record<string, () => void>> = { memory: () => openMemory(open), mahjong: () => openMahjong(open) };

function render() {
  const match = loadSession(), pages: Record<Panel, () => string> = { settings: () => speedPanel(settings.speed), install: () => installPanel(addable!, loadRecords().length) };
  write(`<div class="veil"></div>${panel ? pages[panel]() : shelfPage([
    { name: 'memory', label: '神経衰弱', note: '同じ絵の牌を2枚そろえて取ります。<br>麻雀を知らなくても遊べます。', left: loadBoard() ? '途中のゲームがあります' : '', faces: [0, 0, 17, 17] },
    { name: 'mahjong', label: '麻雀', note: '東風戦・半荘戦と、練習。<br>おすすめの一手も見られます。', left: match ? `途中：${whereLeft(match)}` : '', faces: [27, 31, 32, 33] },
  ], fresh ? 'fresh' : addable, tile)}`);
}
const screen: Screen = {
  render, place() {},
  actions: {
    game(button) { panel = null; GAMES[button.dataset.name!]?.(); },
    open(button) { panel = button.dataset.panel as Panel; render(); },
    close() { panel = null; render(); },
    set(button) { change({ speed: speedOf(Number(button.dataset.value)) }); },
    faster(button) { change({ speed: speedOf(settings.speed + Number(button.dataset.by) * SPEED.step) }); },
    records() { panel = null; openMahjong(open, 'record'); },
    switch() { switchOver(); },
  },
  key(event) { if (event.key === 'Escape' && panel) { panel = null; render(); } },
};
function open() {
  show(screen);
  scene?.wait(false);
  layMahjong();
  render();
  over.querySelector<HTMLElement>('.game')?.focus({ preventScroll: true });
  news('ゲームを選んでください。');
}
open();
void keepOffline(() => { fresh = true; if (over.querySelector('.shelf')) render(); });
