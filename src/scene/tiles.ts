import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { KIND_COUNT, tileName } from '../core/game';
import { LETTER_FONTS, letters, tileSvg } from '../tile-art';

export const TILE_SIZE = [.282, .47, .17] as const;

function faceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 320;
  const g = canvas.getContext('2d')!;
  const shade = g.createLinearGradient(0, 0, 192, 320);
  shade.addColorStop(0, '#fffef8');
  shade.addColorStop(.75, '#faf8ee');
  shade.addColorStop(1, '#eee9da');
  g.fillStyle = shade;
  g.fillRect(0, 0, 192, 320);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
async function drawFace(texture: THREE.CanvasTexture, kind: number): Promise<void> {
  const g = texture.image.getContext('2d')!, written = letters(kind);
  if (kind >= 9 && kind < 27) {
    const image = new Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(tileSvg(kind));
    await image.decode();
    g.drawImage(image, 4, 32, 184, 256);
  }
  // A picture in an image cannot use the fonts of the page, so the letters are written here,
  // and centered by their ink to stay balanced.
  g.textAlign = 'center';
  for (const { text, y, size, color } of written) {
    g.font = `${size * 3.2}px ${LETTER_FONTS}`;
    g.fillStyle = color;
    const ink = g.measureText(text);
    g.fillText(text, 96, y * 4 + (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2, 170);
  }
  texture.needsUpdate = true;
}
export class TileMaterials {
  readonly side = new THREE.MeshStandardMaterial({ color: 0xe7d9b6, roughness: .42 });
  readonly back = new THREE.MeshStandardMaterial({ color: 0x4c8d77, roughness: .34, metalness: .03 });
  readonly top = new THREE.MeshStandardMaterial({ color: 0xf4e7ca, roughness: .37 });
  /** A shell around a tile, seen from the inside, so that only a rim shows. */
  readonly latest = new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.BackSide, toneMapped: false });
  private textures = Array.from({ length: KIND_COUNT }, faceTexture);
  readonly faces = this.textures.map((map, kind) => new THREE.MeshStandardMaterial({ map, roughness: .4, name: tileName(kind) }));
  /** The faces are plain until their drawings are there. */
  readonly drawn: Promise<unknown>;

  /** @param font settles when the brush letters can be used, or cannot be loaded. */
  constructor(font: Promise<unknown>) { this.drawn = font.then(() => Promise.all(this.textures.map(drawFace))); }

  materials(kind: number | null): THREE.Material[] {
    // BoxGeometry material order: right, left, top, bottom, front, back.
    return [this.side, this.side, this.top, this.side, kind === null ? this.back : this.faces[kind]!, this.back];
  }
  dispose() {
    for (const m of [this.side, this.back, this.top, this.latest, ...this.faces]) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
export function tileGeometry() { return new RoundedBoxGeometry(...TILE_SIZE, 3, .018); }
