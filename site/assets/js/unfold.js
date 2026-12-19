import * as T from "../vendor/three.module.js";

import {giftRig,triangles} from "./gift3d.js";
const half=Math.PI/2;
const clamp=x=>Math.max(0,Math.min(1,x));
function ease(x,a=0,b=1){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const lerp=(a,b,t)=>a+(b-a)*t;

// Every hinge lives in the same millimetre coordinate system as its cutting file.
function hinges(candidate,source,mode){
 if(candidate.geometry.gift){
   const rig=giftRig(candidate.geometry);
   rig.pose=t=>rig.apply((mode==="fold"?source.progress:1)*(1-ease(t,.04,.99)),(source.open||0)*(1-ease(t,0,.4)));
   return rig;
 }
 const drawer=candidate.geometry.style==="DRW", parts={}, joints=[];
 const group=new T.Group();
 for(const part of candidate.geometry.parts){
   const xs=part.poly.map(p=>p[0]),ys=part.poly.map(p=>p[1]);
   const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),t=Math.max(...ys);
   parts[part.id]={...part,l,r,b,t,cx:(l+r)/2,cy:(b+t)/2,node:new T.Group()};
 }
 function join(id,parent,x,y){
   const a=parts[id],p=parts[parent];
   a.x=x;a.y=y;
   a.node.position.set(x-(p?.x||0),y-(p?.y||0),0);
   (p?.node||group).add(a.node);
   return a;
 }
 function hinge(id,parent,axis,sign,at,fn){
   const p=parts[parent];
   const a=join(id,parent,axis==="y"?at:p.cx,axis==="x"?at:p.cy);
   joints.push((t,k)=>{a.node.rotation[axis]=sign*half*fn(t,k)});
 }
 const anchor=drawer?parts["sleeve-front"]:parts.front;
 join(anchor.id,null,anchor.cx,anchor.cy);
 const depth=candidate.inside.W;
 const fold=mode==="fold"?source.progress:1, open=mode==="open"?source.open:0;
 if(!drawer){
   const factor=(a,b)=>((t,k)=>ease(k,a,b));
   for(const [name,parent] of [["left","front"],["back","left"],["right","back"],["glue","right"]])
     hinge(name,parent,"y",1,parts[parent].r,name==="glue"?factor(.20,.42):factor(0,.34));
   for(const side of ["Left","Right"]){
     const id=side.toLowerCase();
     hinge("topDust"+side,id,"x",-1,parts[id].t,factor(.64,.80));
     hinge("bottomDust"+side,id,"x",1,parts[id].b,factor(.28,.42));
   }
   hinge("topLid","back","x",-1,parts.back.t,(t,k)=>(1-open*1.82/half)*ease(k,.82,.97));
   hinge("topTuck","topLid","x",-1,parts.topLid.t,factor(.68,.82));
   hinge("bottomLid","front","x",1,parts.front.b,factor(.48,.66));
   hinge("bottomTuck","bottomLid","x",1,parts.bottomLid.b,factor(.34,.48));
   joints.push((t,k)=>{
     // Shorten the last side locally so the glue tab sits behind the front.
     parts.glue.node.position.x=parts.glue.x-parts.right.x-.85*ease(k,.20,.42);
     for(const side of ["left","right"]){
       const wall=parts[side],suffix=side==="left"?"Left":"Right";
       parts["topDust"+suffix].node.position.y=wall.t-wall.y-.65*ease(k,.64,.80);
       parts["bottomDust"+suffix].node.position.y=wall.b-wall.y+.65*ease(k,.28,.42);
     }
     for(const id of ["topTuck","bottomTuck"])parts[id].node.position.y=parts[id].y-parts[id.replace("Tuck","Lid")].y+(id==="topTuck"?-1:1)*1.4*ease(k,.32,.46);
   });
 }else{
   const bottom=parts["tray-bottom"], d=candidate.geometry.derived;
   join(bottom.id,null,bottom.cx,bottom.cy);
   const h=d.sleeveInner.H, len=d.sleeveInner.D, tray=d.trayOuter.W;
   const far=len*.55+tray*.82, closed=(len-tray)/2;
   const slide=mode==="fold"?lerp(far,closed,ease(fold)):closed+.72*tray*open;
   for(const [id,parent] of [["left","front"],["back","left"],["right","back"],["glue","right"]]){
     const p="sleeve-"+parent;
     hinge("sleeve-"+id,p,"y",1,parts[p].r,t=>1-ease(t,.40,.94));
   }
   for(const side of ["left","right"]){
     const left=side==="left",id="tray-"+side;
     hinge(id,bottom.id,"y",left?-1:1,left?bottom.l:bottom.r,t=>1-ease(t,.49,.90));
     for(const end of ["F","B"])hinge("tray-tab"+(left?"L":"R")+end,id,"x",end==="F"?1:-1,end==="F"?bottom.b:bottom.t,t=>1-ease(t,.61,.96));
   }
   hinge("tray-front",bottom.id,"x",1,bottom.b,t=>1-ease(t,.38,.65));
   hinge("tray-back",bottom.id,"x",-1,bottom.t,t=>1-ease(t,.38,.65));
   joints.push(t=>{
     const out=ease(t,0,.26),apart=ease(t,.22,.61),flat=ease(t,.41,.94);
     anchor.node.rotation.x=-half*(1-flat);
     bottom.node.rotation.x=half*(1-flat);
     bottom.node.position.set(lerp(anchor.cx,bottom.cx,apart),lerp(anchor.cy-h,bottom.cy,flat),lerp(lerp(slide,far,out),0,flat));
     parts["sleeve-glue"].node.position.x=parts["sleeve-glue"].x-parts["sleeve-right"].x-.7*(1-flat);
   });
 }
 // The paper strip is rooted at its front, not at the centre of the assembled solid.
 const offset=new T.Vector3(0,drawer?candidate.geometry.derived.sleeveInner.H:candidate.inside.H/2,drawer||mode==="fold"?0:depth/2);
 const origin=new T.Vector3(anchor.cx,anchor.cy,0);
 return {parts:Object.values(parts),origin,offset,pose(t){
   const k=fold*(1-(.56*ease(t,0,.56)+.44*ease(t,.29,.97)));
   for(const fn of joints)fn(t,k);
   group.updateMatrixWorld(true);
 }};
}

