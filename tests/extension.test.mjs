import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES } from "../site/assets/js/brief.js";
import { RADIALS, radialGeometry } from "../site/assets/js/radial.js";
import {
  ARTWORK_THEMES, artworkMeta, artworkSvgMarkup, getArtworkTheme,
} from "../site/assets/js/artwork.js";
import {
  STOCK_LIBRARY, MATERIAL_FAMILIES, STRUCTURE_LIBRARY, evaluateAll, normalizeInput,
} from "../site/assets/js/rules.js";
import { dxfMarkup, svgMarkup } from "../site/assets/js/exporters.js";

const base = normalizeInput(EXAMPLES.find((e) => e.id === "round-candle").fields);

test("v3.1 径向几何：圆筒20边、六角6边、八角8边都是罐身+罐盖两件真实花瓣展开", () => {
  assert.deepEqual(Object.keys(RADIALS), ["round", "hex", "oct"]);
  for (const id of Object.keys(RADIALS)) {
    const sides = RADIALS[id].sides;
    const g = radialGeometry(id, { L: 82, W: 82, H: 60 }, 0.44);
    assert.equal(g.gift, true, id);
    assert.equal(g.round, true, id);
    assert.equal(g.components.length, 2, id);
    assert.deepEqual(g.components.map((c) => c.name), ["罐身", "罐盖"], id);
    assert.equal(g.parts.length, sides * 2 + 2, id);
    assert.equal(g.creases.length, sides * 2, id);
    assert.equal(g.metrics.componentCount, 2, id);
    assert.equal(g.selfCheck.ok, true, `${id}: ${g.selfCheck.issues.join("; ")}`);
    assert.equal(g.selfCheck.issues.length, 0, id);
    assert.ok(g.parts.every((p) => p.poly.length >= 3), id);
    assert.ok(g.cutSegments.length > 0 && g.metrics.blankAreaM2 > 0, id);
    assert.equal(g.derived.gap, 1.2, id);
    assert.ok(g.derived.capRx > g.derived.bodyRx, id);
    assert.match(g.derived.note, new RegExp(`^${sides} 边 · 罐身`), id);
  }
});

test("径向结构真实重算卡尺：纸更厚 → 罐身与套盖外廓、面积、压痕长都变化", () => {
  const thin = radialGeometry("round", { L: 82, W: 82, H: 60 }, 0.38);
  const thick = radialGeometry("round", { L: 82, W: 82, H: 60 }, 0.52);
  assert.ok(thick.derived.bodyRx > thin.derived.bodyRx);
  assert.ok(thick.derived.capRx > thin.derived.capRx);
  assert.ok(thick.derived.bodyH > thin.derived.bodyH);
  assert.ok(thick.metrics.blankAreaMm2 > thin.metrics.blankAreaMm2);
  assert.ok(thick.metrics.creaseLengthMm > thin.metrics.creaseLengthMm);
  assert.equal(thin.selfCheck.ok && thick.selfCheck.ok, true);
});

test("v3.1 选择矩阵：8盒型 × 8纸材 × 12外观 = 768套输入，全部有3档自洽候选", () => {
  assert.equal(Object.keys(STRUCTURE_LIBRARY).length, 8);
  assert.equal(Object.keys(STOCK_LIBRARY).length, 8);
  assert.equal(Object.keys(ARTWORK_THEMES).length, 12);
  let combinations = 0;
  for (const styleId of Object.keys(STRUCTURE_LIBRARY)) for (const stockTone of Object.keys(STOCK_LIBRARY)) for (const artworkTheme of Object.keys(ARTWORK_THEMES)) {
    const input = normalizeInput({ ...base, styleId, stockTone, artworkTheme, L: 78, W: 78, H: 58 });
    const result = evaluateAll(input);
    assert.equal(result.candidates.length, 3, `${styleId}/${stockTone}/${artworkTheme}`);
    assert.ok(result.recommendedId, `${styleId}/${stockTone}/${artworkTheme}`);
    for (const c of result.candidates) {
      assert.equal(c.geometry.selfCheck.ok, true, `${styleId}/${stockTone}/${c.id}`);
      assert.notEqual(c.validation.decision, "veto", `${styleId}/${stockTone}/${c.id}`);
      assert.equal(c.material.stock, stockTone);
      assert.equal(c.cost.feasible, true, `${styleId}/${stockTone}/${c.id}`);
    }
    combinations += 1;
  }
  assert.equal(combinations, 768);
});

