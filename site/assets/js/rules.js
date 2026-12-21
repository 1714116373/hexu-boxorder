/**
 * 盒序 HÉXÙ · 材料库、候选方案生成、独立规则校验与主材成本估算
 * 所有规则均在前端本地运行，输入相同则输出完全一致。
 */

import { buildGeometry, round, r2 } from "./engine.js";
import { buildDrawerGeometry } from "./drawer.js";

export const RULESET_VERSION = "HX-RULES-2.0";

export const SYSTEM_SCOPE = Object.freeze({
  L: { min: 30, max: 240, label: "正面宽 L" },
  W: { min: 20, max: 160, label: "侧宽/深 W" },
  H: { min: 25, max: 300, label: "高 H" },
  weightG: { min: 1, max: 1000, label: "单件毛重" },
  quantity: { min: 1, max: 50000, label: "批量" },
});

/**
 * 材质参数为课程原型的示例取值：克重、常用卡尺与演示用参考价。
 * 实际采购须以供应商纸张规格、纹向、耐破/挺度测试与工厂打样为准。
 */
export const MATERIALS = Object.freeze({
  "300": {
    id: "300",
    gsm: 300,
    name: "300 g/m² 白卡纸",
    shortName: "300g 白卡",
    caliperMm: 0.38,
    pricePerKg: 5.6,
    maxLoadG: 300,
    stock: "white",
    tone: "#dfe8d8",
  },
  "350": {
    id: "350",
    gsm: 350,
    name: "350 g/m² 白卡纸",
    shortName: "350g 白卡",
    caliperMm: 0.44,
    pricePerKg: 5.9,
    maxLoadG: 600,
    stock: "white",
    tone: "#f0dfb8",
  },
  "400": {
    id: "400",
    gsm: 400,
    name: "400 g/m² 白卡纸",
    shortName: "400g 白卡",
    caliperMm: 0.5,
    pricePerKg: 6.2,
    maxLoadG: 1000,
    stock: "white",
    tone: "#f2c8a8",
  },
});

/** 牛皮卡纸系列：手感和挺度不同，适合自然/手作/礼赠；卡尺与承载为原型的独立假设。 */
export const KRAFT_MATERIALS = Object.freeze({
  "300": {
    id: "kraft-300",
    gsm: 300,
    name: "300 g/m² 牛皮卡纸",
    shortName: "300g 牛皮卡",
    caliperMm: 0.4,
    pricePerKg: 5.25,
    maxLoadG: 320,
    stock: "kraft",
    tone: "#d4b48c",
  },
  "350": {
    id: "kraft-350",
    gsm: 350,
    name: "350 g/m² 牛皮卡纸",
    shortName: "350g 牛皮卡",
    caliperMm: 0.46,
    pricePerKg: 5.55,
    maxLoadG: 650,
    stock: "kraft",
    tone: "#c9a176",
  },
  "400": {
    id: "kraft-400",
    gsm: 400,
    name: "400 g/m² 牛皮卡纸",
    shortName: "400g 牛皮卡",
    caliperMm: 0.52,
    pricePerKg: 5.85,
    maxLoadG: 1050,
    stock: "kraft",
    tone: "#bd9164",
  },
});

/** v3 扩展材质：每种纸都有自己的卡尺、参考价、承载与色彩。数值仍是公开的课程示例假设。 */
function stockFamily(stock, tone, priceBase, caliperBase, maxBase) {
  return Object.freeze(Object.fromEntries([
    ["300", { gsm: 300, pricePerKg: priceBase, caliperMm: caliperBase, maxLoadG: maxBase }],
    ["350", { gsm: 350, pricePerKg: r2(priceBase + 0.38), caliperMm: r2(caliperBase + 0.06), maxLoadG: Math.round(maxBase * 2.05) }],
    ["400", { gsm: 400, pricePerKg: r2(priceBase + 0.82), caliperMm: r2(caliperBase + 0.12), maxLoadG: Math.round(maxBase * 3.2) }],
  ].map(([key, m]) => [key, Object.freeze({
    id: `${stock}-${key}`, gsm: m.gsm, name: `${m.gsm} g/m² ${tone.name}`, shortName: `${m.gsm}g ${tone.shortName}`,
    caliperMm: m.caliperMm, pricePerKg: m.pricePerKg, maxLoadG: m.maxLoadG, stock, tone: tone.tone,
  })])));
}
export const BLACK_MATERIALS = stockFamily("black", { name: "墨黑卡纸", shortName: "墨黑卡", tone: "#272a2d" }, 7.8, 0.41, 280);
export const PEARL_MATERIALS = stockFamily("pearl", { name: "珠光白卡纸", shortName: "珠光卡", tone: "#ebe6d9" }, 7.2, 0.42, 310);
export const MIST_MATERIALS = stockFamily("mist", { name: "雾蓝卡纸", shortName: "雾蓝卡", tone: "#a9c4c9" }, 6.5, 0.4, 300);
export const CLAY_MATERIALS = stockFamily("clay", { name: "陶粉卡纸", shortName: "陶粉卡", tone: "#d7a79a" }, 6.8, 0.41, 300);
export const MOSS_MATERIALS = stockFamily("moss", { name: "苔绿卡纸", shortName: "苔绿卡", tone: "#a8b696" }, 6.6, 0.4, 300);
export const SAND_MATERIALS = stockFamily("sand", { name: "砂金卡纸", shortName: "砂金卡", tone: "#d2bb8d" }, 7.0, 0.41, 310);

