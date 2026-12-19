import { printMaterials } from "./print3d.js";
import {viewDir,boxFrame,fitDistance,aim,canvasSize} from "./framing.js";
/**
 * 盒序 HÉXÙ v2 · 交互式 3D 包装预览（Three.js 本地打包，无 CDN）
 * 按已选方案的真实尺寸比例生成成型外观：RTE 闭合盒 / 抽屉礼盒（外袖 + 半抽出的内托）。
 * 可直接拖动/键盘旋转、滚轮缩放、双击复位；外观使用 artwork.js 的同一 CMF 主题。
 */

import * as THREE from "../vendor/three.module.js";
import { clamp } from "./engine.js";
import { getArtworkTheme } from "./artwork.js";

import {makeContents} from "./contents.js";
function disposeObject(root) {
  const seenMaterials = new Set();
  const seenGeom = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !seenGeom.has(obj.geometry)) { seenGeom.add(obj.geometry); obj.geometry.dispose(); }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (seenMaterials.has(mat)) continue;
      seenMaterials.add(mat);
      if (mat.map) mat.map.dispose();
      mat.dispose();
    }
  });
}

/**
 * 在 container 中挂载 3D 视图。返回 { dispose(), reset() }；WebGL 不可用时返回 null，
 * 由应用层回退到等轴测外观示意，不影响任何核心几何/文件导出。
 */
