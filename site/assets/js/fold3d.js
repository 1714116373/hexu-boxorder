import { printMaterials } from "./print3d.js";
import {viewDir,boxFrame,fitDistance,aim,canvasSize} from "./framing.js";
/**
 * v2.2 · 从平面到 3D 的组装演示
 * - RTE：按真实刀模的 13 个部件演示——四壁+粘口折成盒管、四片防尘翼内折、底盖/底插舌合拢、上盖/顶插舌闭合。
 * - 抽屉礼盒：因两件结构不同，演示“内托推入外袖”的双件套合。
 * 自动播放只执行一次；可暂停、拖动进度条、重播，不会无限循环。
 */
import * as THREE from "../vendor/three.module.js";
import { getArtworkTheme } from "./artwork.js";
import { disposeObject } from "./box3d.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
const fmtStage = (style, p) => {
  if (style === "DRW") return p < 0.04 ? "双件分离" : p < 0.98 ? "内托推入外袖" : "套合完成";
  if (p < 0.05) return "展开平面 · 13部件";
  if (p < 0.36) return "四壁折起 · 粘口内折";
  if (p < 0.48) return "底防尘翼内折 · 底插舌预折";
  if (p < 0.66) return "底盖带着插舌合拢";
  if (p < 0.82) return "顶防尘翼内折 · 顶插舌预折";
  if (p < 0.97) return "顶盖带着插舌合拢";
  return "先折插舌再合盖 · 成型完成";
};