export const MATERIAL_LIBRARY = Object.freeze({
  ...MATERIALS,
  "kraft-300": KRAFT_MATERIALS["300"],
  "kraft-350": KRAFT_MATERIALS["350"],
  "kraft-400": KRAFT_MATERIALS["400"],
  ...Object.values(BLACK_MATERIALS).reduce((o, m) => ({ ...o, [m.id]: m }), {}),
  ...Object.values(PEARL_MATERIALS).reduce((o, m) => ({ ...o, [m.id]: m }), {}),
  ...Object.values(MIST_MATERIALS).reduce((o, m) => ({ ...o, [m.id]: m }), {}),
  ...Object.values(CLAY_MATERIALS).reduce((o, m) => ({ ...o, [m.id]: m }), {}),
  ...Object.values(MOSS_MATERIALS).reduce((o, m) => ({ ...o, [m.id]: m }), {}),
  ...Object.values(SAND_MATERIALS).reduce((o, m) => ({ ...o, [m.id]: m }), {}),
});

export const MATERIAL_FAMILIES = Object.freeze({
  white: MATERIALS, kraft: KRAFT_MATERIALS, black: BLACK_MATERIALS, pearl: PEARL_MATERIALS,
  mist: MIST_MATERIALS, clay: CLAY_MATERIALS, moss: MOSS_MATERIALS, sand: SAND_MATERIALS,
});

import {GIFTS,giftGeometry} from "./gift.js";
import {RADIALS,radialGeometry} from "./radial.js";
export const STRUCTURE_LIBRARY = Object.freeze({
  rte: {
    id: "rte",
    code: "RTE",
    name: "反插管式折叠盒",
    shortName: "反插盒",
    tagline: "一体成型 · 双向插舌",
    description: "一张纸板成盒，省料、开合快；适合日化、香氛、饰品等轻量零售单品。",
    bestFor: "轻量日用品 / 低成本零售",
  },
  drawer: {
    id: "drawer",
    code: "DRW",
    name: "折叠抽屉礼盒",
    shortName: "抽屉礼盒",
    tagline: "外袖 + 内托 · 抽拉开启",
    description: "双件套合结构，外袖可印刷、内托承托产品；仪式感强，适合礼赠与套装。",
    bestFor: "礼赠 / 套装 / 高客单产品",
  },
  ...GIFTS,
  ...RADIALS,
});

export const STOCK_LIBRARY = Object.freeze({
  white: { id: "white", name: "白卡纸", shortName: "白卡", description: "白度高、印刷还原好；适合彩印与品牌主视觉。" },
  kraft: { id: "kraft", name: "牛皮卡纸", shortName: "牛皮卡", description: "天然纸色、质感温暖；适合手作、香氛与自然品牌。" },
  black: { id: "black", name: "墨黑卡纸", shortName: "墨黑卡", description: "深色纸基、金色或浅色油墨醒目；适合夜礼与高对比品牌。" },
  pearl: { id: "pearl", name: "珠光白卡纸", shortName: "珠光卡", description: "细腻珠光与柔和反射；适合婚礼、香氛与轻奢礼盒。" },
  mist: { id: "mist", name: "雾蓝卡纸", shortName: "雾蓝卡", description: "低饱和蓝灰底色；适合洁净护理、数码与冷调茶礼。" },
  clay: { id: "clay", name: "陶粉卡纸", shortName: "陶粉卡", description: "温暖陶土粉；适合护肤、手作与节庆彩盒。" },
  moss: { id: "moss", name: "苔绿卡纸", shortName: "苔绿卡", description: "安静的自然绿；适合茶叶、植物香氛与户外品牌。" },
  sand: { id: "sand", name: "砂金卡纸", shortName: "砂金卡", description: "带砂感的暖金纸色；适合茶点、珠宝与礼品包装。" },
});

export const PRINT_COLOR_OPTIONS = Object.freeze([
  { value: 0, label: "不印刷", short: "素盒" },
  { value: 1, label: "单色印刷", short: "1色" },
  { value: 2, label: "双色印刷", short: "2色" },
  { value: 4, label: "四色印刷（CMYK）", short: "4色" },
]);

export const SURFACE_OPTIONS = Object.freeze([
  { id: "none", name: "无表面处理" },
  { id: "varnish", name: "过哑油" },
  { id: "matte", name: "覆哑膜" },
]);

