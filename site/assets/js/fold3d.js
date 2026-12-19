/**
 * v2.2 · 从平面到 3D 的组装演示
 * - RTE：五块主面板的真实铰接展开图 → 四壁绕底边折起 → 顶盖合拢。只画主要面板，是装配示意，不是完整糊盒机运动学。
 * - 抽屉礼盒：因两件结构不同，演示“内托推入外袖”的双件套合。
 * 自动播放只执行一次；可暂停、拖动进度条、重播，不会无限循环。
 */
import * as THREE from "../vendor/three.module.js";
import { getArtworkTheme } from "./artwork.js";
import { hero, emblem, disposeObject, paperMaterial } from "./box3d.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
const fmtStage = (style, p) => {
  if (style === "DRW") return p < 0.04 ? "双件分离" : p < 0.98 ? "内托推入外袖" : "套合完成";
  return p < 0.06 ? "展开平面" : p < 0.68 ? "四壁折起" : p < 0.999 ? "上盖合拢" : "成型完成";
};

export function createFold3D(container, candidate, input, options = {}) {
  if (!container || !candidate) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
  catch (error) { container.dataset.foldState = "unavailable"; container.dataset.foldError = String(error.message || error); return null; }
  const canvas = renderer.domElement;
  canvas.className = "fold3d-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", candidate.geometry.style === "DRW" ? "抽屉礼盒双件套合演示" : "反插盒从平面展开到立体的折叠过程演示");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), colorMat(theme.paper));
    bottom.castShadow = bottom.receiveShadow = true; edges(bottom);
    root.add(bottom);

    const wallMat = colorMat(theme.surface);
    const backMat = colorMat(theme.paper);
    const hinge = (position, geo, material) => {
      const pivot = new THREE.Group();
      pivot.position.copy(position);
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true; mesh.receiveShadow = true; edges(mesh);
      pivot.add(mesh); root.add(pivot);
      return { pivot, mesh };
    };
    // 四壁各自绕底边铰接。0 = 摊平在桌面，±90° = 折成竖直。
    const frontMat = paperMaterial(renderer, w * 100, h * 100, (c, W, H) => { c.fillStyle = theme.surface; c.fillRect(0, 0, W, H); hero(c, W, H, theme, input); });
    frontMat.roughness = 0.78;
    const front = hinge(new THREE.Vector3(0, 0, d / 2), new THREE.BoxGeometry(w, t, h), frontMat);
    front.mesh.position.z = h / 2;
    const backWall = hinge(new THREE.Vector3(0, 0, -d / 2), new THREE.BoxGeometry(w, t, h), backMat);
    backWall.mesh.position.z = -h / 2;
    const leftWall = hinge(new THREE.Vector3(-w / 2, 0, 0), new THREE.BoxGeometry(h, t, d), wallMat);
    leftWall.mesh.position.x = -h / 2;
    const rightWall = hinge(new THREE.Vector3(w / 2, 0, 0), new THREE.BoxGeometry(h, t, d), wallMat);
    rightWall.mesh.position.x = h / 2;

    // 顶盖：待四壁立起后从后棱上方翻下来合拢。
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, h + t, -d / 2);
    const lidMat = paperMaterial(renderer, w * 100, d * 100, (c, W, H) => { c.fillStyle = theme.surfaceAlt; c.fillRect(0, 0, W, H); emblem(c, W, H, theme, input); });
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), lidMat);
    lidMesh.position.z = d / 2;
    lidMesh.castShadow = lidMesh.receiveShadow = true;
    edges(lidMesh);
    lidPivot.add(lidMesh);
    root.add(lidPivot);

    apply = (p) => {
      const wallP = smooth(p / 0.68);
      const lidP = smooth((p - 0.6) / 0.4);
      front.pivot.rotation.x = -Math.PI / 2 * wallP;
      backWall.pivot.rotation.x = Math.PI / 2 * wallP;
      leftWall.pivot.rotation.z = -Math.PI / 2 * wallP;
      rightWall.pivot.rotation.z = Math.PI / 2 * wallP;
      lidPivot.visible = p > 0.56;
      lidPivot.rotation.x = -1.66 * (1 - lidP);
    };
  } else {
    // 抽屉礼盒：先看到外袖与浅色内托是两个分离部件，再把内托沿 Z 轴推入外袖。
    const d = candidate.geometry.derived;
    const sw = (d.sleeveInner.L + candidate.material.caliperMm) * scale + 0.012;
    const sh = (d.sleeveInner.H + candidate.material.caliperMm) * scale + 0.012;
    const sd = d.sleeveInner.D * scale;
    const sleeveMats = [];
    const topHero = paperMaterial(renderer, sw * 100, sd * 100, (c, W, H) => { c.fillStyle = theme.surface; c.fillRect(0, 0, W, H); hero(c, W, H, theme, input); });
    const openMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 6; i += 1) sleeveMats.push(i === 2 ? topHero : (i === 4 || i === 5) ? openMat : colorMat(i === 3 ? theme.paper : theme.surface));
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), sleeveMats);
    sleeve.position.y = sh / 2;
    sleeve.castShadow = sleeve.receiveShadow = true; edges(sleeve);
    root.add(sleeve);
    const tw = d.trayOuter.L * scale - 0.012;
    const th = d.trayOuter.H * scale - 0.022;
    const td = d.trayOuter.W * scale - 0.022;
    const trayMat = colorMat(theme.paper, 0.88);
    trayMat.color.offsetHSL(0, -0.04, 0.06);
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

  // 相机同时容纳展开平面、半折和完全成型。
  function boundsAt(p) { apply(p); root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(root); }
  const radiusOf = (b) => { const s = new THREE.Vector3(); b.getSize(s); return Math.max(0.62, s.length() * 0.42); };
  const b0 = boundsAt(0), bMid = boundsAt(0.68), b1 = boundsAt(1);
  const bounds = b0.clone().union(bMid).union(b1);
  const r0 = radiusOf(b0), rMid = radiusOf(bMid), r1 = radiusOf(b1);
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  bounds.getSize(size); bounds.getCenter(center);
  const radius = Math.max(r0, rMid, r1);
  const vr0 = r0 * 0.97, vrMid = rMid, vr1 = r1 * 1.32;
  let viewRadius = vr0;
  const viewRadiusAt = (p) => {
    if (style === "DRW") return vr0 + (vr1 - vr0) * smooth(p);
    return p <= 0.68 ? vr0 + (vrMid - vr0) * smooth(p / 0.68) : vrMid + (vr1 - vrMid) * smooth((p - 0.68) / 0.32);
  };
  const dir = new THREE.Vector3(0.55, 0.49, 0.77).normalize();
  function updateCamera() {
    const fov = camera.fov * Math.PI / 180;
    const dist = viewRadius / Math.sin(fov / 2) * 0.92;
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.near = Math.max(0.01, dist / 100); camera.far = dist * 20;
    camera.lookAt(center); camera.updateProjectionMatrix();
  }
  updateCamera();
  const hemi = new THREE.HemisphereLight(0xfff5e2, 0x83796b, 1.95); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0d7, 3.1);
  key.position.copy(center).add(new THREE.Vector3(-radius * 1.9, radius * 3.1, radius * 2.6));
  key.target.position.copy(center);
  key.castShadow = true; key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.left = -radius * 2.3; key.shadow.camera.right = radius * 2.3;
  key.shadow.camera.top = radius * 2.3; key.shadow.camera.bottom = -radius * 2.3;
  key.shadow.camera.near = 0.1; key.shadow.camera.far = radius * 12;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xc6daff, 0.7); fill.position.set(radius * 2, radius * 2, -radius * 2); scene.add(fill);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 11, radius * 11), new THREE.ShadowMaterial({ color: 0x2a3027, opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.07; ground.receiveShadow = true; scene.add(ground);

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let progress = 0;
  const shouldAuto = !prefersReduced && (options.autoPlay ?? true);
  let autoStarted = false;
  let playing = false;
  const DUR = style === "DRW" ? 3.0 : 5.2;
  let disposed = false, visible = true, dirty = true, raf = 0, last = 0;
  const ui = document.createElement("div");
  ui.className = "box3d-controls fold3d-controls";
  ui.innerHTML = `<span class="box3d-content-tag fold-stage-label"></span><div class="box3d-controls-row"><button type="button" class="box3d-play fold-play" aria-label="播放、暂停或重播折叠演示"></button><label class="box3d-open-label"><span>${style === "DRW" ? "套合" : "折叠"}</span><input type="range" class="box3d-open-range fold-range" min="0" max="100" step="1" value="0" aria-label="折叠或套合进度" /></label><span class="box3d-open-value fold-value">0%</span></div>`;
  container.append(ui);
  const playBtn = ui.querySelector(".fold-play"), range = ui.querySelector(".fold-range"), value = ui.querySelector(".fold-value"), stageLabel = ui.querySelector(".fold-stage-label");
  function syncUI() {
    const pct = Math.round(progress * 100);
    range.value = String(pct); range.style.setProperty("--open-pct", `${pct}%`); value.textContent = `${pct}%`;
    stageLabel.textContent = `${style === "DRW" ? "双件套合" : "折叠过程"} · ${fmtStage(style, progress)}`;
    playBtn.textContent = playing ? "⏸ 暂停" : progress >= 0.999 ? (style === "DRW" ? "↻ 重播套合" : "↻ 重播折叠") : progress <= 0 ? "▶ 播放折叠" : "▶ 继续折叠";
    container.dataset.foldPercent = String(pct);
    container.dataset.foldStage = fmtStage(style, progress);
    container.dataset.foldPlaying = String(playing);
    playBtn.setAttribute("aria-pressed", String(playing));
    dirty = true;
  }
  function setProgress(next) {
    progress = clamp01(next); apply(progress);
    viewRadius = viewRadiusAt(progress); updateCamera(); syncUI();
  }
  function togglePlay() { if (playing) playing = false; else { if (progress >= 0.999) progress = 0; playing = true; } syncUI(); }
  range.addEventListener("input", () => { playing = false; setProgress(Number(range.value) / 100); container.dataset.userInteracted = "true"; });
  playBtn.addEventListener("click", (event) => { event.stopPropagation(); togglePlay(); });
  function resize() {
    if (disposed) return;
    const rect = container.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const controlsH = Math.ceil(ui.getBoundingClientRect().height || 56);
    const h = Math.max(190, Math.floor(rect.height - controlsH - 4));
    renderer.setSize(w, h, true); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  const io = new IntersectionObserver((entries) => {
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
    const dt = Math.min(0.05, (tm - last) / 1000 || 0.016); last = tm;
    if (playing) {
      progress = Math.min(1, progress + dt / DUR);
      if (progress >= 1) playing = false;
      apply(progress); viewRadius = viewRadiusAt(progress); updateCamera(); syncUI();
    }
    if (visible && dirty) { renderer.render(scene, camera); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  container.dataset.foldState = "ready"; container.dataset.foldKind = style; container.dataset.foldDuration = String(DUR);
  setProgress(0);
  raf = requestAnimationFrame(frame);
  return {
    setProgress,
    replay() { progress = 0; playing = !prefersReduced; syncUI(); },
    dispose() {
      if (disposed) return;
      disposed = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      range.removeEventListener("input", () => {}); playBtn.removeEventListener("click", () => {});
      disposeObject(scene); renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove(); ui.remove();
    },
  };
}
