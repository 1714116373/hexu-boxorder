/**
 * 盒序 HÉXÙ · 工程文件导出
 * SVG / DXF 均为真实矢量数据；BOM 为带假设说明的 CSV。
 */

import { ENGINE_VERSION } from "./engine.js";
import { COST_ASSUMPTIONS, RULESET_VERSION, STRUCTURE_LIBRARY } from "./rules.js";

export const FILE_PREFIX = "HEXU_RTE";

const XML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
export function escapeXml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => XML_ESCAPES[ch]);
}

function safeFilePart(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "未命名";
}

export function fileStem(input, candidate) {
  const family = candidate.styleCode || candidate.geometry.styleCode || "RTE";
  const prefix = family === "RTE" ? FILE_PREFIX : `HEXU_${family}`;
  return `${prefix}_${safeFilePart(input.productName)}_${candidate.tierId}_${candidate.geometry.bounds.width}x${candidate.geometry.bounds.height}mm`;
}

export const SVG_PALETTE = Object.freeze({
  paper: "#fbf6e9",
  paperStroke: "#b8a992",
  cut: "#d94b2d",
  crease: "#197b88",
  label: "#284238",
  labelMuted: "#6c7a68",
  glue: "#f3d6b9",
  glueLine: "#d7a37b",
  background: "transparent",
});

const LABEL_SIZE = { panel: 4.0, lid: 3.6, tuck: 3.1, dust: 2.7, glue: 2.55, sleeve: 3.5, base: 3.4, wall: 3.0, tab: 2.35 };

function pointsAttr(points) {
  return points.map(([x, y]) => `${x},${y}`).join(" ");
}

/**
 * 生成可独立打开的 SVG，也可直接内嵌到页面。
 * 坐标已转换为 y 向下；红实线=CUT，蓝虚线=CREASE，斜纹区=上胶粘口。
 */
