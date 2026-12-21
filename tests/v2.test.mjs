import test from "node:test";
import assert from "node:assert/strict";

import {
  ARTWORK_THEMES,
  artworkMeta,
  artworkSvgMarkup,
  getArtworkTheme,
} from "../site/assets/js/artwork.js";
import { sealApproval, runPipeline, verifyApprovalRecord } from "../site/assets/js/agents.js";
import { PRODUCTION_RATES, QUOTE_VERSION, estimateProduction } from "../site/assets/js/costing.js";
import { buildDrawerGeometry } from "../site/assets/js/drawer.js";
import { bomCsv, buildBom, dxfMarkup, fileStem, svgMarkup } from "../site/assets/js/exporters.js";
import {
  DEFAULT_DESIGN_OPTIONS,
  PRINT_COLOR_OPTIONS,
  STRUCTURE_LIBRARY,
  SURFACE_OPTIONS,
  evaluateAll,
  normalizeInput,
} from "../site/assets/js/rules.js";

const candle = {
  brand: "山见", productName: "雪松香薰蜡烛", L: 75, W: 50, H: 80,
  weightG: 320, quantity: 300, fragile: true, hasLiner: true,
  styleId: "rte", stockTone: "white", printColors: 4, printSides: 1,
  surfaceFinish: "matte", artworkTheme: "songyan",
};

function evaluated(overrides = {}) {
  const input = normalizeInput({ ...candle, ...overrides });
  const result = evaluateAll(input);
  for (const c of result.candidates) c.production = estimateProduction(input, c);
  return { input, ...result };
}

test("v3.1 设计元素：八盒型、八种纸张、四档色数与十二套 CMF 的受控选项", () => {
  assert.deepEqual(Object.keys(STRUCTURE_LIBRARY), ["rte", "drawer", "lift", "gate", "gable", "round", "hex", "oct"]);
  assert.equal(STRUCTURE_LIBRARY.drawer.componentHint === undefined, true);
  assert.equal(PRINT_COLOR_OPTIONS.length, 4);
  assert.deepEqual(SURFACE_OPTIONS.map((x) => x.id), ["none", "varnish", "matte"]);
  assert.equal(Object.keys(ARTWORK_THEMES).length, 12);
  const defaults = normalizeInput({ ...candle, styleId: undefined, stockTone: undefined, printColors: undefined, printSides: undefined, surfaceFinish: undefined, artworkTheme: undefined });
  assert.equal(defaults.styleId, DEFAULT_DESIGN_OPTIONS.styleId);
  assert.equal(defaults.stockTone, "white");
  assert.equal(defaults.printColors, 4);
  assert.equal(defaults.printSides, 1);
  assert.equal(defaults.surfaceFinish, DEFAULT_DESIGN_OPTIONS.surfaceFinish);
  assert.equal(defaults.artworkTheme, "songyan");
  assert.equal(normalizeInput({ ...candle, printColors: 99 }).printColors, 4, "非法色数降级到受控默认");
});

test("两套结构模板真实可切换：RTE 13 件；抽屉礼盒是外袖 + 内托 14 部件、12 压痕", () => {
  const rte = evaluated({ styleId: "rte" });
  const drawer = evaluated({ styleId: "drawer" });
  const r = rte.candidates.find((c) => c.tierId === "strong");
  const d = drawer.candidates.find((c) => c.tierId === "strong");
  assert.equal(r.styleId, "rte");
  assert.equal(d.styleId, "drawer");
  assert.equal(d.styleCode, "DRW");
  assert.equal(r.geometry.metrics.partCount, 13);
  assert.equal(d.geometry.metrics.partCount, 14);
  assert.equal(d.geometry.metrics.componentCount, 2);
  assert.equal(d.geometry.metrics.creaseCount, 12);
  assert.equal(d.geometry.metrics.cutSegmentCount, 32);
  assert.deepEqual(d.geometry.components.map((c) => c.id), ["sleeve", "tray"]);
  assert.deepEqual(d.geometry.components.map((c) => c.name), ["外袖", "内托"]);
  assert.equal(d.geometry.selfCheck.ok, true);
  assert.equal(d.validation.checks.length, 11);
  assert.equal(d.validation.checks.find((x) => x.id === "R06").title, "套合滑动间隙");
  assert.equal(d.validation.checks.find((x) => x.id === "R07").title, "折角粘舌搭接");
  assert.ok(r.geometry.bounds.width < d.geometry.bounds.width, "抽屉双件套展开比 RTE 更宽");
});

