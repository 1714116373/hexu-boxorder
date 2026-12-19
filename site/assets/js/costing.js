/**
 * 盒序 HÉXÙ v2 · 小批量包装完整核价
 *
 * v1 只算了“纸张主材”。v2 把真正阻挡小批量落地的成本拆开：
 * 主材、印刷（数码/胶印两条路线）、表面处理、模切、糊盒/粘角、首件打样。
 * 所有费率都是课程原型里的透明“示例工厂费率”，不是供应商报价；
 * 界面、CSV 与规格书都会完整列出，方便替换成真实工厂报价单。
 */

import { round, r2 } from "./engine.js";
import { PRINT_COLOR_OPTIONS, SURFACE_OPTIONS, COST_ASSUMPTIONS } from "./rules.js";

export const QUOTE_VERSION = "HX-QUOTE-2.0";

export const PRODUCTION_RATES = Object.freeze({
  currency: "CNY",
  digital: { setupCny: 18, perSheetSideBaseCny: 4.2, perSheetSidePerColorCny: 1.55 },
  offset: { plateCnyPerColorSide: 85, makeReadyCnyPerColorSide: 55, impressionCnyPerColorSheetSide: 0.16 },
  finish: {
    none: { setupCny: 0, perSheetCny: 0 },
    varnish: { setupCny: 55, perSheetCny: 0.9 },
    matte: { setupCny: 120, perSheetCny: 3.2 },
  },
  die: { plateCnyPerComponent: 180, runCnyPerUnitPerComponent: 0.02 },
  gluing: { setupCnyPerComponent: 65, runCnyPerUnitPerComponent: 0.025 },
  sample: { feeCny: 120 },
  materialWasteRate: COST_ASSUMPTIONS.wasteRate,
  note: "示例工厂费率（CNY，2026 课程原型假设）；用于方案比选与预算量级，不是供应商报价，不含税、运费、刀版修改与正式材质测试。",
});

const colorsLabel = (n) => PRINT_COLOR_OPTIONS.find((x) => x.value === n)?.label || `${n}色`;
const finishLabel = (id) => SURFACE_OPTIONS.find((x) => x.id === id)?.name || id;

function printRoute(route, colors, sides, sheets, quantity) {
  if (colors === 0 || sheets === 0) {
    return { route, name: route === "digital" ? "数码印刷" : "胶印", totalCny: 0, fixedCny: 0, variableCny: 0, lines: [], perUnitPrintCny: 0 };
  }
  let fixedCny;
  let variableCny;
  const lines = [];
  if (route === "digital") {
    const r = PRODUCTION_RATES.digital;
    const perSheetSide = r2(r.perSheetSideBaseCny + r.perSheetSidePerColorCny * colors);
    const impressions = sheets * sides;
    fixedCny = r.setupCny;
    variableCny = r2(perSheetSide * impressions);
    lines.push({ name: "上机准备", detail: "一次", amountCny: round(fixedCny, 2) });
    lines.push({ name: `数码印刷 ${colors} 色 × ${impressions} 面次`, detail: `¥${perSheetSide.toFixed(2)} / 面次`, amountCny: round(variableCny, 2) });
  } else {
    const r = PRODUCTION_RATES.offset;
    const plate = r.plateCnyPerColorSide * colors * sides;
    const makeReady = r.makeReadyCnyPerColorSide * colors * sides;
    const impression = r.impressionCnyPerColorSheetSide * colors * sides * sheets;
    fixedCny = plate + makeReady;
    variableCny = impression;
    lines.push({ name: `CTP 预涂版 ${colors} 色 × ${sides} 面`, detail: `${colors * sides} 张 × ¥${r.plateCnyPerColorSide} / 张`, amountCny: round(plate, 2) });
    lines.push({ name: "胶印换版/墨色校准", detail: `${colors * sides} 面次 × ¥${r.makeReadyCnyPerColorSide}`, amountCny: round(makeReady, 2) });
    lines.push({ name: "胶印走纸工价", detail: `${sheets} 张 × ${colors * sides} 色面 × ¥${r.impressionCnyPerColorSheetSide}`, amountCny: round(impression, 2) });
  }
  const totalCny = round(fixedCny + variableCny, 2);
  return {
    route,
    name: route === "digital" ? "数码印刷" : "胶印",
    totalCny,
    fixedCny: round(fixedCny, 2),
    variableCny: round(variableCny, 2),
    perUnitPrintCny: round(totalCny / quantity, 3),
    lines,
  };
}

