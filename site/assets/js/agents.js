/**
 * 盒序 HÉXÙ · 本地设计工具链编排
 *
 * 5 个职责明确的本地确定性工具共享同一份结构化“设计黑板”：
 *   需求解析 → 结构生成 → 排版核价 → 规则校验 →（人工拍板）→ 版本封存
 * 不把这些固定算法包装成大模型智能体；界面按真实能力称为工具/助手。
 */

import { ENGINE_VERSION } from "./engine.js";
import { parseBrief } from "./brief.js";
import {
  RULESET_VERSION,
  STOCK_LIBRARY,
  estimateCost,
  generateCandidates,
  markRecommendation,
  normalizeInput,
  validateCandidate,
  validateInput,
} from "./rules.js";
import { estimateProduction, QUOTE_VERSION } from "./costing.js";

export const APP_VERSION = "3.1.0";

export const AGENTS = Object.freeze([
  {
    id: "listener",
    order: "01",
    name: "需求解析器",
    title: "文字规则工具 · 非大模型",
    en: "BRIEF PARSER",
    description: "用可复现的领域词法把文字简报翻译成可计算字段；也可接收浏览器语音转写。",
    tools: ["规则词法", "字段校验"],
  },
  {
    id: "designer",
    order: "02",
    name: "结构生成器",
    title: "参数化几何工具",
    en: "STRUCTURE DESIGNER",
    description: "按所选五种盒型中的一种重新推导三档材质、纸种、余量组合的完整展开几何。",
    tools: ["盒型模板库", "参数化几何"],
  },
  {
    id: "cost",
    order: "03",
    name: "核价助手",
    title: "排版与成本工具",
    en: "COST ESTIMATOR",
    description: "按真实盒坯排版算纸张主材，并拆解印刷、表面处理、模切、糊盒与打样；比较数码与胶印路线。",
    tools: ["栅格排版", "数码/胶印", "BOM"],
  },
  {
    id: "gatekeeper",
    order: "04",
    name: "规则校验器",
    title: "独立预检工具",
    en: "RULE GATEKEEPER",
    description: "不替设计辩护：逐条测量并判定 pass / warn / veto，给出可否进入签核的结论。",
    tools: ["10+1 条规则", "几何自检"],
  },
  {
    id: "controller",
    order: "05",
    name: "版本封存",
    title: "版本与文件助手",
    en: "DOCUMENT CONTROLLER",
    description: "只接受人工选择；封存设计快照、校验结论与审批人，再开放工程包导出。",
    tools: ["SHA-256", "版本留痕"],
  },
]);

const sleep = (ms) => ms>0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

export class PipelineError extends Error {
  constructor(code, title, messages) {
    super(title);
    this.name = "PipelineError";
    this.code = code;
    this.title = title;
    this.messages = Array.isArray(messages) ? messages : [String(messages)];
  }
}