import {createGift3D} from "./gift3d.js";
export function createBox3D(container, candidate, input, options = {}) {
  if(candidate.geometry.gift)return createGift3D(container,candidate,input,"open");
  if (!container || !candidate) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (error) {
    container.dataset.threeState = "unavailable";
    container.dataset.threeError = String(error.message || error);
    return null;
  }
  const canvas = renderer.domElement;
  canvas.className = "box3d-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${input.brand || ""} ${input.productName || "包装"} 3D 成型外观预览，可拖动旋转，方向键旋转，滚轮缩放，双击复位`);
  canvas.dataset.testid = "box3d-canvas";
  container.replaceChildren(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
  const isDrawer = candidate.geometry.style === "DRW";
  const scale = 0.02;
  const t = candidate.material.caliperMm;
  const root = new THREE.Group();
  scene.add(root);
  const print = printMaterials(renderer,candidate,input);
  function addEdges(mesh, opacity = 0.26) {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 28), new THREE.LineBasicMaterial({ color: 0x2e291f, transparent: true, opacity }));
    mesh.add(edges);
  }

  const bottomY = 0;
  let openKind = isDrawer ? "slide" : "lid";
  let applyOpenAmount = () => {};
  let contentLabel = "";
  if (!isDrawer) {
    const W = candidate.inside.L * scale;
    const H = candidate.inside.H * scale;
    const D = candidate.inside.W * scale;
    const derived = candidate.geometry.derived;
    const dustH = derived.dustHeight * scale;
    const dustTipW = derived.dustTipWidth * scale;
    const tuckD = derived.tuckDepth * scale;
    const openMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const bodyGeo = new THREE.BoxGeometry(W, H, D);
    const bodyMats = print.body(openMat);
    const box = new THREE.Mesh(bodyGeo, bodyMats);
    box.position.y = bottomY + H / 2;
    box.castShadow = true; box.receiveShadow = true;
    addEdges(box);
    root.add(box);

    // 内壁纸色衬里（BackSide），让掀盖后看到干净的盒内而不是外表面贴图。
    const innerPaper = new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.paper), roughness: 0.9, metalness: 0, side: THREE.BackSide });
    const innerGeo = new THREE.BoxGeometry(Math.max(0.05, W - 0.022), Math.max(0.05, H - 0.018), Math.max(0.05, D - 0.022));
    const inner = new THREE.Mesh(innerGeo, [innerPaper, innerPaper, openMat, innerPaper, innerPaper, innerPaper]);
    inner.position.y = bottomY + H / 2;
    inner.castShadow = false; inner.receiveShadow = true;
    root.add(inner);

    // v2.2.2：真实 3D 预览也加入防尘翼（上下各两片，梯形内折在盒口/盒底）。
    // 顶部的在打开上盖后可直接看到；底部的随闭合盒底隐藏，仅保留结构。
    const dustMat = print.blank(theme.accentSoft);
    dustMat.side = THREE.DoubleSide;
    function dustGeometry(directionSign) {
      const hw = D / 2, tw = dustTipW / 2, len = dustH, dx = len * directionSign;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([
        0, 0, -hw, 0, 0, hw, dx, 0, tw,
        0, 0, -hw, dx, 0, tw, dx, 0, -tw,
      ], 3));
      g.computeVertexNormals();
      return g;
    }
    function addDustPair(y, opacity = 0.26) {
      for (const sideSign of [-1, 1]) {
        const g = dustGeometry(-sideSign);
        const wing = new THREE.Mesh(g, dustMat);
        wing.position.set(sideSign * W / 2, y, 0);
        wing.castShadow = true; wing.receiveShadow = true;
        wing.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x293f35, transparent: true, opacity })));
        root.add(wing);
      }
    }
    addDustPair(bottomY + H - Math.max(0.012, t * scale * 0.75));
    addDustPair(bottomY + Math.max(0.012, t * scale * 0.85), 0.18);

    // 独立铰接的顶盖：以背侧上棱为轴，0 = 闭合，负角度 = 向后掀开。
    const lidThickness = 0.016;
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, bottomY + H + lidThickness / 2, -D / 2);
    const lidGeo = new THREE.BoxGeometry(W, lidThickness, D);
    const edgeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.accentSoft), roughness: 0.82, metalness: 0.01 });
    const lidTop = print.face("topLid",2);
    const lidBottom = print.blank(theme.paper);
    const lid = new THREE.Mesh(lidGeo, [edgeMat, edgeMat, lidTop, lidBottom, edgeMat, edgeMat]);
    lid.position.set(0, 0, D / 2);
    lid.castShadow = true; lid.receiveShadow = true;
    lidPivot.add(lid);
    root.add(lidPivot);
    // v2.2.2：上盖自由边连着的顶插舌。闭合时垂在正面内侧，掀盖时随上盖一起转出去。
    const tuckPivot = new THREE.Group();
    // 插舌闭合后垂在正面板内侧（让开内衬壁约一个纸厚）；掀盖时随上盖转出，可从盒口看到。
    tuckPivot.position.set(0, -lidThickness / 2, D - 0.022);
    const tuckMat = print.blank(theme.paper);
    const tuck = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, tuckD, lidThickness * 0.9), tuckMat);
    tuck.position.y = -tuckD / 2;
    tuck.castShadow = true; tuck.receiveShadow = true;
    tuck.add(new THREE.LineSegments(new THREE.EdgesGeometry(tuck.geometry), new THREE.LineBasicMaterial({ color: 0x493c2a, transparent: true, opacity: 0.25 })));
    tuckPivot.add(tuck);
    lidPivot.add(tuckPivot);

    const content = makeContents(input, scale);
    contentLabel = content.label;
    content.group.position.set(0, bottomY + 0.013, 0);
    root.add(content.group);
    const maxOpenRad = 1.82;
    applyOpenAmount = (p) => { lidPivot.rotation.x = -maxOpenRad * p; };
  } else {
    const d = candidate.geometry.derived;
    // 外袖沿成品深度 Z 抽拉：横向 X=L、竖向 Y=H、轴向 Z=D；两端 ±Z 开口不渲染封板。
    const sleeveW = (d.sleeveInner.L + t) * scale;
    const sleeveH = (d.sleeveInner.H + t) * scale;
    const sleeveD = d.sleeveInner.D * scale;
    const sleeveGeo = new THREE.BoxGeometry(sleeveW, sleeveH, sleeveD);
    const sleeveMats = print.sleeve();
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMats);
    sleeve.position.y = bottomY + sleeveH / 2;
    sleeve.castShadow = true; sleeve.receiveShadow = true;
    addEdges(sleeve);
    root.add(sleeve);

    // 内托：上口不封板的开口浅盘；内壁用浅色纸，让内容物在抽拉时可见。
    const trayW = d.trayOuter.L * scale;
    const trayH = d.trayOuter.H * scale;
    const trayD = d.trayOuter.W * scale;
    const trayGeo = new THREE.BoxGeometry(trayW, trayH, trayD);
    const trayMats = print.tray();
    const tray = new THREE.Mesh(trayGeo, trayMats);
    tray.position.y = bottomY + trayH / 2 + (sleeveH - trayH) * 0.22;
    const closedZ = (sleeveD - trayD) / 2;
    const maxSlide = trayD * 0.72;
    tray.position.z = closedZ;
    tray.castShadow = true; tray.receiveShadow = true;
    addEdges(tray, 0.2);
    root.add(tray);
    const content = makeContents(input, scale);
    contentLabel = content.label;
    content.group.position.set(0, -trayH / 2 + Math.max(0.022, t * scale * 1.8), 0);
    tray.add(content.group);
    applyOpenAmount = (p) => { tray.position.z = closedZ + maxSlide * p; };
  }

  // 让相机同时容纳闭合与完全打开时的外廓，避免开盒/抽拉后被裁切。
  applyOpenAmount(1);
  root.updateMatrixWorld(true);
  const openBounds = new THREE.Box3().setFromObject(root);
  applyOpenAmount(0);
  root.updateMatrixWorld(true);
  const closedBounds = new THREE.Box3().setFromObject(root);
  const bounds = closedBounds.clone().union(openBounds);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);
  const radius = Math.max(0.85, size.length() * 0.47);
  const framing=boxFrame(candidate,scale);
  const target=new THREE.Vector3();
  const openedSize=new THREE.Vector3();
  // 留出翻盖和插舌的运动范围，只在开启时改变取景。
  let zoom=1, viewOpen=0;
  function updateCamera(){
    const travel=isDrawer ? viewOpen : Math.sin(viewOpen*Math.PI/2);
    const amount=travel*(1.25-.25*travel);
    target.copy(framing.target).lerp(center,amount);
    const extra=isDrawer?0:Math.max(0,candidate.geometry.derived.tuckDepth*scale*.35);
    openedSize.set(size.x,size.y+extra,size.z);
    const projected=new THREE.Vector3();
    const across=new THREE.Vector3().crossVectors(camera.up,viewDir).normalize();
    const vertical=new THREE.Vector3().crossVectors(viewDir,across);
    const span=v=>Math.abs(v.x)*openedSize.x+Math.abs(v.y)*openedSize.y+Math.abs(v.z)*openedSize.z;
    projected.set(span(across),span(vertical),span(viewDir));
    const closed=fitDistance(framing.size,camera);
    const opened=Math.max(closed,fitDistance(projected,camera,.89));
    aim(camera,target,(closed+(opened-closed)*amount)/zoom);
  }
  updateCamera();

  // Lighting: warm key + cool fill + sky/ground hemisphere. Soft contact shadow.
  const hemi = new THREE.HemisphereLight(0xfff6e6, 0x726b60, 1.65);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff2dc, 3.15);
  key.position.set(-2.2, 4.2, 3.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 16;
  key.shadow.camera.left = -3.4; key.shadow.camera.right = 3.4; key.shadow.camera.top = 3.4; key.shadow.camera.bottom = -3.4;
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.025; key.shadow.radius = 4;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc9ddff, 0.72);
  fill.position.set(3.2, 2.2, -3.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffc58f, 0.55);
  rim.position.set(-0.5, 1.3, -4.0);
  scene.add(rim);
  // Use bounds radius to place shadow camera around the object.
  key.target.position.copy(center);
  key.position.set(center.x - radius * 2.0, center.y + radius * 3.2, center.z + radius * 2.8);
  key.shadow.camera.left = -radius * 2.5; key.shadow.camera.right = radius * 2.5;
  key.shadow.camera.top = radius * 2.5; key.shadow.camera.bottom = -radius * 2.5;
  key.shadow.camera.near = 0.1; key.shadow.camera.far = radius * 12;
  scene.add(key.target);
  const groundMat = new THREE.ShadowMaterial({ color: 0x2c3128, opacity: 0.22 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 12, radius * 12), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);

  // Custom lightweight turntable controls (pointer/touch + keyboard).
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const base = { x: 0, y: 0 };
  let yaw = base.y;
  let pitch = base.x;
  let drag = null;
  let auto = false;
  let visible = true;
  let disposed = false;

  // —— 开合演示：RTE 以背脊为轴掀盖；抽屉沿 Z 轴抽出。可自动播放、暂停在任意角度。 ——
  let openAmount = 0;
  // v2.2: 只自动播放一次——打开后停在 100%，不再无限循环；用户可随时收合/继续/暂停。
  const OPEN_DUR = 1.55;
  let playing = !prefersReduced && (options.autoOpen ?? false);
  let animTarget = 1;
  let lastOpenPercent = -1;
  const ui = document.createElement("div");
  ui.className = "box3d-controls";
  ui.innerHTML = `
    <span class="box3d-content-tag"></span>
    <div class="box3d-controls-row">
      <button type="button" class="box3d-play" aria-label="播放或暂停开合演示"></button>
      <label class="box3d-open-label"><span>开合</span><input type="range" class="box3d-open-range" min="0" max="100" step="1" value="0" aria-label="开合程度" /></label>
      <span class="box3d-open-value">0%</span>
    </div>`;
  ui.querySelector(".box3d-content-tag").textContent = `内容物：${contentLabel}`;
  container.append(ui);
  const playBtn = ui.querySelector(".box3d-play");
  const openRange = ui.querySelector(".box3d-open-range");
  const openValue = ui.querySelector(".box3d-open-value");
  function syncPlayUI() {
    playBtn.textContent = playing ? "⏸ 暂停" : openAmount >= 0.5 ? "↩ 收合" : "▶ 打开演示";
    playBtn.setAttribute("aria-pressed", String(playing));
    container.dataset.openPlaying = String(playing);
  }
  function syncOpenUI(force = false) {
    const pct = Math.round(openAmount * 100);
    if (!force && pct === lastOpenPercent) return;
    lastOpenPercent = pct;
    openRange.value = String(pct);
    openRange.style.setProperty("--open-pct", `${pct}%`);
    openValue.textContent = `${pct}%`;
    container.dataset.openPercent = String(pct);
  }
  function setOpenAmount(value) {
    openAmount = clamp(Number(value) || 0, 0, 1);
    applyOpenAmount(openAmount);
    viewOpen=openAmount;updateCamera();
    syncOpenUI();
    if (!playing) syncPlayUI();
  }
  function setPlaying(next) {
    playing = Boolean(next);
    if (playing) animTarget = openAmount >= 0.5 ? 0 : 1;
    syncPlayUI();
  }
  function onOpenInput(event) {
    playing = false;
    setOpenAmount(Number(event.target.value) / 100);
    syncPlayUI();
    container.dataset.userInteracted = "true";
  }
  function onPlayClick(event) {
    event.stopPropagation();
    if (playing) { playing = false; syncPlayUI(); }
    else { animTarget = openAmount >= 0.5 ? 0 : 1; playing = true; syncPlayUI(); }
  }
  openRange.addEventListener("input", onOpenInput);
  playBtn.addEventListener("click", onPlayClick);
  setOpenAmount(playing ? 0 : (options.initialOpen ?? 0));
  syncPlayUI();
  syncOpenUI(true);
  container.dataset.openKind = openKind;
  container.dataset.contentType = contentLabel;

  const onPointerDown = (e) => {
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    auto = false;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.classList.add("is-grabbing");
    container.dataset.userInteracted = "true";
  };
  const onPointerMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    yaw += (e.clientX - drag.x) * 0.009;
    pitch = clamp(pitch + (e.clientY - drag.y) * 0.006, -0.36, 0.64);
    drag.x = e.clientX; drag.y = e.clientY;
  };
  const onPointerUp = (e) => { if (!drag || e.pointerId === drag.id) { drag = null; canvas.classList.remove("is-grabbing"); } };
  const reset = () => { yaw = base.y; pitch = base.x; zoom = 1; auto = false; playing = false; animTarget = 0; setOpenAmount(0); updateCamera(); };
  const onDouble = () => reset();
  const onWheel = (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0012), 0.72, 1.55); updateCamera(); auto = false; };
  const onKey = (e) => {
    const map = { ArrowLeft: ["yaw", 0.12], ArrowRight: ["yaw", -0.12], ArrowUp: ["pitch", -0.07], ArrowDown: ["pitch", 0.07] };
    if (map[e.key]) {
      e.preventDefault(); auto = false;
      if (map[e.key][0] === "yaw") yaw += map[e.key][1]; else pitch = clamp(pitch + map[e.key][1], -0.36, 0.64);
    } else if (e.key === "+" || e.key === "=") zoom = clamp(zoom * 1.08, 0.72, 1.55);
    else if (e.key === "-") zoom = clamp(zoom / 1.08, 0.72, 1.55);
    else if (e.key === " ") { e.preventDefault(); if (playing) { playing = false; syncPlayUI(); } else { animTarget = openAmount >= 0.5 ? 0 : 1; playing = true; syncPlayUI(); } }
    else if (e.key === "o" || e.key === "O") { playing = false; setOpenAmount(openAmount > 0.5 ? 0 : 1); }
    else if (e.key === "Home" || e.key === "0") reset();
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("dblclick", onDouble);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); container.dataset.threeState = "lost"; });

  function resize() {
    if (disposed) return;
    const [w,h]=canvasSize(container,ui);
    renderer.setSize(w, h, true);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    updateCamera();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();
  const io = new IntersectionObserver((entries) => { visible = entries.some((x) => x.isIntersecting); }, { threshold: 0.02 });
  io.observe(container);

  let raf = 0;
  let lastTime = 0;
  function frame(tm) {
    if (disposed) return;
    const dt = Math.min(0.05, (tm - lastTime) / 1000 || 0.016);
    lastTime = tm;
    if (auto && !drag) { yaw += dt * 0.11; }
    if (playing) {
      const dir = Math.sign(animTarget - openAmount) || 1;
      const next = clamp(openAmount + dir * dt / OPEN_DUR, 0, 1);
      const arrived = dir > 0 ? next >= animTarget : next <= animTarget;
      setOpenAmount(arrived ? animTarget : next);
      if (arrived) {
        playing = false;
        syncPlayUI();
      }
    }
    root.rotation.y = yaw;
    root.rotation.x = pitch;
    if (visible) renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  renderer.render(scene,camera);
  container.dataset.threeState = "ready";
  container.dataset.threeStyle = candidate.geometry.style;
  container.dataset.threeDetail = isDrawer ? "sleeve+tray+contents" : "body+inner+lid+4dust+topTuck";
  container.classList.toggle("is-hero3d", Boolean(options.hero));
  raf = requestAnimationFrame(frame);

  return {
    reset,
    paperSource(){playing=false;syncPlayUI();return {camera,root,canvas,open:openAmount}},
    setOpen: setOpenAmount,
    setPlaying,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("dblclick", onDouble);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("keydown", onKey);
      openRange.removeEventListener("input", onOpenInput);
      playBtn.removeEventListener("click", onPlayClick);
      disposeObject(scene);
      ground.geometry.dispose(); groundMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove();
      ui.remove();
    },
  };
}

export { disposeObject };
