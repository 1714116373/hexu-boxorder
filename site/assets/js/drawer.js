/**
 * 盒序 HÉXÙ v2 · 第二结构族：折叠卡纸抽屉礼盒
 * 外袖（sleeve）为两端开口的管式套筒；内托（tray）为带折角粘舌的浅盘。
 * 两件均采用真实参数化展开：同卡尺、同材料、同一套切压线/多边形自检。
 */

import {
  ENGINE_VERSION,
  clamp,
  convexPolygonsOverlap,
  ensureCCW,
  polygonArea,
  polygonCentroid,
  r2,
  round,
  segmentLength,
  subtractCreasesFromEdge,
} from "./engine.js";

export const DRAWER_VERSION = "2.0.0";

export function finalizeBlank({ id, name, partsRaw, creasesRaw, derived }) {
  // Normalize this blank to its own first-quadrant origin first.
  const xs = partsRaw.flatMap((p) => p.poly.map(([x]) => x));
  const ys = partsRaw.flatMap((p) => p.poly.map(([, y]) => y));
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  const shift = (x, y) => [r2(x - minX), r2(y - minY)];
  const parts = partsRaw.map((part) => {
    const poly = part.poly.map(([x, y]) => shift(x, y));
    return { ...part, poly, centroid: polygonCentroid(poly) };
  });
  const creases = creasesRaw.map((c) => {
    const [x1, y1] = shift(c.x1, c.y1);
    const [x2, y2] = shift(c.x2, c.y2);
    return { x1, y1, x2, y2 };
  });
  const cutSegments = [];
  for (const part of partsRaw) {
    for (let i = 0; i < part.poly.length; i += 1) {
      const p = part.poly[i];
      const q = part.poly[(i + 1) % part.poly.length];
      for (const seg of subtractCreasesFromEdge(p, q, creasesRaw)) {
        const [x1, y1] = shift(seg.x1, seg.y1);
        const [x2, y2] = shift(seg.x2, seg.y2);
        cutSegments.push({ x1, y1, x2, y2 });
      }
    }
  }
  const issues = [];
  for (let i = 0; i < parts.length; i += 1) {
    for (let j = i + 1; j < parts.length; j += 1) {
      if (convexPolygonsOverlap(parts[i].poly, parts[j].poly)) {
        issues.push(`部件内部重叠：${parts[i].id} × ${parts[j].id}`);
      }
    }
  }
  const bounds = { minX: 0, minY: 0, maxX: r2(maxX - minX), maxY: r2(maxY - minY), width: r2(maxX - minX), height: r2(maxY - minY) };
  for (const c of creases) {
    if ([c.x1, c.x2, c.y1, c.y2].some((v) => v < -1e-4) || Math.max(c.x1, c.x2) > bounds.width + 1e-4 || Math.max(c.y1, c.y2) > bounds.height + 1e-4) {
      issues.push("压痕线超出包围盒");
    }
  }
  const blankArea = r2(parts.reduce((sum, p) => sum + polygonArea(p.poly), 0));
  return {
    id,
    name,
    bounds,
    parts,
    creases,
    cutSegments,
    derived,
    selfCheck: { ok: issues.length === 0, issues },
    metrics: {
      blankAreaMm2: blankArea,
      blankAreaM2: round(blankArea / 1_000_000, 6),
      cutLengthMm: r2(cutSegments.reduce((sum, s) => sum + segmentLength(s), 0)),
      creaseLengthMm: r2(creases.reduce((sum, s) => sum + segmentLength(s), 0)),
      partCount: parts.length,
      creaseCount: creases.length,
      cutSegmentCount: cutSegments.length,
    },
  };
}

