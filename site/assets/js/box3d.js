/**
 * 盒序 HÉXÙ v2 · 交互式 3D 包装预览（Three.js 本地打包，无 CDN）
 * 按已选方案的真实尺寸比例生成成型外观：RTE 闭合盒 / 抽屉礼盒（外袖 + 半抽出的内托）。
 * 可直接拖动/键盘旋转、滚轮缩放、双击复位；外观使用 artwork.js 的同一 CMF 主题。
 */

import * as THREE from "../vendor/three.module.js";
import { clamp } from "./engine.js";
import { getArtworkTheme } from "./artwork.js";

const TAU = Math.PI * 2;

function hexA(hex, alpha) {
  const c = hex.replace("#", "");
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function noise(ctx, w, h, seed) {
  const rand = rng(seed);
  ctx.save();
  for (let i = 0; i < Math.round((w * h) / 950); i += 1) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,.045)" : "rgba(0,0,0,.035)";
    const size = 0.6 + rand() * 1.7;
    ctx.fillRect(rand() * w, rand() * h, size, size);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapChars(ctx, text, maxWidth, maxLines = 3) {
  const chars = Array.from(String(text || ""));
  const lines = [];
  let current = "";
  for (const ch of chars) {
    if (current && ctx.measureText(current + ch).width > maxWidth) {
      lines.push(current);
      current = ch;
      if (lines.length === maxLines) break;
    } else current += ch;
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.length ? lines : [String(text || "")];
}

function spaced(text, gap = "\u2009") {
  return Array.from(String(text || "")).join(gap);
}

function pattern(ctx, theme, w, h, role) {
  if (theme.plain) return;
  ctx.save();
  if (role === "hero") {
    if (theme.pattern === "pine") {
      ctx.fillStyle = theme.accent;
      ctx.beginPath(); ctx.arc(w * 0.83, h * 0.245, w * 0.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = hexA(theme.accent, 0.32); ctx.lineWidth = Math.max(1.2, w * 0.003);
      ctx.beginPath(); ctx.arc(w * 0.83, h * 0.245, w * 0.32, 0, TAU); ctx.stroke();
      ctx.strokeStyle = hexA(theme.accent, 0.28); ctx.lineWidth = Math.max(1, w * 0.003);
      for (let i = 0; i < 3; i += 1) {
        const cx = w * (0.59 + i * 0.13);
        ctx.beginPath(); ctx.moveTo(cx - w * 0.075, h); ctx.lineTo(cx, h * (0.66 - i * 0.045)); ctx.lineTo(cx + w * 0.075, h); ctx.stroke();
      }
    } else if (theme.pattern === "ripple") {
      for (let i = 0; i < 7; i += 1) {
        ctx.strokeStyle = hexA(theme.accent, i === 1 ? 0.84 : 0.3);
        ctx.lineWidth = Math.max(1.1, w * (i === 1 ? 0.006 : 0.0034));
        ctx.beginPath(); ctx.arc(w * 0.92, h * 1.03, w * (0.16 + i * 0.092), 0, TAU); ctx.stroke();
      }
    } else if (theme.pattern === "grain") {
      for (let i = 0; i < 8; i += 1) {
        const x = w * (0.58 + i * 0.051);
        ctx.strokeStyle = hexA(theme.accent, i % 2 ? 0.26 : 0.55);
        ctx.lineWidth = Math.max(1, w * 0.004);
        ctx.beginPath(); ctx.moveTo(x, h * 0.98); ctx.quadraticCurveTo(x - w * 0.06, h * 0.5, x + w * 0.025, h * 0.16); ctx.stroke();
        ctx.fillStyle = hexA(theme.accent, 0.62);
        for (let k = 0; k < 3; k += 1) {
          ctx.save(); ctx.translate(x + w * 0.012, h * (0.34 + k * 0.095)); ctx.rotate(-0.58);
          ctx.beginPath(); ctx.ellipse(0, 0, w * 0.028, w * 0.011, 0, 0, TAU); ctx.fill(); ctx.restore();
        }
      }
    } else if (theme.pattern === "moon") {
      ctx.fillStyle = theme.accent;
      ctx.beginPath(); ctx.arc(w * 0.81, h * 0.245, w * 0.21, 0, TAU); ctx.fill();
      ctx.fillStyle = theme.surface;
      ctx.beginPath(); ctx.arc(w * 0.885, h * 0.208, w * 0.185, 0, TAU); ctx.fill();
      ctx.fillStyle = hexA(theme.light, 0.82);
      for (const [px, py, rr] of [[0.59, 0.15, 0.007], [0.68, 0.3, 0.005], [0.93, 0.43, 0.009], [0.52, 0.39, 0.004]]) {
        ctx.beginPath(); ctx.arc(w * px, h * py, w * rr, 0, TAU); ctx.fill();
      }
    }
  } else if (role === "emblem") {
    ctx.strokeStyle = theme.accent; ctx.lineWidth = Math.max(1.5, w * 0.007);
    ctx.beginPath(); ctx.arc(w / 2, h * 0.55, Math.min(w, h) * 0.255, 0, TAU); ctx.stroke();
    ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(w / 2, h * 0.55, Math.min(w, h) * 0.228, 0, TAU); ctx.fill();
  } else if (role === "back") {
    ctx.strokeStyle = hexA(theme.ink, 0.23); ctx.lineWidth = Math.max(1, w * 0.004);
    roundRect(ctx, w * 0.055, h * 0.065, w * 0.89, h * 0.87, w * 0.025); ctx.stroke();
    ctx.fillStyle = hexA(theme.accent, 0.8); ctx.fillRect(w * 0.085, h * 0.83, w * 0.83, Math.max(1.8, h * 0.007));
  } else if (role === "side") {
    ctx.fillStyle = theme.accent; ctx.fillRect(w * 0.2, h * 0.08, w * 0.033, h * 0.84);
    ctx.fillStyle = hexA(theme.ink, 0.26); ctx.fillRect(w * 0.248, h * 0.08, w * 0.014, h * 0.84);
  }
  ctx.restore();
}

function hero(ctx, w, h, theme, input) {
  noise(ctx, w, h, 7);
  pattern(ctx, theme, w, h, "hero");
  if (theme.plain) return;
  const brand = String(input.brand || "盒序").slice(0, 24);
  const name = String(input.productName || "未命名产品").slice(0, 40);
  const pad = w * 0.105;
  const brandFs = clamp(w * 0.041, 22, 42);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.light;
  ctx.font = `700 ${brandFs}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
  ctx.fillText(spaced(brand.toUpperCase()), pad, pad + brandFs);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(pad, pad + brandFs + w * 0.024, Math.min(w * 0.23, 150), Math.max(4, w * 0.007));
  const nameFs = clamp(w * 0.088, 32, 84);
  ctx.font = `700 ${nameFs}px "SimSun","Songti SC","Noto Serif SC",serif`;
  const lines = wrapChars(ctx, name, w - 2 * pad, 3);
  const lh = nameFs * 1.16;
  const bottom = h - pad - nameFs * 0.35;
  const start = bottom - (lines.length - 1) * lh;
  lines.forEach((line, i) => ctx.fillText(line, pad, start + i * lh));
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = theme.light;
  ctx.font = `500 ${clamp(w * 0.023, 11, 19)}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
  ctx.fillText(spaced(theme.micro.split(" · ").slice(-1)[0], "\u200a"), pad, h - pad * 0.53);
  ctx.globalAlpha = 1;
}

function emblem(ctx, w, h, theme, input) {
  noise(ctx, w, h, 19);
  pattern(ctx, theme, w, h, "emblem");
  if (theme.plain) return;
  const brand = String(input.brand || "盒序").slice(0, 24);
  const glyph = Array.from(brand || input.productName || "盒")[0];
  const fs = Math.min(w, h) * 0.34;
  ctx.fillStyle = theme.surfaceAlt;
  ctx.font = `700 ${fs}px "SimSun","Songti SC","Noto Serif SC",serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, w * 0.5, h * 0.555);
}

function back(ctx, w, h, theme, input) {
  noise(ctx, w, h, 31);
  pattern(ctx, theme, w, h, "back");
  if (theme.plain) return;
  const brand = String(input.brand || "盒序").slice(0, 24);
  const name = String(input.productName || "未命名产品").slice(0, 40);
  const pad = w * 0.105;
  ctx.fillStyle = theme.ink;
  ctx.font = `700 ${clamp(w * 0.041, 20, 38)}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(spaced(brand.toUpperCase()), pad, pad * 1.55);
  const fs = clamp(w * 0.065, 27, 54);
  ctx.font = `700 ${fs}px "SimSun","Songti SC","Noto Serif SC",serif`;
  const lines = wrapChars(ctx, name, w - 2 * pad, 3);
  lines.forEach((line, i) => ctx.fillText(line, pad, h * 0.38 + i * fs * 1.22));
  ctx.globalAlpha = 0.64;
  ctx.font = `500 ${clamp(w * 0.021, 11, 17)}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
  ctx.fillText(spaced(theme.micro.split(" · ").slice(-1)[0], "\u200a"), pad, h * 0.9);
  ctx.globalAlpha = 1;
}

function side(ctx, w, h, theme, input) {
  ctx.fillStyle = theme.side;
  ctx.fillRect(0, 0, w, h);
  noise(ctx, w, h, 43);
  pattern(ctx, theme, w, h, "side");
  if (theme.plain) return;
  ctx.save();
  ctx.translate(w * 0.57, h * 0.52);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = hexA(theme.ink, 0.84);
  ctx.font = `700 ${clamp(Math.min(w, h) * 0.091, 15, 40)}px "Microsoft YaHei","Noto Sans SC",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(spaced(String(input.brand || "盒序").toUpperCase(), "\u2009"), 0, 0);
  ctx.restore();
}

function plain(ctx, w, h, theme) {
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, w, h);
  noise(ctx, w, h, 53);
  if (theme.plain) return;
  ctx.fillStyle = hexA(theme.accent, 0.55);
  ctx.fillRect(w * 0.085, h * 0.085, w * 0.06, h * 0.83);
}

function innerBase(ctx, w, h, theme) {
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, w, h);
  if (!theme.plain) {
    ctx.strokeStyle = hexA(theme.surface, 0.28);
    ctx.lineWidth = Math.max(1.5, w * 0.005);
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.22, 0, TAU); ctx.stroke();
  }
  noise(ctx, w, h, 61);
}

