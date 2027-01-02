import { Vector3, type PerspectiveCamera } from 'three';
import { OWN_HAND } from './layout';

/** Space in CSS pixels that the picture leaves for the buttons and the text over it. */
export type Margins = { side: number; top: number; bottom: number };
/**
 * Where the robots hang, and how large they are. A screen hangs just behind the edge of the table and a little below it, so
 * that the whole face is in view. The hands are as large as the tiles ask for: `hand` is their size on a robot of this scale.
 * `eyes` is how far they are from the middle, and how high; `name` is where the name of the player goes.
 */
export const ROBOT = { z: 3.95, y: 1.7, scale: 1, hand: .5, eyes: { x: .9, y: .86 }, name: { y: .28, z: 3.1 } } as const;
/** What stays in view on the far side, however low the window is. */
const FAR = { y: 1.57, z: 3.2 } as const;
const EYE = { y: 2.3, z: 4.6 } as const;
export const LOOK_LIMIT = { x: .25, y: .2 } as const;

/**
 * Sits the viewer at the table. The own hand fills the width between the buttons with its foot at
 * the bottom margin, and the eyes of the robots are still in view.
 */
export function aim(camera: PerspectiveCamera, width: number, height: number, margins: Margins, lookX = 0, lookY = 0): void {
  const point = new Vector3();
  const onScreen = (x: number, y: number, z: number) => point.set(x, y, z).project(camera);
  const foot = -1 + 2 * margins.bottom / height;
  const top = 1 - 2 * margins.top / height;
  const edge = 1 - 2 * margins.side / width;
  const pitch = (angle: number) => {
    camera.rotation.set(-angle, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  };
  camera.aspect = width / height;
  camera.position.set(0, EYE.y, EYE.z);
  for (camera.fov = 22; camera.fov < 75; camera.fov += .5) {
    let low = 0, high = 1.5;
    for (let i = 0; i < 22; i++) {
      const middle = (low + high) / 2;
      pitch(middle);
      if (onScreen(0, 0, OWN_HAND.z + .1).y < foot) low = middle; else high = middle;
    }
    if (onScreen(2.2, .1, OWN_HAND.z + .12).x <= edge && onScreen(0, FAR.y, -FAR.z).y <= top) break;
  }
  if (lookX || lookY) {
    camera.position.set(lookX * .5, EYE.y + lookY * .3, EYE.z);
    camera.rotation.set(camera.rotation.x + lookY * .25, -lookX * .5, 0, 'YXZ');
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