function makeTray({ L, W, H, t }) {
  const wallH = r2(H + t);
  const tabDepth = r2(clamp(wallH * 0.55, 9, 16));
  const rawParts = [];
  const add = (id, label, group, points) => rawParts.push({ id: `tray-${id}`, label, group, poly: ensureCCW(points) });
  const rect = (x0, y0, x1, y1) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  add("bottom", "内托·底板", "base", rect(0, 0, L, W));
  add("front", "内托·前壁", "wall", rect(0, -wallH, L, 0));
  add("back", "内托·后壁", "wall", rect(0, W, L, W + wallH));
  add("left", "内托·左壁", "wall", rect(-wallH, 0, 0, W));
  add("right", "内托·右壁", "wall", rect(L, 0, L + wallH, W));
  // Four corner glue tabs attached to the side walls; fold around the corners and glue inside front/back walls.
  add("tabLF", "粘舌", "tab", rect(-wallH, -tabDepth, 0, 0));
  add("tabLB", "粘舌", "tab", rect(-wallH, W, 0, W + tabDepth));
  add("tabRF", "粘舌", "tab", rect(L, -tabDepth, L + wallH, 0));
  add("tabRB", "粘舌", "tab", rect(L, W, L + wallH, W + tabDepth));
  const creasesRaw = [
    { x1: 0, y1: 0, x2: L, y2: 0 },
    { x1: 0, y1: W, x2: L, y2: W },
    { x1: 0, y1: 0, x2: 0, y2: W },
    { x1: L, y1: 0, x2: L, y2: W },
    { x1: -wallH, y1: 0, x2: 0, y2: 0 },
    { x1: -wallH, y1: W, x2: 0, y2: W },
    { x1: L, y1: 0, x2: L + wallH, y2: 0 },
    { x1: L, y1: W, x2: L + wallH, y2: W },
  ].map((c) => ({ x1: r2(c.x1), y1: r2(c.y1), x2: r2(c.x2), y2: r2(c.y2) }));
  const derived = { trayInside: { L, W, H }, wallHeight: wallH, cornerTabDepth: tabDepth };
  return finalizeBlank({ id: "tray", name: "内托", partsRaw: rawParts, creasesRaw, derived });
}

function makeSleeveGeometry({ L, W, H, t, slideTotal }) {
  // 抽拉方向为成品深度 W：外袖是横截面 L×H 的矩形管，沿 W 方向两端开口。
  // 因此展开条带围绕截面一周（宽 L、侧高 H、宽 L、侧高 H + 粘口），条带高为轴向长度。
  // v2.0 首版曾把 H 当作条带高，虽能折成管但托盘无法沿 W 抽出；此处按真实抽拉轴修正。
  const trayOuterL = r2(L + 2 * t);
  const trayOuterW = r2(W + 2 * t);
  const trayOuterH = r2(H + t);
  const sleeveInnerL = r2(trayOuterL + slideTotal); // 横向滑动间隙
  const sleeveInnerH = r2(trayOuterH + 0.8); // 顶/底方向顺畅抽拉
  const axialLength = r2(trayOuterW + slideTotal * 0.5); // 套体沿深度方向的长度
  const g = round(clamp(axialLength * 0.09, 12, 18) * 2) / 2;
  const bevel = r2(Math.min(3.5, g * 0.28));
  const pMainA = r2(sleeveInnerL + t);
  const pSideA = r2(sleeveInnerH + t);
  const pMainB = pMainA;
  const pSideB = r2(sleeveInnerH);
  const x0 = 0;
  const x1 = r2(pMainA);
  const x2 = r2(x1 + pSideA);
  const x3 = r2(x2 + pMainB);
  const x4 = r2(x3 + pSideB);
  const x5 = r2(x4 + g);
  const rect = (xa, ya, xb, yb) => [
    [xa, ya],
    [xb, ya],
    [xb, yb],
    [xa, yb],
  ];
  const rawParts = [
    { id: "sleeve-front", label: "外袖·主展示面", group: "sleeve", poly: ensureCCW(rect(x0, 0, x1, axialLength)) },
    { id: "sleeve-left", label: "外袖·侧壁 A", group: "sleeve", poly: ensureCCW(rect(x1, 0, x2, axialLength)) },
    { id: "sleeve-back", label: "外袖·底背面", group: "sleeve", poly: ensureCCW(rect(x2, 0, x3, axialLength)) },
    { id: "sleeve-right", label: "外袖·侧壁 B", group: "sleeve", poly: ensureCCW(rect(x3, 0, x4, axialLength)) },
    {
      id: "sleeve-glue",
      label: "粘口",
      group: "glue",
      poly: ensureCCW([
        [x4, 0],
        [x4, axialLength],
        [x5, axialLength - bevel],
        [x5, bevel],
      ]),
    },
  ];
  const creasesRaw = [x1, x2, x3, x4].map((x) => ({ x1: r2(x), y1: 0, x2: r2(x), y2: axialLength }));
  const derived = { glueWidth: g, glueBevel: bevel, panelHeight: axialLength, sleeveLength: axialLength, sleeveInnerH, panels: { front: pMainA, sideA: pSideA, back: pMainB, sideB: pSideB, glue: g } };
  return finalizeBlank({ id: "sleeve", name: "外袖", partsRaw: rawParts, creasesRaw, derived });
}