async function raster(svg,w,h,hideLines=false){
 const doc=new DOMParser().parseFromString(svg,"image/svg+xml").documentElement;
 if(doc.localName!=="svg")throw Error("SVG");
 if(hideLines)doc.querySelector("#dieline-overlay")?.remove();
 const s=Math.min(3200/Math.max(w,h),14);
 doc.setAttribute("width",Math.round(w*s));doc.setAttribute("height",Math.round(h*s));
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)],{type:"image/svg+xml"}));
 try{
   const im=new Image();im.src=url;await im.decode();
   const c=document.createElement("canvas");c.width=im.naturalWidth;c.height=im.naturalHeight;
   const ctx=c.getContext("2d");ctx.fillStyle="#faf5e9";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0);
   return c;
 }finally{URL.revokeObjectURL(url)}
}

export async function paperTransition({mount,candidate,mode,flat,source,art,output,reverse,signal}){
 const {width:W,height:H}=candidate.geometry.bounds, pad=flat==="net"?6:0;
 const [printed,finish]=await Promise.all([raster(art,W,H,true),raster(output,W+2*pad,H+2*pad)]);
 if(signal.aborted||!mount.isConnected)return;
 const rig=hinges(candidate,source,mode);
 const width=mount.clientWidth,height=mount.clientHeight;
 const gap=width*.05;
 const scale=Math.min((width-2*gap)/(W+2*pad),(height-2*gap)/(H+2*pad));
 const {camera,root,canvas}=source;
 camera.updateMatrixWorld();root.updateMatrixWorld(true);
 const m=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld);
 const rot=new T.Quaternion().setFromRotationMatrix(m);
 const eye=rig.offset.clone().multiplyScalar(.02).applyMatrix4(m).multiplyScalar(50);
 const focal=canvas.clientHeight/(2*Math.tan(camera.fov*Math.PI/360));
 const initialScale=focal/(-eye.z);
 const zero=new T.Quaternion(),q=new T.Quaternion(),v=new T.Vector3();
 const pts=[],indices=[],uv=[],dst=[];
 for(const p of rig.parts){
   const base=pts.length;
   for(const [x,y] of p.poly.concat(p.slot||[])){
     pts.push({node:p.node,local:new T.Vector3(x-p.x,y-p.y,0)});
     uv.push(x/W,y/H);dst.push((x+pad)/(W+2*pad),(y+pad)/(H+2*pad));
   }
   for(const tri of triangles(p))
     indices.push(...tri.map(i=>i+base));
 }
 // Use the actual camera and user rotation at departure, then straighten into an orthographic drawing.
 const coords=new Float32Array(pts.length*4);
 function project(t){
   rig.pose(t);
   const turn=ease(t,0,.94);
   q.copy(rot).slerp(zero,turn);
   let l=Infinity,b=Infinity,r=-Infinity,u=-Infinity;
   for(let i=0;i<pts.length;i++){
     const p=pts[i];
     v.copy(p.local).applyMatrix4(p.node.matrixWorld).sub(rig.origin).applyQuaternion(q);
     const w=Math.max(.36,1-v.z*(1-turn)**3/(-eye.z));
     const x=v.x/w,y=v.y/w;
     l=Math.min(x,l);r=Math.max(x,r);b=Math.min(y,b);u=Math.max(y,u);
     coords.set([x,y,v.z,w],4*i);
   }
   const fit=Math.min(width*.87/(r-l),height*.83/(u-b));
   return [(l+r)/2,(b+u)/2,fit];
 }
 const frames=Array.from({length:81},(_,i)=>project(i/80));
 const path=frames.map((_,i)=>{
   const a=[0,0,0];let weight=0;
   for(let j=-9;j<=9;j++){
     const k=Math.exp(-j*j/26),p=frames[Math.max(0,Math.min(80,i+j))];
     for(let n=0;n<3;n++)a[n]+=p[n]*k;
     weight+=k;
   }
   return a.map(n=>n/weight);
 });
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));renderer.setSize(width,height,false);
 const layer=renderer.domElement;
 layer.className="unfold-layer";layer.setAttribute("aria-hidden","true");
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(pts.length*3),3);
 const weight=new T.BufferAttribute(new Float32Array(pts.length),1);
 geo.setAttribute("position",pos);geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
 geo.setAttribute("destination",new T.Float32BufferAttribute(dst,2));geo.setAttribute("perspective",weight);geo.setIndex(indices);
 const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{printMap:{value:new T.CanvasTexture(printed)},drawing:{value:new T.CanvasTexture(finish)},phase:{value:0}},
 vertexShader:`attribute vec2 destination; attribute float perspective;
 varying vec2 st; varying vec2 paperUV; varying vec3 viewPoint;
 void main(){st=uv;paperUV=destination;viewPoint=position;gl_Position=vec4(position,1.)*perspective;}`,
 fragmentShader:`uniform sampler2D printMap; uniform sampler2D drawing; uniform float phase;
 varying vec2 st; varying vec2 paperUV; varying vec3 viewPoint;
 void main(){
 vec3 paper=texture2D(printMap,st).rgb;
 vec3 n=normalize(cross(dFdx(viewPoint),dFdy(viewPoint)));
 if(!gl_FrontFacing)paper=vec3(.94,.91,.83);
 float light=.94+.06*abs(n.z);
 vec3 ink=texture2D(drawing,paperUV).rgb;
 gl_FragColor=vec4(st.x<phase?ink:paper*light,1.);
 }`});
 const scene=new T.Scene(),mesh=new T.Mesh(geo,mat);
 mesh.frustumCulled=false;scene.add(mesh);
 const original=mount.firstElementChild;
 const depth=4*(W+H);
 function draw(t){
   project(t);
   const k=Math.min(79,Math.floor(t*80)),factor=t*80-k;
   const [x,y,s]=path[k].map((a,n)=>lerp(a,path[k+1][n],factor));
   const start=ease(t,0,.26),end=ease(t,.73,1);
   const z=lerp(lerp(initialScale,s,start),scale,end);
   const cx=lerp(lerp(0,x,start),W/2-rig.origin.x,end),cy=lerp(lerp(0,y,start),H/2-rig.origin.y,end);
   for(let i=0;i<pts.length;i++){
     const w=coords[4*i+3];
     const ox=(eye.x*initialScale/w)*(1-start),oy=(eye.y*initialScale/w+(height-canvas.clientHeight)/2)*(1-start);
     pos.setXYZ(i,2*((coords[i*4]-cx)*z+ox)/width,2*((coords[i*4+1]-cy)*z+oy)/height,-coords[i*4+2]/(depth*w));
     weight.setX(i,w);
   }
   mat.uniforms.phase.value=ease(t,.64,.995)*1.01;
   pos.needsUpdate=weight.needsUpdate=true;
   renderer.render(scene,camera);
 }
 try{
   draw(reverse?1:0);
   mount.append(layer);original.style.visibility="hidden";
   await new Promise(resolve=>{
     let start=0,id;
     const stop=()=>{cancelAnimationFrame(id);resolve()};
     signal.addEventListener("abort",stop,{once:true});
     const tick=now=>{
       if(signal.aborted||!mount.isConnected){stop();return}
       if(!start)start=now;
       const t=clamp((now-start)/(candidate.geometry.style==="DRW"?1650:1420));
       draw(reverse?1-t:t);
       if(t<1)id=requestAnimationFrame(tick);
       else{signal.removeEventListener("abort",stop);resolve()}
     };
     id=requestAnimationFrame(tick);
   });
 }finally{
   original.style.visibility="";layer.remove();geo.dispose();
   mat.uniforms.printMap.value.dispose();mat.uniforms.drawing.value.dispose();mat.dispose();renderer.dispose();renderer.forceContextLoss();
 }
}
