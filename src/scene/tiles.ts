import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tileName } from '../core/game';
import { TILE_FONT } from './tileFont';

export const TILE_SIZE = [.282, .47, .17] as const;
const numbers = ['','一','二','三','四','伍','六','七','八','九'];
const honors = ['東','南','西','北','白','發','中'];
const dots: Record<number, number[][]> = {
  1:[[48,72]], 2:[[48,36],[48,108]], 3:[[25,28],[48,72],[71,116]],
  4:[[25,34],[71,34],[25,110],[71,110]], 5:[[25,34],[71,34],[48,72],[25,110],[71,110]],
  6:[[25,24],[71,24],[25,72],[71,72],[25,120],[71,120]],
  7:[[25,18],[48,35],[71,18],[25,73],[71,73],[25,120],[71,120]],
  8:[[25,20],[71,20],[25,54],[71,54],[25,90],[71,90],[25,124],[71,124]],
  9:[[22,24],[48,24],[74,24],[22,72],[48,72],[74,72],[22,120],[48,120],[74,120]],
};
function faceTexture(kind: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384;
  const g = c.getContext('2d')!;
  g.scale(8/3, 8/3); // 96 x 144 design grid
  const grad = g.createLinearGradient(0,0,96,144);
  grad.addColorStop(0,'#fffef8'); grad.addColorStop(.75,'#faf8ee'); grad.addColorStop(1,'#eee9da');
  g.fillStyle = grad; g.fillRect(0,0,96,144);
  // Center by the ink bounds so the calligraphy stays balanced across glyphs.
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const text = (s: string, y: number, size: number, color: string) => {
    g.font = `${size}px "${TILE_FONT}", "Yu Mincho", "Hiragino Mincho ProN", serif`;
    const m = g.measureText(s);
    g.fillStyle = color;
    g.fillText(s, 48, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, 82);
  };
  if (kind < 9) {
    text(numbers[kind+1]!, 40, 53, '#24231f');
    text('萬', 104, 53, '#a52826');
  } else if (kind >= 27) {
    // 白 is traditionally an unmarked face.
    if (kind !== 31) text(honors[kind-27]!, 72, 78, kind===33?'#a52826':kind===32?'#236744':'#24231f');
  } else {
    const n = kind % 9 + 1;
    dots[n]!.forEach(([x,y],i) => {
      if (x === undefined || y === undefined) return;
      if (kind < 18) {
        const color = n===5 && i===2 ? '#a32c29' : i%3===0 ? '#237047' : '#355f89';
        for (const [r,col] of [[n===1?26:10,color],[n===1?17:6,'#fff8e5'],[n===1?8:2.7,color]] as const) {
          g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fillStyle=col; g.fill();
        }
      } else {
        g.strokeStyle=n===1?'#a4342b':i%4===0?'#355f89':'#237047';
        g.lineWidth=n===1?9:6;g.lineCap='round';g.beginPath();
        g.moveTo(x,y-11);g.lineTo(x,y+11);g.moveTo(x-6,y-5);g.lineTo(x+6,y-5);
        g.moveTo(x-6,y+5);g.lineTo(x+6,y+5);g.stroke();
      }
    });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}
export class TileMaterials {
  readonly side = new THREE.MeshStandardMaterial({ color: 0xe7d9b6, roughness: .42 });
  readonly back = new THREE.MeshStandardMaterial({ color: 0x4c8d77, roughness: .34, metalness: .03 });
  readonly top = new THREE.MeshStandardMaterial({ color: 0xf4e7ca, roughness: .37 });
  readonly faces = Array.from({length:34},(_,k) =>
    new THREE.MeshStandardMaterial({ map: faceTexture(k), roughness: .4, name: tileName(k) }));
  materials(kind: number | null): THREE.Material[] {
    // BoxGeometry material order: right, left, top, bottom, front, back.
    return [this.side,this.side,this.top,this.side,kind === null ? this.back : this.faces[kind]!,this.back];
  }
  dispose() {
    for (const m of [this.side,this.back,this.top,...this.faces]) { m.map?.dispose(); m.dispose(); }
  }
}
export function tileGeometry() { return new RoundedBoxGeometry(...TILE_SIZE, 3, .018); }