/**
 * 构建抽屉礼盒双件几何。返回仍符合盒序统一 geometry 协议，可直接被预览、
 * 校验、DXF/SVG/PDF、3D 与成本模块消费。
 */
export function buildDrawerGeometry({ inner, caliper }) {
  const L = r2(inner.L);
  const W = r2(inner.W);
  const H = r2(inner.H);
  const t = r2(caliper);
  if (![L, W, H, t].every((n) => Number.isFinite(n) && n > 0)) throw new Error("几何参数必须为正数");
  // Total diametral slip clearance grows gently with footprint, 0.8–1.8 mm total.
  const slideTotal = round(clamp(0.8 + 0.006 * Math.max(L, W), 0.8, 1.8), 1);
  const tray = makeTray({ L, W, H, t });
  const sleeve = makeSleeveGeometry({ L, W, H, t, slideTotal });
  const gap = 16;
  const shiftX = r2(sleeve.bounds.width + gap);
  const trayParts = tray.parts.map((p) => ({
    ...p,
    poly: p.poly.map(([x, y]) => [r2(x + shiftX), r2(y)]),
    centroid: [r2(p.centroid[0] + shiftX), p.centroid[1]],
  }));
  const trayCreases = tray.creases.map((c) => ({ x1: r2(c.x1 + shiftX), y1: c.y1, x2: r2(c.x2 + shiftX), y2: c.y2 }));
  const trayCut = tray.cutSegments.map((s) => ({ x1: r2(s.x1 + shiftX), y1: s.y1, x2: r2(s.x2 + shiftX), y2: s.y2 }));
  const parts = [...sleeve.parts, ...trayParts];
  const creases = [...sleeve.creases, ...trayCreases];
  const cutSegments = [...sleeve.cutSegments, ...trayCut];
  const bounds = { minX: 0, minY: 0, maxX: r2(shiftX + tray.bounds.width), maxY: r2(Math.max(sleeve.bounds.height, tray.bounds.height)) };
  bounds.width = bounds.maxX;
  bounds.height = bounds.maxY;
  const issues = [...sleeve.selfCheck.issues, ...tray.selfCheck.issues];
  const trayOuterL = r2(L + 2 * t);
  const trayOuterW = r2(W + 2 * t);
  const trayOuterH = r2(H + t);
  const derived = {
    caliper: t,
    slideClearanceTotal: slideTotal,
    slidePerSide: r2(slideTotal / 2),
    sleeveInner: { L: r2(trayOuterL + slideTotal), H: r2(trayOuterH + 0.8), D: r2(trayOuterW + slideTotal * 0.5) },
    trayInside: { L, W, H },
    trayOuter: { L: trayOuterL, W: trayOuterW, H: trayOuterH },
    trayWallHeight: tray.derived.wallHeight,
    cornerTabDepth: tray.derived.cornerTabDepth,
    glueWidth: sleeve.derived.glueWidth,
    glueBevel: sleeve.derived.glueBevel,
    panelHeight: sleeve.derived.panelHeight,
    sleeveLength: sleeve.derived.sleeveLength,
  };
  return {
    engineVersion: ENGINE_VERSION,
    drawerVersion: DRAWER_VERSION,
    style: "DRW",
    styleCode: "DRW",
    styleName: "折叠抽屉礼盒（外袖 + 内托）",
    units: "mm",
    inner: { L, W, H },
    bounds,
    parts,
    creases,
    cutSegments,
    derived,
    components: [sleeve, { ...tray, parts: trayParts, creases: trayCreases, cutSegments: trayCut, bounds: { ...tray.bounds } }],
    metrics: {
      blankAreaMm2: r2(sleeve.metrics.blankAreaMm2 + tray.metrics.blankAreaMm2),
      blankAreaM2: round((sleeve.metrics.blankAreaMm2 + tray.metrics.blankAreaMm2) / 1_000_000, 6),
      cutLengthMm: r2(sleeve.metrics.cutLengthMm + tray.metrics.cutLengthMm),
      creaseLengthMm: r2(sleeve.metrics.creaseLengthMm + tray.metrics.creaseLengthMm),
      partCount: parts.length,
      creaseCount: creases.length,
      cutSegmentCount: cutSegments.length,
      componentCount: 2,
      blankAreaByComponent: { sleeve: sleeve.metrics.blankAreaMm2, tray: tray.metrics.blankAreaMm2 },
    },
    selfCheck: { ok: issues.length === 0, issues },
  };
}