test("抽屉礼盒公式实算：卡尺变厚 → 内托外廓、外袖内宽、滑动配隙与粘舌全部重算", () => {
  const thin = buildDrawerGeometry({ inner: { L: 81, W: 55, H: 85 }, caliper: 0.38 });
  const thick = buildDrawerGeometry({ inner: { L: 81, W: 55, H: 85 }, caliper: 0.52 });
  for (const g of [thin, thick]) {
    assert.equal(g.selfCheck.ok, true);
    assert.equal(g.parts.length, 14);
    assert.equal(g.creases.length, 12);
    assert.equal(g.derived.slideClearanceTotal >= 0.8 && g.derived.slideClearanceTotal <= 1.8, true);
    assert.ok(Math.abs((g.derived.sleeveInner.L - g.derived.trayOuter.L) - g.derived.slideClearanceTotal) <= 0.021);
    assert.ok(Math.abs((g.derived.trayOuter.L) - (g.derived.trayInside.L + 2 * g.derived.caliper)) <= 0.011);
    assert.ok(g.parts.every((p) => p.poly.length >= 3));
  }
  assert.ok(thick.derived.trayOuter.L > thin.derived.trayOuter.L);
  assert.ok(thick.derived.sleeveInner.L > thin.derived.sleeveInner.L);
  assert.ok(thick.derived.trayOuter.H > thin.derived.trayOuter.H);
  assert.ok(thick.bounds.width > thin.bounds.width);
  assert.ok(thick.metrics.cutLengthMm > thin.metrics.cutLengthMm || thick.metrics.creaseLengthMm > thin.metrics.creaseLengthMm);
});

test("白卡 / 牛皮卡两种纸种：材质库 6 行，切纸种会换卡尺、参考价与实际几何", () => {
  const white = evaluated({ stockTone: "white" }).candidates.find((c) => c.tierId === "strong");
  const kraft = evaluated({ stockTone: "kraft", artworkTheme: "maisui" }).candidates.find((c) => c.tierId === "strong");
  assert.equal(white.material.id, "400");
  assert.equal(kraft.material.id, "kraft-400");
  assert.equal(kraft.material.stock, "kraft");
  assert.equal(white.material.stock, "white");
  assert.equal(kraft.material.caliperMm, 0.52);
  assert.ok(kraft.material.pricePerKg < white.material.pricePerKg);
  assert.notEqual(white.geometry.metrics.cutLengthMm, kraft.geometry.metrics.cutLengthMm);
  assert.notEqual(white.geometry.bounds.width, kraft.geometry.bounds.width);
  assert.equal(kraft.validation.checks.find((x) => x.id === "R03").status, "pass");
});

test("矩阵组合自检：3 示例 × 2 盒型 × 2 纸种 → 36 个候选全部生成、几何/核价自检通过、均有推荐", () => {
  const cases = [
    { ...candle },
    { ...candle, brand: "青禾", productName: "山茶手工皂", L: 62, W: 46, H: 30, weightG: 110, quantity: 600, fragile: false, hasLiner: false },
    { ...candle, brand: "砚山", productName: "粗陶马克杯", L: 118, W: 92, H: 102, weightG: 680, quantity: 300, fragile: true },
  ];
  let total = 0;
  for (const fields of cases) {
    for (const styleId of ["rte", "drawer"]) {
      for (const stockTone of ["white", "kraft"]) {
        const { candidates, recommendedId } = evaluated({ ...fields, styleId, stockTone });
        assert.equal(candidates.length, 3);
        assert.ok(recommendedId);
        for (const c of candidates) {
          total += 1;
          assert.equal(c.geometry.selfCheck.ok, true, `${c.styleId}/${c.tierId} G00`);
          assert.equal(c.validation.checks.length, 11);
          assert.equal(new Set(c.validation.checks.map((x) => x.id)).size, 11);
          assert.equal(c.production.feasible, true, `${c.styleId}/${c.tierId} quote`);
        }
      }
    }
  }
  assert.equal(total, 36);
});

