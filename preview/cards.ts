import * as THREE from 'three';
import { gripFor, PALM, workSlide } from '../src/robot/arm';
import { clamp, ease, over, rest, type ArmPose, type Pose } from '../src/robot/motion';
import type { Rig } from '../src/robot/robot';
import { CUP } from '../src/robot/shape';
import { TABLE } from './seats';

/** A trial of how a robot handles playing cards: one hand holds them as a fan, and the other one moves a card with its suction cup. The game does not use it. */
const CARD = { w: .56, h: .78, d: .008, round: .045 } as const, FAN = 7, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const STACK = V(1.35, TABLE.top, 2.35), GOAL = V(.3, TABLE.top, 3.15), LEFT = rest.arms.left, RIGHT = rest.arms.right;
/** The hand stands up and pinches the lower end of the cards, which face the robot. */
const held = (wrist: THREE.Vector3, forward: number): ArmPose => ({ ...LEFT, wrist, forward, open: gripFor(.02), slide: 0 });
const CLOSED = held(LEFT.wrist, 0), READY = { ...held(V(1.5, -2.02, 1.75), 2.75), out: 2.6 };
/** The hand hangs over a card so that the cup, all the way out, just touches it. */
const above = (at: THREE.Vector3, hand: number, rise: number, cup: number, open: number): ArmPose => { const wrist = at.clone().add(V(0, CARD.d + (PALM + CUP.lip + CUP.travel) * hand + rise, 0)); return { ...RIGHT, wrist, open, cup, slide: workSlide(wrist, RIGHT.out) }; };