/**
 * 对已经生成并完成主材成本计算的候选，补充“可落地”的完整成本估算。
 * 输入不完整/不可排版时返回 { feasible:false, reason }。
 */
export function estimateProduction(input, candidate) {
  const materialCost = candidate.cost;
  if (!materialCost?.feasible || !materialCost.plan) {
    return { feasible: false, reason: materialCost?.reason || "主材不可排版，无法继续核价", version: QUOTE_VERSION };
  }
  const quantity = input.quantity;
  const plan = materialCost.plan;
  const components = Math.max(1, Number(candidate.geometry.metrics.componentCount || (plan.multi ? plan.pieces.length : 1)));
  const sheets = plan.multi
    ? plan.pieces.reduce((sum, p) => sum + p.sheetsNeeded, 0)
    : plan.sheetsNeeded;
  const material = round(plan.materialCostCny, 2);
  const colors = Number(input.printColors ?? 4);
  const sides = Number(input.printSides ?? 1);
  const finishId = input.surfaceFinish || "none";
  const finishRates = PRODUCTION_RATES.finish[finishId] || PRODUCTION_RATES.finish.none;
  const finishSetup = finishRates.setupCny;
  const finishRun = r2(sheets * finishRates.perSheetCny);
  const finishTotal = round(finishSetup + finishRun, 2);

  const digital = printRoute("digital", colors, sides, sheets, quantity);
  const offset = printRoute("offset", colors, sides, sheets, quantity);
  const routes = [digital, offset];
  const recommended = colors === 0 ? "none" : digital.totalCny <= offset.totalCny ? "digital" : "offset";
  const printTotal = recommended === "none" ? 0 : recommended === "digital" ? digital.totalCny : offset.totalCny;
  const printLabel = colors === 0 ? "不印刷" : recommended === "digital" ? "数码印刷" : "胶印";
  const otherPrintTotal = recommended === "digital" ? offset.totalCny : digital.totalCny;
  const printSavings = colors === 0 ? 0 : round(Math.abs(otherPrintTotal - printTotal), 2);

  // Break-even: fixed(variable route difference); approximate only, using current average sheet yield.
  let breakEven = null;
  if (colors > 0 && digital.totalCny !== offset.totalCny && quantity > 0) {
    const dVar = digital.totalCny - digital.fixedCny;
    const oVar = offset.totalCny - offset.fixedCny;
    if (oVar < dVar && offset.fixedCny > digital.fixedCny) {
      const sheetsBreakEven = (offset.fixedCny - digital.fixedCny) / (dVar / sheets - oVar / sheets);
      const unitsBreakEven = Math.ceil(sheetsBreakEven * (quantity / sheets));
      breakEven = { sheets: round(sheetsBreakEven, 1), unitsApprox: unitsBreakEven, note: `按当前纸张利用率折算，约 ${unitsBreakEven.toLocaleString("en-US")} 只以上胶印更省；实际以印厂阶梯价为准。` };
    }
  }

  const diePlate = round(PRODUCTION_RATES.die.plateCnyPerComponent * components, 2);
  const dieRun = round(PRODUCTION_RATES.die.runCnyPerUnitPerComponent * components * quantity, 2);
  const dieTotal = round(diePlate + dieRun, 2);
  const glueSetup = round(PRODUCTION_RATES.gluing.setupCnyPerComponent * components, 2);
  const glueRun = round(PRODUCTION_RATES.gluing.runCnyPerUnitPerComponent * components * quantity, 2);
  const glueTotal = round(glueSetup + glueRun, 2);
  const sample = PRODUCTION_RATES.sample.feeCny;
  const totalCny = round(material + printTotal + finishTotal + dieTotal + glueTotal + sample, 2);
  const variableCny = round(material + (colors === 0 ? 0 : recommended === "digital" ? digital.variableCny : offset.variableCny) + finishRun + dieRun + glueRun, 2);
  const oneTimeCny = round(totalCny - variableCny, 2);
  const lines = [
    { key: "material", label: "纸张主材", amountCny: material, note: `${candidate.material.name} · ${sheets} 张 · 含 5% 损耗`, recurring: true },
    { key: "print", label: colors === 0 ? "印刷（不印刷）" : `印刷（推荐${printLabel}）`, amountCny: printTotal, note: colors === 0 ? "素盒，仅模切" : `${colorsLabel(colors)} × ${sides} 面 · 推荐路线；另一路线见对比`, recurring: true },
    { key: "finish", label: `表面处理（${finishLabel(finishId)}）`, amountCny: finishTotal, note: `${sheets} 张 × ¥${finishRates.perSheetCny}/张 + 开机 ¥${finishSetup}`, recurring: true },
    { key: "die", label: `模切（${components} 副刀模）`, amountCny: dieTotal, note: `刀模 ¥${PRODUCTION_RATES.die.plateCnyPerComponent}/副 × ${components} + 模切工价 ¥${PRODUCTION_RATES.die.runCnyPerUnitPerComponent}/只/副`, recurring: true },
    { key: "glue", label: components > 1 ? "糊盒与外袖粘口 / 内托粘角" : "糊盒", amountCny: glueTotal, note: `${components} 道胶合工序 × ¥${PRODUCTION_RATES.gluing.setupCnyPerComponent} 开机 + ¥${PRODUCTION_RATES.gluing.runCnyPerUnitPerComponent}/只/工序`, recurring: true },
    { key: "sample", label: "首件白样 / 打样确认", amountCny: sample, note: "每单一次性；确认装配与色样后再批量", recurring: false },
  ];
  const recurringItems = lines.filter((x) => x.recurring);
  const oneTimeItems = lines.filter((x) => !x.recurring);
  return {
    version: QUOTE_VERSION,
    currency: "CNY",
    quantity,
    feasible: true,
    sheets,
    componentCount: components,
    colors,
    sides,
    colorLabel: colorsLabel(colors),
    finishId,
    finishLabel: finishLabel(finishId),
    materialCostCny: material,
    printRoutes: routes,
    recommendedPrintRoute: recommended === "none" ? null : recommended,
    recommendedPrintLabel: printLabel,
    printCostCny: printTotal,
    printSavingsCny: printSavings,
    otherPrintCostCny: otherPrintTotal,
    finishCostCny: finishTotal,
    dieCutCostCny: dieTotal,
    gluingCostCny: glueTotal,
    sampleCostCny: sample,
    lines,
    recurringItems,
    oneTimeItems,
    recurringCny: round(variableCny, 2),
    oneTimeCny,
    totalCny,
    unitTotalCny: round(totalCny / quantity, 3),
    unitRecurringCny: round(variableCny / quantity, 3),
    sharesPct: Object.fromEntries(lines.map((l) => [l.key, round((l.amountCny / totalCny) * 100, 1)])),
    breakEven,
    assumptionsNote: PRODUCTION_RATES.note,
    rates: PRODUCTION_RATES,
  };
}

/** 完整核价的一行式摘要，供列表/PDF使用。 */
export function productionSummary(production) {
  if (!production?.feasible) return "核价不可用";
  return `综合 ¥${production.totalCny.toFixed(2)} / ${production.quantity} 只 = ¥${production.unitTotalCny.toFixed(2)}/只；推荐${production.recommendedPrintLabel}`;
}

export { printRoute };