export const DEFAULT_DESIGN_OPTIONS = Object.freeze({
  styleId: "rte",
  stockTone: "white",
  printColors: 4,
  printSides: 1,
  surfaceFinish: "matte",
  artworkTheme: "songyan",
});

export const TIERS = Object.freeze([
  {
    id: "lite",
    name: "轻量版",
    code: "L",
    materialId: "300",
    allowanceMm: 1.0,
    tagline: "够用就好，成本优先",
    fit: "适合轻量、耐压、不易碎的小件",
  },
  {
    id: "balanced",
    name: "均衡版",
    code: "B",
    materialId: "350",
    allowanceMm: 2.0,
    tagline: "保护与成本，取中间值",
    fit: "多数日用品的默认选择",
  },
  {
    id: "strong",
    name: "稳固版",
    code: "S",
    materialId: "400",
    allowanceMm: 3.0,
    tagline: "更厚的纸，更宽的余量",
    fit: "易碎、较重或需要更从容装配的产品",
  },
]);

export const SHEETS = Object.freeze([
  { id: "big", name: "大度全开", width: 889, height: 1194 },
  { id: "standard", name: "正度全开", width: 787, height: 1092 },
]);

export const COST_ASSUMPTIONS = Object.freeze({
  trimMarginMm: 10,
  gutterMm: 4,
  wasteRate: 0.05,
  note: "仅估算白卡纸主材成本；印刷、模切、糊盒、打样、税运费与内衬均未计入。",
});

const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);

/** 将表单的字符串值整理为可计算的输入对象。 */
export function normalizeInput(raw = {}) {
  const toNumber = (value) => (String(value ?? "").trim() === "" ? Number.NaN : Number(value));
  const colors = Number(raw.printColors ?? DEFAULT_DESIGN_OPTIONS.printColors);
  const styleId = Object.prototype.hasOwnProperty.call(STRUCTURE_LIBRARY, raw.styleId) ? raw.styleId : DEFAULT_DESIGN_OPTIONS.styleId;
  const stockTone = Object.prototype.hasOwnProperty.call(STOCK_LIBRARY, raw.stockTone) ? raw.stockTone : "white";
  const surfaceFinish = SURFACE_OPTIONS.some((x) => x.id === raw.surfaceFinish) ? raw.surfaceFinish : DEFAULT_DESIGN_OPTIONS.surfaceFinish;
  return {
    brand: String(raw.brand ?? "").trim().slice(0, 24),
    productName: String(raw.productName ?? "").trim().slice(0, 40) || "未命名产品",
    L: toNumber(raw.L),
    W: toNumber(raw.W),
    H: toNumber(raw.H),
    weightG: toNumber(raw.weightG),
    quantity: toNumber(raw.quantity),
    fragile: Boolean(raw.fragile),
    hasLiner: Boolean(raw.hasLiner),
    styleId,
    stockTone,
    printColors: [0, 1, 2, 4].includes(colors) ? colors : DEFAULT_DESIGN_OPTIONS.printColors,
    printSides: Number(raw.printSides) === 2 ? 2 : 1,
    surfaceFinish,
    artworkTheme: String(raw.artworkTheme || DEFAULT_DESIGN_OPTIONS.artworkTheme).slice(0, 24),
  };
}

/** 返回字段级错误信息；空数组表示通过。 */
export function validateInput(input) {
  const errors = [];
  const labels = { L: "正面宽 L", W: "侧宽 W", H: "高 H" };
  for (const key of ["L", "W", "H"]) {
    const rule = SYSTEM_SCOPE[key];
    if (!isFiniteNumber(input[key])) {
      errors.push(`请填写有效的${labels[key]}（mm）`);
    } else if (input[key] < rule.min || input[key] > rule.max) {
      errors.push(`${labels[key]}需在 ${rule.min}–${rule.max} mm 之间，当前为 ${input[key]} mm`);
    }
  }
  if (!isFiniteNumber(input.weightG)) {
    errors.push("请填写有效的单件毛重（g）");
  } else if (input.weightG < SYSTEM_SCOPE.weightG.min || input.weightG > SYSTEM_SCOPE.weightG.max) {
    errors.push(`当前版本只支持单件毛重 ${SYSTEM_SCOPE.weightG.min}–${SYSTEM_SCOPE.weightG.max} g；超重产品请改用瓦楞箱结构`);
  }
  if (!isFiniteNumber(input.quantity)) {
    errors.push("请填写有效的预计批量（只）");
  } else if (
    !Number.isInteger(input.quantity) ||
    input.quantity < SYSTEM_SCOPE.quantity.min ||
    input.quantity > SYSTEM_SCOPE.quantity.max
  ) {
    errors.push(`批量需为 ${SYSTEM_SCOPE.quantity.min}–${SYSTEM_SCOPE.quantity.max} 的整数`);
  }
  if (!STRUCTURE_LIBRARY[input.styleId]) errors.push("请选择当前支持的盒型模板");
  if (![0, 1, 2, 4].includes(input.printColors)) errors.push("印刷色数仅支持 0 / 1 / 2 / 4 色");
  if (![1, 2].includes(input.printSides)) errors.push("印刷面数仅支持单面或双面");
  if (!SURFACE_OPTIONS.some((x) => x.id === input.surfaceFinish)) errors.push("请选择有效的表面处理");
  return errors;
}

