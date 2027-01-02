import { Vector3, type PerspectiveCamera } from 'three';
import { OWN_HAND } from './layout';

/** Space in CSS pixels that the picture leaves for the buttons and the text over it. */
export type Margins = { side: number; top: number; bottom: number };
/** Where the robots hang, and how large they are: the arms just pass over the tiles that stand on the table. `head` and `foot` are the edges of a screen. */
export const ROBOT = { z: 3.2, y: 1.38, scale: .5, head: 1.57, foot: .25 } as const;
const EYE = { y: 2.3, z: 4.6 } as const;
export const LOOK_LIMIT = { x: .25, y: .2 } as const;

/**
 * Sits the viewer at the table. The own hand fills the width between the buttons with its foot at
 * the bottom margin, and the head of the robot on the far side is still in view.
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
    if (onScreen(2.2, .1, OWN_HAND.z + .12).x <= edge && onScreen(0, ROBOT.head, -ROBOT.z).y <= top) break;
  }
  if (lookX || lookY) {
    camera.position.set(lookX * .5, EYE.y + lookY * .3, EYE.z);
    camera.rotation.set(camera.rotation.x + lookY * .25, -lookX * .5, 0, 'YXZ');
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