function innerWall(ctx, w, h, theme) {
  ctx.fillStyle = theme.accentSoft;
  ctx.fillRect(0, 0, w, h);
  noise(ctx, w, h, 67);
}

function makeTexture(renderer, wMm, hMm, drawFn) {
  const aspect = Math.max(0.08, wMm / hMm);
  const width = 1000;
  const height = Math.round(clamp(width / aspect, 260, 1300));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f4ecd9";
  ctx.fillRect(0, 0, width, height);
  drawFn(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}

function paperMaterial(renderer, wMm, hMm, fn, { inner = false } = {}) {
  const map = makeTexture(renderer, wMm, hMm, fn);
  const material = new THREE.MeshStandardMaterial({
    map, roughness: inner ? 0.82 : 0.76, metalness: 0.015,
    side: inner ? THREE.DoubleSide : THREE.FrontSide,
    envMapIntensity: 0.35,
  });
  material.userData.ownedTexture = map;
  return material;
}

/**
 * 按产品外廓生成“内容物占位体”：不是产品建模，只用于打开后检查装载、间隙与内托关系。
 * 根据常见品名选择中性造型：杯/罐/瓶/蜡烛→圆柱体；皂/茶/巧克力等→圆角感方块。
 */
function makeContents(input, scale) {
  const name = String(input.productName || "产品");
  const group = new THREE.Group();
  let type = "block";
  let label = "内容物占位体（方块近似）";
  if (/杯|马克|保温|随行/.test(name)) {
    type = "mug"; label = `${name} · 圆柱内容物占位体（含杯把示意）`;
    const r = Math.max(0.10, input.W * scale * 0.36);
    const h = Math.max(0.24, input.H * scale * 0.82);
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xd6cfbd, roughness: 0.68, metalness: 0.02 });
    const accent = new THREE.MeshStandardMaterial({ color: 0x5a6054, roughness: 0.6, metalness: 0.05 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.76, h, 40, 1, false), ceramic);
    body.position.y = h / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, Math.max(0.01, r * 0.05), 12, 40), accent);
    rim.rotation.x = Math.PI / 2; rim.position.y = h;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(r * 0.32, Math.max(0.018, r * 0.075), 14, 28), ceramic);
    handle.position.set(r * 0.93, h * 0.5, 0); handle.rotation.z = -Math.PI / 2;
    group.add(body, rim, handle);
  } else if (/蜡烛|香薰|香水|精油|瓶|罐|精油/.test(name)) {
    type = "jar"; label = `${name} · 玻璃罐/蜡烛内容物占位体`;
    const r = Math.max(0.11, Math.min(input.L, input.W) * scale * 0.39);
    const h = Math.max(0.25, input.H * scale * 0.79);
    const glass = new THREE.MeshStandardMaterial({ color: 0xb98a59, roughness: 0.24, metalness: 0.06, transparent: true, opacity: 0.9 });
    const wax = new THREE.MeshStandardMaterial({ color: 0xf1dfb6, roughness: 0.74, metalness: 0 });
    const cap = new THREE.MeshStandardMaterial({ color: 0x3b3027, roughness: 0.54, metalness: 0.08 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 44), glass);
    body.position.y = h / 2;
    const waxTop = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.90, r * 0.90, Math.max(0.012, h * 0.025), 40), wax);
    waxTop.position.y = h * 0.88;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.93, r * 0.93, Math.max(0.04, h * 0.085), 40), cap);
    neck.position.y = h + Math.max(0.02, h * 0.04);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.008, r * 0.025), Math.max(0.008, r * 0.025), Math.max(0.03, h * 0.06), 8), new THREE.MeshStandardMaterial({ color: 0x34261d, roughness: 0.9 }));
    wick.position.y = h * 0.91;
    group.add(body, waxTop, neck, wick);
  } else {
    label = `${name} · 圆角感方块内容物占位体`;
    const w = Math.max(0.22, input.L * scale * 0.82);
    const h = Math.max(0.14, input.H * scale * 0.84);
    const d = Math.max(0.18, input.W * scale * 0.82);
    const isChocolate = /巧克力|巧可|可可/.test(name);
    const isSoap = /皂|洗手/.test(name);
    const tone = isChocolate ? 0x6b432c : isSoap ? 0xd8c7a3 : 0xcbb594;
    const bodyMat = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.72, metalness: 0.01 });
    const topMat = new THREE.MeshStandardMaterial({ color: isChocolate ? 0x54311f : isSoap ? 0xe9ddbd : 0xe0ceb0, roughness: 0.66 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.82, d), bodyMat);
    body.position.y = h * 0.41;
    const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.18, d * 0.94), topMat);
    top.position.y = h * 0.88;
    group.add(body, top);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry, 24), new THREE.LineBasicMaterial({ color: 0x4a3b2d, transparent: true, opacity: 0.22 }));
    body.add(edge);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, label, type };
}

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
export function createBox3D(container, candidate, input, options = {}) {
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
  const paper = theme.paper;

  // Materials: BoxGeometry order is +x, -x, +y, -y, +z, -z.
  function materialsFor(dims, roles) {
    const { width, height, depth } = dims;
    return roles.map((role) => {
      if (role === "hero") return paperMaterial(renderer, width, height, (c, w, h) => { c.fillStyle = theme.surface; c.fillRect(0, 0, w, h); hero(c, w, h, theme, input); });
      if (role === "topHero") return paperMaterial(renderer, width, depth, (c, w, h) => { c.fillStyle = theme.surface; c.fillRect(0, 0, w, h); hero(c, w, h, theme, input); });
      if (role === "back") return paperMaterial(renderer, width, height, (c, w, h) => { c.fillStyle = theme.paper; c.fillRect(0, 0, w, h); back(c, w, h, theme, input); });
      if (role === "bottomBack") return paperMaterial(renderer, width, depth, (c, w, h) => { c.fillStyle = theme.paper; c.fillRect(0, 0, w, h); back(c, w, h, theme, input); });
      if (role === "emblem") return paperMaterial(renderer, width, depth, (c, w, h) => { c.fillStyle = theme.surfaceAlt; c.fillRect(0, 0, w, h); emblem(c, w, h, theme, input); });
      if (role === "side") return paperMaterial(renderer, depth, height, (c, w, h) => side(c, w, h, theme, input));
      if (role === "bottom") return paperMaterial(renderer, width, depth, (c, w, h) => plain(c, w, h, theme));
      if (role === "innerBase") return paperMaterial(renderer, width, depth, (c, w, h) => innerBase(c, w, h, theme), { inner: true });
      if (role === "innerWall") return paperMaterial(renderer, depth, height, (c, w, h) => innerWall(c, w, h, theme), { inner: true });
      if (role === "open") return new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
      return paperMaterial(renderer, width, depth, (c, w, h) => plain(c, w, h, theme));
    });
  }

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
    const bodyMats = materialsFor({ width: W, height: H, depth: D }, ["side", "side", "open", "bottom", "hero", "back"]);
    bodyMats[2] = openMat;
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
    const dustMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.surfaceAlt), roughness: 0.8, metalness: 0.015, side: THREE.DoubleSide });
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
    const lidTop = paperMaterial(renderer, W, D, (c, w, h) => { c.fillStyle = theme.surfaceAlt; c.fillRect(0, 0, w, h); emblem(c, w, h, theme, input); });
    const lidBottom = paperMaterial(renderer, W, D, (c, w, h) => { c.fillStyle = theme.paper; c.fillRect(0, 0, w, h); plain(c, w, h, { ...theme, plain: true }); });
    const lid = new THREE.Mesh(lidGeo, [edgeMat, edgeMat, lidTop, lidBottom, edgeMat, edgeMat]);
    lid.position.set(0, 0, D / 2);
    lid.castShadow = true; lid.receiveShadow = true;
    lidPivot.add(lid);
    root.add(lidPivot);
    // v2.2.2：上盖自由边连着的顶插舌。闭合时垂在正面内侧，掀盖时随上盖一起转出去。
    const tuckPivot = new THREE.Group();
    // 插舌闭合后垂在正面板内侧（让开内衬壁约一个纸厚）；掀盖时随上盖转出，可从盒口看到。
    tuckPivot.position.set(0, -lidThickness / 2, D - 0.022);
    const tuckMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.accentSoft), roughness: 0.82, metalness: 0.015 });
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
    const sleeveMats = materialsFor({ width: sleeveW, height: sleeveH, depth: sleeveD }, ["side", "side", "topHero", "bottomBack", "open", "open"]);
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
    const trayMats = materialsFor({ width: trayW, height: trayH, depth: trayD }, ["innerWall", "innerWall", "innerBase", "innerBase", "innerWall", "innerWall"]);
    trayMats[2] = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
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
  const fov = camera.fov * Math.PI / 180;
  let zoom = 1;
  function updateCamera() {
    const dist = (radius / Math.sin(fov / 2)) * 0.92 / zoom;
    const dir = new THREE.Vector3(0.52, 0.36, 0.8).normalize();
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.near = Math.max(0.01, dist / 100);
    camera.far = dist * 20;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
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
  const base = { x: isDrawer ? 0.13 : 0.085, y: isDrawer ? -0.43 : -0.56 };
  let yaw = base.y;
  let pitch = base.x;
  let drag = null;
  let auto = !prefersReduced;
  let visible = true;
  let disposed = false;

  // —— 开合演示：RTE 以背脊为轴掀盖；抽屉沿 Z 轴抽出。可自动播放、暂停在任意角度。 ——
  let openAmount = 0;
  // v2.2: 只自动播放一次——打开后停在 100%，不再无限循环；用户可随时收合/继续/暂停。
  const OPEN_DUR = 1.55;
  let playing = !prefersReduced && (options.autoOpen ?? true);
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
    const rect = container.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    // 控件独立占据底部工具条，画布只使用上方可用区域，不再让滑杆遮挡模型。
    const controlsH = Math.ceil(ui.getBoundingClientRect().height || 56);
    const h = Math.max(190, Math.floor(rect.height - controlsH - 4));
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
  container.dataset.threeState = "ready";
  container.dataset.threeStyle = candidate.geometry.style;
  container.dataset.threeDetail = isDrawer ? "sleeve+tray+contents" : "body+inner+lid+4dust+topTuck";
  container.classList.toggle("is-hero3d", Boolean(options.hero));
  raf = requestAnimationFrame(frame);

  return {
    reset,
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

// 供 v2.2 的轻量实时 3D 草图复用同一套 CMF 纹理绘制语言。
export { hero, emblem, back, side, plain, disposeObject, paperMaterial };
