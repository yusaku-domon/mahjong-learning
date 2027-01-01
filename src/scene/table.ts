import * as THREE from 'three';
import { displayHand, type Game, type Seat } from '../core/game';
import { SEATS, handPose, riverPose, wallPose, type Point } from './layout';
import { TileMaterials, tileGeometry, TILE_SIZE } from './tiles';
import { SeatAvatars } from './avatars';

type Pose = { position: THREE.Vector3; rotation: THREE.Quaternion; scale: THREE.Vector3 };
type TileGroup = THREE.Group;
type Moving = { source: TileGroup; target: TileGroup; from: Pose; to: Pose; started: number; duration: number; resolve: (ok:boolean)=>void; reveal: boolean };
const vec = (p: Point) => new THREE.Vector3(...p);
const up = new THREE.Vector3(0,1,0);
const right = new THREE.Vector3(1,0,0);
function pose(position: Point, angle: number, flat: boolean, size: readonly [number,number,number]): Pose {
  const rotation = new THREE.Quaternion().setFromAxisAngle(up, angle);
  if (flat) rotation.multiply(new THREE.Quaternion().setFromAxisAngle(right, -Math.PI/2));
  return {
    position: vec(position), rotation,
    scale: new THREE.Vector3(size[0]/TILE_SIZE[0],size[1]/TILE_SIZE[1],size[2]/TILE_SIZE[2]),
  };
}
const STANDING = [.282,.47,.17] as const;
const OTHER = [.245,.41,.13] as const;
// Dimensions before the -90° pitch of a flat tile.
const FLAT = [.215,.27,.08] as const;
const WALL = [.193,.22,.071] as const;

