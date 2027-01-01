import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACE_COUNT } from '../core/game';
import { LETTER_FONTS, letters, tileSvg } from '../tile-art';
import { TILE } from './layout';

const FACE = '#fbf8ee', IVORY = '#f3ecd9', BACK = '#1f7a5a';
function painted(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
/** Colored back, a thin line of shade where the layers meet, and the light front. */
function layers(): THREE.CanvasTexture {
  return painted(128, 4, g => {
    for (const [color, from, width] of [[IVORY, 0, 128], [BACK, 0, 45], ['#b9b394', 45, 2]] as const) {
      g.fillStyle = color;
      g.fillRect(from, 0, width, 4);
    }
  });
}
function blank(): THREE.CanvasTexture {
  return painted(240, 320, g => { g.fillStyle = FACE; g.fillRect(0, 0, 240, 320); });
}
/** `face` is a kind, or one of the red fives after them. */
async function drawFace(texture: THREE.CanvasTexture, face: number): Promise<void> {
  const g = texture.image.getContext('2d')!;
  const written = letters(face);
  if (!written.length && face !== 31) {
    const image = new Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(tileSvg(face));
    await image.decode();
    g.drawImage(image, 12, 16, 216, 288);
  }
  // A picture in an image cannot use the fonts of the page, so the letters are written here,
  // and centered by their ink to stay balanced.
  g.textAlign = 'center';
  for (const { text, y, size, color } of written) {
    g.font = `${size * 3.75}px ${LETTER_FONTS}`;
    g.fillStyle = color;
    const ink = g.measureText(text);
    g.fillText(text, 120, 16 + y * 3.6 + (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2, 200);
  }
  texture.needsUpdate = true;
}
export class TileMaterials {
  private sideMap = layers();
  private maps = Array.from({ length: FACE_COUNT }, blank);
  readonly side = new THREE.MeshStandardMaterial({ map: this.sideMap, roughness: .24 });
  readonly back = new THREE.MeshStandardMaterial({ color: BACK, roughness: .24 });
  /** A shell around a tile, seen from the inside, so that only a rim shows. */
  readonly latest = new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.BackSide, toneMapped: false });
  /** The same rim for the tiles that are like the chosen one. */
  readonly alike = new THREE.MeshBasicMaterial({ color: 0x00d9ff, side: THREE.BackSide, toneMapped: false });
  readonly faces = this.maps.map(map => new THREE.MeshStandardMaterial({ map, roughness: .24 }));
  /** The faces are plain until their drawings are there. */
  readonly drawn: Promise<unknown>;

  /** @param font settles when the brush letters can be used, or cannot be loaded. */
  constructor(font: Promise<unknown>) { this.drawn = font.then(() => Promise.all(this.maps.map(drawFace))); }
  /** Sides, front and back. */
  materials(face: number | null): THREE.Material[] {
    return [this.side, face === null ? this.back : this.faces[face]!, this.back];
  }
  dispose() {
    for (const thing of [this.side, this.back, this.latest, this.alike, this.sideMap, ...this.faces, ...this.maps]) thing.dispose();
  }
}
/** The four sides share one material, which needs half the drawing work of six. */
export function tileGeometry() {
  const g = new RoundedBoxGeometry(...TILE, 3, .024), p = g.attributes.position!, uv = g.attributes.uv!, n = p.count / 6;
  for (let i = 0; i < n * 4; i++) uv.setXY(i, p.getZ(i) / TILE[2] + .5, .5);
  g.clearGroups();
  g.addGroup(0, n * 4, 0);
  g.addGroup(n * 4, n, 1);
  g.addGroup(n * 5, n, 2);
  return g;
}
