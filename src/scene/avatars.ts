import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type AvatarStyle='chibi'|'robot';
const up=new THREE.Vector3(0,1,0);
export class SeatAvatars {
 readonly group=new THREE.Group();
 private arms:THREE.Group[]=[];
 private active=new Map<number,number>();
 private geometries=new Set<THREE.BufferGeometry>();
 private materials=new Set<THREE.Material>();
 constructor(style:AvatarStyle='robot'){this.build(style);}
 setStyle(style:AvatarStyle){
  this.clear();this.group.clear();this.arms=[];this.active.clear();this.build(style);
 }
 private build(style:AvatarStyle){
  const shirts=[0x70a5ac,0xc48970,0x8e94c2];
  const skins=[0xf0c5a4,0xf5d4b8,0xdca78a];
  const hairs=[0x493a32,0x654538,0x393847];
  const material=(color:number)=>{const m=new THREE.MeshStandardMaterial({color,roughness:.8});this.materials.add(m);return m;};
  const sphere=new THREE.SphereGeometry(1,24,18);this.geometries.add(sphere);
  const shell=new RoundedBoxGeometry(1,1,1,3,.15);this.geometries.add(shell);
  const box=(parent:THREE.Group,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
   const o=new THREE.Mesh(shell,mat);o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;parent.add(o);return o;
  };
  const blob=(parent:THREE.Group,mat:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{
   const o=new THREE.Mesh(sphere,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;parent.add(o);return o;
  };
  const limb=(parent:THREE.Group,mat:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,r:number)=>{
   const o=new THREE.Mesh(sphere,mat),d=b.clone().sub(a);
   o.position.copy(a).add(b).multiplyScalar(.5);o.scale.set(r,d.length()/2+r*.55,r);
   o.quaternion.setFromUnitVectors(up,d.normalize());o.castShadow=true;parent.add(o);
  };
  for(let seat=1;seat<=3;seat++){
   const person=new THREE.Group(),angle=seat*Math.PI/2;
   person.position.set(Math.sin(angle)*3.03,0,Math.cos(angle)*3.03);
   person.rotation.y=Math.PI+angle;this.group.add(person);
   const shirt=material(shirts[seat-1]!),skin=material(skins[seat-1]!),hair=material(hairs[seat-1]!);
   const ink=material(0x34303a),accent=material(0xffe2a6);
   const metal=material(0x465562),light=material(0x69e8ff);light.emissive.setHex(0x19a9c6);light.emissiveIntensity=1.3;
   if(style==='chibi'){
    blob(person,shirt,0,.58,0,.37,.47,.21);
    blob(person,shirt,0,.89,0,.43,.16,.20);
    blob(person,skin,0,1.32,.025,.255,.285,.225);
    blob(person,hair,0,1.39,-.11,.27,.28,.18);
    const capGeo=new THREE.SphereGeometry(1,24,14,0,Math.PI*2,0,Math.PI*.49);this.geometries.add(capGeo);
    const cap=new THREE.Mesh(capGeo,hair);cap.position.set(0,1.39,0);cap.scale.set(.265,.25,.23);person.add(cap);
    if(seat===2)blob(person,hair,.16,1.59,-.10,.12,.12,.12);
    for(const side of [-1,1]){
     blob(person,ink,side*.095,1.33,.225,.028,.037,.018);
     blob(person,skin,side*.245,1.30,.01,.04,.06,.04);
    }
    const smile=blob(person,ink,0,1.22,.226,.043,.012,.012);
    smile.rotation.z=0;
   }else{
    box(person,shirt,0,.58,0,.72,.78,.38);
    box(person,metal,0,1.00,0,.19,.19,.18);
    box(person,shirt,0,1.32,.015,.53,.48,.43);
    box(person,ink,0,1.34,.233,.43,.23,.06);
    for(const side of [-1,1]){
     box(person,light,side*.105,1.35,.269,.065,.11,.025);
     box(person,metal,side*.28,1.32,0,.08,.18,.17);
    }
    box(person,metal,.14,1.61,-.06,.035,.20,.035);
    blob(person,light,.14,1.72,-.06,.048,.048,.048);
    box(person,metal,0,.70,.20,.32,.20,.04);
    for(let n=0;n<3;n++)box(person,light,-.09+n*.09,.70,.225,.045,.075,.02);
   }
   if(style==='chibi')blob(person,accent,0,.91,.18,.055,.045,.035);
   for(const side of [-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.33,.88,.015);person.add(arm);
    const elbow=new THREE.Vector3(side*.085,-.34,.23),wrist=new THREE.Vector3(side*.025,-.69,.55);
    if(style==='chibi'){
     limb(arm,shirt,new THREE.Vector3(),elbow,.115);
     limb(arm,shirt,elbow,wrist,.085);
     blob(arm,skin,wrist.x,wrist.y,wrist.z+.045,.10,.06,.13);
    }else{
     blob(arm,metal,0,0,0,.13,.13,.13);
     for(const [a,b,width] of [[new THREE.Vector3(),elbow,.17],[elbow,wrist,.14]] as const){
      const d=b.clone().sub(a),mid=a.clone().add(b).multiplyScalar(.5);
      const segment=box(arm,shirt,mid.x,mid.y,mid.z,width,d.length()*.90,width);
      segment.quaternion.setFromUnitVectors(up,d.normalize());
     }
     blob(arm,metal,elbow.x,elbow.y,elbow.z,.095,.095,.095);
     box(arm,metal,wrist.x,wrist.y,wrist.z+.04,.17,.10,.22);
     for(const finger of [-1,1])box(arm,accent,wrist.x+finger*.045,wrist.y,wrist.z+.16,.065,.065,.10);
    }
    this.arms.push(arm);
   }
  }
 }
 play(seat:number){if(seat>=1&&seat<=3)this.active.set(seat,performance.now());}
 update(now:number):boolean{
  if(!this.active.size)return false;
  for(const [seat,start] of this.active){
   const t=Math.min(1,(now-start)/1100),arm=this.arms[(seat-1)*2+1]!;
   arm.rotation.x=-Math.sin(t*Math.PI)*.65;arm.rotation.z=-Math.sin(t*Math.PI)*.10;
   if(t>=1)this.active.delete(seat);
  }
  return true;
 }
 private clear(){this.geometries.forEach(g=>g.dispose());this.materials.forEach(m=>m.dispose());this.geometries.clear();this.materials.clear();}
 dispose(){this.clear();}
}
