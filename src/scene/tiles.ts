import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { KIND_COUNT, tileName } from '../core/game';
import { tileSvg } from '../tile-art';

export const TILE_SIZE = [.282, .47, .17] as const;

function faceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 320;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fffbee';
  g.fillRect(0, 0, 192, 320);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
async function drawFace(texture: THREE.CanvasTexture, kind: number): Promise<void> {
  const image = new Image();
  image.src = 'data:image/svg+xml,' + encodeURIComponent(tileSvg(kind));
  await image.decode();
  texture.image.getContext('2d')!.drawImage(image, 4, 32, 184, 256);
  texture.needsUpdate = true;
}
export class TileMaterials {
  readonly side = new THREE.MeshStandardMaterial({ color: 0xe7d9b6, roughness: .42 });
  readonly back = new THREE.MeshStandardMaterial({ color: 0x4c8d77, roughness: .34, metalness: .03 });
  readonly top = new THREE.MeshStandardMaterial({ color: 0xf4e7ca, roughness: .37 });
  /** Shells around a tile, seen from the inside, so that only a rim shows. */
  readonly chosen = new THREE.MeshBasicMaterial({ color: 0xff8a3c, side: THREE.BackSide, toneMapped: false });
  readonly latest = new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.BackSide, toneMapped: false });
  private textures = Array.from({ length: KIND_COUNT }, faceTexture);
  readonly faces = this.textures.map((map, kind) => new THREE.MeshStandardMaterial({ map, roughness: .4, name: tileName(kind) }));
  /** The faces are plain until their drawings are there. */
  readonly drawn: Promise<unknown> = Promise.all(this.textures.map(drawFace));

  materials(kind: number | null): THREE.Material[] {
    // BoxGeometry material order: right, left, top, bottom, front, back.
    return [this.side, this.side, this.top, this.side, kind === null ? this.back : this.faces[kind]!, this.back];
  }
  dispose() {
    for (const m of [this.side, this.back, this.top, this.chosen, this.latest, ...this.faces]) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
export function tileGeometry() { return new RoundedBoxGeometry(...TILE_SIZE, 3, .018); }
