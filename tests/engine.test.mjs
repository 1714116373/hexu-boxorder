import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGeometry,
  convexPolygonsOverlap,
  ensureCCW,
  polygonArea,
  signedArea,
} from "../site/assets/js/engine.js";
import { EXAMPLES } from "../site/assets/js/brief.js";
import { evaluateAll, normalizeInput } from "../site/assets/js/rules.js";

const close = (actual, expected, epsilon = 0.02) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} should be within ${epsilon} of ${expected}`);

test("RTE 基准算例：95×55×135 mm / 0.5 mm 纸板的结构尺寸符合推导", () => {
  const g = buildGeometry({ inner: { L: 95, W: 55, H: 135 }, caliper: 0.5 });
  assert.equal(g.selfCheck.ok, true, g.selfCheck.issues.join("; "));
  assert.equal(g.bounds.width, 313.65);
  assert.equal(g.bounds.height, 272);
  assert.equal(g.derived.panelHeight, 135.5);
  assert.equal(g.derived.lidDepth, 54.5);
  assert.equal(g.derived.glueWidth, 12.15);
  assert.equal(g.derived.tuckDepth, 13.75);
  assert.equal(g.derived.dustHeight, 35.2);
  assert.equal(g.metrics.partCount, 13);
  assert.equal(g.metrics.creaseCount, 12);
  assert.equal(g.metrics.cutSegmentCount, 36);
  assert.ok(g.metrics.blankAreaMm2 > 60000 && g.metrics.blankAreaMm2 < 63000);
  assert.ok(g.metrics.cutLengthMm > 1300);
  assert.ok(g.metrics.creaseLengthMm > 1100);
});

test("所有部件为逆时针凸多边形（除边界接触外）无内部重叠", () => {
  const g = buildGeometry({ inner: { L: 78, W: 52, H: 82 }, caliper: 0.44 });
  assert.equal(g.selfCheck.ok, true);
  for (const part of g.parts) {
    assert.ok(signedArea(part.poly) > 0, `${part.id} should be CCW`);
    // 凸性：连续边的叉积不出现负值。
    for (let i = 0; i < part.poly.length; i += 1) {
      const a = part.poly[i];
      const b = part.poly[(i + 1) % part.poly.length];
      const c = part.poly[(i + 2) % part.poly.length];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      assert.ok(cross >= -1e-7, `${part.id} vertex ${i} concave: ${cross}`);
    }
  }
  for (let i = 0; i < g.parts.length; i += 1) {
    for (let j = i + 1; j < g.parts.length; j += 1) {
      assert.equal(
        convexPolygonsOverlap(g.parts[i].poly, g.parts[j].poly),
        false,
        `${g.parts[i].id} overlaps ${g.parts[j].id}`
      );
    }
  }
});

test("包围盒尺寸与面板/盖/插舌公式一致", () => {
  for (const [L, W, H, t] of [
    [60, 30, 50, 0.38],
    [95, 55, 135, 0.5],
    [180, 120, 220, 0.44],
  ]) {
    const g = buildGeometry({ inner: { L, W, H }, caliper: t });
    const d = g.derived;
    const expectedW = d.glueWidth + d.panels.front + d.panels.sideLeft + d.panels.back + d.panels.sideRight;
    close(g.bounds.width, expectedW);
    close(g.bounds.height, d.panelHeight + 2 * d.lidDepth + 2 * d.tuckDepth);
    close(g.bounds.width, 2 * L + 2 * W + 3 * t + d.glueWidth, 0.04);
    // 13 个部件的面积之和 = 盒坯面积。
    close(g.metrics.blankAreaMm2, g.parts.reduce((sum, p) => sum + polygonArea(p.poly), 0), 0.05);
  }
});

test("几何计算可复现：同输入两次输出完全一致", () => {
  const a = buildGeometry({ inner: { L: 81, W: 55, H: 85 }, caliper: 0.5 });
  const b = buildGeometry({ inner: { L: 81, W: 55, H: 85 }, caliper: 0.5 });
  assert.deepEqual(a, b);
});

test("工具函数：面积/方向不变量", () => {
  const square = [
    [0, 0],
    [0, 2],
    [2, 2],
    [2, 0],
  ];
  assert.equal(polygonArea(square), 4);
  assert.ok(signedArea(ensureCCW(square)) > 0);
  assert.equal(signedArea(ensureCCW(square)), 4);
});

test("十三张示例简报的三档候选均生成自检通过的几何", () => {
  for (const ex of EXAMPLES) {
    const input = normalizeInput(ex.fields);
    const { candidates } = evaluateAll(input);
    assert.equal(candidates.length, 3);
    for (const candidate of candidates) {
      assert.equal(candidate.geometry.selfCheck.ok, true, `${ex.id}/${candidate.tierId}`);
      assert.ok(candidate.geometry.metrics.cutLengthMm > 0);
      assert.ok(candidate.geometry.metrics.blankAreaM2 > 0);
      assert.equal(candidate.geometry.metrics.partCount, candidate.geometry.parts.length);
      assert.equal(candidate.geometry.selfCheck.issues.length, 0);
    }
  }
});

test("适用边界内的极端尺寸也能生成自洽几何", () => {
  const extremes = [
    { L: 30, W: 20, H: 25, caliper: 0.5 },
    { L: 240, W: 160, H: 300, caliper: 0.5 },
    { L: 30, W: 160, H: 300, caliper: 0.38 },
    { L: 240, W: 20, H: 25, caliper: 0.38 },
  ];
  for (const item of extremes) {
    const g = buildGeometry({ inner: { L: item.L, W: item.W, H: item.H }, caliper: item.caliper });
    assert.equal(g.selfCheck.ok, true, JSON.stringify(item) + " => " + g.selfCheck.issues.join("; "));
    assert.ok(g.metrics.blankAreaMm2 > 0);
    assert.ok(g.derived.tuckWidth > 0);
    assert.ok(g.derived.dustGap >= 0.5);
  }
});

test("非法几何参数抛出明确错误", () => {
  assert.throws(() => buildGeometry({ inner: { L: 0, W: 50, H: 80 }, caliper: 0.5 }), /必须为正数/);
  assert.throws(() => buildGeometry({ inner: { L: 2, W: 50, H: 80 }, caliper: 0.5 }), /插舌宽度过小/);
});
