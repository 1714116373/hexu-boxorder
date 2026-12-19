/**
 * 盒序 HÉXÙ · 参数化反插管式纸盒（RTE）几何引擎
 *
 * 坐标约定：毫米；x 向右，y 向上。输出几何已平移至左下角 (0, 0)。
 * 本引擎生成的是“打样讨论级”展开图：包含真实可编辑的切割线、压痕线、
 * 插舌、防尘翼与粘口，但不是经过刀模厂签字的最终生产刀版。
 */

export const ENGINE_VERSION = "2.0.0";
export const STYLE_CODE = "RTE";

export const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
};

export const r2 = (value) => round(value, 2);

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const EPS = 1e-7;

/** 有向面积；逆时针为正。 */
export function signedArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

export function polygonArea(points) {
  return Math.abs(signedArea(points));
}

/** 保证多边形为逆时针方向，便于统一计算与渲染。 */
export function ensureCCW(points) {
  const clean = points.map(([x, y]) => [r2(x), r2(y)]);
  const result = signedArea(clean) < 0 ? [...clean].reverse() : clean;
  // 统一从最左下的点开始，便于快照对比与调试。
  let start = 0;
  for (let i = 1; i < result.length; i += 1) {
    if (
      result[i][0] < result[start][0] - EPS ||
      (Math.abs(result[i][0] - result[start][0]) <= EPS && result[i][1] < result[start][1])
    ) {
      start = i;
    }
  }
  return [...result.slice(start), ...result.slice(0, start)];
}

export function segmentLength(seg) {
  return Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
}

export function polygonCentroid(points) {
  const a = signedArea(points);
  if (Math.abs(a) < EPS) {
    return [
      points.reduce((sum, p) => sum + p[0], 0) / points.length,
      points.reduce((sum, p) => sum + p[1], 0) / points.length,
    ];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    const cross = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  return [r2(cx / (6 * a)), r2(cy / (6 * a))];
}

/** 凸多边形分离轴定理：仅当内部重叠面积大于容差时返回 true。 */
export function convexPolygonsOverlap(a, b) {
  const polys = [a, b];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i += 1) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const nx = -(y2 - y1);
      const ny = x2 - x1;
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, y] of a) {
        const projection = x * nx + y * ny;
        minA = Math.min(minA, projection);
        maxA = Math.max(maxA, projection);
      }
      for (const [x, y] of b) {
        const projection = x * nx + y * ny;
        minB = Math.min(minB, projection);
        maxB = Math.max(maxB, projection);
      }
      // 仅接触边/点不算内部重叠。
      if (maxA <= minB + 1e-5 || maxB <= minA + 1e-5) return false;
    }
  }
  return true;
}

/** 从多边形某条边中扣除与其重合的压痕线段，余下即为切割线段。 */
export function subtractCreasesFromEdge(p, q, creases) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const length = Math.hypot(dx, dy);
  if (length < EPS) return [];
  const ux = dx / length;
  const uy = dy / length;
  const intervals = [];

  for (const crease of creases) {
    const a = [crease.x1, crease.y1];
    const b = [crease.x2, crease.y2];
    // 两条线段必须共线且方向一致，才可能为同一条折叠边。
    if (Math.abs((a[0] - p[0]) * dy - (a[1] - p[1]) * dx) > 1e-3) continue;
    if (Math.abs((b[0] - p[0]) * dy - (b[1] - p[1]) * dx) > 1e-3) continue;
    const ta = (a[0] - p[0]) * ux + (a[1] - p[1]) * uy;
    const tb = (b[0] - p[0]) * ux + (b[1] - p[1]) * uy;
    const lo = Math.max(0, Math.min(ta, tb));
    const hi = Math.min(length, Math.max(ta, tb));
    if (hi - lo > 1e-4) intervals.push([lo, hi]);
  }

  if (intervals.length === 0) {
    return [{ x1: r2(p[0]), y1: r2(p[1]), x2: r2(q[0]), y2: r2(q[1]) }];
  }

  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of intervals) {
    if (merged.length === 0 || interval[0] > merged[merged.length - 1][1] + 1e-4) {
      merged.push([...interval]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], interval[1]);
    }
  }

  const result = [];
  let cursor = 0;
  for (const [lo, hi] of merged) {
    if (lo - cursor > 1e-4) {
      result.push({
        x1: r2(p[0] + ux * cursor),
        y1: r2(p[1] + uy * cursor),
        x2: r2(p[0] + ux * lo),
        y2: r2(p[1] + uy * lo),
      });
    }
    cursor = Math.max(cursor, hi);
  }
  if (length - cursor > 1e-4) {
    result.push({
      x1: r2(p[0] + ux * cursor),
      y1: r2(p[1] + uy * cursor),
      x2: r2(q[0]),
      y2: r2(q[1]),
    });
  }
  return result;
}

