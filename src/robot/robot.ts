import { Bone, Color, CubicBezierCurve3, DataTexture, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, Quaternion, Skeleton, SkinnedMesh, Sphere, SRGBColorSpace, Vector3, type BufferGeometry } from 'three';
import { bend, finger, PALM } from './arm';
import { rest, type ArmPose, type Pose } from './motion';
import type { Screen } from './screen';
import { ANCHOR, BACK, BONES, CUP, ELBOW_CABLE, FINGERS, HAND, joined, PAINTS, partsOf, PLUGS, railOf, shoulderAt, SIDES, slideAngle, SUPPORT, WRIST_CABLE, type Hold, type Side, type Track } from './shape';

const UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

type Plug = Readonly<{ at: Vector3; to: Vector3 }>;
/** The bones of one robot. Each robot has its own, so that no pose can reach another seat. */
export class Rig {
  readonly root = new Group();
  readonly bones: Readonly<Record<string, Bone>>;
  /** Whether each hand is where the pose wants it. */
  readonly reached: Record<Side, boolean> = { right: true, left: true };
  /** `hand` is how large the hands are on the arms. */
  constructor(readonly hand = 1, private hold?: Hold) {
    const all = [...BONES, ...hold?.bones ?? []];
    this.bones = Object.fromEntries(all.map(name => [name, Object.assign(new Bone(), { name })]));
    for (const side of SIDES) for (const name of HAND) this.bones[`${side}.${name}`]!.scale.setScalar(hand);
    for (const name of all) (name.includes('.') ? this.bones.body! : this.root).add(this.bones[name]!);
    this.pose(rest);
  }
  pose(pose: Pose): void {
    const support = this.bones.support!, body = this.bones.body!;
    support.position.copy(ANCHOR);
    this.root.position.x = pose.ride ?? 0;
    support.quaternion.setFromAxisAngle(UP, pose.swing);
    body.quaternion.setFromEuler(new Euler(pose.pitch, pose.yaw, pose.roll ?? 0, 'YXZ'));
    this.bones.fork!.quaternion.setFromEuler(new Euler(pose.pitch, pose.yaw, 0, 'YXZ'));
    // The back of the head stays on the end of the support.
    for (const part of [body, this.bones.fork!]) part.position.copy(SUPPORT).applyQuaternion(support.quaternion).add(ANCHOR).sub(BACK.clone().applyQuaternion(part.quaternion));
    if (this.hold) this.hang(this.hold, pose);
    for (const side of SIDES) this.arm(side, pose.arms[side]);
  }
  /** The same for a support that moves by itself. The hands go along with the head. */
  private hang(hold: Hold, { hang = {}, pitch, yaw, roll = 0, swing }: Pose) {
    const usual = SUPPORT.clone().applyAxisAngle(UP, swing).add(ANCHOR), { foot, lean } = hold.lay(name => this.bones[name]!, usual, hang, yaw), leans = new Quaternion().setFromAxisAngle(Z, lean);
    for (const [part, turn] of [[this.bones.body!, roll - .35 * lean], [this.bones.fork!, 0]] as const) {
      part.quaternion.copy(leans).multiply(new Quaternion().setFromEuler(new Euler(pitch, yaw, turn, 'YXZ')));
      part.position.copy(foot).sub(BACK.clone().applyQuaternion(part.quaternion));
    }
    this.moved.copy(foot).sub(usual);
  }
  private moved = new Vector3();
  private arm(side: Side, pose: ArmPose) {
    const sign = side === 'right' ? 1 : -1, body = this.bones.body!, back = body.quaternion.clone().invert(), on = (name: string) => this.bones[`${side}.${name}`]!;
    const over = (v: Vector3) => new Vector3(v.x * sign, v.y, v.z);
    const { from, elbow, wrist, reached } = bend(over(over(pose.wrist).add(this.moved).sub(body.position).applyQuaternion(back)), pose.out, pose.slide);
    this.reached[side] = reached;
    const angle = slideAngle(pose.slide);
    on('slide').position.set(0, BACK.y, 0);
    on('slide').quaternion.setFromAxisAngle(Z, side === 'right' ? angle : Math.PI - angle);
    const start = over(shoulderAt(pose.slide)), end = over(from);
    on('first').position.copy(start); on('rod').position.copy(end);
    for (const name of ['first', 'rod']) on(name).quaternion.setFromUnitVectors(UP, end.clone().sub(start).normalize());
    const nodes = [from, elbow, wrist].map(over);
    const lay = (bone: Bone, a: Vector3, b: Vector3) => { bone.position.copy(a).add(b).multiplyScalar(.5); bone.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); };
    // A tube begins at one joint, and the rod that slides in it at the next one.
    (['upper', 'fore'] as const).forEach((name, i) => { const a = nodes[i]!, b = nodes[i + 1]!; on(name).position.copy(a); on(`${name}Rod`).position.copy(b); for (const bone of [name, `${name}Rod`]) on(bone).quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); });
    // The hand keeps its direction toward the table, however the head turns.
    const turned = back.multiply(new Quaternion().setFromAxisAngle(Z, -sign * pose.inward)).multiply(new Quaternion().setFromAxisAngle(X, -pose.forward));
    const along = (i: number) => nodes[i + 1]!.clone().sub(nodes[i]!).normalize();
    this.hinge(on('midYoke'), on('mid'), end, end.clone().sub(start).normalize(), along(0).negate(), Z);
    this.hinge(on('elbowYoke'), on('elbow'), nodes[1]!, along(0), along(1).negate(), X);
    this.hinge(on('yoke'), on('wrist'), nodes[2]!, along(1), UP.clone().applyQuaternion(turned), X.clone().applyQuaternion(turned));
    // The more the elbow folds, the further its cable has to go around it. The rest of it slides into the arm.
    const fold = (1 - along(0).dot(along(1))) / 2;
    this.cable(ELBOW_CABLE.map(on), [on('elbowYoke'), on('elbow')], PLUGS.elbow, 1, .24 + .37 * fold);
    // The bolt of the wrist changes sides at times, so its cable holds on to what never does: the forearm, seen from the elbow, and the hand before it spins.
    const fore = along(1), beside = X.clone().applyQuaternion(on('elbow').quaternion).projectOnPlane(fore).normalize();
    on('plug').position.copy(nodes[2]!);
    on('plug').quaternion.setFromRotationMatrix(new Matrix4().makeBasis(beside, fore, beside.clone().cross(fore)));
    on('cuff').quaternion.copy(turned);
    on('cuff').position.copy(new Vector3(0, -PALM * this.hand, 0).applyQuaternion(turned).add(nodes[2]!));
    this.cable(WRIST_CABLE.map(on), [on('plug'), on('cuff')], PLUGS.wrist, sign, .13);
    turned.multiply(new Quaternion().setFromAxisAngle(UP, sign * pose.twist));
    const hand = on('hand'), into = (v: Vector3) => v.multiplyScalar(this.hand).applyQuaternion(turned).add(hand.position);
    hand.quaternion.copy(turned);
    hand.position.copy(new Vector3(0, -PALM * this.hand, 0).applyQuaternion(turned).add(nodes[2]!));
    for (const [name, share] of [['cupRod', .5], ['cup', 1]] as const) { on(name).quaternion.copy(turned); on(name).position.copy(into(new Vector3(0, -CUP.travel * share * pose.cup, 0))); }
    FINGERS.forEach((f, i) => {
      const { root, knuckle, tip } = finger(f, pose), [a, b, c] = [root, knuckle, tip].map(into);
      lay(on(`upper${i}`), a!, b!); lay(on(`lower${i}`), b!, c!);
      on(`joint${i}`).position.copy(b!); on(`pad${i}`).position.copy(c!);
      // A finger moves across the hand, and so does its pin. The pad stays upright, flat on what is held, and only follows a stretched finger.
      const across = X.clone().applyQuaternion(turned), down = c!.clone().sub(b!).normalize();
      on(`lower${i}`).quaternion.setFromRotationMatrix(new Matrix4().makeBasis(across, down, across.clone().cross(down)));
      on(`pad${i}`).quaternion.copy(turned).multiply(new Quaternion().setFromAxisAngle(X, Math.atan2(knuckle.z - tip.z, knuckle.y - tip.y) * pose.flat));
    });
  }
  /** Lays the rings of a cable along a curve from one part of a joint to the other. `loose` is how far it goes straight on at its ends. */
  private cable(rings: readonly Bone[], parts: readonly [Bone, Bone], plugs: readonly [Plug, Plug], sign: number, loose: number) {
    const [a, b] = plugs.map(({ at, to }, i) => {
      const { position, quaternion, scale } = parts[i]!, turn = (v: Vector3) => new Vector3(v.x * sign, v.y, v.z).applyQuaternion(quaternion).multiplyScalar(scale.x), start = turn(at).add(position);
      return [start, turn(to).multiplyScalar(loose).add(start)] as const;
    }) as [readonly [Vector3, Vector3], readonly [Vector3, Vector3]];
    const curve = new CubicBezierCurve3(a[0], a[1], b[1], b[0]), turned = new Quaternion();
    let was = UP;
    rings.forEach((ring, i) => {
      const t = i / (rings.length - 1), way = curve.getTangent(t);
      ring.position.copy(curve.getPoint(t));
      ring.quaternion.copy(turned.premultiply(new Quaternion().setFromUnitVectors(was, way)));
      was = way;
    });
  }
  /** Turns the cheeks of a joint so that the bolt between them lies across both the link that comes along `down` and the part that hangs on the neck, whose upper end is `up`. */
  private hinge(yoke: Bone, neck: Bone, at: Vector3, down: Vector3, up: Vector3, across: Vector3) {
    const bolt = up.clone().cross(down), bent = bolt.length();
    // Both sides of the bolt look the same, so either one will do. In a straight joint any bolt fits, and then it keeps to `across`.
    if (bolt.dot(across) < 0) bolt.negate();
    bolt.addScaledVector(across, .15 * (1 - bent) ** 2 + 1e-6);
    for (const [bone, y] of [[yoke, down], [neck, up]] as const) {
      const x = bolt.clone().addScaledVector(y, -bolt.dot(y)).normalize();
      bone.position.copy(at);
      bone.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
    }
  }
}

