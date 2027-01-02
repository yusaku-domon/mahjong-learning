import { Vector3 } from 'three';
import { rest, type ArmPose, type Pose } from '../src/robot/motion';

const arm = (wrist: readonly [number, number, number], slide: number): ArmPose => ({ ...rest.arms.right, wrist: new Vector3(...wrist), out: 2.8, slide });
/** Another way to wait, to be compared with `rest`: shoulders, elbows and hands are lower, and the hands beside the screen. */
export const relaxed: Pose = { ...rest, arms: { right: arm([2.9, -.55, .05], .5), left: arm([2.9, -.69, .05], .58) } };