/**
 * 结构设计师：按选定模板（RTE 反插盒 / 抽屉礼盒）与纸种，
 * 生成三档“材质 × 余量”候选；每档都重新推导整套几何，不是换文案。
 */
export function generateCandidates(input) {
  return TIERS.map((tier) => {
    const material = (MATERIAL_FAMILIES[input.stockTone] || MATERIALS)[tier.materialId];
    const inside = {
      L: r2(input.L + tier.allowanceMm),
      W: r2(input.W + tier.allowanceMm),
      H: r2(input.H + tier.allowanceMm),
    };
    const geometry = RADIALS[input.styleId] ? radialGeometry(input.styleId,inside,material.caliperMm) : GIFTS[input.styleId] ? giftGeometry(input.styleId,inside,material.caliperMm) : input.styleId === "drawer"
      ? buildDrawerGeometry({ inner: inside, caliper: material.caliperMm })
      : buildGeometry({ inner: inside, caliper: material.caliperMm });
    const structure = STRUCTURE_LIBRARY[input.styleId] || STRUCTURE_LIBRARY.rte;
    return {
      id: `candidate-${tier.id}`,
      tierId: tier.id,
      tierName: tier.name,
      code: tier.code,
      tagline: tier.tagline,
      fit: tier.fit,
      styleId: structure.id,
      styleName: structure.name,
      styleCode: structure.code,
      material,
      allowanceMm: tier.allowanceMm,
      perSideAllowanceMm: r2(tier.allowanceMm / 2),
      inside,
      geometry,
      recommended: false,
      recommendationReason: "",
    };
  });
}

function gridFit(sheet, blank, rotated) {
  const bw = rotated ? blank.height : blank.width;
  const bh = rotated ? blank.width : blank.height;
  const usableW = sheet.width - 2 * COST_ASSUMPTIONS.trimMarginMm;
  const usableH = sheet.height - 2 * COST_ASSUMPTIONS.trimMarginMm;
  const gap = COST_ASSUMPTIONS.gutterMm;
  const cols = Math.floor((usableW + gap) / (bw + gap));
  const rows = Math.floor((usableH + gap) / (bh + gap));
  if (cols < 1 || rows < 1) return null;
  const yieldPerSheet = cols * rows;
  const sheetAreaM2 = (sheet.width * sheet.height) / 1_000_000;
  return {
    sheetId: sheet.id,
    sheetName: sheet.name,
    sheetWidth: sheet.width,
    sheetHeight: sheet.height,
    rotated,
    blankOnSheetWidth: r2(bw),
    blankOnSheetHeight: r2(bh),
    cols,
    rows,
    yieldPerSheet,
    sheetAreaM2: round(sheetAreaM2, 6),
    utilizationPct: round(((yieldPerSheet * blank.areaM2) / sheetAreaM2) * 100, 1),
  };
}

function estimateOnePiece(input, material, piece) {
  const blank = { width: piece.bounds.width, height: piece.bounds.height, areaM2: piece.metrics.blankAreaM2 };
  const layouts = [];
  for (const sheet of SHEETS) {
    for (const rotated of [false, true]) {
      const layout = gridFit(sheet, blank, rotated);
      if (layout) layouts.push(layout);
    }
  }
  if (layouts.length === 0) {
    return { feasible: false, pieceId: piece.id, pieceName: piece.name || "盒坯", reason: `${piece.name || "盒坯"}超出当前两种全开纸的可排版范围`, layouts: [], plan: null };
  }
  const scored = layouts.map((layout) => {
    const sheetsNeeded = Math.ceil(input.quantity / layout.yieldPerSheet);
    const sheetWeightKg = layout.sheetAreaM2 * (material.gsm / 1000);
    const totalSheetMassKg = sheetsNeeded * sheetWeightKg;
    return {
      ...layout,
      sheetsNeeded,
      sheetWeightKg: round(sheetWeightKg, 4),
      totalSheetMassKg: round(totalSheetMassKg, 3),
      materialCostCny: round(totalSheetMassKg * material.pricePerKg * (1 + COST_ASSUMPTIONS.wasteRate), 2),
    };
  });
  scored.sort(
    (a, b) =>
      a.totalSheetMassKg - b.totalSheetMassKg ||
      b.yieldPerSheet - a.yieldPerSheet ||
      a.sheetWidth - b.sheetWidth
  );
  const best = scored[0];
  const totalCost = round(best.materialCostCny, 2);
  return {
    feasible: true,
    pieceId: piece.id,
    pieceName: piece.name || "盒坯",
    plan: {
      ...best,
      pieceId: piece.id,
      pieceName: piece.name || "盒坯",
      unitCostCny: round(totalCost / input.quantity, 3),
      wasteRatePct: COST_ASSUMPTIONS.wasteRate * 100,
      pricePerKg: material.pricePerKg,
      assumptionsNote: COST_ASSUMPTIONS.note,
    },
    layouts: scored,
  };
}

