import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES } from "../site/assets/js/brief.js";
import {
  MATERIALS,
  RULESET_VERSION,
  SYSTEM_SCOPE,
  evaluateAll,
  normalizeInput,
  validateInput,
} from "../site/assets/js/rules.js";

const byTier = (result) => Object.fromEntries(result.candidates.map((c) => [c.tierId, c]));
const issueIds = (candidate, status) =>
  candidate.validation.checks.filter((c) => c.status === status).map((c) => c.id);

test("香薰蜡烛易碎场景：轻量档被否决，推荐稳固档", () => {
  const input = normalizeInput(EXAMPLES[0].fields);
  const result = evaluateAll(input);
  const c = byTier(result);
  assert.equal(result.candidates.length, 3);
  assert.equal(result.recommendedId, "candidate-strong");
  assert.equal(c.lite.validation.decision, "veto");
  assert.deepEqual(issueIds(c.lite, "veto").sort(), ["R03", "R04"]);
  assert.equal(c.balanced.validation.decision, "ready");
  assert.equal(c.strong.validation.decision, "ready");
  assert.equal(c.strong.recommended, true);
  assert.equal(c.balanced.recommended, false);
  assert.ok(c.strong.recommendationReason.includes("易碎"));
  assert.equal(c.strong.validation.checks.length, 11);
  assert.equal(c.strong.validation.passCount, 11);
  assert.equal(c.strong.validation.rulesetVersion, RULESET_VERSION);
});

test("三档候选的内尺寸随装配余量真实重算，不是同一张图换文案", () => {
  const input = normalizeInput(EXAMPLES[0].fields);
  const c = byTier(evaluateAll(input));
  assert.deepEqual(c.lite.inside, { L: 79, W: 53, H: 83 });
  assert.deepEqual(c.balanced.inside, { L: 80, W: 54, H: 84 });
  assert.deepEqual(c.strong.inside, { L: 81, W: 55, H: 85 });
  assert.ok(c.lite.geometry.bounds.width < c.balanced.geometry.bounds.width);
  assert.ok(c.balanced.geometry.bounds.width < c.strong.geometry.bounds.width);
  assert.ok(c.lite.geometry.metrics.blankAreaMm2 < c.strong.geometry.metrics.blankAreaMm2);
  assert.equal(c.lite.material.caliperMm, MATERIALS["300"].caliperMm);
  assert.equal(c.strong.material.gsm, 400);
});

test("手工皂轻量非易碎：三档全部通过，均衡档被推荐且主材成本单调增加", () => {
  const input = normalizeInput(EXAMPLES[1].fields);
  const result = evaluateAll(input);
  const c = byTier(result);
  assert.equal(result.recommendedId, "candidate-balanced");
  for (const candidate of result.candidates) {
    assert.equal(candidate.validation.decision, "ready", candidate.tierId);
    assert.equal(candidate.validation.vetoCount, 0);
    assert.equal(candidate.cost.feasible, true);
    assert.ok(candidate.cost.plan.yieldPerSheet >= 1);
    assert.ok(candidate.cost.plan.sheetsNeeded >= 1);
    assert.ok(candidate.cost.plan.materialCostCny > 0);
  }
  assert.ok(c.lite.cost.plan.materialCostCny < c.balanced.cost.plan.materialCostCny);
  assert.ok(c.balanced.cost.plan.materialCostCny < c.strong.cost.plan.materialCostCny);
  assert.equal(c.balanced.recommended, true);
});

test("680 g 粗陶杯：连续触发两档否决，只有 400 g 稳固档可签核", () => {
  const input = normalizeInput(EXAMPLES[2].fields);
  const result = evaluateAll(input);
  const c = byTier(result);
  assert.equal(result.recommendedId, "candidate-strong");
  assert.equal(c.lite.validation.decision, "veto");
  assert.equal(c.balanced.validation.decision, "veto");
  assert.equal(c.strong.validation.decision, "ready");
  assert.ok(issueIds(c.balanced, "veto").includes("R03"));
  assert.ok(c.balanced.validation.checks.find((x) => x.id === "R03").message.includes("600 g"));
  assert.equal(c.strong.recommended, true);
  assert.ok(c.strong.cost.feasible);
  assert.ok(c.strong.cost.plan.sheetsNeeded === Math.ceil(input.quantity / c.strong.cost.plan.yieldPerSheet));
});

test("易碎但未配内衬：触发 R04 提醒，需人工确认后才能签核", () => {
  const raw = { ...EXAMPLES[0].fields, hasLiner: false };
  const result = evaluateAll(normalizeInput(raw));
  const c = byTier(result);
  assert.equal(c.strong.validation.decision, "review");
  assert.deepEqual(issueIds(c.strong, "warn"), ["R04"]);
  assert.equal(c.strong.recommended, true);
  assert.ok(c.strong.recommendationReason.includes("人工确认"));
  assert.equal(c.balanced.validation.decision, "review");
});

test("细高盒型触发 R10 经验提醒但不否决", () => {
  const raw = { productName: "细长瓶盒", L: 50, W: 40, H: 150, weightG: 200, quantity: 100, fragile: false, hasLiner: false };
  const input = normalizeInput(raw);
  assert.deepEqual(validateInput(input), []);
  const result = evaluateAll(input);
  for (const c of result.candidates) {
    const check = c.validation.checks.find((x) => x.id === "R10");
    assert.equal(check.status, "warn");
    assert.equal(c.validation.decision, "review");
    assert.ok(!issueIds(c, "veto").includes("R10"));
  }
});

test("输入校验覆盖尺寸、重量、批量与非法数字", () => {
  const base = { ...EXAMPLES[1].fields };
  let errors = validateInput(normalizeInput({ ...base, L: SYSTEM_SCOPE.L.max + 1 }));
  assert.ok(errors.some((e) => e.includes("正面宽 L")));
  errors = validateInput(normalizeInput({ ...base, W: SYSTEM_SCOPE.W.min - 1 }));
  assert.ok(errors.some((e) => e.includes("侧宽 W")));
  errors = validateInput(normalizeInput({ ...base, H: SYSTEM_SCOPE.H.max + 1 }));
  assert.ok(errors.some((e) => e.includes("高 H")));
  errors = validateInput(normalizeInput({ ...base, weightG: 1001 }));
  assert.ok(errors.some((e) => e.includes("1000 g")));
  errors = validateInput(normalizeInput({ ...base, weightG: 0 }));
  assert.ok(errors.some((e) => e.includes("毛重")));
  errors = validateInput(normalizeInput({ ...base, quantity: 1.5 }));
  assert.ok(errors.some((e) => e.includes("整数")));
  errors = validateInput(normalizeInput({ ...base, L: "", H: "abc" }));
  assert.ok(errors.length >= 2);
  assert.deepEqual(validateInput(normalizeInput(base)), []);
});

test("相同输入完全确定，且价格参数显式为演示假设", () => {
  const input = normalizeInput(EXAMPLES[1].fields);
  const a = evaluateAll(input);
  const b = evaluateAll(input);
  assert.deepEqual(a.candidates.map((c) => [c.tierId, c.validation.decision, c.cost.plan.materialCostCny]), b.candidates.map((c) => [c.tierId, c.validation.decision, c.cost.plan.materialCostCny]));
  for (const c of a.candidates) {
    assert.match(c.cost.plan.assumptionsNote, /仅估算白卡纸主材成本/);
    assert.equal(c.cost.plan.wasteRatePct, 5);
    assert.ok(c.cost.plan.utilizationPct > 0 && c.cost.plan.utilizationPct <= 100);
  }
});