function noiseTexture(base: [number,number,number], wood: boolean): THREE.CanvasTexture {
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d')!,im=g.createImageData(256,256);
  let seed=391;
  for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const rnd=(seed>>>24)/255-.5;
    const v=wood ? Math.sin(y*.48+Math.sin(x*.036)*2)*9+Math.sin(y*1.8+x*.012)*3+rnd*5
      : rnd*15+((x+y)%2 ? 2 : -2);
    const i=(y*256+x)*4;
    for(let k=0;k<3;k++) im.data[i+k]=Math.max(0,Math.min(255,base[k]!+v));
    im.data[i+3]=255;
  }
  g.putImageData(im,0,0);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(wood?2:7,wood?2:7);return tex;
}
function applyPose(g: TileGroup, p: Pose) {
  g.position.copy(p.position);g.quaternion.copy(p.rotation);g.scale.copy(p.scale);
}
function capture(g: TileGroup): Pose {
  return {position:g.position.clone(),rotation:g.quaternion.clone(),scale:g.scale.clone()};
}
function selectionOutline(): THREE.Group {
  const group=new THREE.Group();
  const material=new THREE.MeshBasicMaterial({color:0x00d9ff,toneMapped:false});
  const edge=new THREE.CylinderGeometry(.009,.009,1,8);
  const corner=new THREE.SphereGeometry(.009,8,6);
  const points:THREE.Vector3[]=[];
  for(let i=0;i<8;i++){
    const p=new THREE.Vector3((i&1) ? .1425 : -.1425,(i&2) ? .2365 : -.2365,(i&4) ? .087 : -.087);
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
export class TableScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(65, 1, .05, 40);
  private avatars = new SeatAvatars();
  private outline = selectionOutline();
  private tileRoot = new THREE.Group();
  private tiles = new Map<string,TileGroup>();
  private geometry = tileGeometry();
  private materials = new TileMaterials();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private moving: Moving | null = null;
  private frame = 0;
  private observer: ResizeObserver;
  private resources: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  private labels: HTMLElement[];
  private lookX = 0;
  private lookY = 0;
  private dirty = true;

  constructor(private canvas: HTMLCanvasElement, labels: HTMLElement[]) {
    this.labels=labels;
    this.renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.25;
    this.scene.background=new THREE.Color(0x182921);
    this.scene.add(new THREE.HemisphereLight(0xd9edda,0x3b3928,2.1));
    const sun=new THREE.DirectionalLight(0xffe5b3,3.1);
    sun.position.set(-3.5,8,5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
    sun.shadow.camera.left=-5;sun.shadow.camera.right=5;sun.shadow.camera.top=5;sun.shadow.camera.bottom=-5;
    sun.shadow.bias=-.0003;sun.shadow.normalBias=.015;this.scene.add(sun);
    const fill=new THREE.DirectionalLight(0xb9e1db,1.0);fill.position.set(4,4,-4);this.scene.add(fill);
    this.makeTable();this.scene.add(this.tileRoot);this.scene.add(this.avatars.group,this.outline);this.outline.visible=false;
    this.setView(0,0);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);
    this.resize();this.frame=requestAnimationFrame(this.loop);
  }
  private makeTable() {
    const felt=noiseTexture([42,107,79],false),wood=noiseTexture([119,76,43],true);
    const feltMat=new THREE.MeshStandardMaterial({map:felt,roughness:.94});
    const woodMat=new THREE.MeshStandardMaterial({map:wood,roughness:.38});
    const trim=new THREE.MeshStandardMaterial({color:0xb18a55,roughness:.34,metalness:.35});
    const center=new THREE.MeshStandardMaterial({color:0x24523d,roughness:.72});
    const addBox=(w:number,h:number,d:number,y:number,mat:THREE.Material,r:number)=>{
      const geo=new THREE.BoxGeometry(w,h,d,1,1,1);
      const mesh=new THREE.Mesh(geo,mat);mesh.position.y=y;mesh.receiveShadow=true;mesh.castShadow=true;
      this.scene.add(mesh);this.resources.push(geo);return mesh;
    };
    addBox(5.3,.22,5.3,-.23,woodMat,0);
    addBox(5.27,.018,5.27,-.11,trim,0);
    addBox(5.23,.085,5.23,-.065,woodMat,0);
    addBox(4.84,.032,4.84,-.016,feltMat,0);
    addBox(.84,.018,.84,.004,trim,0);
    addBox(.80,.02,.80,.015,center,0);
    // Small inset border around the playing surface.
    for (const s of [-1,1]) {
      const a=addBox(4.78,.004,.012,.002,trim,0);a.position.z=s*2.39;
      const b=addBox(.012,.004,4.78,.002,trim,0);b.position.x=s*2.39;
    }
    this.resources.push(felt,wood,feltMat,woodMat,trim,center);
  }
  private resize() {
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h)return;
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.dirty=true;
  }
  setView(x:number,y:number) {
    this.lookX=Math.max(-.25,Math.min(.25,x));this.lookY=Math.max(-.2,Math.min(.2,y));
    this.camera.position.set(this.lookX*.5,1.72+this.lookY*.3,4.4);
    this.camera.lookAt(this.lookX*2,.1+this.lookY*.5,-.1);
    this.camera.updateMatrixWorld();this.dirty=true;
  }
  private makeTile(key:string, kind:number|null, p:Pose, ownId?:number) {
    const g=new THREE.Group();
    const m=new THREE.Mesh(this.geometry,this.materials.materials(kind));
    m.castShadow=true;m.receiveShadow=true;
    if(ownId!==undefined)m.userData.tileId=ownId;
    g.add(m);applyPose(g,p);this.tileRoot.add(g);this.tiles.set(key,g);
  }
  sync(game:Game, selected:number|null) {
    this.tileRoot.clear();this.tiles.clear();this.outline.visible=false;
    if(selected!==null && game.players[0]!.hand.some(t=>t.id===selected)){
      const q=handPose(game,0,selected,selected);
      this.outline.position.set(...q.position);this.outline.visible=true;
    }
    for(let slot=game.wallOffset;slot<136;slot++){
      const q=wallPose(slot),indicator=slot===122;
      // The back is the front face of a face-down tile.
      this.makeTile('wall-'+slot,indicator?game.dead[0]!.kind:null,pose(q.position,q.angle,true,WALL));
    }
    for(const seat of SEATS) {
      for(const t of displayHand(game,seat)){
        const q=handPose(game,seat,t.id,selected);
        this.makeTile('hand-'+t.id,seat===0?t.kind:null,pose(q.position,q.angle,false,seat===0?STANDING:OTHER),seat===0?t.id:undefined);
      }
      game.players[seat]!.river.forEach((t,i)=>{
        const q=riverPose(seat,i);
        this.makeTile('river-'+seat+'-'+i,t.kind,pose(q.position,q.angle,true,FLAT));
      });
    }
    this.dirty=true;
  }
  snapshot(key:string): TileGroup | undefined {
    return this.tiles.get(key)?.clone(true);
  }
  animate(source:TileGroup|undefined, destination:string, reveal=false): Promise<boolean> {
    this.cancelAnimation();
    const target=this.tiles.get(destination);
    if(!source||!target||window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve(true);
    const from=capture(source),to=capture(target),copy=target.clone(true);
    target.visible=false;this.scene.add(source,copy);applyPose(source,from);applyPose(copy,from);
    return new Promise(resolve=>{
      this.moving={source,target:copy,from,to,started:performance.now(),duration:420,resolve,reveal};
      copy.visible=!reveal;source.visible=reveal;
      // Store the destination separately so cancellation can restore it.
      target.visible=true;target.visible=false;
      copy.userData.destination=target;source.userData.destination=target;
      this.dirty=true;
    });
  }
  cancelAnimation() {
    if(!this.moving)return;
    const m=this.moving;
    const original=m.target.userData.destination as TileGroup|undefined;
    if(original)original.visible=true;
    this.scene.remove(m.source,m.target);this.moving=null;m.resolve(false);this.dirty=true;
  }
  playAvatar(seat:Seat){
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)this.avatars.play(seat);
  }
  private loop = (now:number) => {
    if(this.avatars.update(now))this.dirty=true;
    if(this.moving) {
      const m=this.moving,u=Math.min(1,(now-m.started)/m.duration),e=u*u*(3-2*u);
      const p=m.from.position.clone().lerp(m.to.position,e);p.y+=Math.sin(Math.PI*u)*.23;
      const q=m.from.rotation.clone().slerp(m.to.rotation,e),s=m.from.scale.clone().lerp(m.to.scale,e);
      for(const g of [m.source,m.target]){g.position.copy(p);g.quaternion.copy(q);g.scale.copy(s);}
      m.source.visible=m.reveal && u<.32;m.target.visible=!m.source.visible;
      this.dirty=true;
      if(u>=1){const dest=m.target.userData.destination as TileGroup|undefined;if(dest)dest.visible=true;
        this.scene.remove(m.source,m.target);this.moving=null;m.resolve(true);}
    }
    if(this.dirty){this.renderer.render(this.scene,this.camera);this.positionLabels();this.dirty=false;}
    this.frame=requestAnimationFrame(this.loop);
  };
  private positionLabels() {
    for(let i=1;i<4;i++){
      const seat=i as Seat, p=vec([0,0,0]);
      const a=seat*Math.PI/2;p.set(Math.sin(a)*3.03,2.02,Math.cos(a)*3.03).project(this.camera);
      const el=this.labels[i-1];if(!el)continue;
      el.style.left=`${Math.max(5,Math.min(95,(p.x+1)*50))}%`;
      el.style.top=`${Math.max(5,Math.min(95,(-p.y+1)*50))}%`;
    }
  }
  pick(clientX:number,clientY:number): number|null {
    const r=this.canvas.getBoundingClientRect();
    this.pointer.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);
    this.raycaster.setFromCamera(this.pointer,this.camera);
    const hits=this.raycaster.intersectObjects(this.tileRoot.children,true);
    for(const h of hits)if(typeof h.object.userData.tileId==='number')return h.object.userData.tileId as number;
    return null;
  }
  dispose() {
    this.cancelAnimation();cancelAnimationFrame(this.frame);this.observer.disconnect();
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
    this.outline.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);materials.add(o.material as THREE.Material);}});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.avatars.dispose();
    this.geometry.dispose();this.materials.dispose();this.resources.forEach(r=>r.dispose());this.renderer.dispose();
  }
}