function stamp(date) {
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function newRunId(date) {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `RUN-${stamp(date)}-${rand}`;
}

/**
 * 运行 4 个计算工具，返回可比较候选与可追溯轨迹。
 * 第 5 个工具（版本封存）随后只对已签核的方案执行 sealApproval。
 */
export async function runPipeline({ text = "", form = {}, onEvent = () => {}, delayMs = 0, now = () => new Date() } = {}) {
  const started = now();
  const startedMs = Date.now();
  const runId = newRunId(started);
  const trace = [];
  const emit = (event) => {
    try {
      onEvent(event);
    } catch {
      /* 界面回调失败不影响计算 */
    }
  };
  const finishStage = async (agentId, summary, detail = {}) => {
    const end = now();
    trace.push({
      seq: trace.length + 1,
      agentId,
      status: "done",
      summary,
      detail,
      at: end.toISOString(),
      durationMs: Math.max(0, Date.now() - startedMs),
    });
    emit({ type: "agent:done", agentId, summary, detail });
  };

  // 01 听需
  emit({ type: "agent:start", agentId: "listener" });
  await sleep(delayMs);
  const parsed = parseBrief(text);
  const mergedRaw = { ...form, ...parsed.fields };
  const input = normalizeInput(mergedRaw);
  const errors = validateInput(input);
  if (errors.length > 0) {
    emit({ type: "agent:error", agentId: "listener", messages: errors });
    throw new PipelineError("INPUT_INVALID", "听需未能通过，请先修正输入", errors);
  }
  const fieldCount = parsed.recognized.length;
  const listenerSummary =
    fieldCount > 0
      ? `从简报中提取 ${fieldCount} 个设计要素并完成字段校验；${parsed.notes.length ? "含待确认说明" : "无推断项"}。`
      : "采用结构化表单作为设计输入，字段校验通过。";
  await finishStage("listener", listenerSummary, { parsed, normalizedInput: input });

  // 02 构形
  emit({ type: "agent:start", agentId: "designer" });
  await sleep(delayMs);
  let candidates;
  try {
    candidates = generateCandidates(input);
  } catch (error) {
    emit({ type: "agent:error", agentId: "designer", messages: [error.message] });
    throw new PipelineError("GENERATION_FAILED", "构形阶段失败", [error.message]);
  }
  await finishStage(
    "designer",
    `按「${candidates[0].styleName}」模板重新推导轻量、均衡、稳固 3 套真实几何；${candidates[0].geometry.metrics.componentCount || 1} 件结构、${candidates[0].geometry.metrics.partCount} 个部件；展开外廓 ${candidates.map((c) => `${c.geometry.bounds.width}×${c.geometry.bounds.height}`).join(" / ")} mm。`,
    { candidateIds: candidates.map((c) => c.id), styleId: candidates[0].styleId, componentCount: candidates[0].geometry.metrics.componentCount || 1 }
  );

  // 03 算本
  emit({ type: "agent:start", agentId: "cost" });
  await sleep(delayMs);
  for (const candidate of candidates) {
    candidate.cost = estimateCost(input, candidate);
    candidate.production = estimateProduction(input, candidate);
  }
  const quoteFeasible = candidates.filter((c) => c.production.feasible);
  const quoteUnits = quoteFeasible.map((c) => c.production.unitTotalCny);
  const quoteRange = quoteUnits.length ? `综合约 ¥${Math.min(...quoteUnits).toFixed(2)}–${Math.max(...quoteUnits).toFixed(2)}/只` : "核价不可用";
  await finishStage(
    "cost",
    `按 ${STOCK_LIBRARY[input.stockTone]?.name || "白卡纸"}与 ${input.printColors} 色/${input.printSides} 面/${input.surfaceFinish === "matte" ? "覆哑膜" : input.surfaceFinish === "varnish" ? "过哑油" : "无表面处理"}核价：${candidates.filter((c) => c.cost.feasible).length}/3 可排版；三档${quoteRange}（含主材、印工、表面、模切、糊盒、打样，推荐${quoteFeasible[0]?.production?.recommendedPrintLabel || "—"}）。`,
    { plans: candidates.map((c) => ({ id: c.id, feasible: c.cost.feasible, plan: c.cost.plan, production: c.production })) }
  );

  // 04 质检
  emit({ type: "agent:start", agentId: "gatekeeper" });
  await sleep(delayMs);
  for (const candidate of candidates) candidate.validation = validateCandidate(input, candidate, candidate.cost);
  const recommended = markRecommendation(input, candidates);
  const passed = candidates.filter((c) => c.validation.decision !== "veto").length;
  await finishStage(
    "gatekeeper",
    `完成 ${candidates.length} 套 × ${candidates[0].validation.checks.length} 条规则校验：${passed} 套可进入选择，${candidates.length - passed} 套被否决；推荐「${recommended ? recommended.tierName : "无"}」。`,
    {
      summary: candidates.map((c) => ({
        id: c.id,
        decision: c.validation.decision,
        statusLabel: c.validation.statusLabel,
        vetoCount: c.validation.vetoCount,
        warnCount: c.validation.warnCount,
      })),
    }
  );

  emit({ type: "agent:waiting", agentId: "controller" });
  const completed = now();
  return {
    runId,
    startedAt: started.toISOString(),
    completedAt: completed.toISOString(),
    durationMs: Math.max(0, Date.now() - startedMs),
    input,
    parsed,
    candidates,
    recommendedId: recommended?.id || null,
    trace,
    engineVersion: ENGINE_VERSION,
    rulesetVersion: RULESET_VERSION,
    quoteVersion: QUOTE_VERSION,
    appVersion: APP_VERSION,
  };
}

/** 生成用于签核、留痕的最小设计快照（不保存绘图坐标，便于审计与哈希）。 */
export function designSnapshot(run, candidateId) {
  const candidate = run.candidates.find((c) => c.id === candidateId);
  if (!candidate) throw new Error("找不到所选候选方案");
  const { geometry, material } = candidate;
  return {
    input: { ...run.input },
    candidate: {
      id: candidate.id,
      tierId: candidate.tierId,
      tierName: candidate.tierName,
      code: candidate.code,
      materialId: material.id,
      materialName: material.name,
      gsm: material.gsm,
      caliperMm: material.caliperMm,
      allowanceMm: candidate.allowanceMm,
      styleId: candidate.styleId,
      styleName: candidate.styleName,
      stockTone: run.input.stockTone,
      inside: { ...candidate.inside },
    },
    geometry: {
      style: geometry.style,
      styleName: geometry.styleName,
      bounds: { ...geometry.bounds },
      metrics: { ...geometry.metrics },
      derived: JSON.parse(JSON.stringify(geometry.derived)),
      selfCheck: { ok: geometry.selfCheck.ok, issues: [...geometry.selfCheck.issues] },
    },
    validation: {
      rulesetVersion: candidate.validation.rulesetVersion,
      decision: candidate.validation.decision,
      statusLabel: candidate.validation.statusLabel,
      checks: candidate.validation.checks.map((check) => ({ ...check })),
    },
    cost: candidate.cost.feasible
      ? {
          plan: JSON.parse(JSON.stringify(candidate.cost.plan)),
          production: JSON.parse(JSON.stringify(candidate.production)),
          assumptions: { priceKind: "透明示例工厂费率，仅供方案比选与预算量级" },
        }
      : { feasible: false, reason: candidate.cost.reason },
    artwork: { themeId: run.input.artworkTheme, printColors: run.input.printColors, printSides: run.input.printSides, surfaceFinish: run.input.surfaceFinish },
    recommended: candidate.recommended,
  };
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const buffer = await globalThis.crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function designFingerprint(snapshot) {
  return sha256Hex(canonicalJson(snapshot));
}

/**
 * 文控智能体：人工签核后封存记录。只有非 veto 方案可被选择；
 * 有 warn 时，acknowledgedWarnings 必须为 true。
 */
export async function sealApproval({
  run,
  candidateId,
  approver,
  role = "项目签核人",
  acknowledgedWarnings = false,
  now = () => new Date(),
} = {}) {
  const candidate = run.candidates.find((c) => c.id === candidateId);
  if (!candidate) throw new Error("请选择一个候选方案");
  if (candidate.validation.decision === "veto") throw new Error("被否决的方案不能进入人工签核");
  const warnings = candidate.validation.checks.filter((check) => check.status === "warn");
  if (warnings.length > 0 && !acknowledgedWarnings) throw new Error("存在警示项，须确认已知悉后才能签核");
  const cleanApprover = String(approver ?? "").trim();
  if (cleanApprover.length < 2) throw new Error("请填写真实签核人姓名（至少 2 个字符）");

  const snapshot = designSnapshot(run, candidateId);
  const fingerprint = await designFingerprint(snapshot);
  const approvedAt = now();
  const compact = stamp(approvedAt);
  const safeRole = String(role ?? "项目签核人").trim() || "项目签核人";
  // 记录号混入审批人、角色与时间，既让同一设计的不同签核可区分，又不影响设计指纹本身。
  const recordCode = await sha256Hex(`${fingerprint}|${cleanApprover}|${safeRole}|${approvedAt.toISOString()}`);
  const recordId = `HX-${compact}-${recordCode.slice(0, 4).toUpperCase()}`;
  const record = {
    schema: "hexu.approval.v1",
    recordId,
    runId: run.runId,
    approvedAt: approvedAt.toISOString(),
    approver: cleanApprover,
    role: String(role ?? "项目签核人").trim().slice(0, 30) || "项目签核人",
    acknowledgedWarningIds: warnings.map((w) => w.id),
    designSha256: fingerprint,
    app: { name: "盒序 HÉXÙ", version: APP_VERSION, engineVersion: ENGINE_VERSION, rulesetVersion: RULESET_VERSION },
    designSnapshot: snapshot,
  };
  return record;
}

export async function verifyApprovalRecord(record) {
  if (!record || record.schema !== "hexu.approval.v1" || !record.designSnapshot) return false;
  const fingerprint = await designFingerprint(record.designSnapshot);
  return fingerprint === record.designSha256;
}