export function svgMarkup(geometry, options = {}) {
  const {
    input = {},
    candidate = {},
    includeLabels = true,
    includeDimensions = false,
    standalone = false,
    palette = SVG_PALETTE,
    idSuffix = "",
  } = options;
  const { bounds } = geometry;
  const pad = includeDimensions ? 18 : 6;
  const viewW = Math.round((bounds.width + pad * 2) * 100) / 100;
  const viewH = Math.round((bounds.height + pad * 2) * 100) / 100;
  const title = `${input.brand ? `${input.brand} · ` : ""}${input.productName || "折叠纸盒"} · ${candidate.tierName || "纸盒方案"}展开刀模`;
  const desc = `${geometry.styleName || "折叠纸盒"}${geometry.metrics.componentCount > 1 ? `（${geometry.metrics.componentCount} 件：${geometry.components.map((c) => c.name).join(" + ")}）` : ""}，内尺寸 ${geometry.inner.L}×${geometry.inner.W}×${geometry.inner.H} mm，纸板厚度 ${geometry.derived.caliper} mm，展开外廓 ${bounds.width}×${bounds.height} mm。红线为切割线，蓝虚线为压痕线。${geometry.components ? `多件分图：${geometry.components.map((c) => c.name).join(" / ")}。` : ""}`;
  const hatchId = `glueHatch${idSuffix}`;

  const partShapes = geometry.parts
    .map((part) => {
      const fill = part.group === "glue" ? `url(#${hatchId})` : palette.paper;
      const stroke = part.group === "glue" ? palette.glueLine : palette.paperStroke;
      if(part.slot)return `<path data-part="${part.id}" fill-rule="evenodd" d="M${pointsAttr(part.poly)}Z M${pointsAttr(part.slot)}Z" fill="${fill}" stroke="${stroke}" stroke-width=".18"/>`;
      return `<polygon data-part="${part.id}" points="${pointsAttr(part.poly)}" fill="${fill}" stroke="${stroke}" stroke-width="0.18" />`;
    })
    .join("\n      ");

  const cutD = geometry.cutSegments.map((s) => `M ${s.x1} ${s.y1} L ${s.x2} ${s.y2}`).join(" ");
  const creaseD = geometry.creases.map((s) => `M ${s.x1} ${s.y1} L ${s.x2} ${s.y2}`).join(" ");

  const labels = includeLabels
    ? geometry.parts
        .map((part) => {
          const [cx, cy] = part.centroid;
          const x = cx;
          const y = bounds.height - cy;
          const size = LABEL_SIZE[part.group] || 3;
          const muted = part.group === "dust" || part.group === "tuck" || part.group === "glue" || part.group === "tab";
          const dy = part.group === "dust" || part.group === "tuck" || part.group === "tab" ? 0.9 : 1.25;
          const rotate = part.id === "right" ? -90 : 0;
          const transform = rotate ? ` transform="rotate(${rotate} ${x} ${y})"` : "";
          if (part.group === "glue" || part.group === "tab") {
            const short = part.group === "glue" ? "粘口" : "粘舌";
            return `<text data-label="${part.id}" x="${x}" y="${(y + dy).toFixed(2)}"${transform} text-anchor="middle" font-family="'Microsoft YaHei','Noto Sans SC','PingFang SC',sans-serif" font-size="${size}" font-weight="400" fill="${palette.labelMuted}">${short}</text>`;
          }
          return `<text data-label="${part.id}" x="${x}" y="${(y + dy).toFixed(2)}"${transform} text-anchor="middle" font-family="'Microsoft YaHei','Noto Sans SC','PingFang SC',sans-serif" font-size="${size}" font-weight="${muted ? "400" : "600"}" fill="${muted ? palette.labelMuted : palette.label}">${escapeXml(part.label)}</text>`;
        })
        .join("\n      ")
    : "";

  let dimensions = "";
  if (includeDimensions) {
    const w = bounds.width;
    const h = bounds.height;
    dimensions = `
      <g id="dimensions" font-family="'Microsoft YaHei','Noto Sans SC',sans-serif" font-size="4" fill="${palette.labelMuted}" stroke="${palette.labelMuted}" stroke-width="0.22">
        <line x1="0" y1="${(bounds.height + 10).toFixed(2)}" x2="${w}" y2="${(bounds.height + 10).toFixed(2)}" />
        <line x1="0" y1="${(bounds.height + 8.5).toFixed(2)}" x2="0" y2="${(bounds.height + 11.5).toFixed(2)}" />
        <line x1="${w}" y1="${(bounds.height + 8.5).toFixed(2)}" x2="${w}" y2="${(bounds.height + 11.5).toFixed(2)}" />
        <text x="${(w / 2).toFixed(2)}" y="${(bounds.height + 16).toFixed(2)}" text-anchor="middle" stroke="none">${w} mm</text>
        <line x1="${(w + 10).toFixed(2)}" y1="0" x2="${(w + 10).toFixed(2)}" y2="${h}" />
        <line x1="${(w + 8.5).toFixed(2)}" y1="0" x2="${(w + 11.5).toFixed(2)}" y2="0" />
        <line x1="${(w + 8.5).toFixed(2)}" y1="${h}" x2="${(w + 11.5).toFixed(2)}" y2="${h}" />
        <text x="${(w + 15).toFixed(2)}" y="${(h / 2).toFixed(2)}" text-anchor="middle" stroke="none" transform="rotate(-90 ${(w + 15).toFixed(2)} ${(h / 2).toFixed(2)})">${h} mm</text>
      </g>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${viewW}mm" height="${viewH}mm" viewBox="${-pad} ${-pad} ${viewW} ${viewH}" role="img" aria-labelledby="hexu-title${idSuffix} hexu-desc${idSuffix}">
  <title id="hexu-title${idSuffix}">${escapeXml(title)}</title>
  <desc id="hexu-desc${idSuffix}">${escapeXml(desc)}</desc>
  <metadata>generator=HEXU ${ENGINE_VERSION}; ruleset=${RULESET_VERSION}; units=mm; layers=cut:CUT,crease:CREASE,glue:HATCH</metadata>
  <defs>
    <pattern id="${hatchId}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="3.2" height="3.2" fill="${palette.glue}" />
      <line x1="0" y1="0" x2="0" y2="3.2" stroke="${palette.glueLine}" stroke-width="0.45" opacity="0.75" />
    </pattern>
  </defs>
  ${standalone && palette.background !== "transparent" ? `<rect x="${-pad}" y="${-pad}" width="${viewW}" height="${viewH}" fill="${palette.background}" />` : ""}
  <g id="dieline" transform="translate(0 ${bounds.height}) scale(1 -1)">
      <g id="paper-fills" aria-hidden="true">
      ${partShapes}
      </g>
      <g id="cut" data-layer="CUT" fill="none" stroke="${palette.cut}" stroke-width="0.42" stroke-linecap="round" stroke-linejoin="round">
        <path d="${cutD}" />
      </g>
      <g id="crease" data-layer="CREASE" fill="none" stroke="${palette.crease}" stroke-width="0.36" stroke-dasharray="2.6 1.7" stroke-linecap="round">
        <path d="${creaseD}" />
      </g>
  </g>
  ${labels ? `<g id="part-labels" aria-hidden="true">\n      ${labels}\n  </g>` : ""}
  ${dimensions}
</svg>`;
  return standalone ? `<?xml version="1.0" encoding="UTF-8"?>\n${svg}` : svg;
}

function dxfPair(lines, code, value) {
  lines.push(String(code).padStart(3, " "), String(value));
}

const dxfNumber = (number) => Number(number).toFixed(4);

/**
 * 输出 AutoCAD R12 ASCII DXF：每个线段独立 LINE，便于激光切割/刀模软件识别。
 * 图层：CUT（红，ACI 1）与 CREASE（蓝，ACI 5）。单位约定为毫米。
 */
export function dxfMarkup(geometry) {
  const lines = [];
  dxfPair(lines, 0, "SECTION");
  dxfPair(lines, 2, "HEADER");
  dxfPair(lines, 9, "$ACADVER");
  dxfPair(lines, 1, "AC1009");
  dxfPair(lines, 9, "$EXTMIN");
  dxfPair(lines, 10, dxfNumber(geometry.bounds.minX));
  dxfPair(lines, 20, dxfNumber(geometry.bounds.minY));
  dxfPair(lines, 30, "0.0");
  dxfPair(lines, 9, "$EXTMAX");
  dxfPair(lines, 10, dxfNumber(geometry.bounds.maxX));
  dxfPair(lines, 20, dxfNumber(geometry.bounds.maxY));
  dxfPair(lines, 30, "0.0");
  dxfPair(lines, 9, "$LIMMIN");
  dxfPair(lines, 10, dxfNumber(geometry.bounds.minX));
  dxfPair(lines, 20, dxfNumber(geometry.bounds.minY));
  dxfPair(lines, 9, "$LIMMAX");
  dxfPair(lines, 10, dxfNumber(geometry.bounds.maxX));
  dxfPair(lines, 20, dxfNumber(geometry.bounds.maxY));
  dxfPair(lines, 9, "$LUNITS");
  dxfPair(lines, 70, 2);
  dxfPair(lines, 9, "$LUPREC");
  dxfPair(lines, 70, 3);
  dxfPair(lines, 0, "ENDSEC");

  dxfPair(lines, 0, "SECTION");
  dxfPair(lines, 2, "TABLES");
  dxfPair(lines, 0, "TABLE");
  dxfPair(lines, 2, "LAYER");
  dxfPair(lines, 70, 3);
  for (const [name, color] of [
    ["0", 7],
    ["CUT", 1],
    ["CREASE", 5],
  ]) {
    dxfPair(lines, 0, "LAYER");
    dxfPair(lines, 2, name);
    dxfPair(lines, 70, 0);
    dxfPair(lines, 62, color);
    dxfPair(lines, 6, "CONTINUOUS");
  }
  dxfPair(lines, 0, "ENDTAB");
  dxfPair(lines, 0, "ENDSEC");

  dxfPair(lines, 0, "SECTION");
  dxfPair(lines, 2, "ENTITIES");
  for (const seg of geometry.cutSegments) {
    dxfPair(lines, 0, "LINE");
    dxfPair(lines, 8, "CUT");
    dxfPair(lines, 10, dxfNumber(seg.x1));
    dxfPair(lines, 20, dxfNumber(seg.y1));
    dxfPair(lines, 30, "0.0");
    dxfPair(lines, 11, dxfNumber(seg.x2));
    dxfPair(lines, 21, dxfNumber(seg.y2));
    dxfPair(lines, 31, "0.0");
  }
  for (const seg of geometry.creases) {
    dxfPair(lines, 0, "LINE");
    dxfPair(lines, 8, "CREASE");
    dxfPair(lines, 10, dxfNumber(seg.x1));
    dxfPair(lines, 20, dxfNumber(seg.y1));
    dxfPair(lines, 30, "0.0");
    dxfPair(lines, 11, dxfNumber(seg.x2));
    dxfPair(lines, 21, dxfNumber(seg.y2));
    dxfPair(lines, 31, "0.0");
  }
  dxfPair(lines, 0, "ENDSEC");
  dxfPair(lines, 0, "EOF");
  return `${lines.join("\r\n")}\r\n`;
}

/** 生成主材 BOM 行（金额均为演示假设）；多件盒型按外袖/内托分别列料。 */
export function buildBom(input, candidate) {
  const { plan } = candidate.cost;
  if (!plan) return { rows: [], totalCny: 0, exclusions: [] };
  const family = candidate.styleCode || candidate.geometry.styleCode || "RTE";
  const piecePlans = plan.multi ? plan.pieces : [plan];
  const rows = piecePlans.map((p, index) => {
    const sheetPriceWithWaste = p.sheetWeightKg * p.pricePerKg * (1 + p.wasteRatePct / 100);
    const pieceName = plan.multi ? (p.pieceName || (index === 0 ? "外袖" : "内托")) : "外盒坯";
    return {
      code: `HX-${family}-${candidate.material.id}-${candidate.code}${plan.multi ? `-${String(index + 1).padStart(2, "0")}` : ""}`,
      item: `${pieceName}（主材）`,
      spec: `${candidate.material.name}，厚度 ${candidate.material.caliperMm} mm；${p.sheetName} ${p.sheetWidth}×${p.sheetHeight} mm`,
      unit: "张",
      quantity: p.sheetsNeeded,
      unitPriceCny: round2(sheetPriceWithWaste),
      amountCny: round2(p.sheetsNeeded * sheetPriceWithWaste),
      note: `${p.pieceName || "盒坯"}每张 ${p.yieldPerSheet} 件（${p.cols}×${p.rows}${p.rotated ? "，旋转 90°" : ""}）；已含 ${p.wasteRatePct}% 损耗预备`,
      pieceId: p.pieceId || "main",
    };
  });
  return {
    rows,
    totalCny: round2(rows.reduce((sum, row) => sum + row.amountCny, 0)),
    exclusions: ["税费/运费", "内衬/缓冲材料", "加急费/专色/专版/局部UV等特殊工艺", "刀模改版与往返打样"],
    assumptions: [
      `材质参考价：${candidate.material.name} ${plan.pricePerKg} 元/kg（演示假设）`,
      `排版：纸边留 ${COST_ASSUMPTIONS.trimMarginMm} mm、坯间留 ${COST_ASSUMPTIONS.gutterMm} mm，按矩形栅格估算，未做交错套裁。`,
      `损耗预备：${plan.wasteRatePct}%。`,
      plan.multi ? "外袖与内托为两件独立开料后配套装配；批量按“套”计，两件损耗不可互抵。" : COST_ASSUMPTIONS.note,
    ],
  };
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function csvCell(value) {
  const str = String(value ?? "");
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function bomCsv(input, candidate) {
  const bom = buildBom(input, candidate);
  const production = candidate.production;
  const rows = [
    ["盒序 HÉXÙ v2 成本与物料估算", `${candidate.styleName || ""} / ${candidate.tierName || ""} / ${candidate.material?.name || ""}`, "", "", "", "", "", ""],
    ["物料编码", "物料名称", "规格", "单位", "数量", "单价（元）", "金额估算（元）", "说明"],
    ...bom.rows.map((row) => [
      row.code,
      row.item,
      row.spec,
      row.unit,
      row.quantity,
      row.unitPriceCny.toFixed(2),
      row.amountCny.toFixed(2),
      row.note,
    ]),
    ["小计", "纸张主材", "", "", "", "", bom.totalCny.toFixed(2), "已按各件实际张数汇总；不含印刷等后续工序"],
    [],
    production?.feasible ? ["成本项目", "口径说明", "", "", "", "", "金额（元）", "占总额"] : ["核价不可用", production?.reason || "", "", "", "", "", "", ""],
    ...(production?.feasible ? production.lines.map((line) => [
      "成本估算", line.label, line.note, "", "", "", line.amountCny.toFixed(2), `${production.sharesPct[line.key]}%`,
    ]) : []),
    ...(production?.feasible ? [
      ["合计（综合核价）", production.recommendedPrintLabel, "含主材、印刷、表面、模切/刀模、糊盒/粘角、首件白样", "", "", "", production.totalCny.toFixed(2), "100%"],
      ["单只综合成本", `${production.quantity} 只`, `含一次性费用摊销；其中经常性成本约 ¥${production.unitRecurringCny.toFixed(2)}/只`, "", "", "", production.unitTotalCny.toFixed(3), ""],
      ["一次性费用合计", "刀模/开机/打样等", "须以实际工厂报价单替换", "", "", "", production.oneTimeCny.toFixed(2), ""],
      [],
      ["印刷路线比选", "印刷色数", "面数", "用纸张数", "总印刷费（元）", "", "单只印刷费（元）", "结论"],
      ...production.printRoutes.filter((r) => r.totalCny > 0 || production.colors === 0).map((r) => [
        r.name, production.colors, production.sides, production.sheets, r.totalCny.toFixed(2), "", r.perUnitPrintCny.toFixed(3), r.route === production.recommendedPrintRoute ? "推荐" : "备选",
      ]),
      ...(production.breakEven ? [["胶印起量参考", "近似", "", "", "", "", production.breakEven.unitsApprox, production.breakEven.note]] : []),
    ] : []),
    [],
    ["未计入费用", bom.exclusions.join("、"), "", "", "", "", "", ""],
    ...(production?.feasible ? [["核价声明", production.assumptionsNote]] : []),
    ...bom.assumptions.map((line) => ["假设说明", line]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