test("完整核价守恒：主材+印刷+表面+模切+糊盒+打样 = 总额；一次性 + 经常性 = 总额", () => {
  const { candidates } = evaluated({ styleId: "drawer" });
  const c = candidates.find((x) => x.tierId === "balanced");
  const p = c.production;
  assert.equal(p.version, QUOTE_VERSION);
  assert.equal(p.currency, "CNY");
  assert.equal(p.quantity, 300);
  assert.equal(p.lines.length, 6);
  const sumLines = p.lines.reduce((s, x) => s + x.amountCny, 0);
  assert.ok(Math.abs(sumLines - p.totalCny) <= 0.02);
  assert.ok(Math.abs(p.materialCostCny + p.printCostCny + p.finishCostCny + p.dieCutCostCny + p.gluingCostCny + p.sampleCostCny - p.totalCny) <= 0.02);
  assert.ok(Math.abs(p.oneTimeCny + p.recurringCny - p.totalCny) <= 0.02);
  assert.ok(Math.abs(p.unitTotalCny - p.totalCny / p.quantity) < 0.001);
  assert.equal(p.componentCount, 2);
  assert.ok(p.dieCutCostCny > 300, "两副刀模 + 模切工价");
  assert.ok(p.gluingCostCny > 100, "外袖糊口 + 内托四角粘舌");
  assert.match(p.lines.find((x) => x.key === "die").label, /2 副刀模/);
  assert.equal(PRODUCTION_RATES.materialWasteRate, 0.05);
});

test("小批量推荐数码、放量后转胶印；无印刷/无表面处理时对应费用为 0", () => {
  const small = evaluated({ quantity: 300 }).candidates.find((c) => c.tierId === "strong").production;
  const large = evaluated({ quantity: 5000 }).candidates.find((c) => c.tierId === "strong").production;
  assert.equal(small.recommendedPrintRoute, "digital");
  assert.equal(large.recommendedPrintRoute, "offset");
  assert.ok(small.printRoutes.find((r) => r.route === "digital").totalCny < small.printRoutes.find((r) => r.route === "offset").totalCny);
  assert.ok(large.printRoutes.find((r) => r.route === "offset").totalCny < large.printRoutes.find((r) => r.route === "digital").totalCny);
  assert.ok(small.breakEven.unitsApprox > 300 && small.breakEven.unitsApprox < 5000);
  assert.ok(large.unitTotalCny < small.unitTotalCny, "放量后单只综合成本下降");
  const plain = evaluated({ printColors: 0, surfaceFinish: "none" }).candidates.find((c) => c.tierId === "strong").production;
  assert.equal(plain.printCostCny, 0);
  assert.equal(plain.finishCostCny, 0);
  assert.equal(plain.recommendedPrintRoute, null);
  const varnish = evaluated({ surfaceFinish: "varnish" }).candidates.find((c) => c.tierId === "strong").production;
  const matte = evaluated({ surfaceFinish: "matte" }).candidates.find((c) => c.tierId === "strong").production;
  assert.ok(matte.finishCostCny > varnish.finishCostCny);
  const double = evaluated({ printSides: 2 }).candidates.find((c) => c.tierId === "strong").production;
  assert.ok(double.printCostCny > small.printCostCny);
});

test("CMF 外观稿：四主题各有色板，含 artwork / dieline-overlay 两层并正确映射部件", () => {
  for (const themeId of Object.keys(ARTWORK_THEMES)) {
    const { input, candidates } = evaluated({ artworkTheme: themeId, styleId: "rte" });
    const c = candidates.find((x) => x.tierId === "strong");
    const svg = artworkSvgMarkup(c.geometry, c, input);
    assert.ok(svg.includes('id="artwork"'));
    assert.ok(svg.includes('id="dieline-overlay"'));
    assert.ok(svg.includes('data-part="front"'));
    assert.ok(svg.includes(ARTWORK_THEMES[themeId].accent));
    assert.ok(svg.includes("雪松香薰蜡烛"));
    assert.ok(!/<script/i.test(svg));
    assert.equal(artworkMeta(input).themeId, themeId);
  }
  const drawerInput = normalizeInput({ ...candle, styleId: "drawer", artworkTheme: "yuebai" });
  const drawer = evaluateAll(drawerInput).candidates.find((c) => c.tierId === "strong");
  const ds = artworkSvgMarkup(drawer.geometry, drawer, drawerInput);
  assert.ok(ds.includes('data-part="sleeve-front"'));
  assert.ok(ds.includes('data-part="tray-bottom"'));
  assert.ok(ds.includes('data-part="tray-tabLF"'));
});