export type Trial = Readonly<{ pose: Pose; /** How far the fan is open. */ spread: number; /** The card that moves: on its stack, in the hand, or on the table. */ card: 'stack' | 'hand' | 'table' | null }>;
export const FAN_LENGTH = 5.2, CARRY_LENGTH = 5;
/** Lifts closed cards, opens them to a fan, looks at them, and the other way round. */
export function fan(t: number): Trial {
  const up = ease(t / 1.3) * (1 - ease((t - FAN_LENGTH + 1.3) / 1.3)), spread = ease((t - 1.1) / .7) * (1 - ease((t - FAN_LENGTH + 1.8) / .7));
  const left = over(CLOSED, READY, up, false);
  const look = spread * Math.sin((t - 1.8) * 2.6);
  return { pose: { ...rest, pitch: .05 * up, yaw: -.03 * up, arms: { right: RIGHT, left: { ...left, open: CLOSED.open } }, eyes: { happy: 0, gaze: -14 * up + 10 * look, y: 12 * up } }, spread, card: null };
}
/** Takes a card from the stack with the cup, and puts it on the table, while the other hand holds the fan. */
export function carryCard(t: number, hand: number): Trial {
  const wide = 1.5, hover = (at: THREE.Vector3) => above(at, hand, .22, 1, wide), steps: readonly (readonly [number, (s: number) => ArmPose])[] = [
    [1.2, s => over(RIGHT, hover(STACK), s, true)], [.3, s => above(STACK, hand, .22 * (1 - ease(s)), 1, wide)], [.2, () => above(STACK, hand, 0, 1, wide)],
    [1.2, s => { const rise = ease(Math.min(s, 1 - s) / .4); return above(STACK.clone().lerp(GOAL, ease((s - .1) / .8)), hand, .45 * rise, 1, wide); }],
    [.2, () => above(GOAL, hand, 0, 1, wide)], [.3, s => above(GOAL, hand, .22 * ease(s), 1, wide)], [1.2, s => over(hover(GOAL), RIGHT, s, false)],
  ];
  let left = Math.max(0, t), i = 0;
  while (i < steps.length && left >= steps[i]![0]) left -= steps[i++]![0];
  const right = i < steps.length ? steps[i]![1](left / steps[i]![0]) : RIGHT, busy = ease(t / 1) * (1 - ease((t - 3.6) / 1));
  return { pose: { ...rest, pitch: .04 * busy, yaw: -.05 * busy, swing: -.03 * busy, arms: { right, left: READY }, eyes: { happy: 0, gaze: (16 - 14 * clamp((t - 1.7) / 1.2)) * busy, y: 12 * busy } }, spread: 1, card: i < 2 ? 'stack' : i < 4 ? 'hand' : 'table' };
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
/** Draws one of the four suits around a middle, `r` high and wide. */
function suit(c: CanvasRenderingContext2D, which: number, x: number, y: number, r: number) {
  const dot = (dx: number, dy: number, s: number) => { c.moveTo(x + (dx + s) * r, y + dy * r); c.arc(x + dx * r, y + dy * r, s * r, 0, 7); };
  const foot = () => { c.moveTo(x, y + .1 * r); c.lineTo(x + .28 * r, y + .95 * r); c.lineTo(x - .28 * r, y + .95 * r); };
  c.beginPath();
  if (which === 1) { c.moveTo(x, y - r); c.lineTo(x + .72 * r, y); c.lineTo(x, y + r); c.lineTo(x - .72 * r, y); }
  else if (which === 3) { dot(0, -.48, .42); dot(-.48, .18, .42); dot(.48, .18, .42); foot(); }
  else { const f = which ? 1 : -1; c.moveTo(x, y + f * .95 * r); c.bezierCurveTo(x - 1.5 * r, y - f * .1 * r, x - .75 * r, y - f * 1.25 * r, x, y - f * .45 * r); c.bezierCurveTo(x + .75 * r, y - f * 1.25 * r, x + 1.5 * r, y - f * .1 * r, x, y + f * .95 * r); if (!which) foot(); }
  c.fill();
}
/** The face of a card: 0 to 12 are spades, then diamonds, hearts and clubs. No number is the back. */
function paint(id: number | null): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width: 224, height: 312 }), c = canvas.getContext('2d')!;
  c.fillStyle = id === null ? '#1d5363' : '#fbfaf5'; c.fillRect(0, 0, 224, 312);
  if (id === null) {
    c.strokeStyle = '#8fe0ee'; c.lineWidth = 5; c.strokeRect(16, 16, 192, 280); c.lineWidth = 2;
    for (let i = -10; i < 20; i++) for (const s of [1, -1]) { c.save(); c.beginPath(); c.rect(24, 24, 176, 264); c.clip(); c.beginPath(); c.moveTo(112 + s * (i * 28 - 270), 24); c.lineTo(112 + s * (i * 28 - 6), 288); c.stroke(); c.restore(); }
  } else {
    const which = Math.floor(id / 13), rank = RANKS[id % 13]!;
    c.fillStyle = which === 1 || which === 2 ? '#c4262e' : '#15181d'; c.font = '700 54px system-ui'; c.textAlign = 'center';
    suit(c, which, 112, 168, 52);
    for (const turn of [0, 1]) { c.save(); if (turn) { c.translate(224, 312); c.rotate(Math.PI); } c.fillText(rank, 36, 58, 52); suit(c, which, 36, 88, 18); c.restore(); }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
/** A flat card around its middle, with its face toward +z. */
function shapes() {
  const s = new THREE.Shape(), { w, h, d, round: r } = CARD, x = w / 2, y = h / 2;
  s.moveTo(r - x, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, r - y); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(r - x, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, r - y); s.quadraticCurveTo(-x, -y, r - x, -y);
  const face = new THREE.ShapeGeometry(s, 6), uv = face.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + .5, uv.getY(i) / h + .5);
  return { face, edge: new THREE.ExtrudeGeometry(s, { depth: d * .9, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -d * .45) };
}
/** The cards of the trial, and a piece of the table under them. */
export class Cards {
  readonly group = new THREE.Group();
  private fan: THREE.Group[];
  private moved: THREE.Group;
  private table = new THREE.Group();
  constructor() {
    const { face, edge } = shapes(), paper = new THREE.MeshStandardMaterial({ color: '#8d8a82', roughness: .8, envMapIntensity: .4 }), back = new THREE.MeshStandardMaterial({ map: paint(null), color: '#9a9a9a', roughness: .6, envMapIntensity: .4 });
    const card = (id: number) => {
      const one = new THREE.Group(), front = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: paint(id), color: '#9a9a9a', roughness: .6, envMapIntensity: .4 })), other = new THREE.Mesh(face, back);
      front.position.z = CARD.d / 2; other.position.z = -CARD.d / 2; other.rotation.y = Math.PI;
      one.add(front, other, new THREE.Mesh(edge, paper));
      return one;
    };
    this.fan = [3, 9, 16, 24, 31, 38, 50].map(card);
    this.moved = card(6);
    const lie = (id: number, x: number, y: number, z: number, turn = 0) => { const one = card(id); one.position.set(x, TABLE.top + CARD.d * (y + .5), z); one.rotation.set(-Math.PI / 2, 0, turn); this.table.add(one); };
    [20, 46, 12, 29].forEach((id, i) => lie(id, STACK.x, i - 4, STACK.z, .02 * (i - 2)));
    [19, 32, 45].forEach((id, i) => lie(id, GOAL.x - (i + 1) * .62, 0, GOAL.z));
    const felt = new THREE.Mesh(new THREE.BoxGeometry(6.2, .1, 2.9), new THREE.MeshStandardMaterial({ color: '#12402b', roughness: .95, envMapIntensity: .4 }));
    felt.position.set(0, TABLE.top - .052 - 4 * CARD.d, 2.75);
    this.table.add(felt);
    this.group.add(...this.fan, this.moved, this.table);
  }
  /** Puts the cards where the hands are. */
  show(trial: Trial | null, rig: Rig) {
    this.group.visible = trial !== null;
    if (!trial) return;
    rig.root.updateMatrixWorld(true);
    const hand = rig.bones['left.hand']!, middle = (FAN - 1) / 2;
    this.fan.forEach((one, i) => {
      const turn = (i - middle) * .2 * trial.spread, pinch = hand.localToWorld(V(0, -.5, 0));
      // The cards hang on the tips of the fingers, each so that its corner with the number stays in the robot's sight, and turn around the place where they are held.
      hand.getWorldQuaternion(one.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), turn + Math.PI));
      one.position.copy(V(0, CARD.h / 2 - .1, (middle - i) * CARD.d)).applyQuaternion(one.quaternion).add(pinch);
    });
    this.moved.visible = this.table.visible = trial.card !== null;
    const at = trial.card === 'hand' ? rig.bones['right.cup']!.localToWorld(V(0, -CUP.lip, 0)).sub(V(0, CARD.d / 2, 0)) : (trial.card === 'table' ? GOAL : STACK).clone().add(V(0, CARD.d / 2, 0));
    this.moved.position.copy(at);
    this.moved.rotation.set(-Math.PI / 2, 0, 0);
  }
}
