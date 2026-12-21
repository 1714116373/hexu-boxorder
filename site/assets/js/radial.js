/**
 * 盒序 v3 扩展 · 径向套盖礼盒
 * 圆筒 / 六角 / 八角三个盒型走同一套可复算几何：
 *   罐身 = 多边形底板 + N 片折起侧瓣；罐盖 = 稍大的多边形盖顶 + N 片套合侧瓣。
 * 展开图是真实可量面积的花瓣刀模；3D 用同一组 rx/ry/高度生成。
 * 圆形用 20 边近似，不是纯解析圆；实际刀模须按纸厚/回弹由工程人员复核。
 */
import { ENGINE_VERSION, r2, round, ensureCCW, polygonArea, segmentLength } from "./engine.js";
import { finalizeBlank } from "./drawer.js";

export const RADIALS = Object.freeze({
  round: {
    id: "round", code: "RND", shortName: "圆筒礼盒", name: "圆形套盖礼盒", sides: 20,
    tagline: "圆形罐体 · 提盖套合", description: "近圆形罐身配独立套盖，适合香氛蜡烛、茶罐、糖果与小件礼赠。", bestFor: "香氛 / 茶罐 / 糖果",
  },
  hex: {
    id: "hex", code: "HEX", shortName: "六角礼盒", name: "六角套盖礼盒", sides: 6,
    tagline: "六角分瓣 · 东方茶礼", description: "六片侧瓣折成六角罐体，套盖合拢后有清晰的棱线，适合茶叶与香料。", bestFor: "茶叶 / 香料 / 小罐礼赠",
  },
  oct: {
    id: "oct", code: "OCT", shortName: "八角礼盒", name: "八角套盖礼盒", sides: 8,
    tagline: "八角切面 · 礼盒套合", description: "八角切面比圆罐更有几何感，适合香氛、首饰与节庆礼赠。", bestFor: "香氛 / 首饰 / 节庆礼",
  },
});

function ringPoints(n, rx, ry) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
    return [rx * Math.cos(a), ry * Math.sin(a)];
  });
}

export function radialGeometry(styleId, inner, caliperMm) {
  const style = RADIALS[styleId];
  if (!style) throw new Error("未知径向盒型：" + styleId);
  const n = style.sides, t = caliperMm;
  const gap = 1.2;
  const bodyH = r2(inner.H + t);
  const capH = r2(Math.max(18, Math.min(58, inner.H * 0.42)) + t);
  // 罐身外径含内净空 + 一个纸厚；罐盖再放大以容纳罐身壁厚并保留套合间隙。
  const bodyRx = r2((inner.L + t) / 2), bodyRy = r2((inner.W + t) / 2);
  const capRx = r2((inner.L + 3 * t + gap) / 2), capRy = r2((inner.W + 3 * t + gap) / 2);

  function piece(kind) {
    const cap = kind === "cap";
    const rx = cap ? capRx : bodyRx, ry = cap ? capRy : bodyRy, h = cap ? capH : bodyH;
    const partsRaw = [], creasesRaw = [], ring = ringPoints(n, rx, ry);
    const rootId = `${kind}-root`;
    partsRaw.push({
      id: rootId, label: cap ? "盖顶" : "罐底", role: cap ? "lidFace" : "paper", group: "panel",
      poly: ensureCCW(ring),
    });
    for (let i = 0; i < n; i += 1) {
      const p = ring[i], q = ring[(i + 1) % n];
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
      const nx = dy / len, ny = -dx / len;
      const poly = [[p[0], p[1]], [q[0], q[1]], [q[0] + nx * h, q[1] + ny * h], [p[0] + nx * h, p[1] + ny * h]];
      partsRaw.push({
        id: `${kind}-wall-${i}`, label: `${cap ? "盖" : "身"}侧瓣 ${String(i + 1).padStart(2, "0")}`,
        role: cap ? "wrapAlt" : "wrap", group: "panel", poly: ensureCCW(poly),
        joint: { parent: rootId, axis: "radial", deg: 90, index: i, sides: n, stage: "wall" },
      });
      creasesRaw.push({ x1: r2(p[0]), y1: r2(p[1]), x2: r2(q[0]), y2: r2(q[1]) });
    }
    const result = finalizeBlank({
      id: kind, name: cap ? "罐盖" : "罐身", partsRaw, creasesRaw,
      derived: { caliper: t, rx, ry, h, sides: n, rootId },
    });
    return { ...result, kind, radial: { rx, ry, h, sides: n, rootId } };
  }

  const pieces = [piece("body"), piece("cap")];
  const gapX = 12;
  const width = r2(pieces.reduce((sum, p) => sum + p.bounds.width, 0) + gapX);
  const height = Math.max(...pieces.map((p) => p.bounds.height));
  let dx = 0;
  for (const p of pieces) {
    const dy = r2((height - p.bounds.height) / 2);
    const move = ([x, y]) => [r2(x + dx), r2(y + dy)];
    for (const part of p.parts) { part.poly = part.poly.map(move); part.centroid = move(part.centroid); }
    for (const seg of [...p.creases, ...p.cutSegments]) {
      [seg.x1, seg.y1] = move([seg.x1, seg.y1]); [seg.x2, seg.y2] = move([seg.x2, seg.y2]);
    }
    p.offset = [dx, dy];
    dx += p.bounds.width + gapX;
  }
  const issues = pieces.flatMap((p) => p.selfCheck.issues);
  const metrics = { componentCount: pieces.length };
  for (const key of Object.keys(pieces[0].metrics)) {
    metrics[key] = round(pieces.reduce((sum, p) => sum + p.metrics[key], 0), key === "blankAreaM2" ? 6 : 2);
  }
  return {
    engineVersion: ENGINE_VERSION, style: style.code, styleName: style.name, gift: true, round: true, radial: style.id,
    units: "mm", inner, derived: {
      caliper: t, sides: n, gap, bodyRx, bodyRy, bodyH, capRx, capRy, capH,
      note: `${n} 边 · 罐身 ⌀${r2(bodyRx * 2)} / 罐盖 ⌀${r2(capRx * 2)} mm · 盖高 ${capH} mm`,
    },
    bounds: { width, height, minX: 0, minY: 0, maxX: width, maxY: height },
    parts: pieces.flatMap((p) => p.parts), creases: pieces.flatMap((p) => p.creases),
    cutSegments: pieces.flatMap((p) => p.cutSegments), metrics, components: pieces,
    selfCheck: { ok: issues.length === 0, issues },
  };
}