/**
 * 算本智能体：用矩形栅格估算两种常用全开纸的排版产出，
 * 在可行排版中选择“批次总用纸质量最小”的幅面与方向。
 * v2：支持抽屉礼盒的“外袖 + 内托”多盒坯分别排版并汇总耗材。
 */
export function estimateCost(input, candidate) {
  const { geometry, material } = candidate;
  const pieces = Array.isArray(geometry.components) && geometry.components.length > 0
    ? geometry.components.map((c) => ({ id: c.id, name: c.name, bounds: c.bounds, metrics: c.metrics }))
    : [{ id: "main", name: "盒坯", bounds: geometry.bounds, metrics: geometry.metrics }];
  const results = pieces.map((piece) => estimateOnePiece(input, material, piece));
  if (results.some((r) => !r.feasible)) {
    const bad = results.find((r) => !r.feasible);
    return { feasible: false, reason: bad.reason, layouts: [], plan: null, pieces: results };
  }
  const piecePlans = results.map((r) => r.plan);
  const totalCost = round(piecePlans.reduce((sum, p) => sum + p.materialCostCny, 0), 2);
  const totalSheets = piecePlans.reduce((sum, p) => sum + p.sheetsNeeded, 0);
  if (piecePlans.length === 1) {
    return {
      feasible: true,
      plan: {
        ...piecePlans[0],
        unitCostCny: round(totalCost / input.quantity, 3),
        wasteRatePct: COST_ASSUMPTIONS.wasteRate * 100,
        pricePerKg: material.pricePerKg,
        assumptionsNote: COST_ASSUMPTIONS.note,
      },
      layouts: results[0].layouts,
      pieces: results.map(({ layouts, ...rest }) => rest),
    };
  }
  const totalMass = piecePlans.reduce((sum, p) => sum + p.totalSheetMassKg, 0);
  const sheetAreaUsed = piecePlans.reduce((sum, p) => sum + p.sheetsNeeded * p.sheetAreaM2, 0);
  const yieldArea = piecePlans.reduce((sum, p) => sum + p.sheetsNeeded * (p.utilizationPct / 100) * p.sheetAreaM2, 0);
  return {
    feasible: true,
    plan: {
      multi: true,
      pieces: piecePlans,
      sheetName: [...new Set(piecePlans.map((p) => p.sheetName))].join(" + "),
      sheetsNeeded: totalSheets,
      materialCostCny: totalCost,
      unitCostCny: round(totalCost / input.quantity, 3),
      totalSheetMassKg: round(totalMass, 3),
      utilizationPct: sheetAreaUsed > 0 ? round((yieldArea / sheetAreaUsed) * 100, 1) : 0,
      wasteRatePct: COST_ASSUMPTIONS.wasteRate * 100,
      pricePerKg: material.pricePerKg,
      assumptionsNote: COST_ASSUMPTIONS.note,
    },
    layouts: results.flatMap((r) => r.layouts),
    pieces: results.map(({ layouts, ...rest }) => rest),
  };
}

function makeCheck(id, title, status, measured, criterion, message) {
  return { id, title, status, measured, criterion, message };
}

/**
 * 校验官：独立读取候选的实际几何/材质/成本，对 10 条规则逐条留痕。
 * status 取值：pass | warn | veto。
 */
