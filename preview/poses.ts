import { Vector3 } from 'three';
import { rest, type ArmPose, type Pose } from '../src/robot/motion';

const arm = (wrist: readonly [number, number, number], slide: number): ArmPose => ({ ...rest.arms.right, wrist: new Vector3(...wrist), slide });
/** Another way to wait, to be compared with `rest`: shoulders, elbows and hands are lower, and not quite the same on both sides. Hands further in front would lift the elbows. */
export const relaxed: Pose = { ...rest, arms: { right: arm([2.9, -.55, .05], .5), left: arm([2.9, -.69, .05], .58) } };