import {createGift3D} from "./gift3d.js";
export function createFold3D(container, candidate, input, options = {}) {
  if(candidate.geometry.gift)return createGift3D(container,candidate,input,"fold");
  if (!container || !candidate) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
  catch (error) { container.dataset.foldState = "unavailable"; container.dataset.foldError = String(error.message || error); return null; }
  const canvas = renderer.domElement;
  canvas.className = "fold3d-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", candidate.geometry.style === "DRW" ? "抽屉礼盒双件套合演示" : "反插盒13个刀模部件的详细折叠过程：四壁、粘口、防尘翼、底盖、顶盖与插舌");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.replaceChildren(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 120);
  const root = new THREE.Group();
  scene.add(root);
  const style = candidate.geometry.style === "DRW" ? "DRW" : "RTE";
  const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
  const scale = 0.02;
  const t = Math.max(0.011, candidate.material.caliperMm * scale * 0.48);
  const print = printMaterials(renderer,candidate,input,()=>{dirty=true;});
  const colorMat = (color, rough = 0.78) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough, metalness: 0.015 });
  function edges(mesh, opacity = 0.24) {
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 26), new THREE.LineBasicMaterial({ color: 0x3a3025, transparent: true, opacity }));
    mesh.add(line);
  }
  let apply = () => {};
  if (style === "RTE") {
    const w = candidate.inside.L * scale;
    const h = candidate.inside.H * scale;
    const d = candidate.inside.W * scale;
    const derived = candidate.geometry.derived;
    const dustLen = derived.dustHeight * scale;
    const dustTip = derived.dustTipWidth * scale;
    const tuckLen = derived.tuckDepth * scale;
    const glueW = derived.glueWidth * scale;
    const inside = print.blank(theme.paper);
    const panel = id => [inside,inside,inside,inside,print.face(id),inside];
    const frontMat = panel("front");
    const solidPanel = (geometry, material, x, y, z = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      edges(mesh);
      return mesh;
    };

    // —— 真实平面展开：整张刀模是一条连续纸带。以正面为根，沿竖向压痕依次连接左/背/右/粘口。 ——
    const front = solidPanel(new THREE.BoxGeometry(w, h, t), frontMat, 0, h / 2, 0);
    root.add(front);
    const leftPivot = new THREE.Group(); leftPivot.position.set(w / 2, 0, 0); root.add(leftPivot);
    leftPivot.add(solidPanel(new THREE.BoxGeometry(d, h, t), panel("left"), d / 2, h / 2, 0));
    const backPivot = new THREE.Group(); backPivot.position.set(d, 0, 0); leftPivot.add(backPivot);
    backPivot.add(solidPanel(new THREE.BoxGeometry(w, h, t), panel("back"), w / 2, h / 2, 0));
    const rightPivot = new THREE.Group(); rightPivot.position.set(w, 0, 0); backPivot.add(rightPivot);
    rightPivot.add(solidPanel(new THREE.BoxGeometry(d, h, t), panel("right"), d / 2, h / 2, 0));
    const gluePivot = new THREE.Group(); gluePivot.position.set(d, 0, 0); rightPivot.add(gluePivot);
    // 粘口在盒内比正面纸壁退后略多于一个纸厚，贴合但不与正面板互相穿插。
    gluePivot.add(solidPanel(new THREE.BoxGeometry(glueW, h, t), colorMat(theme.accentSoft, 0.84), glueW / 2, h / 2, -t * 1.05));

    // —— 四片防尘翼：真实梯形轮廓，始终连在左/右侧板上，从展开起就在画面里。 ——
    const wingMat = print.blank(theme.accentSoft);
    wingMat.side = THREE.DoubleSide;
    const wingGeometry = (sign) => {
      const shape = new THREE.Shape();
      shape.moveTo(-d / 2, 0);
      shape.lineTo(-dustTip / 2, sign * dustLen);
      shape.lineTo(dustTip / 2, sign * dustLen);
      shape.lineTo(d / 2, 0);
      shape.closePath();
      return new THREE.ShapeGeometry(shape, 1);
    };
    const makeDust = (panelPivot, y, sign) => {
      const pivot = new THREE.Group();
      // 防尘翼折叠后略低于上盖/略高于底盖，给纸板厚度留出真实净空，避免共面穿插。
      pivot.position.set(d / 2, y + (sign > 0 ? -t * 1.15 : t * 1.15), 0);
      const mesh = new THREE.Mesh(wingGeometry(sign), wingMat);
      mesh.castShadow = mesh.receiveShadow = true;
      edges(mesh, 0.18);
      pivot.add(mesh);
      panelPivot.add(pivot);
      return pivot;
    };
    const topDustLeft = makeDust(leftPivot, h, 1);
    const bottomDustLeft = makeDust(leftPivot, 0, -1);
    const topDustRight = makeDust(rightPivot, h, 1);
    const bottomDustRight = makeDust(rightPivot, 0, -1);

    // —— 底盖与底插舌：展开时是正面下方的连续纸舌，之后绕底棱翻到盒底、插舌再上折。 ——
    const bottomLidPivot = new THREE.Group(); root.add(bottomLidPivot);
    bottomLidPivot.add(solidPanel(new THREE.BoxGeometry(w, d, t), inside, 0, -d / 2, 0));
    const bottomTuckPivot = new THREE.Group(); bottomTuckPivot.position.set(0, -d + t * 1.15, 0); bottomLidPivot.add(bottomTuckPivot);
    bottomTuckPivot.add(solidPanel(new THREE.BoxGeometry(w - 0.10, tuckLen, t), inside, 0, -tuckLen / 2, 0));

    // —— 上盖与顶插舌：连在背面顶棱，展开时与背面共面向上伸出；盒管围合后从上方盖下。 ——
    const lidMat = print.face("topLid");
    const lidEdgeMat = inside;
    const lidInsideMat = inside;
    const lidPivot = new THREE.Group(); lidPivot.position.set(w / 2, h, 0); backPivot.add(lidPivot);
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(w, d, t), [lidEdgeMat, lidEdgeMat, lidEdgeMat, lidEdgeMat, lidMat, lidInsideMat]);
    lidMesh.position.set(0, d / 2, 0);
    lidMesh.castShadow = lidMesh.receiveShadow = true; edges(lidMesh, 0.22);
    lidPivot.add(lidMesh);
    // 顶插舌先随上盖预折，合盖后落在正面板「内侧」：中心比正面内表面再退入约 1.6 个纸厚，厚度完全在盒内。
    const topTuckPivot = new THREE.Group(); topTuckPivot.position.set(0, d - t * 1.6, -t * 1.05); lidPivot.add(topTuckPivot);
    topTuckPivot.add(solidPanel(new THREE.BoxGeometry(w - 0.10, tuckLen, t), inside, 0, tuckLen / 2, 0));

    function applyMotion(p) {
      const wallP = smooth(p / 0.34);
      const glueP = smooth((p - 0.20) / 0.22);
      // 先折插舌（相对盖板预折 90°），再合拢盖板；插舌随后全程随盖板一起运动。
      const bottomWingP = smooth((p - 0.28) / 0.14);
      const bottomTuckP = smooth((p - 0.34) / 0.14);
      const bottomLidP = smooth((p - 0.48) / 0.18);
      const topWingP = smooth((p - 0.64) / 0.16);
      const topTuckP = smooth((p - 0.68) / 0.14);
      const lidP = smooth((p - 0.82) / 0.15);
      leftPivot.rotation.y = Math.PI / 2 * wallP;
      backPivot.rotation.y = Math.PI / 2 * wallP;
      rightPivot.rotation.y = Math.PI / 2 * wallP;
      gluePivot.rotation.y = Math.PI / 2 * glueP;
      topDustLeft.rotation.x = -Math.PI / 2 * topWingP;
      topDustRight.rotation.x = -Math.PI / 2 * topWingP;
      bottomDustLeft.rotation.x = Math.PI / 2 * bottomWingP;
      bottomDustRight.rotation.x = Math.PI / 2 * bottomWingP;
      bottomLidPivot.rotation.x = Math.PI / 2 * bottomLidP;
      bottomTuckPivot.rotation.x = Math.PI / 2 * bottomTuckP;
      lidPivot.rotation.x = -Math.PI / 2 * lidP;
      topTuckPivot.rotation.x = -Math.PI / 2 * topTuckP;
    }
    applyMotion(0);
    root.updateMatrixWorld(true);
    const flatBox = new THREE.Box3().setFromObject(root);
    // 把整张展开纸带平移到桌面上方；折叠完成时根回到 y=0，盒底正好落桌。
    const lift = Math.max(0, -flatBox.min.y + 0.025);
    root.position.y = lift;
    // 底盖带着预折插舌合拢时盒子仍略抬起；底盖水平后再整体落桌，避免底部件穿过桌面。
    apply = (p) => { applyMotion(p); root.position.y = lift * (1 - smooth((p - 0.66) / 0.34)); };
  } else {
    // 抽屉礼盒：先看到外袖与浅色内托是两个分离部件，再把内托沿 Z 轴推入外袖。
    const d = candidate.geometry.derived;
    const sw = (d.sleeveInner.L + candidate.material.caliperMm) * scale;
    const sh = (d.sleeveInner.H + candidate.material.caliperMm) * scale;
    const sd = d.sleeveInner.D * scale;
    const sleeveMats = print.sleeve();
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), sleeveMats);
    sleeve.position.y = sh / 2;
    sleeve.castShadow = sleeve.receiveShadow = true; edges(sleeve);
    root.add(sleeve);
    const tw = d.trayOuter.L * scale - 0.012;
    const th = d.trayOuter.H * scale - 0.022;
    const td = d.trayOuter.W * scale - 0.022;
    const trayMat = print.tray();
    const tray = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), trayMat);
    tray.position.y = th / 2 + (sh - th) * 0.2;
    tray.castShadow = tray.receiveShadow = true; edges(tray, 0.18);
    root.add(tray);
    const closedZ = (sd - td) / 2;
    const farZ = sd * 0.55 + td * 0.82;
    apply = (p) => {
      const k = smooth(p);
      tray.position.z = farZ + (closedZ - farZ) * k;
    };
  }

  // 预计算镜头坐标下的运动包络，围合之后只推近一次。
  const dir = viewDir;
  const framing=boxFrame(candidate,scale,true);
  const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);
  const wide = new THREE.Box3(), bounds = new THREE.Box3();
  const frames=[];
  const point = new THREE.Vector3(), projected = new THREE.Vector3();
  const panels = [];
  root.traverse(obj => {
    if (!obj.isMesh) return;
    obj.geometry.computeBoundingBox();
    panels.push(obj);
  });
  for (let i=0; i<=100; i++) {
    const frameBounds=new THREE.Box3();frames.push(frameBounds);
    apply(i/100);
    root.updateMatrixWorld(true);
    for (const mesh of panels) {
      const {min, max} = mesh.geometry.boundingBox;
      for(let j=0; j<8; j++) {
        point.set(j&1 ? max.x:min.x,j&2 ? max.y:min.y,j&4 ? max.z:min.z);
        point.applyMatrix4(mesh.matrixWorld);
        bounds.expandByPoint(point);
        point.sub(root.position);
        projected.set(point.dot(right),point.dot(up),point.dot(dir));
        wide.expandByPoint(projected);
        frameBounds.expandByPoint(projected);
      }
    }
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const radius = bounds.getSize(new THREE.Vector3()).length() * 0.5;
  function shot(box) {
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const target = right.clone().multiplyScalar(c.x).addScaledVector(up,c.y).addScaledVector(dir,c.z);
    return {target,size};
  }
  const startShot=shot(wide);
  const viewCenter=new THREE.Vector3();
  const blend=p=>style==="DRW"?smooth(p):smooth((p-.12)/.44);
  function targetAt(p){
    const c=startShot.target.clone().lerp(framing.target,blend(p));
    if(style==="RTE") c.y+=framing.d*.48*smooth((p-.42)/.23)*(1-smooth((p-.79)/.19));
    return c;
  }
  let current=0;
  function setView(p){
    current=p;
    viewCenter.copy(targetAt(p)).add(root.position);
  }
  // 单调的距离曲线：为后续每一片纸翼留足空间，合盖后回到统一成品机位。
  const distances=[];
  function buildPath(){
    const end=fitDistance(framing.size,camera);
    const tan=Math.tan(camera.fov*Math.PI/360);
    let required=end;
    const raw=[];
    for(let i=100;i>=0;i--){
      const c=targetAt(i/100);
      const b=frames[i], x=c.dot(right), y=c.dot(up);
      const extent=Math.max(Math.max(x-b.min.x,b.max.x-x)/camera.aspect,y-b.min.y,b.max.y-y);
      required=Math.max(required,b.max.z-c.dot(dir)+extent/(.90*tan));
      raw[i]=required;
    }
    for(let i=0;i<=100;i++){
      let d=end;
      for(let j=0;j<100;j++){
        const width=Math.min(26,100-j);
        d+=(raw[j]-raw[j+1])*(1-smooth((i-j)/width));
      }
      distances[i]=d;
    }
  }
  function updateCamera(){
    const pos=current*100,i=Math.min(99,Math.floor(pos));
    aim(camera,viewCenter,distances[i]+(distances[i+1]-distances[i])*(pos-i));
  }
  buildPath();
  apply(0);
  setView(0);
  updateCamera();
  const hemi = new THREE.HemisphereLight(0xfff5e2, 0x83796b, 1.95); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0d7, 3.1);
  key.position.copy(center).add(new THREE.Vector3(-radius * 1.9, radius * 3.1, radius * 2.6));
  key.target.position.copy(center);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -radius * 2.3; key.shadow.camera.right = radius * 2.3;
  key.shadow.camera.top = radius * 2.3; key.shadow.camera.bottom = -radius * 2.3;
  key.shadow.camera.near = 0.1; key.shadow.camera.far = radius * 12;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xc6daff, 0.7); fill.position.set(radius * 2, radius * 2, -radius * 2); scene.add(fill);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 11, radius * 11), new THREE.ShadowMaterial({ color: 0x2a3027, opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = style === "RTE" ? -t * 0.55 : -0.07; ground.receiveShadow = true; scene.add(ground);

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let progress = 0;
  const shouldAuto = !prefersReduced && (options.autoPlay ?? true);
  let autoStarted = false;
  let playing = false;
  const DUR = style === "DRW" ? 3.2 : 7.5;
  let disposed = false, visible = true, dirty = true, raf = 0, last = 0;
  const ui = document.createElement("div");
  ui.className = "box3d-controls fold3d-controls";
  ui.innerHTML = `<span class="box3d-content-tag fold-stage-label"></span><div class="box3d-controls-row"><button type="button" class="box3d-play fold-play" aria-label="播放、暂停或重播折叠演示"></button><label class="box3d-open-label"><span>${style === "DRW" ? "套合" : "折叠"}</span><input type="range" class="box3d-open-range fold-range" min="0" max="100" step="0.1" value="0" aria-label="折叠或套合进度" /></label><span class="box3d-open-value fold-value">0%</span></div>`;
  container.append(ui);
  const playBtn = ui.querySelector(".fold-play"), range = ui.querySelector(".fold-range"), value = ui.querySelector(".fold-value"), stageLabel = ui.querySelector(".fold-stage-label");
  function syncUI() {
    const pct = Math.round(progress * 100);
    range.value = (progress*100).toFixed(1); range.style.setProperty("--open-pct", `${pct}%`); if(value.textContent!==pct+"%") value.textContent = `${pct}%`;
    const label = `${style === "DRW" ? "双件套合" : "折叠过程"} · ${fmtStage(style, progress)}`;
    if(stageLabel.textContent!==label)stageLabel.textContent=label;
    const buttonText = playing ? "⏸ 暂停" : progress >= 0.999 ? (style === "DRW" ? "↻ 重播套合" : "↻ 重播折叠") : progress <= 0 ? "▶ 播放折叠" : "▶ 继续折叠";
    if(playBtn.textContent!==buttonText)playBtn.textContent=buttonText;
    container.dataset.foldPercent = String(pct);
    container.dataset.foldStage = fmtStage(style, progress);
    container.dataset.foldPlaying = String(playing);
    playBtn.setAttribute("aria-pressed", String(playing));
    dirty = true;
  }
  function setProgress(next) {
    progress = clamp01(next); apply(progress);
    setView(progress); updateCamera(); syncUI();
  }
  function togglePlay() { last=0; if (playing) playing = false; else { if (progress >= 0.999) setProgress(0); playing = true; } syncUI(); }
  range.addEventListener("input", () => { playing = false; setProgress(Number(range.value) / 100); container.dataset.userInteracted = "true"; });
  playBtn.addEventListener("click", (event) => { event.stopPropagation(); togglePlay(); });
  function resize() {
    if (disposed) return;
    const [w,h]=canvasSize(container,ui);
    renderer.setSize(w, h, true); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    camera.aspect = w / h; buildPath(); updateCamera(); dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  const io = new IntersectionObserver((entries) => {
    last=0;
    visible = entries.some((e) => e.isIntersecting);
    if (visible) {
      dirty = true;
      // 首次真正进入视口才开始一次折叠演示，避免用户在候选卡上方阅读时动画已悄悄播完。
      if (shouldAuto && !autoStarted) {
        autoStarted = true;
        if (progress <= 0.001) { playing = true; syncUI(); }
      }
    }
  }); io.observe(container);
  function frame(tm) {
    if (disposed) return;
    const dt = last ? Math.min(1/30, (tm-last)/1000) : 0;
    last = visible && playing && !document.hidden ? tm : 0;
    if (playing && last) {
      progress = Math.min(1, progress + dt / DUR);
      if (progress >= 1) playing = false;
      apply(progress); setView(progress); updateCamera(); syncUI();
    }
    if (visible && dirty) { renderer.render(scene, camera); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  container.dataset.foldState = "ready"; container.dataset.foldKind = style; container.dataset.foldDuration = String(DUR);
  container.dataset.foldParts = style === "RTE" ? "13" : "14";
  container.dataset.foldDetail = style === "RTE" ? "walls+glue+2lid+2tuck+4dust" : "sleeve+tray-assembly-only";
  setProgress(0);
  renderer.render(scene,camera);
  raf = requestAnimationFrame(frame);
  return {
    paperSource(){playing=false;syncUI();return {camera,root,canvas,progress}},
    setProgress,
    replay() { last=0; playing = !prefersReduced; setProgress(0); },
    dispose() {
      if (disposed) return;
      disposed = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      range.removeEventListener("input", () => {}); playBtn.removeEventListener("click", () => {});
      disposeObject(scene); renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove(); ui.remove();
    },
  };
}
