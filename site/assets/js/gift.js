import {ENGINE_VERSION,r2,round,ensureCCW,polygonArea,segmentLength} from "./engine.js";
import {finalizeBlank} from "./drawer.js";

export const GIFTS = {
  lift:{id:"lift",code:"LID",shortName:"天地盖",name:"天地盖礼盒",tagline:"上下套合 · 提盖开启",description:"独立浅盖与深底盒，适合茶叶、香薰和礼品套装。",bestFor:"茶礼 / 香氛"},
  gate:{id:"gate",code:"GAT",shortName:"双开门礼盒",name:"对开双扉礼盒",tagline:"双扉展开 · 中缝对花",description:"两扇盖板从中间分开，适合首饰与节庆礼赠，运输需配封签。",bestFor:"首饰 / 节庆礼赠"},
  gable:{id:"gable",code:"GBL",shortName:"屋顶手提盒",name:"屋顶手提礼盒",tagline:"斜顶合拢 · 镂空提手",description:"山墙支撑双坡顶，两片提手并合，适合轻量伴手礼。",bestFor:"烘焙 / 伴手礼"}
};
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
export function giftGeometry(styleId,inner,t){
  const style=GIFTS[styleId], lift=styleId==="lift", gate=styleId==="gate", roof=styleId==="gable";
  const L=r2(inner.L+t), W=r2(inner.W+t), H=r2(inner.H+t);
  const rise=roof?r2(Math.min(43,W*.39)):0, grip=roof?r2(Math.min(32,Math.max(19,L*.32))):0;
  const gap=1.2, capH=r2(Math.max(13,Math.min(50,H*.36))),tab=r2(Math.min(15,L*.24,H*.43));
  const slope=r2(Math.hypot(W/2-.35,rise)), angle=Math.atan2(rise,W/2-.35);
  const dims={caliper:t,L,W,H,rise,grip,capH,gap,tab,slope};
  dims.note=lift?'盖深 '+capH+' mm · 套合总间隙 '+gap+' mm':gate?'单扇宽 '+r2((L-.6)/2)+' mm · 合缝 0.6 mm':'顶高 '+rise+' mm · 提手高 '+grip+' mm';
  function tray(cap){
    const id=cap?"cap":"base", l=cap?r2(L+4*t+gap):L,w=cap?r2(W+4*t+gap):W,h=cap?capH:H;
    const partsRaw=[],creasesRaw=[];
    function panel(key,label,poly,role,parent,axis,deg,edge,stage,extra={}){
      const p={id:id+key,label,poly:ensureCCW(poly),role,group:role==="glue"?"glue":"panel",...extra};
      if(parent!=null){
        const [[x1,y1],[x2,y2]]=edge;
        creasesRaw.push({x1,y1,x2,y2});
        p.joint={parent:id+parent,axis,deg,stage,edgeIndex:creasesRaw.length-1};
      }
      partsRaw.push(p);
      return p;
    }
    panel("",cap?"天盖":"底板",rect(0,0,l,w),cap?"hero":"innerBase");
    for(const sign of [-1,1]){
      const right=sign>0,x=right?l:0, end=x+sign*h, key=right?"R":"L";
      const poly=[[x,0],[end,0],[end,w],[x,w]];
      if(roof)poly.splice(2,0,[end+sign*rise,w/2]);
      panel(key,right?"右壁":"左壁",poly,"side","","y",90*sign,[[x,0],[x,w]],"side",{turn:sign*90});
      for(const f of [-1,1]){
        const y=f>0?w:0,a=x+sign*1.2,b=end-sign*1.2,c=y+f*Math.min(tab,h*.55);
        panel(key+(f>0?"F":"B"),"粘舌",[[a,y],[b,y],[b-sign*2,c],[a+sign*2,c]],"glue",key,"x",-90*f,[[a,y],[b,y]],"tab");
      }
      if(gate){
        const wid=(l-.6)/2;
        panel(key+"Door",right?"右扉":"左扉",rect(right?end:end-wid,0,wid,w),"door",key,"y",90*sign,[[end,0],[end,w]],"door",{half:sign,turn:180});
      }
      const front=sign>0,y=front?w:0,wall=front?"F":"B",outer=y+sign*h;
      panel(wall,front?"前壁":"后壁",rect(0,front?y:outer,l,h),cap?"band":front?"hero":"back","","x",-90*sign,[[0,y],[l,y]],"wall",{turn:front?0:180,covered:lift&&!cap?capH:0});
      if(roof){
        const top=outer+sign*slope,delta=90-angle*180/Math.PI;
        panel(wall+"Slope","斜顶",rect(0,Math.min(top,outer),l,slope),"band",wall,"x",-sign*delta,[[0,outer],[l,outer]],"slope");
        const cham=Math.min(l*.14,grip*.42),far=top+sign*grip;
        const sw=Math.min(88,l*.62),sh=grip*.45,r=sh/2,cy=top+sign*grip*.51;
        const slot=[];
        for(const s of [1,-1])for(let i=0;i<=12;i++){
          const a=(i/12-.5)*Math.PI;
          slot.push([l/2+s*((sw-sh)/2+r*Math.cos(a)),cy+s*r*Math.sin(a)]);
        }
        panel(wall+"Grip","提手",[[0,top],[l,top],[l,far+(-sign)*cham],[l-cham,far],[cham,far],[0,far-sign*cham]],"grip",wall+"Slope","x",sign*delta,[[0,top],[l,top]],"grip",{slot});
      }
    }
    const piece=finalizeBlank({id,name:cap?"天盖":lift?"地盒":style.shortName,partsRaw,creasesRaw,derived:{l,w,h}});
    const [ox,oy]=piece.parts[0].poly[0];
    for(const p of piece.parts){
      if(p.joint)p.joint.edge=piece.creases[p.joint.edgeIndex];
      if(!p.slot)continue;
      p.slot=p.slot.map(([x,y])=>[r2(x+ox),r2(y+oy)]);
      for(let i=0;i<p.slot.length;i++){
        const [x1,y1]=p.slot[i],[x2,y2]=p.slot[(i+1)%p.slot.length];
        piece.cutSegments.push({x1,y1,x2,y2});
      }
      piece.metrics.blankAreaMm2=r2(piece.metrics.blankAreaMm2-polygonArea(p.slot));
      p.centroid=[p.centroid[0],r2(oy+(p.id==="baseFGrip"?w+h+slope+grip*.13:-h-slope-grip*.13))];
    }
    piece.metrics.cutSegmentCount=piece.cutSegments.length;
    piece.metrics.cutLengthMm=r2(piece.cutSegments.reduce((n,s)=>n+segmentLength(s),0));
    piece.metrics.blankAreaM2=round(piece.metrics.blankAreaMm2/1e6,6);
    return piece;
  }
  const pieces=[tray(false)];
  if(lift)pieces.push(tray(true));
  const width=r2(pieces.reduce((n,p)=>n+p.bounds.width,0)+(lift?12:0)),height=Math.max(...pieces.map(p=>p.bounds.height));
  let dx=0;
  for(const piece of pieces){
    const dy=(height-piece.bounds.height)/2,move=([x,y])=>[r2(x+dx),r2(y+dy)];
    for(const p of piece.parts){p.poly=p.poly.map(move);p.centroid=move(p.centroid);if(p.slot)p.slot=p.slot.map(move)}
    for(const s of [...piece.creases,...piece.cutSegments]){[s.x1,s.y1]=move([s.x1,s.y1]);[s.x2,s.y2]=move([s.x2,s.y2])}
    dx+=piece.bounds.width+12;
  }
  const issues=pieces.flatMap(p=>p.selfCheck.issues);
  const metrics={componentCount:pieces.length};
  for(const key of Object.keys(pieces[0].metrics))metrics[key]=round(pieces.reduce((n,p)=>n+p.metrics[key],0),key==="blankAreaM2"?6:2);
  return {engineVersion:ENGINE_VERSION,style:style.code,styleName:style.name,gift:true,units:"mm",inner,derived:dims,
    bounds:{width,height,minX:0,minY:0,maxX:width,maxY:height},parts:pieces.flatMap(p=>p.parts),creases:pieces.flatMap(p=>p.creases),
    cutSegments:pieces.flatMap(p=>p.cutSegments),metrics,components:lift?pieces:undefined,selfCheck:{ok:!issues.length,issues}};
}
