import { FACE_COUNT, faceName, faceOf, tileReading, type Tile } from './core/game';
import { speedPlace, speedText } from './panels';
import { TableScene } from './scene/table';
import { loadTileFont } from './scene/tileFont';
import { loadSettings, saveSettings, SPEED, speedOf, type Settings } from './store';
import { tileArt } from './tile-art';

/** What all games share: the page with the table, what is drawn over it, the settings, and what fingers and keys do. */
export type Screen = Readonly<{
  /** What each button does, by its `data-action`. */
  actions: Readonly<Record<string, (button: HTMLElement) => void>>;
  render(): void;
  /** Lays what belongs to the picture over its places there. It is called after each picture. */
  place(): void;
  key?(event: KeyboardEvent): void;
  /** Whether the robots have their own time now, and not the one of the settings. */
  dealing?: boolean;
  /** Whether a button came up so late that it was not meant. */
  tooSoon?(button: HTMLElement): boolean;
  /** A tile of the hand is pushed up by so many pixels, and let go, maybe far from its place. */
  lift?(id: number, pixels: number): void;
  drop?(id: number, far: boolean): void;
}>;
let current: Screen | null = null;
/** Hands the page over to a game, or to the list of them. */
export function show(screen: Screen) { current = screen; }

const ICONS = {
  throw: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  rivers: [[3, 4], [9.5, 4], [16, 4], [3, 13], [9.5, 13]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="7" rx="1"/>`).join(''),
  undo: '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/>',
  tips: '<path d="M9 18h6M10 21h4M8.5 15.5a6.5 6.5 0 1 1 7 0c-.8.6-1 1.400-1 2.500h-5c0-1.100-.2-1.900-1-2.500z"/>',
  auto: '<path d="M4 12a8 8 0 0 1 13.700-5.600L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.700 5.600L4 15.500M4 20v-4.500h4.500"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6"/>',
  menu: '<path d="M4 6.500h16M4 12h16M4 17.500h16"/>',
};
export const find = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
/** A flat tile, by the number of its drawing. */
export const tile = (face: number, last = false) =>
  `<span class="tile${last ? ' last' : ''}" role="img" aria-label="${faceName(face)}"><svg aria-hidden="true"><use href="#tile-${face}"/></svg></span>`;
export const action = (name: keyof typeof ICONS, label: string, state = '') =>
  `<button class="action ${name}" data-action="${name}" data-key="${name}" ${state}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>${label}</button>`;
export const title = (t: Pick<Tile, 'kind' | 'red'>) => `${faceName(faceOf(t))}（${t.red ? 'アカ' : ''}${tileReading(t.kind)}）`;

find('#app').innerHTML = `
  <svg class="drawings" aria-hidden="true">${Array.from({ length: FACE_COUNT }, (_, k) => `<symbol id="tile-${k}" viewBox="0 0 60 80">${tileArt(k)}</symbol>`).join('')}</svg>
  <main id="stage" aria-label="卓">
    <h1 class="unseen">麻雀の学び場</h1>
    <canvas id="table" aria-hidden="true"></canvas>
    <div id="over"></div>
    <p id="news" class="unseen" aria-live="polite"></p>
  </main>
  <p class="turn-device">横長の画面で使います。<br>iPhoneは横に、Macは窓を横に広げてください。<small>回らないときは、コントロールセンターで画面の向きのロックを外します。</small></p>`;
export const stage = find<HTMLElement>('#stage'), over = find<HTMLElement>('#over');

const font = loadTileFont();
let made: TableScene | null = null;
try {
  made = new TableScene(find<HTMLCanvasElement>('#table'), () => {
    const rail = (side: string) => over.querySelector<HTMLElement>('.rail.' + side)?.offsetWidth ?? 64;
    const safe = parseFloat(getComputedStyle(stage).paddingBottom) || 0;
    return { side: Math.max(rail('left'), rail('right')) + 14, top: 6, bottom: 17 + .018 * stage.clientWidth + safe * .5 };
  }, font);
  made.onPaint = () => current?.place();
} catch { made = null; }
/** The table, unless the browser cannot draw it. */
export const scene = made;

/** For a screen reader, tiles are told by their names. */
export const news = (html: string) => {
  find('#news').textContent = html.replace(/<span class="tile[^>]*aria-label="([^"]*)".*?<\/span>/g, '$1').replace(/<[^>]*>/g, ' ');
};
export let settings: Settings = loadSettings();
export function change(next: Partial<Settings>) { settings = { ...settings, ...next }; saveSettings(settings); current?.render(); }
/** How long the robots take, where all times are given for twice the leisurely speed. */
export const pace = () => 2 / settings.speed;
export const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
/** Waits while the others play, as long as the player likes it. */
export const beat = (ms: number) => pause(ms * pace());
/** Waits for something to be read or seen. It gets shorter in a fast game, but not longer in a slow one. */
export const glimpse = (ms: number) => pause(ms * Math.min(1, pace()));
/** The same shape of window in which the style sheet hides the table. */
const upright = window.matchMedia('(max-aspect-ratio: 5/4)');
export const landscape = () => new Promise<void>(done => {
  if (upright.matches) upright.addEventListener('change', () => done(), { once: true }); else done();
});

/** The slider is held. */
let sliding = false;
/** Draws a page over the table. What lies open stays where it was scrolled to. */
export function write(html: string) {
  // A slider that is drawn anew slips from the finger.
  if (sliding) return;
  const focused = (document.activeElement as HTMLElement | null)?.dataset.key, was = over.querySelector<HTMLElement>('.panel'), top = was?.scrollTop ?? 0;
  over.innerHTML = html;
  const open = over.querySelector<HTMLElement>('.panel');
  if (open && open.dataset.panel === was?.dataset.panel) open.scrollTop = top;
  if (focused) over.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
}
/** Follows the slider, which stays as it is, with all that shows the speed. */
function tune(slider: HTMLInputElement) {
  const speed = speedOf(Number(slider.value)), row = slider.closest('.speed')!;
  settings = { ...settings, speed };
  saveSettings(settings);
  if (scene && !current?.dealing) scene.pace = pace();
  slider.style.setProperty('--at', speedPlace(speed));
  slider.ariaValueText = row.querySelector('b')!.textContent = speedText(speed);
  for (const b of row.querySelectorAll<HTMLElement>('[data-value]')) b.ariaPressed = String(Number(b.dataset.value) === speed);
  for (const b of row.querySelectorAll<HTMLButtonElement>('[data-by]')) b.disabled = speed === (Number(b.dataset.by) < 0 ? SPEED.min : SPEED.max);
}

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
  if (!button || button.disabled || current?.tooSoon?.(button)) return;
  current?.actions[button.dataset.action!]?.(button);
}
over.addEventListener('click', event => {
  if (dragged) { dragged = false; return; }
  if (!answered) act(buttonAt(event.target));
});
const isSlider = (target: EventTarget | null): target is HTMLInputElement => target instanceof HTMLInputElement && target.type === 'range';
over.addEventListener('input', event => { if (isSlider(event.target)) tune(event.target); });
/** Draws what had to wait for the slider. */
function letSlide() { if (sliding) { sliding = false; current?.render(); } }
over.addEventListener('pointerdown', event => {
  if (isSlider(event.target)) { sliding = true; return; }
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
    if (dragged) current?.lift?.(flick.id, flick.up);
    return;
  }
  if (!drag) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag = { x: event.clientX, y: event.clientY, moved: true };
  scene?.lookBy(-dx * .0015, dy * .0015);
});
/** A tile that is pushed up far enough is thrown, and otherwise goes back. */
function letGo(meant: boolean) {
  const { id, up } = flick!;
  flick = null;
  if (!dragged) return;
  setTimeout(() => { dragged = false; });
  current?.drop?.(id, meant && up > FLICK);
}
// The slider has its last value only after the finger was lifted.
for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => setTimeout(letSlide));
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
document.addEventListener('keydown', event => { if (!event.metaKey && !event.ctrlKey && !event.altKey) current?.key?.(event); });