/**
 * 构建反插管式折叠盒展开几何。
 * @param {{inner: {L:number, W:number, H:number}, caliper:number}} params
 *   L=正面宽，W=侧宽/深度，H=高度，均为内尺寸；caliper=纸板厚度（mm）。
 */
export function buildGeometry({ inner, caliper }) {
  const L = r2(inner.L);
  const W = r2(inner.W);
  const H = r2(inner.H);
  const t = r2(caliper);
  if (![L, W, H, t].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error("几何参数必须为正数");
  }

  // —— 参数推导（可在 docs/ENGINEERING.md 查看依据与边界）——————————————
  const glue = round(clamp(H * 0.09, 12, 18) * 2) / 2; // 0.5 mm 取整
  const panelHeight = r2(H + t);

  // 插舌深度取 1/4 深度并夹在 10–16 mm。
  const tuckDepth = round(clamp(W * 0.25, 10, 16) * 2) / 2;
  const lidDepth = r2(W - t);
  const dustHeight = r2(Math.min(W * 0.64, L * 0.45));
  const dustTaper = r2(dustHeight * Math.tan((20 * Math.PI) / 180));
  const tuckClearance = r2(Math.max(1, 1.5 * t)); // 插舌两侧各让 1 mm 左右
  const glueBevel = r2(Math.min(3.5, glue * 0.28));
  const tuckChamfer = r2(Math.min(3, tuckDepth * 0.25));

  // —— 横向展开：正面 → 左侧面 → 背面 → 右侧面 → 粘口 ————————————
  const pFront = r2(L + t);
  const pSideLeft = r2(W + t);
  const pBack = pFront;
  const pSideRight = r2(W);
  const pGlue = glue;
  const x0 = 0;
  const x1 = r2(x0 + pFront);
  const x2 = r2(x1 + pSideLeft);
  const x3 = r2(x2 + pBack);
  const x4 = r2(x3 + pSideRight);
  const x5 = r2(x4 + pGlue);
  const h = panelHeight;

  const tuckWidth = r2(pBack - 2 * tuckClearance);
  if (tuckWidth <= 1) throw new Error("插舌宽度过小，无法构建几何");
  const topCenter = r2((x2 + x3) / 2);
  const topTuckLeft = r2(topCenter - tuckWidth / 2);
  const topTuckRight = r2(topCenter + tuckWidth / 2);
  const bottomCenter = r2((x0 + x1) / 2);
  const bottomTuckLeft = r2(bottomCenter - tuckWidth / 2);
  const bottomTuckRight = r2(bottomCenter + tuckWidth / 2);

  const rawParts = [];
  const addPart = (id, label, group, points, extra = {}) => {
    const poly = ensureCCW(points);
    rawParts.push({ id, label, group, poly, ...extra });
  };

  const rect = (left, bottom, right, top) => [
    [left, bottom],
    [right, bottom],
    [right, top],
    [left, top],
  ];

  addPart("front", "正面", "panel", rect(x0, 0, x1, h));
  addPart("left", "左侧面", "panel", rect(x1, 0, x2, h));
  addPart("back", "背面", "panel", rect(x2, 0, x3, h));
  addPart("right", "右侧面", "panel", rect(x3, 0, x4, h));
  addPart(
    "glue",
    "粘口",
    "glue",
    [
      [x4, 0],
      [x4, h],
      [x5, h - glueBevel],
      [x5, glueBevel],
    ],
    { hatched: true }
  );

  // 底盖铰在正面下缘；顶盖铰在背面上缘 —— 两舌方向相反，即 RTE。
  addPart("bottomLid", "底盖", "lid", rect(x0, -lidDepth, x1, 0));
  addPart("topLid", "顶盖", "lid", rect(x2, h, x3, h + lidDepth));

  // 插舌：前沿两角做小倒角，宽度比盖板窄，单侧留出防卡余量。
  addPart(
    "topTuck",
    "顶插舌",
    "tuck",
    [
      [topTuckLeft, h + lidDepth],
      [topTuckRight, h + lidDepth],
      [topTuckRight, h + lidDepth + tuckDepth - tuckChamfer],
      [topTuckRight - tuckChamfer, h + lidDepth + tuckDepth],
      [topTuckLeft + tuckChamfer, h + lidDepth + tuckDepth],
      [topTuckLeft, h + lidDepth + tuckDepth - tuckChamfer],
    ]
  );
  addPart(
    "bottomTuck",
    "底插舌",
    "tuck",
    [
      [bottomTuckLeft, -lidDepth],
      [bottomTuckRight, -lidDepth],
      [bottomTuckRight, -lidDepth - tuckDepth + tuckChamfer],
      [bottomTuckRight - tuckChamfer, -lidDepth - tuckDepth],
      [bottomTuckLeft + tuckChamfer, -lidDepth - tuckDepth],
      [bottomTuckLeft, -lidDepth - tuckDepth + tuckChamfer],
    ]
  );

  // 四片防尘翼：上/下各两片，从侧板折入；端部收窄 20° 作为导向。
  addPart(
    "topDustLeft",
    "防尘翼",
    "dust",
    [
      [x1, h],
      [x1 + dustTaper, h + dustHeight],
      [x2 - dustTaper, h + dustHeight],
      [x2, h],
    ]
  );
  addPart(
    "topDustRight",
    "防尘翼",
    "dust",
    [
      [x3, h],
      [x3 + dustTaper, h + dustHeight],
      [x4 - dustTaper, h + dustHeight],
      [x4, h],
    ]
  );
  addPart(
    "bottomDustLeft",
    "防尘翼",
    "dust",
    [
      [x1, 0],
      [x1 + dustTaper, -dustHeight],
      [x2 - dustTaper, -dustHeight],
      [x2, 0],
    ]
  );
  addPart(
    "bottomDustRight",
    "防尘翼",
    "dust",
    [
      [x3, 0],
      [x3 + dustTaper, -dustHeight],
      [x4 - dustTaper, -dustHeight],
      [x4, 0],
    ]
  );

  // —— 压痕线（折线）————————————————————————————————
  const rawCreases = [
    // 四条竖向折线：面板依次成筒。
    { x1, y1: 0, x2: x1, y2: h },
    { x1: x2, y1: 0, x2, y2: h },
    { x1: x3, y1: 0, x2: x3, y2: h },
    { x1: x4, y1: 0, x2: x4, y2: h },
    // 上部。
    { x1: x1, y1: h, x2: x2, y2: h }, // 左上防尘翼
    { x1: x2, y1: h, x2: x3, y2: h }, // 顶盖
    { x1: x3, y1: h, x2: x4, y2: h }, // 右上防尘翼
    { x1: topTuckLeft, y1: h + lidDepth, x2: topTuckRight, y2: h + lidDepth }, // 顶插舌
    // 下部。
    { x1: x0, y1: 0, x2: x1, y2: 0 }, // 底盖
    { x1: x1, y1: 0, x2: x2, y2: 0 }, // 左下防尘翼
    { x1: x3, y1: 0, x2: x4, y2: 0 }, // 右下防尘翼
    { x1: bottomTuckLeft, y1: -lidDepth, x2: bottomTuckRight, y2: -lidDepth }, // 底插舌
  ];
  const creasesRaw = rawCreases.map((c) => ({ x1: r2(c.x1), y1: r2(c.y1), x2: r2(c.x2), y2: r2(c.y2) }));

  // —— 平移至第一象限，输出统一坐标 ————————————————————————
  const rawMinY = -lidDepth - tuckDepth;
  const rawMaxY = h + lidDepth + tuckDepth;
  const rawMaxX = x5;
  const shiftY = -rawMinY;
  const shiftPoints = (poly) => poly.map(([x, y]) => [r2(x), r2(y + shiftY)]);
  const shiftSeg = (seg) => ({
    x1: r2(seg.x1),
    y1: r2(seg.y1 + shiftY),
    x2: r2(seg.x2),
    y2: r2(seg.y2 + shiftY),
  });
  const parts = rawParts.map((part) => {
    const poly = shiftPoints(part.poly);
    return { ...part, poly, centroid: polygonCentroid(poly) };
  });
  const creases = creasesRaw.map(shiftSeg);

  // 从每个部件轮廓中扣除重合压痕线，余下为实际切割线。
  const cutSegments = [];
  for (const part of rawParts) {
    for (let i = 0; i < part.poly.length; i += 1) {
      const p = part.poly[i];
      const q = part.poly[(i + 1) % part.poly.length];
      for (const seg of subtractCreasesFromEdge(p, q, creasesRaw)) {
        cutSegments.push(shiftSeg(seg));
      }
    }
  }

  const bounds = {
    minX: 0,
    minY: 0,
    maxX: r2(rawMaxX),
    maxY: r2(rawMaxY - rawMinY),
    width: r2(rawMaxX),
    height: r2(rawMaxY - rawMinY),
  };

  const blankArea = r2(parts.reduce((sum, part) => sum + polygonArea(part.poly), 0));
  const cutLength = r2(cutSegments.reduce((sum, seg) => sum + segmentLength(seg), 0));
  const creaseLength = r2(creases.reduce((sum, seg) => sum + segmentLength(seg), 0));

  // —— 几何自检：部件无内部重叠，折线均在边界上，尺寸包围盒一致 ————————
  const geometryIssues = [];
  for (let i = 0; i < parts.length; i += 1) {
    for (let j = i + 1; j < parts.length; j += 1) {
      if (convexPolygonsOverlap(parts[i].poly, parts[j].poly)) {
        geometryIssues.push(`部件内部重叠：${parts[i].id} × ${parts[j].id}`);
      }
    }
  }
  const eps = 1e-4;
  for (const seg of creases) {
    const xs = [seg.x1, seg.x2];
    const ys = [seg.y1, seg.y2];
    if (
      Math.min(...xs) < bounds.minX - eps ||
      Math.max(...xs) > bounds.maxX + eps ||
      Math.min(...ys) < bounds.minY - eps ||
      Math.max(...ys) > bounds.maxY + eps
    ) {
      geometryIssues.push(`压痕线超出包围盒：${JSON.stringify(seg)}`);
    }
  }

  const derived = {
    caliper: t,
    glueWidth: glue,
    glueBevel,
    panelHeight: h,
    lidDepth,
    tuckDepth,
    tuckWidth,
    tuckClearance,
    tuckChamfer,
    topTuckLeft,
    topTuckRight,
    bottomTuckLeft,
    bottomTuckRight,
    dustHeight,
    dustTaper,
    dustGap: r2(L - 2 * dustHeight),
    dustTipWidth: r2(pSideLeft - 2 * dustTaper),
    panels: { front: pFront, sideLeft: pSideLeft, back: pBack, sideRight: pSideRight, glue },
  };

  return {
    engineVersion: ENGINE_VERSION,
    style: STYLE_CODE,
    styleName: "反插管式折叠盒（RTE）",
    units: "mm",
    inner: { L, W, H },
    bounds,
    parts,
    creases,
    cutSegments,
    derived,
    metrics: {
      blankAreaMm2: blankArea,
      blankAreaM2: round(blankArea / 1_000_000, 6),
      cutLengthMm: cutLength,
      creaseLengthMm: creaseLength,
      partCount: parts.length,
      creaseCount: creases.length,
      cutSegmentCount: cutSegments.length,
    },
    selfCheck: { ok: geometryIssues.length === 0, issues: geometryIssues },
  };
}
