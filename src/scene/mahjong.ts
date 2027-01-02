import * as THREE from 'three';
import { DEAD_WALL, displayHand, doraIndicators, emptied, faceOf, isOpen, type Game, type Seat, type Tile } from '../core/game';
import { DicePair, ROLL_MS } from './dice';
import { pose, REACH } from './flight';
import { handPose, INDICATOR_SLOT, isIndicator, meldPoses, opening, riverPose, SEATS, SMALL, wallPose } from './layout';
import type { TableScene } from './table';

function selectionOutline(): THREE.Group {
  const group=new THREE.Group();
  const material=new THREE.MeshBasicMaterial({color:0x00d9ff,toneMapped:false});
  const edge=new THREE.CylinderGeometry(.009,.009,1,8);
  const corner=new THREE.SphereGeometry(.009,8,6);
  const points:THREE.Vector3[]=[];
  for(let i=0;i<8;i++){
    const p=new THREE.Vector3((i&1) ? .158 : -.158,(i&2) ? .208 : -.208,(i&4) ? .129 : -.129);
    points.push(p);
    const joint=new THREE.Mesh(corner,material);joint.position.copy(p);group.add(joint);
  }
  const axis=new THREE.Vector3(0,1,0);
  for(let i=0;i<8;i++) for(const bit of [1,2,4]){
    if(i&bit)continue;
    const a=points[i]!,b=points[i|bit]!,direction=b.clone().sub(a);
    const line=new THREE.Mesh(edge,material);
    line.position.copy(a).add(b).multiplyScalar(.5);
    line.scale.y=direction.length();
    line.quaternion.setFromUnitVectors(axis,direction.normalize());
    group.add(line);
  }
  return group;
}
/** Shows a hand of mahjong on the table: the wall, the dice, and the tiles of everybody. */
export class MahjongScene {
  private outline = selectionOutline();
  private dice = new DicePair();
  constructor(private table: TableScene) { table.add(this.dice.group); this.dice.group.visible = false; }
  /** Whether there is a match on the table, and not the home page before it. */
  set playing(on: boolean) { if (this.table.room.light(on)) this.table.paint(); }
  /** Puts on the table what only mahjong needs, or takes it away. */
  set there(on: boolean) { this.table.room.forMahjong = on; this.dice.group.visible &&= on; }
  sync(game: Game, selected: number | null) {
    this.table.room.show(game);
    // A tile keeps its number when it goes from a hand or a river to a called set.
    const { table } = this, before = new Map(table.keys.map(key => [key.replace(/^(hand|river|meld)/, 'tile'), { key, pose: table.poseOf(key)! }]));
    this.clear();
    this.dice.group.visible = true;
    this.dice.at(game.dice, 1);
    const start = opening(game), chosen = game.players[0]!.hand.find(t => t.id === selected)?.kind, doras = doraIndicators(game), gone = new Set(emptied(game).map(i => DEAD_WALL + i));
    const alike = (kind: number) => kind === chosen ? table.materials.alike : undefined;
    for (let slot = game.wallOffset; slot < 136; slot++) {
      if (gone.has(slot)) continue;
      const key = 'wall-' + slot, dora = isIndicator(slot, doras.length) ? doras[(INDICATOR_SLOT - slot) / 2]! : null;
      table.put(key, dora && faceOf(dora), pose(wallPose(slot, start, doras.length), SMALL), dora === null ? undefined : alike(dora.kind));
      // An indicator of a kan is turned over.
      const from = before.get(key)?.pose;
      if (dora !== null && from && from.rotation.angleTo(table.poseOf(key)!.rotation) > 1) void table.fly(from, key, { duration: 320, arc: .22 });
    }
    const { last } = game;
    for (const seat of SEATS) {
      for (const t of displayHand(game, seat)) {
        const own = seat === 0, key = 'hand-' + t.id;
        table.put(key, own || isOpen(game, seat) ? faceOf(t) : null, pose(handPose(game, seat, t.id, selected), own ? 1 : SMALL));
        if (own && t.id === selected) table.dress(key, this.outline);
        // The tiles of a hand close the gap, or rise when they are chosen.
        const from = before.get('tile-' + t.id)?.pose, to = table.poseOf(key)!;
        if (from && from.position.distanceTo(to.position) > .002) {
          // One that goes far to the left is lifted over the others.
          const way = to.position.x - from.position.x, far = own && Math.abs(way) > .5;
          void table.fly(from, key, far ? { duration: 340, arc: way < 0 ? .46 : .02 } : { duration: 130, arc: 0 });
        }
      }
      // A robot takes the claimed tile, or one of its own, and the others come along.
      const sets = meldPoses(game, seat), moved = sets.filter(({ id }) => { const was = before.get('tile-' + id); return was && !was.key.startsWith('meld'); });
      const lead = seat === 0 ? undefined : moved.find(({ id }) => before.get('tile-' + id)!.key.startsWith('river')) ?? moved[0];
      for (const { id, kind, red, place, size } of sets) {
        const key = 'meld-' + id, from = before.get('tile-' + id);
        table.put(key, kind === null ? null : faceOf({ kind, ...(red && { red }) }), pose(place, size), kind === null ? undefined : alike(kind));
        if (from && from.pose.position.distanceTo(table.poseOf(key)!.position) > .002) void table.fly(from.pose, key, from.key === key ? { duration: 130, arc: 0 } : { duration: 380, arc: .34, ...(lead && (lead.id === id ? { by: seat } : { delay: REACH * table.pace })) });
      }
      const { river, riichi } = game.players[seat]!;
      river.forEach((t, i) => table.put('river-' + t.id, faceOf(t), pose(riverPose(seat, i, t.id, riichi?.at), SMALL),
        alike(t.kind) ?? (last?.seat === seat && last.index === i ? table.materials.latest : undefined)));
    }
    table.paint();
  }
  /** The whole wall, before the dice. */
  setUp(game: Game) {
    const { table } = this;
    table.room.show(game, true);
    this.clear();
    this.dice.group.visible = false;
    const start = opening(game);
    for (let slot = 0; slot < 136; slot++) {
      const place = wallPose(slot, start);
      table.put('wall-' + slot, slot === INDICATOR_SLOT ? faceOf(doraIndicators(game)[0]!) : null, pose({ ...place, lean: Math.PI / 2 }, SMALL));
    }
    table.paint();
  }
  rollDice(numbers: Game['dice']): Promise<void> {
    this.dice.group.visible = true;
    return this.table.run(ROLL_MS, u => this.dice.at(numbers, u));
  }
  /** Lifts or lowers a pile of the wall, to count it. */
  lift(slot: number, height: number) {
    for (const key of ['wall-' + slot, 'wall-' + (slot + 1)]) {
      const from = this.table.poseOf(key);
      if (!from) continue;
      this.table.place(key, { ...from, position: from.position.clone().setY(from.position.y + height) });
      void this.table.fly(from, key, { duration: 90, arc: 0 });
    }
  }
  /** Turns the dora indicator over. */
  turnIndicator(game: Game): Promise<void> {
    const key = 'wall-' + INDICATOR_SLOT, from = this.table.poseOf(key);
    if (!from) return Promise.resolve();
    this.table.place(key, { ...from, rotation: pose(wallPose(INDICATOR_SLOT, opening(game)), SMALL).rotation });
    return this.table.fly(from, key, { duration: 320, arc: .22 });
  }
  /** Brings tiles from the wall to the places of a hand. `places` are the tiles that will stand there in the end. */
  async take(game: Game, seat: Seat, slots: readonly number[], tiles: readonly Tile[], places: readonly number[]): Promise<void> {
    const { table } = this, wait = seat === 0 ? 0 : REACH;
    const flights = slots.map((slot, i) => {
      const from = table.poseOf('wall-' + slot), t = tiles[i]!, own = seat === 0;
      if (!from) return;
      table.remove('wall-' + slot);
      table.put('hand-' + t.id, own ? faceOf(t) : null, pose(handPose(game, seat, places[i]!), own ? 1 : SMALL));
      return table.fly(from, 'hand-' + t.id, { duration: 250, delay: wait + (seat === 0 ? Math.floor(i / 2) * 25 : 0), arc: .3 });
    });
    table.carried(seat, tiles.map(t => 'hand-' + t.id), wait);
    await Promise.all(flights);
  }
  private clear() {
    this.table.clear();
    this.outline.removeFromParent();
  }
}
