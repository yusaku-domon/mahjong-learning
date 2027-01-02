import { CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Eyes } from './motion';

const W = 1024, H = 552, SCALE = .625, WIDE = 4.5, HIGH = 2.43;
/** Where the words run: above the eyes, where the hands do not cover them. */
const BAND = { y: 16, height: 100 } as const;
const WORDS = 'おめでとう　　';

/** How far the eyes are from the middle. */
const EYE = 205;
/** The outline of an eye: a dome, whose foot bends up into a smile. */
function dome(ctx: CanvasRenderingContext2D, happy: number) {
  ctx.beginPath();
  ctx.moveTo(-123, 48);
  ctx.bezierCurveTo(-130, 24, -123, -35, -92, -70);
  ctx.bezierCurveTo(-44, -125, 44, -125, 92, -70);
  ctx.bezierCurveTo(123, -35, 130, 24, 123, 48);
  ctx.quadraticCurveTo(120, 67 - 11 * happy, 99 + 5 * happy, 69 - 13 * happy);
  ctx.quadraticCurveTo(0, 69 - 139 * happy, -99 - 5 * happy, 69 - 13 * happy);
  ctx.quadraticCurveTo(-120, 67 - 11 * happy, -123, 48);
  ctx.closePath();
}
/** The lines of a screen. They are as far apart as four whole pixels: with a fraction they would not be equally dark, and make stripes when seen from the side. */
function lines(ctx: CanvasRenderingContext2D) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  for (let y = 0; y < ctx.canvas.height; y += 4) ctx.fillRect(0, y, ctx.canvas.width, 1);
}
function draw(ctx: CanvasRenderingContext2D, { happy, gaze, y, lid = 0, slant = 0, dots = 0, aside = 0 }: Eyes, blink: number) {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const back = ctx.createRadialGradient(W / 2, H * .42, 10, W / 2, H / 2, W * .6);
  back.addColorStop(0, '#182330'); back.addColorStop(1, '#080c12');
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, W, H);
  for (const x of [W / 2 - EYE, W / 2 + EYE]) {
    ctx.save();
    ctx.translate(x + gaze, 267 + y);
    ctx.scale(1 + .02 * happy, (1 - .04 * happy) * blink);
    if (lid > .002 || Math.abs(slant) > .002) {
      // The lid is a straight edge that cuts the eye. Its inner end, toward the other eye, is the lower one when it slants.
      const edge = -112 + 180 * lid, tilt = 78 * slant * (x < W / 2 ? 1 : -1);
      ctx.beginPath(); ctx.moveTo(-200, edge - tilt); ctx.lineTo(200, edge + tilt); ctx.lineTo(200, 200); ctx.lineTo(-200, 200); ctx.closePath(); ctx.clip();
    }
    ctx.save(); ctx.translate(0, 13); ctx.shadowColor = '#135bff'; ctx.shadowBlur = 35 * SCALE; ctx.fillStyle = '#164cff'; dome(ctx, happy); ctx.fill(); ctx.restore();
    ctx.shadowColor = '#1ccfff'; ctx.shadowBlur = 28 * SCALE; ctx.fillStyle = '#62e7ee'; dome(ctx, happy); ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 3; i++) if (dots > i) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (dots - i) * 3); ctx.shadowColor = '#1ccfff'; ctx.shadowBlur = 16 * SCALE; ctx.fillStyle = '#82efff';
    ctx.beginPath(); ctx.arc(W / 2 + aside * EYE + (i - 1) * 62, 84, 15, 0, 7); ctx.fill();
    ctx.restore();
  }
  lines(ctx);
}
/** Open is 1. Each robot blinks in its own time. */
export function blinkAt(t: number, seat: number): number {
  const phase = (t * 1000 + seat * 2300) % 6500;
  return phase > 6240 ? Math.max(.06, Math.abs(phase - 6370) / 130) : 1;
}

/** The face. It is drawn only when it changes; the words are drawn once, and slide. */
export class Screen {
  readonly group = new Group();
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private face: CanvasTexture;
  private strip: CanvasTexture;
  private words: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private drawn = '';
  constructor() {
    this.canvas.width = W * SCALE; this.canvas.height = H * SCALE;
    this.ctx = this.canvas.getContext('2d')!;
    this.face = new CanvasTexture(this.canvas);
    this.face.colorSpace = SRGBColorSpace;
    const plane = new Mesh(new PlaneGeometry(WIDE, HIGH), new MeshBasicMaterial({ map: this.face, toneMapped: false, fog: false }));
    plane.position.z = .164;
    const strip = document.createElement('canvas'), ctx = strip.getContext('2d')!, font = '700 72px system-ui, -apple-system, "Hiragino Sans", sans-serif';
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(WORDS).width);
    strip.width = width; strip.height = BAND.height;
    ctx.font = font; ctx.fillStyle = '#82efff'; ctx.textBaseline = 'middle'; ctx.fillText(WORDS, 0, BAND.height / 2);
    ctx.globalCompositeOperation = 'source-atop'; lines(ctx);
    this.strip = new CanvasTexture(strip);
    this.strip.colorSpace = SRGBColorSpace; this.strip.wrapS = RepeatWrapping; this.strip.minFilter = LinearFilter; this.strip.generateMipmaps = false;
    this.strip.repeat.x = W / width;
    this.words = new Mesh(new PlaneGeometry(WIDE, HIGH * BAND.height / H), new MeshBasicMaterial({ map: this.strip, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    this.words.position.set(0, HIGH / 2 - HIGH * (BAND.y + BAND.height / 2) / H, .168);
    this.words.visible = false;
    this.group.add(plane, this.words);
  }
  /** `cheer` counts the seconds since the words began to run, or is null without them. */
  show(eyes: Eyes, blink: number, cheer: number | null) {
    const key = [eyes.happy * 50, eyes.gaze * 2, eyes.y * 2, blink * 30, (eyes.lid ?? 0) * 90, (eyes.slant ?? 0) * 50, (eyes.dots ?? 0) * 10, (eyes.dots ?? 0) && (eyes.aside ?? 0) * 50].map(Math.round).join();
    if (key !== this.drawn) { this.drawn = key; draw(this.ctx, eyes, blink); this.face.needsUpdate = true; }
    this.words.visible = cheer !== null;
    if (cheer !== null) { this.strip.offset.x = cheer * .5; this.words.material.opacity = Math.min(1, cheer * 2); }
  }
  dispose() {
    this.group.children.forEach(o => { const { geometry, material } = o as Mesh<PlaneGeometry, MeshBasicMaterial>; geometry.dispose(); material.dispose(); });
    this.face.dispose(); this.strip.dispose();
  }
}