export function validateCandidate(input, candidate, cost) {
  const g = candidate.geometry;
  const d = g.derived;
  const mat = candidate.material;
  const isDrawer = g.style === "DRW";
  const checks = [];

  const dimsInScope = ["L", "W", "H"].every(
    (key) => input[key] >= SYSTEM_SCOPE[key].min && input[key] <= SYSTEM_SCOPE[key].max
  );
  checks.push(
    makeCheck(
      "R01",
      "适用范围",
      dimsInScope ? "pass" : "veto",
      `${input.L}×${input.W}×${input.H} mm · ${input.weightG} g`,
      `长宽高在支持范围，毛重 1–1000 g`,
      dimsInScope ? `产品尺寸位于本版${STRUCTURE_LIBRARY[candidate.styleId]?.shortName || "折叠盒"}生成器的适用范围内。` : "产品尺寸超出本版生成器的适用范围。"
    )
  );

  checks.push(
    makeCheck(
      "R02",
      "坯料可排版",
      cost.feasible ? "pass" : "veto",
      cost.feasible
        ? (cost.plan.multi ? `${cost.plan.pieces.length} 个盒坯分别排版；本批共 ${cost.plan.sheetsNeeded} 张用纸` : `${g.bounds.width} × ${g.bounds.height} mm`)
        : `${g.bounds.width} × ${g.bounds.height} mm`,
      cost.feasible ? "每种盒坯至少有一种全开纸可排版" : "至少一种全开纸可容纳完整盒坯",
      cost.feasible
        ? (cost.plan.multi
            ? cost.plan.pieces.map((p) => `${p.pieceName}：${p.sheetName}，每张 ${p.yieldPerSheet} 件`).join("；") + "（两件分别开料，再按套装配）。"
            : `可采用${cost.plan.sheetName}，每张产出 ${cost.plan.yieldPerSheet} 只盒坯。`)
        : (cost.reason || "盒坯尺寸超出当前纸幅，无法给出可靠排版与成本。")
    )
  );

  const weightPass = input.weightG <= mat.maxLoadG;
  checks.push(
    makeCheck(
      "R03",
      "克重—毛重匹配",
      weightPass ? "pass" : "veto",
      `毛重 ${input.weightG} g / 建议上限 ${mat.maxLoadG} g`,
      "单件毛重不超过所选材质的经验上限",
      weightPass
        ? `${mat.gsm} g/m² 纸板适用于本重量档；上限为经验值，须以实物测试为准。`
        : `${mat.gsm} g/m² 纸板的经验上限为 ${mat.maxLoadG} g，装不下 ${input.weightG} g 的单件重量，建议升档或改用瓦楞结构。`
    )
  );

  let fragileStatus = "pass";
  let fragileMessage = "产品按非易碎常规防护处理。";
  if (input.fragile) {
    if (mat.gsm < 350) {
      fragileStatus = "veto";
      fragileMessage = "易碎品不建议使用 300 g/m² 轻量纸板，请升档或改用缓冲结构。";
    } else if (!input.hasLiner) {
      fragileStatus = "warn";
      fragileMessage = "纸盒本体只提供约束，不提供缓冲；未配置内衬时需人工确认或补充缓冲。";
    } else {
      fragileMessage = "易碎品已采用不低于 350 g/m² 的纸板，并声明已配置内衬。";
    }
  }
  checks.push(
    makeCheck(
      "R04",
      "易碎防护匹配",
      fragileStatus,
      input.fragile ? `易碎 · ${input.hasLiner ? "已配内衬" : "未配内衬"} · ${mat.gsm} g/m²` : "非易碎",
      "易碎品：纸板 ≥350 g/m²，且应配置缓冲内衬",
      fragileMessage
    )
  );

  const allowancePass = candidate.allowanceMm >= 0.8 && candidate.allowanceMm <= 4.0;
  checks.push(
    makeCheck(
      "R05",
      "装配余量",
      allowancePass ? "pass" : "veto",
      `三维合计 +${candidate.allowanceMm.toFixed(1)} mm，约每侧 +${candidate.perSideAllowanceMm.toFixed(1)} mm`,
      "单档总余量 0.8–4.0 mm",
      `内尺寸 ${candidate.inside.L}×${candidate.inside.W}×${candidate.inside.H} mm = 产品尺寸 + 余量。`
    )
  );

  if(g.round){
    const sides=g.derived.sides;
    const walls=g.parts.filter(p=>p.role==="wrap"||p.role==="wrapAlt");
    checks.push(makeCheck("R06","径向套盖","warn",g.derived.note,"实物试装确认","罐盖套在罐身外侧；打样确认盖紧度、纸纹方向与回弹。"));
    checks.push(makeCheck("R07","侧瓣折边",walls.length===sides*2?"pass":"veto",`${sides} 边 × 2 件 = ${walls.length} 片侧瓣`,"罐身、罐盖各有完整一圈侧瓣","每片侧瓣沿多边形底边折起；圆筒用20边折面近似。"));
    checks.push(makeCheck("R08","盖身套合间隙",g.derived.gap>=0.8&&g.derived.gap<=1.8?"pass":"veto",`直径方向每侧约 ${r2(g.derived.gap/2)} mm（总间隙 ${g.derived.gap} mm）`,"套合间隙按纸厚重算","盖比罐身外廓放大，套合面/棱线随纸种卡尺重算。"));
    checks.push(makeCheck("R09","折叠结构",g.creases.length===g.parts.length-g.metrics.componentCount?"pass":"veto",`${g.creases.length} 道压痕 / ${g.parts.length} 片`,"每片侧瓣对应一道压痕","多边形花瓣展开后分瓣折起，无额外粘舌；量产需评估接缝与设备。"));
  } else if(g.gift){
    const lid=g.style==="LID",roof=g.style==="GBL";
    const tabs=g.parts.filter(p=>p.group==="glue");
    const free=r2(d.L-2*d.tab);
    checks.push(makeCheck("R06","闭合方式","warn",d.note,"实物试装确认",lid?"打样检查天盖松紧与提盖阻力。":roof?"双提手合拢后用封贴固定，提重前须做撕裂测试。":"两扇盖板在中心对合，运输时需另加封签。"));
    checks.push(makeCheck("R07","折角粘舌",tabs.length===(lid?8:4)?"pass":"veto",tabs.length+" 片","每个托盘四角均有粘舌","先内折粘舌，再粘前后壁。"));
    checks.push(makeCheck("R08","粘舌避让",free>.5?"pass":"veto",free+" mm","相对粘舌净距超过 0.5 mm","同一面板两端粘舌不应相互覆盖。"));
    checks.push(makeCheck("R09","折叠结构",g.parts.length-g.metrics.componentCount===g.creases.length?"pass":"veto",g.creases.length+" 道压痕","每个非根面板对应一道压痕","纸板按压痕顺序折叠，辅料与人工封装另计。"));
  } else {
  if (isDrawer) {
    const actualSlideL = r2(d.sleeveInner.L - d.trayOuter.L);
    const actualLift = r2(d.sleeveInner.H - d.trayOuter.H);
    const axialPlay = r2(d.sleeveInner.D - d.trayOuter.W);
    const slidePass = d.slideClearanceTotal >= 0.8 && d.slideClearanceTotal <= 1.8
      && Math.abs(actualSlideL - d.slideClearanceTotal) < 0.021 && actualLift >= 0.5 && axialPlay >= 0.2;
    checks.push(
      makeCheck(
        "R06",
        "套合滑动间隙",
        slidePass ? "pass" : "veto",
        `横配隙 ${actualSlideL}、竖配隙 ${actualLift}、轴向余量 ${axialPlay} mm（横向总间隙 ${d.slideClearanceTotal}，单边约 ${d.slidePerSide}）`,
        "横向总间隙 0.8–1.8 mm；竖向 ≥0.5 mm、沿深度抽拉余量 ≥0.2 mm",
        slidePass
          ? `以 ${candidate.material.caliperMm} mm 卡尺重算两件：外袖沿成品深度 W 两端开口，横向单边约 ${d.slidePerSide} mm，顶底留 ${actualLift} mm，抽拉顺畅且不松脱。`
          : "外袖与内托的滑动配隙超出工艺窗，可能过紧拉不动或过松掉盖。"
      )
    );
    const tabPass = d.cornerTabDepth >= 9 && d.cornerTabDepth <= 16 && d.cornerTabDepth <= d.trayWallHeight * 0.65;
    checks.push(
      makeCheck(
        "R07",
        "折角粘舌搭接",
        tabPass ? "pass" : "veto",
        `粘舌深 ${d.cornerTabDepth} mm / 内托壁高 ${d.trayWallHeight} mm`,
        "粘舌深 9–16 mm，且不超过壁高的 65%",
        tabPass
          ? "内托四角各有独立粘舌，折入后与前后壁形成可靠搭接。"
          : "折角粘舌过短或过长，内托四角粘接不稳定。"
      )
    );
  } else {
    const sideClearance = r2((candidate.inside.L - d.tuckWidth) / 2);
    const tuckPass = sideClearance >= 0.5;
    checks.push(
      makeCheck(
        "R06",
        "插舌让位",
        tuckPass ? "pass" : "veto",
        `插舌宽 ${d.tuckWidth} mm；单侧让位 ${sideClearance.toFixed(2)} mm`,
        "单侧让位 ≥0.50 mm",
        tuckPass
          ? `插舌比正面内宽 ${candidate.inside.L} mm 窄，预留了防卡间隙。`
          : "插舌相对正面内宽过宽，闭盒时可能顶纸或鼓包。"
      )
    );
    const gapPass = d.dustGap >= 0.5;
    checks.push(
      makeCheck(
        "R07",
        "防尘翼避让",
        gapPass ? "pass" : "veto",
        `翼高 ${d.dustHeight} mm，两翼间净距 ${d.dustGap} mm`,
        "两片对折防尘翼不相互顶撞（净距 ≥0.50 mm）",
        gapPass ? "左右防尘翼折入后仍留有中央间隙。" : "左右防尘翼折入后会互相碰撞。"
      )
    );
  }

  const gluePass = d.glueWidth >= 12 && d.glueWidth <= 18;
  checks.push(
    makeCheck(
      "R08",
      "粘口宽度",
      gluePass ? "pass" : "veto",
      `${d.glueWidth.toFixed(2)} mm，端部导入倒角 ${d.glueBevel} mm`,
      "粘口宽度处于 12–18 mm 常用区间",
      gluePass ? "粘口宽度与倒角均在设计规则内。" : "粘口宽度超出常用范围。"
    )
  );

  if (isDrawer) {
    const trayFormPass = d.trayWallHeight >= 20 && d.cornerTabDepth >= 9;
    checks.push(
      makeCheck(
        "R09",
        "内托成形条件",
        trayFormPass ? "pass" : "veto",
        `内托壁高 ${d.trayWallHeight} mm / 壁厚 ${d.caliper} mm / 粘舌 ${d.cornerTabDepth} mm`,
        "内托壁高 ≥20 mm；四角有可用粘舌，成形后能独立承托产品",
        trayFormPass ? "内托为独立成形的一件式浅盘，可从外袖抽出、再装回，便于展示与二次使用。" : "内托过浅或缺少粘舌，无法稳定承托产品。"
      )
    );
  } else {
    const tuckDepthPass = d.tuckDepth >= 10 && d.tuckDepth <= 16;
    checks.push(
      makeCheck(
        "R09",
        "插舌啮合深度",
        tuckDepthPass ? "pass" : "veto",
        `${d.tuckDepth.toFixed(2)} mm`,
        "插舌深度处于 10–16 mm 工艺窗口",
        tuckDepthPass ? "顶、底插舌深度均在设定工艺窗口内。" : "插舌过短或过长，需要重新设计。"
      )
    );
  }

  }
  const slender = candidate.inside.H > 2.2 * Math.max(candidate.inside.L, candidate.inside.W);
  checks.push(
    makeCheck(
      "R10",
      "细高比例提醒",
      slender ? "warn" : "pass",
      `高 / 最大底边 = ${(candidate.inside.H / Math.max(candidate.inside.L, candidate.inside.W)).toFixed(2)}`,
      "高不超过最大底边的 2.2 倍（经验提醒）",
      slender
        ? "盒型偏细高；纸板挺度与堆码稳定性有限，建议加内支撑并做实物试装。"
        : "盒型比例处于常见折叠纸盒范围。"
    )
  );

  checks.push(
    makeCheck(
      "G00",
      "几何自检",
      g.selfCheck.ok ? "pass" : "veto",
      `${g.metrics.partCount} 个部件 / ${g.metrics.creaseCount} 条压痕线`,
      "部件无内部重叠、压痕线位于包围盒内",
      g.selfCheck.ok ? "部件两两无内部重叠，所有压痕线均在有效范围内。" : g.selfCheck.issues.join("；")
    )
  );

  const vetoCount = checks.filter((c) => c.status === "veto").length;
  const warnCount = checks.filter((c) => c.status === "warn").length;
  const decision = vetoCount > 0 ? "veto" : warnCount > 0 ? "review" : "ready";
  const statusLabel = vetoCount > 0 ? "不通过" : warnCount > 0 ? "需人工确认" : "通过";
  return { rulesetVersion: RULESET_VERSION, checks, vetoCount, warnCount, passCount: checks.filter((c) => c.status === "pass").length, decision, statusLabel };
}

