import { Vector3, type PerspectiveCamera } from 'three';
import { OWN_HAND } from './layout';

/** Space in CSS pixels that the picture leaves for the buttons and the text over it. */
export type Margins = { side: number; top: number; bottom: number };
/**
 * Where the robots hang, and how large they are. On the window of a computer each screen is in view from its upper to its lower
 * edge, over the far side of the table. The hands are as large as the tiles ask for: `hand` is their size on a robot of this scale.
 * `head` and `foot` are these edges; `name` is where the name of the player goes.
 */
export const ROBOT = { z: 3.6, y: 2.1, scale: .75, hand: 2 / 3, head: 2.45, foot: .37, name: { y: .28, z: 3.1 } } as const;
/** What stays in view on the far side of a low window, as on a phone: more would make the learner's tiles too small. */
const FAR = { y: 1.57, z: 3.2 } as const;
/** From this height on, the whole screens are in view, under the two lines of the message. */
const TALL = { from: 600, message: 56 } as const;
export type Eye = Readonly<{ y: number; z: number }>;
/** Where the player looks from, and where from at a game whose tiles lie flat in the middle: higher and nearer, to read them. */
export const EYE: Eye = { y: 2.3, z: 4.6 }, OVER: Eye = { y: 3, z: 4.2 };
export const LOOK_LIMIT = { x: .25, y: .2 } as const;

/**
 * Sits the viewer at the table. The own hand fills the width between the buttons with its foot at
 * the bottom margin, and the far side is still in view.
 */
export function aim(camera: PerspectiveCamera, width: number, height: number, margins: Margins, lookX = 0, lookY = 0, eye = EYE): void {
  const point = new Vector3();
  const onScreen = (x: number, y: number, z: number) => point.set(x, y, z).project(camera);
  const foot = -1 + 2 * margins.bottom / height;
  const tall = height >= TALL.from, top = 1 - 2 * (tall ? TALL.message : margins.top) / height;
  const edge = 1 - 2 * margins.side / width;
  const pitch = (angle: number) => {
    camera.rotation.set(-angle, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  };
  camera.aspect = width / height;
  camera.position.set(0, eye.y, eye.z);
  for (camera.fov = 22; camera.fov < 75; camera.fov += .5) {
    let low = 0, high = 1.5;
    for (let i = 0; i < 22; i++) {
      const middle = (low + high) / 2;
      pitch(middle);
      if (onScreen(0, 0, OWN_HAND.z + .1).y < foot) low = middle; else high = middle;
    }
    if (onScreen(2.2, .1, OWN_HAND.z + .12).x <= edge && (tall ? onScreen(0, ROBOT.head, -ROBOT.z).y <= top && onScreen(ROBOT.z, ROBOT.head, 0).y <= top : onScreen(0, FAR.y, -FAR.z).y <= top)) break;
  }
  if (lookX || lookY) {
    camera.position.set(lookX * .5, eye.y + lookY * .3, eye.z);
    camera.rotation.set(camera.rotation.x + lookY * .25, -lookX * .5, 0, 'YXZ');
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
