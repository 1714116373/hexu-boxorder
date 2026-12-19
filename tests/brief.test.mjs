import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES, parseBrief } from "../site/assets/js/brief.js";

test("七张示例简报均可解析出完整字段；带工艺描述的案例连盒型/纸张/印刷/表面/CMF 一起识别", () => {
  assert.equal(EXAMPLES.length, 7);
  const designKeys = ["styleId", "stockTone", "printColors", "printSides", "surfaceFinish", "artworkTheme"];
  for (const [index, example] of EXAMPLES.entries()) {
    const parsed = parseBrief(example.brief);
    if (index < 3) {
      const basic = Object.fromEntries(Object.keys(example.fields).filter((k) => !designKeys.includes(k)).map((k) => [k, example.fields[k]]));
      assert.deepEqual(parsed.fields, basic, example.id);
      assert.equal(parsed.recognized.length, 9, example.id);
    } else {
      assert.deepEqual(parsed.fields, example.fields, example.id);
      assert.equal(parsed.recognized.length, 15, example.id);
      for (const key of designKeys) assert.notEqual(parsed.fields[key], undefined, `${example.id}/${key}`);
    }
    assert.ok(parsed.notes.length <= 2);
  }
});

test("易碎性推断给出透明提示；明确“不易碎”不会被误判", () => {
  const candle = parseBrief(EXAMPLES[0].brief);
  assert.equal(candle.fields.fragile, true);
  assert.ok(candle.notes.some((n) => n.includes("推断为易碎品")));
  const soap = parseBrief(EXAMPLES[1].brief);
  assert.equal(soap.fields.fragile, false);
  assert.equal(soap.fields.hasLiner, false);
});

test("支持 kg 与 g 换算、x/X/乘 等尺寸分隔符及带标签的表述", () => {
  const text = "为品牌「青野」设计一款「旅行装香氛」的小批量纸盒，长 120 x 宽 45 X 高 36 mm，重量约 0.32 千克，首批 800 个，不易碎，无需内衬。";
  const parsed = parseBrief(text);
  assert.equal(parsed.fields.brand, "青野");
  assert.equal(parsed.fields.productName, "旅行装香氛");
  assert.equal(parsed.fields.L, 120);
  assert.equal(parsed.fields.W, 45);
  assert.equal(parsed.fields.H, 36);
  assert.equal(parsed.fields.weightG, 320);
  assert.equal(parsed.fields.quantity, 800);
  assert.equal(parsed.fields.fragile, false);
  assert.equal(parsed.fields.hasLiner, false);
});

test("全角数字、小数尺寸与已有内托可识别", () => {
  const text = "为品牌「里物」设计一款「小罐茶」纸盒。成品尺寸 １００．５×５０×８０毫米，毛重 250g，首批 200 盒，不易碎，已配纸内托。";
  const parsed = parseBrief(text);
  assert.equal(parsed.fields.L, 100.5);
  assert.equal(parsed.fields.W, 50);
  assert.equal(parsed.fields.H, 80);
  assert.equal(parsed.fields.weightG, 250);
  assert.equal(parsed.fields.hasLiner, true);
  assert.equal(parsed.fields.fragile, false);
});

test("空文本不臆造字段，并说明将使用结构化表单", () => {
  const parsed = parseBrief("   ");
  assert.deepEqual(parsed.fields, {});
  assert.deepEqual(parsed.recognized, []);
  assert.ok(parsed.notes[0].includes("结构化表单"));
});

test("文本缺少字段时不补造字段，只报告缺失并保留给表单处理", () => {
  const parsed = parseBrief("想做一款轻量手工皂纸盒，尺寸 76×48×28 mm。");
  assert.equal(parsed.fields.L, 76);
  assert.equal(parsed.fields.W, 48);
  assert.equal(parsed.fields.H, 28);
  assert.equal("weightG" in parsed.fields, false);
  assert.equal("quantity" in parsed.fields, false);
  assert.ok(parsed.notes.some((n) => n.includes("未在文本中找到")));
});

test("没有任何可用要素时明确提示", () => {
  const parsed = parseBrief("你好，请帮我设计一个好看一点的盒子。");
  assert.equal(parsed.recognized.length, 0);
  assert.ok(parsed.notes.some((n) => n.includes("没有识别出可用设计要素")));
});