/**
 * 给出可解释的推荐：在未否决的方案里，按防护诉求选择最合适的档位。
 */
export function markRecommendation(input, candidates) {
  let preferred;
  if (input.fragile || input.weightG > 600) preferred = "strong";
  else if (input.weightG > 300) preferred = "balanced";
  else preferred = "balanced";

  const feasible = candidates.filter((c) => c.validation.decision !== "veto");
  let chosen = feasible.find((c) => c.tierId === preferred);
  if (!chosen && feasible.length > 0) {
    // 备选顺序：稳固 > 均衡 > 轻量（更保守的防护优先）。
    for (const tierId of ["strong", "balanced", "lite"]) {
      chosen = feasible.find((c) => c.tierId === tierId);
      if (chosen) break;
    }
  }
  for (const candidate of candidates) {
    candidate.recommended = Boolean(chosen && candidate.id === chosen.id);
    if (!candidate.recommended) {
      candidate.recommendationReason = "";
      continue;
    }
    if (candidate.validation.decision === "review") {
      candidate.recommendationReason = "满足硬约束但存在警示；仅作候选，须人工确认警示项后才能签核。";
    } else if (input.fragile) {
      candidate.recommendationReason = "易碎场景优先选择更厚纸板与更宽余量，降低压损与装配刮擦风险。";
    } else if (input.weightG > 600) {
      candidate.recommendationReason = "毛重超过 350 g/m² 的经验上限，仅 400 g/m² 档可进入推荐。";
    } else if (input.weightG > 300) {
      candidate.recommendationReason = "毛重超过轻量档上限，均衡档在保护与用纸之间更稳妥。";
    } else {
      candidate.recommendationReason = "日常轻量产品在保护、装配余量与主材成本之间更均衡。";
    }
  }
  return chosen || null;
}

/** 一键跑完生成→算本→校验→推荐（供测试与后续智能体调用）。 */
export function evaluateAll(input) {
  const candidates = generateCandidates(input);
  for (const candidate of candidates) {
    candidate.cost = estimateCost(input, candidate);
    candidate.validation = validateCandidate(input, candidate, candidate.cost);
  }
  const recommended = markRecommendation(input, candidates);
  return { candidates, recommendedId: recommended?.id || null };
}
