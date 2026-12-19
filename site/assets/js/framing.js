import * as THREE from "../vendor/three.module.js";

// 共用成盒基准：毫米转换为场景单位，正面朝 +Z，Y 为高度。
export const viewDir = new THREE.Vector3(.52,.39,.82).normalize();
const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),viewDir).normalize();
const up = new THREE.Vector3().crossVectors(viewDir,right);
export function boxFrame(c, scale=.02, frontOrigin=false){
  const drawer=c.geometry.style==="DRW", sleeve=c.geometry.derived.sleeveInner;
  const w=scale*(drawer?sleeve.L+c.material.caliperMm:c.inside.L);
  const h=scale*(drawer?sleeve.H+c.material.caliperMm:c.inside.H);
  const d=scale*(drawer?sleeve.D:c.inside.W);
  const target=new THREE.Vector3(0,h/2,frontOrigin&&!drawer?-d/2:0);
  const extent=v=>Math.abs(v.x)*w+Math.abs(v.y)*h+Math.abs(v.z)*d;
  const size=new THREE.Vector3(extent(right),extent(up),extent(viewDir));
  return {target,size,w,h,d};
}
export function fitDistance(size,camera,fill=.84){
  return size.z/2+Math.max(size.y,size.x/camera.aspect)/(2*fill*Math.tan(camera.fov*Math.PI/360));
}
export function aim(camera,target,distance){
  camera.position.copy(target).addScaledVector(viewDir,distance);
  camera.near=distance/40;camera.far=distance*10;
  camera.lookAt(target);camera.updateProjectionMatrix();
}
export function canvasSize(container,controls){
  const rect=container.getBoundingClientRect();
  const reserve=Math.ceil(controls?.offsetHeight||73)+4;
  return [Math.max(1,Math.floor(rect.width)),Math.max(1,Math.floor(rect.height-reserve))];
}
