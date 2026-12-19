import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES } from "../site/assets/js/brief.js";
import { evaluateAll, normalizeInput } from "../site/assets/js/rules.js";
import { estimateProduction } from "../site/assets/js/costing.js";
import {
  bomCsv,
  buildBom,
  dxfMarkup,
  fileStem,
  svgMarkup,
} from "../site/assets/js/exporters.js";
import { createZip } from "../site/assets/js/zip.js";

const setup = () => {
  const input = normalizeInput({ ...EXAMPLES[0].fields, productName: "雪松香薰蜡烛<测试>&\"x\"" });
  const result = evaluateAll(input);
  const candidate = result.candidates.find((c) => c.id === result.recommendedId);
  candidate.production = estimateProduction(input, candidate);
  return { input, candidate };
};

test("SVG 是自包含的可编辑矢量文件，含独立 cut / crease 层与安全转义", () => {
  const { input, candidate } = setup();
  const svg = svgMarkup(candidate.geometry, { input, candidate, standalone: true, palette: { ...SVG_PALETTE_LIKE(), background: "#ffffff" }, idSuffix: "T" });
  assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('id="cut"'));
  assert.ok(svg.includes('id="crease"'));
  assert.ok(svg.includes('data-layer="CUT"'));
  assert.ok(svg.includes('data-layer="CREASE"'));
  assert.equal((svg.match(/<polygon data-part=/g) || []).length, 13);
  assert.ok(svg.includes("&lt;测试&gt;&amp;&quot;x&quot;"));
  assert.ok(!svg.includes("<测试>"));
  assert.ok(svg.includes('width="'));
  assert.ok(svg.includes('viewBox="-6 -6'));
  // 输出内不含脚本或外部资源引用。
  assert.ok(!/<script|onclick=|href="https?:/i.test(svg));
});

function SVG_PALETTE_LIKE() {
  return { paper: "#fffdf8", paperStroke: "#bbb", cut: "#c00", crease: "#07c", label: "#111", labelMuted: "#555", glue: "#eee", glueLine: "#aaa", background: "transparent" };
}

test("SVG 的成型示意与尺寸标注功能可调用", () => {
  const { input, candidate } = setup();
  const svg = svgMarkup(candidate.geometry, { input, candidate, includeLabels: false, includeDimensions: true, idSuffix: "Dim" });
  assert.ok(svg.includes('id="dimensions"'));
  assert.ok(!svg.includes('id="part-labels"'));
  assert.ok(svg.includes(`${candidate.geometry.bounds.width} mm`));
});

test("DXF 是完整的 R12 ASCII 结构，CUT / CREASE 实体数量与引擎一致", () => {
  const { candidate } = setup();
  const dxf = dxfMarkup(candidate.geometry);
  assert.ok(dxf.startsWith("  0\r\nSECTION\r\n"));
  assert.ok(dxf.trimEnd().endsWith("EOF"));
  assert.ok(dxf.includes("AC1009"));
  assert.ok(dxf.includes("$EXTMIN"));
  const lines = dxf.replace(/\r/g, "").split("\n").map((s) => s.trim());
  const pairs = [];
  for (let i = 0; i < lines.length; i += 2) pairs.push([lines[i], lines[i + 1]]);
  const entitiesStart = pairs.findIndex((p, i) => p[0] === "2" && p[1] === "ENTITIES");
  assert.ok(entitiesStart > -1);
  let current = null;
  let cut = 0;
  let crease = 0;
  let lineCount = 0;
  for (const [code, value] of pairs.slice(entitiesStart + 1)) {
    if (code === "0") current = value;
    if (current === "LINE" && code === "8") {
      lineCount += 1;
      if (value === "CUT") cut += 1;
      if (value === "CREASE") crease += 1;
    }
  }
  assert.equal(lineCount, candidate.geometry.cutSegments.length + candidate.geometry.creases.length);
  assert.equal(cut, candidate.geometry.cutSegments.length);
  assert.equal(crease, 12);
  assert.ok(dxf.includes("  8\r\nCUT"));
  assert.ok(dxf.includes("  8\r\nCREASE"));
  assert.ok(!/NaN|undefined|Infinity/.test(dxf));
});

test("BOM/CSV 含真实数量、主材金额、完整核价、印刷比选与费率声明", () => {
  const { input, candidate } = setup();
  const bom = buildBom(input, candidate);
  assert.equal(bom.rows.length, 1);
  assert.equal(bom.rows[0].quantity, candidate.cost.plan.sheetsNeeded);
  assert.match(bom.rows[0].code, /^HX-RTE-400-S$/);
  assert.ok(Math.abs(bom.totalCny - candidate.cost.plan.materialCostCny) <= 0.01);
  const csv = bomCsv(input, candidate);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("物料编码,物料名称,规格,单位,数量"));
  assert.ok(csv.includes("小计,纸张主材"));
  assert.ok(csv.includes("合计（综合核价）,数码印刷"));
  assert.ok(csv.includes("成本估算,印刷（推荐数码印刷）"));
  assert.ok(csv.includes("印刷路线比选"));
  assert.ok(csv.includes("示例工厂费率"));
  assert.ok(csv.includes("含 5% 损耗"));
  const lines = csv.split("\r\n").filter(Boolean);
  assert.ok(lines.length >= 8);
});

test("文件名清洗危险字符且 ZIP 为有效 STORE 结构并含全部文件", async () => {
  const { input, candidate } = setup();
  const stem = fileStem(input, candidate);
  assert.ok(!/[\\/:*?"<>|]/.test(stem));
  assert.ok(stem.startsWith("HEXU_RTE_"));
  const files = [
    { name: "a.txt", content: "hello 盒序" },
    { name: "b.svg", content: "<svg></svg>" },
  ];
  const blob = createZip(files, new Date("2026-12-18T10:00:00Z"));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(bytes.length - 12, true), files.length);
  // 含 UTF-8 文件名与正文。
  const asText = new TextDecoder().decode(bytes);
  assert.ok(asText.includes("a.txt"));
  assert.ok(asText.includes("b.svg"));
  assert.ok(asText.includes("hello 盒序"));
  // 本地文件头声明 stored、未压缩长度。
  assert.equal(view.getUint16(8, true), 0);
  const firstNameLen = view.getUint16(26, true);
  assert.equal(view.getUint32(18, true), new TextEncoder().encode("hello 盒序").length);
  assert.equal(firstNameLen, 5);
});
