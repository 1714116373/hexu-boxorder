import {makeContents} from "./contents.js";
import {stockInsideTone} from "./artwork.js";
import * as T from "../vendor/three.module.js";
import {printMaterials} from "./print3d.js";
import {viewDir,canvasSize,aim,fitDistance} from "./framing.js";
import {createRadial3D} from "./radial3d.js";

const rad=Math.PI/180;
function smooth(x,a=0,b=1){const v=Math.max(0,Math.min(1,(x-a)/(b-a)));return v*v*(3-2*v)}
const lerp=(a,b,k)=>a+(b-a)*k;
export function triangles(p){
  const vectors=arr=>arr.map(([x,y])=>new T.Vector2(x,y));
  return T.ShapeUtils.triangulateShape(vectors(p.poly),p.slot?[vectors(p.slot)]:[]);
}

// A single kinematic chain supplies assembly, opening and both sheet transitions.
export function giftRig(g){
 const d=g.derived, origin=new T.Vector3(g.bounds.width/2,g.bounds.height/2,0);
 const group=new T.Group(), nodes=new Map();
 const parts=g.parts.map(p=>{
   const j=p.joint,e=j?.edge,x=e?(e.x1+e.x2)/2:p.centroid[0],y=e?(e.y1+e.y2)/2:p.centroid[1];
   const parent=nodes.get(j?.parent),node=new T.Group();
   if(parent)node.position.set(x-parent.x,y-parent.y,0);
   (parent?.node||group).add(node);
   const item={...p,x,y,node};
   nodes.set(p.id,item);
   return item;
 });
 const lift=d.capH+Math.max(15,d.W*.36);
 function apply(f,o){
   const turn=smooth(f,0,.56),join=smooth(f,.52,.85);
   for(const p of parts){
     const j=p.joint,n=p.node;
     if(!j){
       const cap=p.id==="cap",k=g.style==="LID"?join:turn;
       n.rotation.x=(cap?-1:1)*Math.PI/2*turn;
       n.position.set(lerp(p.x,origin.x,k),lerp(p.y,origin.y+(cap?d.H/2+d.caliper:-d.H/2),turn),0);
       if(cap)n.position.y+=lift*turn*(1-smooth(f,.84,1)+o);
       continue;
     }
     const {axis,stage,deg}=j;
     let a=deg*smooth(f,.14,.48);
     if(stage==="tab"){
       a=deg*smooth(f,.22,.43);
       n.position.y=(j.edge.y1-nodes.get(j.parent).y)-Math.sign(j.edge.y1-nodes.get(j.parent).y)*d.caliper*smooth(f,.32,.58);
     }
     if(stage==="wall")a=deg*smooth(f,.35,.61);
     if(stage==="door")a=(deg-Math.sign(deg)*116*o)*smooth(f,.63,1);
     if(stage==="slope")a=(deg-Math.sign(deg)*94*o)*smooth(f,.58,.98);
     if(stage==="grip")a=deg*(1-o)*smooth(f,.68,1);
     n.rotation[axis]=a*rad;
   }
   group.updateMatrixWorld(true);
 }
 return {group,origin,offset:new T.Vector3(),parts,apply};
}
export function createGift3D(container,candidate,input,mode){
 const g=candidate.geometry;
 if(g.round)return createRadial3D(container,candidate,input,mode);
 const rig=giftRig(g),scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.01,100);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 const canvas=renderer.domElement,root=new T.Group(),fold=mode==="fold",live=mode==="live";
 const listeners=new AbortController(),on=(el,ev,fn)=>el.addEventListener(ev,fn,{signal:listeners.signal});
 let dirty=true,progress=fold?0:1,open=0,play=false,prev=0,zoom=1,drag,raf;
 const print=printMaterials(renderer,candidate,input,()=>{dirty=true});
 renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
 canvas.className=live?"live3d-canvas":fold?"fold3d-canvas":"box3d-canvas";
 canvas.style.cssText="display:block;touch-action:none;cursor:grab;position:absolute;top:0;left:0";
 container.append(canvas);
 const pivot=new T.Group();pivot.scale.setScalar(.02);pivot.position.copy(rig.origin).multiplyScalar(-.02);
 pivot.add(rig.group);root.add(pivot);scene.add(root);
 for(const p of rig.parts){
   const vs=p.poly.concat(p.slot||[]),xs=p.poly.map(v=>v[0]),ys=p.poly.map(v=>v[1]);
   const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
   const geo=new T.BufferGeometry();
   geo.setAttribute("position",new T.Float32BufferAttribute(vs.flatMap(([u,v])=>[u-p.x,v-p.y,0]),3));
   geo.setAttribute("uv",new T.Float32BufferAttribute(vs.flatMap(([u,v])=>[(u-x)/w,(v-y)/h]),2));
   geo.setIndex(triangles(p).flat());geo.computeVertexNormals();
    const front=print.face(p.id),inside=print.blank(stockInsideTone(input.stockTone));
   inside.side=T.BackSide;
   p.node.add(new T.Mesh(geo,front),new T.Mesh(geo,inside));
   p.node.add(new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:0x583e2c,transparent:true,opacity:.33})));
 }
 if(mode==="open"){
   const {group}=makeContents(input,.02);
   const size=new T.Box3().setFromObject(group).getSize(new T.Vector3());
   group.scale.setScalar(Math.min(1,.019*input.L/size.x,.019*input.W/size.z,.019*input.H/size.y));
   group.position.y=-g.derived.H*.01+.012;
   root.add(group);
   const key=new T.DirectionalLight(0xfff6e7,1.65);key.position.set(2,5,3);
   scene.add(key,new T.HemisphereLight(0xfffdf8,0xd0b392,1.65));
 }
 let ui,bar,label,value,button;
 if(!live){
   ui=document.createElement("div");ui.className="box3d-controls fold3d-controls";
   ui.innerHTML='<span class="box3d-content-tag fold-stage-label"></span><div class="box3d-controls-row"><button class="box3d-play fold-play" type="button">播放</button><label class="box3d-open-label"><span>'+(fold?'折叠':'开盒')+'</span><input class="box3d-open-range fold-range" type="range" min="0" max="100" step=".1" value="0" aria-label="演示进度"></label><span class="box3d-open-value fold-value">0%</span></div>';
   container.append(ui);bar=ui.querySelector("input");label=ui.firstChild;value=ui.querySelector(".fold-value");button=ui.querySelector("button");
   on(bar,"pointerdown",()=>{play=false;dirty=true});
   on(bar,"input",()=>{play=false;set(+bar.value/100)});
   on(button,"click",()=>{if(current()>=1)set(0);play=!play;prev=performance.now();dirty=true});
 }
 function current(){return fold?progress:open}
 function set(p){if(fold)progress=p;else open=p;dirty=true}
 const frames=[],center=new T.Vector3(),size=new T.Vector3(),box=new T.Box3();
 const up=new T.Vector3(0,1,0),right=new T.Vector3().crossVectors(up,viewDir).normalize();
 const basis=new T.Matrix4().makeBasis(right,new T.Vector3().crossVectors(viewDir,right),viewDir).transpose();
 const pts=rig.parts.map(p=>p.poly.map(([x,y])=>new T.Vector3(x-p.x,y-p.y,0)));
 const v=new T.Vector3();
 for(let i=0;i<=40;i++){
   rig.apply(fold?i/40:1,live||fold?0:i/40);
   box.makeEmpty();
   rig.parts.forEach((p,k)=>pts[k].forEach(pt=>box.expandByPoint(v.copy(pt).applyMatrix4(p.node.matrixWorld).sub(rig.origin).multiplyScalar(.02).applyMatrix4(basis))));
   frames.push({center:box.getCenter(new T.Vector3()).applyMatrix4(basis.clone().transpose()),size:box.getSize(new T.Vector3())});
   if(live)break;
 }
 function resize(){
   const [w,h]=canvasSize(container,ui);
   renderer.setSize(w,h);camera.aspect=w/h;dirty=true;
 }
 const ro=new ResizeObserver(resize);ro.observe(container);resize();
 function adjust(z){if(!z){root.rotation.set(0,0,0);zoom=1}else zoom=Math.max(.55,Math.min(2.5,zoom*z));dirty=true}
 on(canvas,"pointerdown",e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,root.rotation.y,root.rotation.x]});
 on(canvas,"pointermove",e=>{if(!drag)return;root.rotation.y=drag[2]+(e.clientX-drag[0])*.01;root.rotation.x=drag[3]+(e.clientY-drag[1])*.01;dirty=true});
 on(canvas,"lostpointercapture",()=>drag=null);
 on(canvas,"dblclick",()=>adjust(0));on(canvas,"wheel",e=>{e.preventDefault();adjust(Math.exp(-e.deltaY*.001))});
 function render(){
   rig.apply(progress,open);
   const k=live?0:current()*40;
   center.set(0,0,0);size.set(0,0,0);
   let sum=0;
   for(let i=0;i<frames.length;i++){
     const w=Math.exp(-((i-k)**2)/6);
     center.addScaledVector(frames[i].center,w);size.addScaledVector(frames[i].size,w);sum+=w;
   }
   center.divideScalar(sum).applyQuaternion(root.quaternion);size.divideScalar(sum);
   aim(camera,center,fitDistance(size,camera,.79)/zoom);
   if(ui){
     const pct=current()*100;bar.value=pct;value.textContent=Math.round(pct)+"%";
     button.textContent=play?"暂停":pct>=100?"重播":"播放";
     label.textContent=fold?(pct<12?"平铺纸板":pct<60?"折起盒壁":pct>=100?"组装完成":({LID:"套入天盖",GAT:"双扉合拢",GBL:"折起提手"})[g.style]):({LID:"提起天盖",GAT:"向两侧开门",GBL:"展开斜顶"})[g.style];
   }
   renderer.render(scene,camera);dirty=false;
 }
 function tick(now){
   if(play){set(Math.min(1,current()+Math.min(64,now-prev)/(fold?3800:1750)));prev=now;if(current()===1)play=false}
   if(dirty)render();raf=requestAnimationFrame(tick);
 }
 render();raf=requestAnimationFrame(tick);
 return {adjust,gift:true,setProgress(p){set(p);render()},paperSource(){play=false;return{camera,root,canvas,progress,open}},
 dispose(){cancelAnimationFrame(raf);ro.disconnect();listeners.abort();scene.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat()){m?.map?.dispose();m?.dispose()}});renderer.dispose();renderer.forceContextLoss();canvas.remove();ui?.remove()}};
}