/** What all robots share: one shape and one material, so that a robot is drawn in one go. */
/** A cool light from behind and above, which only the robots catch: it draws their edges, and is added in the shader as a real lamp would light the table as well. */
const RIM = `#include <emissivemap_fragment>
  float edge = 1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), above = dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  totalEmissiveRadiance += vec3(.55, .72, .9) * rim * edge * edge * smoothstep(-.9, .7, above);`;
export class RobotLook {
  /** How strong the light on the edges is. */
  readonly rim: { value: number };
  readonly geometry: BufferGeometry;
  readonly material: MeshStandardMaterial;
  constructor(rim = 0, readonly hold?: Hold) {
    this.rim = { value: rim };
    const parts = partsOf(hold), paints = Object.values(PAINTS);
    this.geometry = joined(parts, [...BONES, ...hold?.bones ?? []]);
    parts.forEach(p => p.geometry.dispose());
    const strip = (texels: number[][]) => { const t = new DataTexture(new Uint8Array(texels.flat()), paints.length, 1); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; };
    const map = strip(paints.map(([color]) => [color >> 16, color >> 8 & 255, color & 255, 255])), rough = strip(paints.map(([, metal, r]) => [0, Math.round(r * 255), Math.round(metal * 255), 255]));
    map.colorSpace = SRGBColorSpace;
    this.material = new MeshStandardMaterial({ color: new Color(0xffffff), map, roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1 });
    this.material.onBeforeCompile = shader => {
      shader.uniforms.rim = this.rim;
      shader.fragmentShader = 'uniform float rim;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', RIM);
    };
  }
  /** A piece of the rail on the ceiling. Who asks for it disposes of its shape. */
  rail(track: Track): Mesh { const parts = railOf(track), rail = new Mesh(joined(parts), this.material); parts.forEach(p => p.geometry.dispose()); rail.castShadow = true; return rail; }
  dispose() { this.geometry.dispose(); this.material.map?.dispose(); this.material.roughnessMap?.dispose(); this.material.dispose(); }
}
export class Robot {
  readonly group = new Group();
  readonly rig: Rig;
  private skin: SkinnedMesh;
  constructor(look: RobotLook, readonly screen: Screen, hand = 1) {
    this.rig = new Rig(hand, look.hold);
    const names = [...BONES, ...look.hold?.bones ?? []];
    this.skin = new SkinnedMesh(look.geometry, look.material);
    // The parts are kept in the space of their bones already.
    this.skin.bind(new Skeleton(names.map(b => this.rig.bones[b]!), names.map(() => new Matrix4())), new Matrix4());
    this.skin.boundingSphere = new Sphere(new Vector3(0, 0, .5), 7.5);
    this.skin.castShadow = true;
    this.rig.bones.body!.add(screen.group);
    this.group.add(this.rig.root, this.skin);
  }
  dispose() { this.skin.skeleton.dispose(); this.screen.dispose(); }
}