test("素盒模式与安全转义：不印刷不生成品牌图文，恶意文案不成为 SVG 元素", () => {
  const plainInput = normalizeInput({ ...candle, printColors: 0, surfaceFinish: "none", brand: "<script>alert(1)</script>", productName: "A&B<盒>" });
  assert.equal(getArtworkTheme("songyan", "white", 0).plain, true);
  assert.equal(artworkMeta(plainInput).plain, true);
  const plainC = evaluateAll(plainInput).candidates.find((c) => c.tierId === "strong");
  const plainSvg = artworkSvgMarkup(plainC.geometry, plainC, plainInput);
  assert.ok(!plainSvg.includes("<script>alert"));
  assert.ok(!plainSvg.includes(">山见<"));
  assert.ok(plainSvg.includes("&lt;script&gt;alert(1)"));
  const kraftPlain = getArtworkTheme("maisui", "kraft", 0);
  assert.equal(kraftPlain.plain, true);
  assert.notEqual(kraftPlain.paper, getArtworkTheme("maisui", "white", 0).paper);
});

test("v2 导出：抽屉文件名/双件 BOM/完整成本 CSV，DXF 与组件合计实体一致", () => {
  const { input, candidates } = evaluated({ styleId: "drawer" });
  const c = candidates.find((x) => x.tierId === "strong");
  assert.ok(fileStem(input, c).startsWith("HEXU_DRW_"));
  const bom = buildBom(input, c);
  assert.equal(bom.rows.length, 2);
  assert.deepEqual(bom.rows.map((r) => r.item), ["外袖（主材）", "内托（主材）"]);
  assert.match(bom.rows[0].code, /^HX-DRW-400-S-01$/);
  assert.match(bom.rows[1].code, /^HX-DRW-400-S-02$/);
  assert.ok(Math.abs(bom.totalCny - c.cost.plan.materialCostCny) <= 0.02);
  const csv = bomCsv(input, c);
  assert.ok(csv.includes("折叠抽屉礼盒"));
  assert.ok(csv.includes("成本估算,印刷（推荐数码印刷）"));
  assert.ok(csv.includes("合计（综合核价）"));
  assert.ok(csv.includes("外袖每张"));
  const dxf = dxfMarkup(c.geometry);
  const lineCount = (dxf.match(/^LINE\r?$/gm) || []).length;
  assert.equal(lineCount, c.geometry.cutSegments.length + c.geometry.creases.length);
  assert.ok(dxf.includes("  8\r\nCUT"));
  assert.ok(dxf.includes("  8\r\nCREASE"));
  assert.equal(c.geometry.components[1].metrics.cutSegmentCount + c.geometry.components[0].metrics.cutSegmentCount, c.geometry.cutSegments.length);
  const svg = svgMarkup(c.geometry, { input, candidate: c });
  assert.ok(svg.includes("折叠抽屉礼盒"));
  assert.ok(svg.includes("内托·底板"));
});

test("v2 签核快照封存盒型/成本/外观；篡改核价字段会立即验签失败", async () => {
  const run = await runPipeline({ form: { ...candle, styleId: "drawer", artworkTheme: "qingci" } });
  const c = run.candidates.find((x) => x.recommended);
  const record = await sealApproval({ run, candidateId: c.id, approver: "桂盛馨", role: "设计主理人", acknowledgedWarnings: true });
  assert.equal(record.app.version, "3.1.0");
  assert.equal(record.designSnapshot.candidate.styleId, "drawer");
  assert.equal(record.designSnapshot.cost.production.version, QUOTE_VERSION);
  assert.equal(record.designSnapshot.cost.production.totalCny, c.production.totalCny);
  assert.equal(record.designSnapshot.artwork.themeId, "qingci");
  assert.equal(await verifyApprovalRecord(record), true);
  record.designSnapshot.cost.production.totalCny += 1;
  assert.equal(await verifyApprovalRecord(record), false);
});
