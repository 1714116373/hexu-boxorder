/**
 * 圆筒 / 六角 / 八角套盖礼盒的 3D 预览。
 * 盖顶使用真实 artwork 面板贴图；侧壁按同一个多边形/椭圆环生成。
 * fold 模式演示“罐盖从上方落下并套合”，open 模式演示“提盖打开”。
 */
import * as T from "../vendor/three.module.js";
import { getArtworkTheme, stockInsideTone } from "./artwork.js";
import { printMaterials } from "./print3d.js";
import { makeContents } from "./contents.js";
import { viewDir, fitDistance, aim, canvasSize } from "./framing.js";

const S = 0.02;

function ring(rx, ry, n) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
    return [rx * Math.cos(a), ry * Math.sin(a)];
  });
}

function facetGeometry(a, b, y0, y1) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute([a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

export function createRadial3D(container, candidate, input, mode) {
  const g = candidate.geometry, d = g.derived, n = d.sides;
  const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
  container.dataset.radialStyle = g.style; container.dataset.radialTheme = theme.id; container.dataset.radialStock = input.stockTone || "white";
  const fold = mode === "fold", live = mode === "live";
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.className = live ? "live3d-canvas" : fold ? "fold3d-canvas" : "box3d-canvas";
  canvas.style.cssText = "display:block;touch-action:none;cursor:grab;position:absolute;top:0;left:0";
  container.append(canvas);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .01, 100);
  const root = new T.Group(), pivot = new T.Group();
  pivot.scale.setScalar(S); root.add(pivot); scene.add(root);
  container.dataset.radialTop = "pending";
  const print = printMaterials(renderer, candidate, input, () => {
    dirty = true; container.dataset.radialTop = "loaded";
    if (topMaterial?.map) { container.dataset.radialMap = `${topMaterial.map.image.width}x${topMaterial.map.image.height}`; container.dataset.radialColor = topMaterial.color.getHexString(); }
  });
  const listeners = new AbortController(), on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: listeners.signal });
  const solid = (color) => { const m = print.blank(color); m.side = T.DoubleSide; return m; };
  const bodyMat = solid(theme.surface), lidMat = solid(theme.surfaceAlt), baseMat = solid(stockInsideTone(input.stockTone));

  // 罐身：多边形/椭圆环壁，外侧为表面主题色；内底用所选纸材本色。
  const bodyRing = ring(d.bodyRx, d.bodyRy, n), capRing = ring(d.capRx, d.capRy, n);
  const body = new T.Group(); pivot.add(body);
  for (let i = 0; i < n; i += 1) body.add(new T.Mesh(facetGeometry(bodyRing[i], bodyRing[(i + 1) % n], 0, d.bodyH), bodyMat));
  const baseVertices = bodyRing.flatMap(([x, z]) => [x, .08, z]);
  const baseGeo = new T.BufferGeometry();
  baseGeo.setAttribute("position", new T.Float32BufferAttribute(baseVertices, 3));
  baseGeo.setIndex(Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  baseGeo.computeVertexNormals(); body.add(new T.Mesh(baseGeo, baseMat));

  // 套盖：外圈比罐身略大；盖顶直接取 cap-root 的印刷面板贴图。
  const lid = new T.Group(); pivot.add(lid);
  for (let i = 0; i < n; i += 1) lid.add(new T.Mesh(facetGeometry(capRing[i], capRing[(i + 1) % n], 0, d.capH), lidMat));
  const capRoot = g.parts.find((p) => p.id === "cap-root");
  const xs = capRoot.poly.map((v) => v[0]), ys = capRoot.poly.map((v) => v[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const topGeo = new T.BufferGeometry();
  topGeo.setAttribute("position", new T.Float32BufferAttribute(capRoot.poly.flatMap(([x, y]) => [x - cx, d.capH, y - cy]), 3));
  topGeo.setAttribute("uv", new T.Float32BufferAttribute(capRoot.poly.flatMap(([x, y]) => [(x - minX) / (maxX - minX), (y - minY) / (maxY - minY)]), 2));
  topGeo.setIndex(Array.from({ length: capRoot.poly.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  topGeo.computeVertexNormals();
  const topMaterial = print.face("cap-root"); topMaterial.side = T.DoubleSide;
  container.dataset.radialUv = Array.from(topGeo.attributes.uv.array.slice(0, 8)).map((v) => v.toFixed(2)).join(",");
  lid.add(new T.Mesh(topGeo, topMaterial));

  const closedY = d.bodyH - d.capH + d.caliper * 0.5;
  const lift = Math.min(d.bodyH * 0.62, d.capH * 0.85 + 18);
  if (mode === "open") {
    const { group } = makeContents(input, S);
    group.position.y = .012; root.add(group);
    const key = new T.DirectionalLight(0xfff6e7, 1.65); key.position.set(2, 5, 3);
    scene.add(key, new T.HemisphereLight(0xfffdf8, 0xd0b392, 1.65));
  }

  let dirty = true, progress = fold ? 0 : 1, open = 0, play = false, prev = 0, zoom = 1, drag, raf, ui, bar, label, value, button;
  if (!live) {
    ui = document.createElement("div"); ui.className = "box3d-controls fold3d-controls";
    ui.innerHTML = '<span class="box3d-content-tag fold-stage-label"></span><div class="box3d-controls-row"><button class="box3d-play fold-play" type="button">播放</button><label class="box3d-open-label"><span>' + (fold ? "套合" : "开盒") + '</span><input class="box3d-open-range fold-range" type="range" min="0" max="100" step=".1" value="0" aria-label="演示进度"></label><span class="box3d-open-value fold-value">0%</span></div>';
    container.append(ui); bar = ui.querySelector("input"); label = ui.firstChild; value = ui.querySelector(".fold-value"); button = ui.querySelector("button");
    on(bar, "pointerdown", () => { play = false; dirty = true; });
    on(bar, "input", () => { play = false; set(+bar.value / 100); });
    on(button, "click", () => { if (current() >= 1) set(0); play = !play; prev = performance.now(); dirty = true; });
  }
  function current() { return fold ? progress : open; }
  function set(p) { if (fold) progress = p; else open = p; dirty = true; }
  function resize() { const [w, h] = canvasSize(container, ui); renderer.setSize(w, h); camera.aspect = w / h; dirty = true; }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  function adjust(z) { if (!z) { root.rotation.set(0, 0, 0); zoom = 1; } else zoom = Math.max(.55, Math.min(2.5, zoom * z)); dirty = true; }
  on(canvas, "pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY, root.rotation.y, root.rotation.x]; });
  on(canvas, "pointermove", (e) => { if (!drag) return; root.rotation.y = drag[2] + (e.clientX - drag[0]) * .01; root.rotation.x = drag[3] + (e.clientY - drag[1]) * .01; dirty = true; });
  on(canvas, "lostpointercapture", () => { drag = null; });
  on(canvas, "dblclick", () => adjust(0));
  on(canvas, "wheel", (e) => { e.preventDefault(); adjust(Math.exp(-e.deltaY * .001)); });

  function render() {
    const liftNow = fold ? lift * (1 - progress) : lift * open;
    lid.position.y = closedY + liftNow;
    const size = new T.Vector3(Math.max(d.capRx, d.capRy) * 2.12, d.bodyH + d.capH * .55 + liftNow * .72, Math.max(d.capRx, d.capRy) * 2.12).multiplyScalar(S);
    const target = new T.Vector3(0, S * (d.bodyH * .5 + liftNow * .42), 0);
    aim(camera, target, fitDistance(size, camera, .84) / zoom);
    if (ui) {
      const pct = current() * 100; bar.value = pct; value.textContent = Math.round(pct) + "%";
      button.textContent = play ? "暂停" : pct >= 100 ? "重播" : "播放";
      label.textContent = fold ? (pct < 12 ? "罐盖对准" : pct >= 100 ? "套合完成" : "落下套合") : (pct >= 100 ? "已打开" : "提起罐盖");
    }
    renderer.render(scene, camera); dirty = false;
  }
  function tick(now) {
    if (play) { set(Math.min(1, current() + Math.min(64, now - prev) / (fold ? 2400 : 1700))); prev = now; if (current() === 1) play = false; }
    if (dirty) render(); raf = requestAnimationFrame(tick);
  }
  render(); raf = requestAnimationFrame(tick);
  return {
    adjust, gift: true, round: true, setProgress(p) { set(p); render(); },
    paperSource() { play = false; return { camera, root, canvas, progress, open }; },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); listeners.abort();
      scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
      renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove(); ui?.remove();
    },
  };
}
