import { printMaterials } from "./print3d.js";
import {viewDir,boxFrame,fitDistance,aim,canvasSize} from "./framing.js";
/**
 * v2.2 · 需求页常驻 3D 草模：与 2D 展开图共用同一份实时 candidate/input。
 * 专为高频更新设计：一个 renderer 持久复用，update() 只替换几何与 CMF 材质。
 * 它是外观/尺寸反馈，不替代方案页的完整可开合 3D 与工程几何。
 */
import * as THREE from "../vendor/three.module.js";
import { getArtworkTheme } from "./artwork.js";
import { disposeObject } from "./box3d.js";

export function createLiveBox3D(container) {
  if (!container) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    container.dataset.live3d = "unavailable";
    return null;
  }
  const canvas = renderer.domElement;
  canvas.className = "live3d-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "实时 3D 草模，随尺寸、盒型、纸张和外观主题变化");
  canvas.tabIndex = 0;
  container.replaceChildren(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
  scene.add(new THREE.HemisphereLight(0xfff4de, 0x8a806f, 2.1));
  const key = new THREE.DirectionalLight(0xfff0d3, 3.0);
  key.position.set(-2.4, 4, 3.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc1d9ff, 0.7);
  fill.position.set(3, 2, -3);
  scene.add(fill);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.ShadowMaterial({ color: 0x2f3328, opacity: 0.11 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  let root = null;
  let radius = 1.7, framing;
  let center = new THREE.Vector3(0, 0.6, 0);
  let yaw = 0, pitch = 0;
  let zoom = 1;
  let dirty = true, disposed = false, visible = true, raf = 0;
  let drag = null;
  container.dataset.live3d = "ready";

  function updateCamera() {
    if(framing) aim(camera,framing.target,fitDistance(framing.size,camera)/zoom);
    if (root) { root.rotation.x = pitch; root.rotation.y = yaw; }
    dirty = true;
  }

  function update(candidate, input) {
    if (disposed || !candidate || !input) return;
    if (root) { scene.remove(root); disposeObject(root); root = null; }
    const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
    const scale = 0.02;
    framing=boxFrame(candidate,scale);
    root = new THREE.Group();
    const print = printMaterials(renderer,candidate,input,()=>{ dirty=true; });
    if (candidate.geometry.style === "DRW") {
      const d = candidate.geometry.derived;
      const sw = framing.w;
      const sh = framing.h;
      const sd = d.sleeveInner.D * scale;
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), print.sleeve());
      sleeve.position.y = sh / 2;
      sleeve.castShadow = sleeve.receiveShadow = true;
      root.add(sleeve);
      // 内托：比外袖更浅的纸色部件，闭合时与外袖平齐，并随尺寸重算。
      const tw = d.trayOuter.L * scale - 0.01;
      const th = d.trayOuter.H * scale - 0.022;
      const td = d.trayOuter.W * scale - 0.02;
      const trayMat = print.tray();
      const tray = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), trayMat);
      tray.position.set(0, th / 2 + (sh - th) * 0.18, (sd - td) / 2);
      tray.castShadow = tray.receiveShadow = true;
      root.add(tray);
    } else {
      const w = candidate.inside.L * scale;
      const h = candidate.inside.H * scale;
      const d = candidate.inside.W * scale;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), print.body());
      mesh.position.y = h / 2;
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    scene.add(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    radius = Math.max(0.8, size.length() * 0.49);
    ground.position.y = 0;
    ground.geometry.dispose();
    ground.geometry = new THREE.CircleGeometry(radius * 2.1, 48);
    updateCamera();
    renderer.render(scene,camera); dirty=false;
    container.dataset.live3dStyle = candidate.geometry.style;
    container.dataset.live3dTheme = theme.id || input.artworkTheme || "";
    container.dataset.live3dStock = input.stockTone || "white";
    container.dataset.live3dRev = String(Number(container.dataset.live3dRev || 0) + 1);
  }

  function resize() {
    if (disposed) return;
    const [w,h]=canvasSize(container,container.querySelector(".view-tools"));
    renderer.setSize(w, h, true);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    camera.aspect = w / h; updateCamera();
    camera.updateProjectionMatrix();
    dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  const io = new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); if (visible) dirty = true; });
  io.observe(container);
  resize();
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); canvas.classList.add("is-grabbing"); };
  const onMove = (e) => { if (!drag) return; yaw += (e.clientX - drag.x) * 0.01; pitch = Math.max(-0.25, Math.min(0.55, pitch + (e.clientY - drag.y) * 0.006)); drag.x = e.clientX; drag.y = e.clientY; updateCamera(); };
  const onUp = () => { drag = null; canvas.classList.remove("is-grabbing"); };
  const onWheel = (e) => { e.preventDefault(); zoom = Math.max(0.74, Math.min(1.5, zoom * Math.exp(-e.deltaY * 0.001))); updateCamera(); };
  const onDouble = () => { yaw = 0; pitch = 0; zoom = 1; updateCamera(); };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("dblclick", onDouble);
  function frame() {
    if (disposed) return;
    if (dirty && visible && root) { renderer.render(scene, camera); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    update,
    paperSource(){return {camera,root,canvas}},
    adjust(factor){if(!factor)onDouble();else {zoom=Math.max(.74,Math.min(1.5,zoom*factor));updateCamera()}},
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("dblclick", onDouble);
      if (root) disposeObject(root);
      disposeObject(ground); ground.geometry?.dispose(); ground.material.dispose();
      renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove();
      container.dataset.live3d = "disposed";
    },
  };
}