test("八种纸材各有三档克重、独立卡尺/参考价/名称；素盒外观直接使用纸材本色", () => {
  const stockNames = { white: "白卡", kraft: "牛皮", black: "墨黑", pearl: "珠光", mist: "雾蓝", clay: "陶粉", moss: "苔绿", sand: "砂金" };
  const seen = new Set();
  for (const [stock, family] of Object.entries(MATERIAL_FAMILIES)) {
    assert.equal(Object.keys(family).length, 3, stock);
    for (const c of evaluateAll(normalizeInput({ ...base, stockTone: stock })).candidates) {
      assert.equal(c.material.stock, stock);
      assert.ok(c.material.name.includes(stockNames[stock]), c.material.name);
      assert.ok(c.material.caliperMm >= 0.38 && c.material.caliperMm <= 0.6, c.material.name);
      assert.ok(c.material.pricePerKg >= 5 && c.material.pricePerKg <= 10, c.material.name);
      seen.add(c.material.id);
    }
  }
  assert.equal(seen.size, 24);
  const plain = getArtworkTheme("songyan", "black", 0);
  assert.equal(plain.plain, true);
  assert.equal(plain.surface, "#25292c");
  assert.notEqual(getArtworkTheme("songyan", "clay", 0).surface, plain.surface);
});

test("十二套主题均有独立色板与印刷稿；新增八套图案在圆筒展开稿上真实出现", () => {
  const ids = Object.keys(ARTWORK_THEMES);
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids.map((id) => ARTWORK_THEMES[id].pattern)).size, 12);
  const { candidates } = evaluateAll(base);
  const candidate = candidates.find((c) => c.recommended);
  const marks = new Set();
  for (const id of ids) {
    const input = { ...base, artworkTheme: id };
    const theme = getArtworkTheme(id, input.stockTone, input.printColors);
    assert.equal(theme.id, id);
    assert.equal(artworkMeta(input).themeId, id);
    const svg = artworkSvgMarkup(candidate.geometry, candidate, input);
    assert.ok(svg.includes('data-part="cap-root"'), id);
    assert.ok(svg.includes('data-part="body-wall-0"'), id);
    assert.ok(svg.includes(theme.surface), id);
    assert.ok(svg.includes(theme.accent), id);
    assert.ok(!/NaN|undefined/.test(svg), id);
    marks.add(svg);
  }
  assert.equal(marks.size, 12);
});

test("新盒型可导出真实 DXF / SVG 刀模：42件圆筒的实体数一致且无 NaN", () => {
  const { candidates } = evaluateAll(base);
  const g = candidates.find((c) => c.recommended).geometry;
  assert.equal(g.style, "RND");
  assert.equal(g.parts.length, 42);
  const dxf = dxfMarkup(g);
  const cutCount = (dxf.match(/\r\n  8\r\nCUT\r\n/g) || []).length;
  const creaseCount = (dxf.match(/\r\n  8\r\nCREASE\r\n/g) || []).length;
  assert.ok(cutCount > 0);
  assert.equal(cutCount, g.cutSegments.length);
  assert.equal(creaseCount, g.creases.length);
  assert.ok(!/NaN|undefined|Infinity/.test(dxf));
  const svg = svgMarkup(g, { input: base, candidate: candidates.find((c) => c.recommended), idSuffix: "RND" });
  assert.equal((svg.match(/<polygon data-part=/g) || []).length, 42);
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
});
