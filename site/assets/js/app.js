/**
 * 盒序 HÉXÙ · 前端交互与视图
 * 原生 ES Modules，无构建步骤、无第三方运行时、无云端请求。
 */

import { ENGINE_VERSION, buildGeometry } from "./engine.js";
import { EXAMPLES, parseBrief } from "./brief.js";
import { AGENTS, APP_VERSION, PipelineError, designSnapshot, runPipeline, sealApproval } from "./agents.js";
import { COST_ASSUMPTIONS, RULESET_VERSION, SYSTEM_SCOPE, normalizeInput } from "./rules.js";
import {
  SVG_PALETTE,
  bomCsv,
  buildBom,
  dxfMarkup,
  fileStem,
  svgMarkup,
} from "./exporters.js";
import { createZip } from "./zip.js";

const STORAGE_KEY = "hexu.approvals.v1";
const MAX_HISTORY = 30;
const VIEW_STEP = { brief: 1, processing: 2, decision: 3, handover: 4 };
const DARK_HERO_PALETTE = {
  paper: "#214a3d",
  paperStroke: "#3d6758",
  cut: "#ff8b66",
  crease: "#80d2d6",
  label: "#f6edda",
  labelMuted: "#b7c9b6",
  glue: "#315849",
  glueLine: "#678e76",
  background: "transparent",
};
const PRINT_PALETTE = {
  paper: "#fffdf8",
  paperStroke: "#c7bca8",
  cut: "#c63f26",
  crease: "#146c79",
  label: "#263d34",
  labelMuted: "#647469",
  glue: "#f4e2cf",
  glueLine: "#c69c76",
  background: "#ffffff",
};

const ICON = {
  arrow: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5"/></svg>',
  down: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v11m-4.5-4.5L10 15l4.5-4.5"/></svg>',
  download: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m-3.5-3.5L10 12l3.5-3.5M4 15.5h12"/></svg>',
  print: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 7V3.5h10V7M5 13H3.5V8.5h13V13H15M5 11.5h10V16.5H5z"/></svg>',
  check: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 10.2 3.4 3.4 7.6-7.5"/></svg>',
  alert: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.2 18 17H2zM10 8v4.2M10 14.5v.3"/></svg>',
  cross: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>',
  copy: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M13 7V4.5A1.5 1.5 0 0 0 11.5 3h-7A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13H7"/></svg>',
  shield: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5 16 5v4.5c0 3.6-2.4 6.3-6 8-3.6-1.7-6-4.4-6-8V5zM7 9.8l2 2 4-4"/></svg>',
  spark: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.8c.4 4.1 2.2 5.9 6.4 6.3-4.2.4-6 2.2-6.4 6.3-.4-4.1-2.2-5.9-6.4-6.3 4.2-.4 6-2.2 6.4-6.3ZM15.5 13c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z"/></svg>',
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function fmt(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(digits).replace(/\.0+$/, "").replace(/(\.\d*?[1-9])0+$/, "$1");
}

function pct(value, digits = 1) {
  return `${fmt(value, digits)}%`;
}

function money(value, digits = 2) {
  return `¥${Number(value).toFixed(digits)}`;
}

function dateTime(iso) {
  try {
    return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function dateShort(iso) {
  try {
    return new Intl.DateTimeFormat("zh-CN", { year: "2-digit", month: "2-digit", day: "2-digit" }).format(new Date(iso)).replaceAll("/", ".");
  } catch {
    return "";
  }
}

function loadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((r) => r && r.schema === "hexu.approval.v1") : [];
  } catch {
    return [];
  }
}

function saveHistory(history) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
    return true;
  } catch {
    toast("浏览器本地存储不可用；本次记录只在当前页面保留。", "warn");
    return false;
  }
}

const defaultExample = EXAMPLES[0];
const state = {
  view: "brief",
  briefText: defaultExample.brief,
  form: { ...defaultExample.fields },
  activeExample: defaultExample.id,
  lastEdited: "both",
  parsed: null,
  errors: [],
  processingEvents: [],
  run: null,
  selectedId: null,
  previewMode: "dieline",
  approver: "",
  approverRole: "设计主理人",
  ackWarnings: false,
  signoffError: "",
  isSealing: false,
  approval: null,
  history: loadHistory(),
};

const appView = $("#app-view");

function toast(message, type = "info") {
  const region = $("#toast-region");
  const node = document.createElement("div");
  node.className = `toast toast-${type}`;
  const icon = type === "success" ? ICON.check : type === "warn" ? ICON.alert : ICON.spark;
  node.innerHTML = `<span class="toast-icon">${icon}</span><span></span>`;
  node.lastElementChild.textContent = message;
  region.appendChild(node);
  requestAnimationFrame(() => node.classList.add("is-visible"));
  setTimeout(() => {
    node.classList.remove("is-visible");
    setTimeout(() => node.remove(), 260);
  }, 3200);
}

function scrollToStudio(smooth = true) {
  const studio = $("#studio");
  const top = studio.getBoundingClientRect().top + window.scrollY - 76;
  window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
}

/* ————————————————————————————————————————————————————————————————
   静态区域：英雄区实算刀模、方法区智能体板、记录列表
   ———————————————————————————————————————————————————————————————— */

function renderHeroDieline() {
  const g = buildGeometryForHero();
  $("#hero-dieline").innerHTML = svgMarkup(g, {
    input: { brand: "山见", productName: "雪松香薰蜡烛" },
    candidate: { tierName: "稳固版", tierId: "strong" },
    includeLabels: true,
    standalone: false,
    palette: DARK_HERO_PALETTE,
    idSuffix: "Hero",
  });
}

function buildGeometryForHero() {
  return buildGeometry({ inner: { L: 81, W: 55, H: 85 }, caliper: 0.5 });
}

function renderAgentBoard() {
  $("#agent-board").innerHTML = AGENTS.map(
    (agent) => `<li class="method-agent">
      <div class="method-agent-top"><span class="method-no">${agent.order}</span><span class="method-en">${agent.en}</span></div>
      <div class="method-glyph" aria-hidden="true">${esc(agent.name.slice(0, 1))}</div>
      <h3>${agent.name}<small>${agent.title}</small></h3>
      <p>${agent.description}</p>
      <div class="method-tools">${agent.tools.map((tool) => `<span>${tool}</span>`).join("")}</div>
    </li>`
  ).join("");
}

function renderRecords() {
  $("#record-count").textContent = `${state.history.length} RECORD${state.history.length === 1 ? "" : "S"}`;
  const list = $("#records-list");
  if (!state.history.length) {
    list.innerHTML = `<div class="records-empty">
      <div class="empty-mark" aria-hidden="true">${ICON.shield}</div>
      <div><h3>还没有签核记录</h3><p>完成一次方案选择并签核后，记录会出现在这里。它只保存在当前浏览器，不会上传到服务器。</p></div>
    </div>`;
    return;
  }
  list.innerHTML = state.history
    .map((record) => {
      const s = record.designSnapshot;
      const c = s.candidate;
      const product = `${s.input.brand ? `${s.input.brand} · ` : ""}${s.input.productName}`;
      return `<article class="record-row">
        <div class="record-main">
          <span class="record-id mono">${esc(record.recordId)}</span>
          <h3>${esc(product)}</h3>
          <p>${esc(c.tierName)} · ${esc(c.materialName)} · 内尺寸 ${c.inside.L}×${c.inside.W}×${c.inside.H} mm · ${s.input.quantity} 只</p>
        </div>
        <div class="record-sign"><span class="record-avatar">${esc(record.approver.slice(0, 1))}</span><div><strong>${esc(record.approver)}</strong><small>${esc(record.role)} · ${esc(dateTime(record.approvedAt))}</small></div></div>
        <div class="record-hash"><small>SHA-256</small><code title="${esc(record.designSha256)}">${esc(record.designSha256.slice(0, 12))}…${esc(record.designSha256.slice(-4))}</code></div>
        <button class="icon-button" type="button" data-history-export="${esc(record.recordId)}" aria-label="下载 ${esc(record.recordId)} 的 JSON 记录" title="下载 JSON 记录">${ICON.download}</button>
      </article>`;
    })
    .join("");
}

/* ————————————————————————————————————————————————————————————————
   顶栏与步骤状态
   ———————————————————————————————————————————————————————————————— */

function renderChrome() {
  const currentStep = VIEW_STEP[state.view];
  $$("#stepper li").forEach((li) => {
    const step = Number(li.dataset.step);
    li.classList.toggle("is-current", step === currentStep);
    li.classList.toggle("is-done", step < currentStep);
  });
  const studio = $("#studio-window");
  studio.dataset.state = state.view;
  const statusMap = {
    brief: state.errors.length ? "输入待修正" : "等待输入",
    processing: "智能体协同中",
    decision: "待人工签核",
    handover: "已封存 · 可交接",
  };
  $("#workspace-status-text").textContent = statusMap[state.view];
  const activeInput = state.view === "brief" ? state.form : state.run?.input || state.form;
  const brand = String(activeInput?.brand ?? "").trim();
  const name = String(activeInput?.productName ?? "").trim() || "未命名设计";
  $("#workspace-project-label").textContent = brand ? `${brand} / ${name}` : name;
  $("#workspace-version").textContent = `v${APP_VERSION}`;
  document.title = state.run && state.view !== "brief"
    ? `${name} · 盒序 HÉXÙ`
    : "盒序 HÉXÙ｜折叠纸盒智能设计系统";
}

/* ————————————————————————————————————————————————————————————————
   Step 01 · 需求简报
   ———————————————————————————————————————————————————————————————— */

function listenerHintMarkup() {
  if (state.lastEdited === "form") {
    return `<span class="hint-orb">${ICON.spark}</span><span><strong>以右侧表单为准</strong>　你正在直接编辑结构化字段；运行时会采用这些值。想从左侧简报重算，可点“识别并填入”。</span>`;
  }
  const parsed = state.parsed || parseBrief(state.briefText);
  if (!String(state.briefText || "").trim()) {
    return `<span class="hint-orb">${ICON.spark}</span><span>输入一句需求，或直接填写右侧表单。示例简报也可以一键载入。</span>`;
  }
  if (!parsed.recognized.length) {
    return `<span class="hint-orb">${ICON.spark}</span><span>还没有读到明确字段。试试“品牌「…」、一款「…」、78×52×82 mm、320 g、300 盒、易碎、已配内衬”这样的表述。</span>`;
  }
  const labels = parsed.recognized.map((item) => item.label).join(" · ");
  const notes = parsed.notes.length ? `<span class="hint-note">${parsed.notes.length} 条说明</span>` : "";
  return `<span class="hint-orb">${ICON.spark}</span><span><strong>听需预览</strong>　已识别 ${parsed.recognized.length} 个要素：${esc(labels)} ${notes}</span>`;
}

function updateListenerHint() {
  const hint = $("#listener-hint");
  if (hint) hint.innerHTML = listenerHintMarkup();
}

function briefTemplate() {
  const f = state.form;
  const examples = EXAMPLES.map(
    (ex) => `<button class="example-card ${state.activeExample === ex.id ? "is-active" : ""}" type="button" data-action="load-example" data-example="${ex.id}">
      <span class="example-kicker">${esc(ex.kicker)}</span>
      <strong>${esc(ex.label)}</strong>
      <span class="example-arrow" aria-hidden="true">↗</span>
    </button>`
  ).join("");
  const errorBox = state.errors.length
    ? `<div class="inline-alert alert-error" role="alert"><span class="inline-alert-icon">${ICON.alert}</span><div><strong>设计输入还需要修正</strong><ul>${state.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div></div>`
    : "";

  return `<div class="view view-brief">
    <div class="view-intro brief-intro">
      <div>
        <span class="view-kicker">STEP 01 / BRIEF</span>
        <h3>先告诉盒序：你要装什么？</h3>
        <p>可以写一句自然语言，也可以直接改结构化字段。系统会把“意图”翻译成能计算的设计要素。</p>
      </div>
      <div class="scope-stamp"><span>当前盒型家族</span><strong>RTE<small>反插管式折叠盒</small></strong></div>
    </div>
    <div class="brief-grid">
      <section class="panel brief-nlp" aria-labelledby="nlp-title">
        <div class="panel-head">
          <div><span class="overline">NATURAL BRIEF</span><label class="panel-title" id="nlp-title" for="brief-text">一句话需求</label></div>
          <button class="btn btn-outline btn-small" type="button" data-action="parse-brief">识别并填入 ${ICON.down}</button>
        </div>
        <div class="textarea-wrap">
          <textarea id="brief-text" name="briefText" rows="5" spellcheck="false" placeholder="例如：为品牌「山见」设计一款「雪松香薰蜡烛」的小批量纸盒……">${esc(state.briefText)}</textarea>
          <span class="textarea-corner" aria-hidden="true">✎</span>
        </div>
        <div class="live-hint" id="listener-hint" aria-live="polite">${listenerHintMarkup()}</div>
        <div class="example-label"><span>没有思路？从一张真实简报开始</span><span class="rule-line" aria-hidden="true"></span></div>
        <div class="example-grid">${examples}</div>
        <p class="parser-footnote">听需是透明、可复现的领域解析器，不调用云端大模型；推断项会在提交前明确标注。</p>
      </section>

      <section class="panel brief-form" aria-labelledby="form-title">
        <div class="panel-head">
          <div><span class="overline">DESIGN ELEMENTS</span><h4 class="panel-title" id="form-title">结构化设计元素</h4></div>
          <span class="tiny-tag">自动校验范围</span>
        </div>
        <div class="form-grid">
          <label class="field"><span class="field-label">品牌 <small>选填</small></span><input id="field-brand" data-field="brand" type="text" maxlength="24" autocomplete="off" value="${esc(f.brand)}" placeholder="例如：山见" /></label>
          <label class="field"><span class="field-label">产品名称</span><input id="field-product" data-field="productName" type="text" maxlength="40" autocomplete="off" value="${esc(f.productName)}" placeholder="例如：雪松香薰蜡烛" /></label>
          <div class="field field-span"><span class="field-label">产品外廓尺寸 <small>长 × 侧宽 × 高，不是纸盒内尺寸</small></span>
            <div class="dimension-row">
              <label class="dim-input"><span>L 正面宽</span><span class="input-unit"><input id="field-L" data-field="L" type="number" inputmode="decimal" min="${SYSTEM_SCOPE.L.min}" max="${SYSTEM_SCOPE.L.max}" step="0.1" value="${esc(f.L)}" /><i>mm</i></span></label>
              <span class="dim-times" aria-hidden="true">×</span>
              <label class="dim-input"><span>W 侧宽 / 深</span><span class="input-unit"><input id="field-W" data-field="W" type="number" inputmode="decimal" min="${SYSTEM_SCOPE.W.min}" max="${SYSTEM_SCOPE.W.max}" step="0.1" value="${esc(f.W)}" /><i>mm</i></span></label>
              <span class="dim-times" aria-hidden="true">×</span>
              <label class="dim-input"><span>H 高</span><span class="input-unit"><input id="field-H" data-field="H" type="number" inputmode="decimal" min="${SYSTEM_SCOPE.H.min}" max="${SYSTEM_SCOPE.H.max}" step="0.1" value="${esc(f.H)}" /><i>mm</i></span></label>
            </div>
          </div>
          <label class="field"><span class="field-label">单件毛重</span><span class="input-unit"><input id="field-weight" data-field="weightG" type="number" inputmode="decimal" min="1" max="1000" step="1" value="${esc(f.weightG)}" /><i>g</i></span></label>
          <label class="field"><span class="field-label">预计批量</span><span class="input-unit"><input id="field-qty" data-field="quantity" type="number" inputmode="numeric" min="1" max="50000" step="1" value="${esc(f.quantity)}" /><i>只 / 盒</i></span></label>
          <div class="field-span toggle-grid">
            <label class="toggle-card"><input type="checkbox" id="field-fragile" data-field="fragile" ${f.fragile ? "checked" : ""} /><span class="toggle-track"><i></i></span><span class="toggle-copy"><strong>内容物易碎</strong><small>玻璃、陶瓷等怕磕碰的产品</small></span></label>
            <label class="toggle-card"><input type="checkbox" id="field-liner" data-field="hasLiner" ${f.hasLiner ? "checked" : ""} /><span class="toggle-track"><i></i></span><span class="toggle-copy"><strong>已配置内衬 / 内托</strong><small>纸盒本体不提供缓冲，只提供约束</small></span></label>
          </div>
        </div>
        <div class="form-footnote"><span class="dot"></span>生成时会自动加装配余量；示例材质、价格与经验阈值均可在源码规则中查阅。</div>
      </section>
    </div>
    ${errorBox}
    <div class="brief-submit-row">
      <p class="scope-line"><strong>本版适用边界</strong>　单件毛重 1–1000 g；L 30–240、W 20–160、H 25–300 mm；固定 RTE 盒型，不替代工厂结构与承重测试。</p>
      <button class="btn btn-primary btn-large" type="button" data-action="run">启动协同设计 ${ICON.arrow}</button>
    </div>
  </div>`;
}

/* ————————————————————————————————————————————————————————————————
   Step 02 · 智能体协同（运行态）
   ———————————————————————————————————————————————————————————————— */

function processingTemplate() {
  const cards = AGENTS.map(
    (agent) => `<li class="pipeline-agent is-idle" data-agent-card="${agent.id}">
      <div class="pa-top"><span class="pa-order">${agent.order}</span><span class="pa-state"><i></i><span data-agent-status>待命</span></span></div>
      <div class="pa-glyph" aria-hidden="true">${esc(agent.name.slice(0, 1))}</div>
      <h4>${agent.name}<small>${agent.title}</small></h4>
      <p class="pa-desc">${agent.description}</p>
      <p class="pa-summary" data-agent-summary></p>
    </li>`
  ).join("");
  return `<div class="view view-processing">
    <div class="view-intro processing-intro">
      <div>
        <span class="view-kicker">STEP 02 / ORCHESTRATING</span>
        <h3>五个角色，正在同一份设计黑板上工作。</h3>
        <p>读需求、推几何、算主材、独立质检。每一项输出都会写进本次运行轨迹。</p>
      </div>
      <div class="processing-meter"><span class="meter-ring" aria-hidden="true"></span><div><strong>本地协同会话</strong><small>不调用任何云端 API</small></div></div>
    </div>
    <div class="processing-body">
      <ol class="pipeline">${cards}</ol>
      <div class="processing-log">
        <div class="log-head"><span>实时协同轨迹 <small>LIVE TRACE</small></span><span class="mono" id="processing-runid">INITIALIZING…</span></div>
        <div class="log-list" id="processing-log-list"><p class="log-empty">协同会话已建立，等待第一个智能体…</p></div>
      </div>
      <p class="processing-foot"><span class="pulse-dot"></span>所有计算均在本浏览器内完成。请稍候，让校验官把每一条规则算完。</p>
    </div>
  </div>`;
}

function updateProcessingUI(event) {
  const card = $(`[data-agent-card="${event.agentId}"]`);
  const list = $("#processing-log-list");
  const now = new Date().toISOString();
  const time = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date());
  if (!card) return;
  const status = $("[data-agent-status]", card);
  const summary = $("[data-agent-summary]", card);
  const setStatus = (cls, label) => {
    card.classList.remove("is-idle", "is-running", "is-done", "is-waiting", "is-error");
    card.classList.add(cls);
    status.textContent = label;
  };
  if (event.type === "agent:start") {
    setStatus("is-running", "计算中");
  } else if (event.type === "agent:done") {
    setStatus("is-done", "已交付");
    summary.textContent = event.summary;
  } else if (event.type === "agent:waiting") {
    setStatus("is-waiting", "待人工");
    summary.textContent = "等待人工选择方案并签核；未签核前不释放工程包。";
  } else if (event.type === "agent:error") {
    setStatus("is-error", "需修正");
  }
  if (!list || event.type === "agent:start") return;
  const empty = $(".log-empty", list);
  if (empty) empty.remove();
  const agent = AGENTS.find((a) => a.id === event.agentId);
  const row = document.createElement("div");
  row.className = `log-row log-${event.type.replace(":", "-")}`;
  const timeEl = document.createElement("span");
  timeEl.className = "log-time mono";
  timeEl.textContent = time;
  const nameEl = document.createElement("strong");
  nameEl.textContent = `${agent?.name || event.agentId} / ${agent?.title || ""}`;
  const msgEl = document.createElement("span");
  msgEl.className = "log-msg";
  msgEl.textContent = event.type === "agent:waiting" ? "已就绪：等待人工拍板。" : event.type === "agent:error" ? (event.messages || []).join("；") : event.summary;
  row.append(timeEl, nameEl, msgEl);
  list.appendChild(row);
  list.scrollTop = list.scrollHeight;
  const doneCount = $$('[data-agent-status]').filter((el) => el.textContent === "已交付").length;
  const bar = $(".processing-meter");
  if (bar) bar.style.setProperty("--progress", `${Math.min(100, doneCount * 25)}%`);
}

/* ————————————————————————————————————————————————————————————————
   Step 03 · 方案决策
   ———————————————————————————————————————————————————————————————— */

const STATUS_META = {
  pass: { label: "通过", cls: "pass", glyph: "✓" },
  warn: { label: "需确认", cls: "warn", glyph: "!" },
  veto: { label: "否决", cls: "veto", glyph: "×" },
};

function candidateCard(c, selectedId, maxCost) {
  const plan = c.cost.plan;
  const selected = selectedId === c.id;
  const status = STATUS_META[c.validation.decision === "ready" ? "pass" : c.validation.decision === "review" ? "warn" : "veto"];
  const costPct = plan && maxCost > 0 ? Math.max(9, Math.round((plan.materialCostCny / maxCost) * 100)) : 0;
  const firstIssue = c.validation.checks.find((check) => check.status !== "pass");
  let note = "";
  if (c.validation.decision === "veto" && firstIssue) note = firstIssue.message;
  else if (c.recommended) note = c.recommendationReason;
  else if (c.validation.decision === "review" && firstIssue) note = firstIssue.message;
  return `<article class="candidate-card tier-${c.tierId} ${selected ? "is-selected" : ""} ${c.recommended ? "is-recommended" : ""}" data-candidate-card="${c.id}">
    <div class="candidate-top">
      <span class="candidate-code">${["L", "B", "S"].indexOf(c.code) + 1 < 10 ? `0${["L", "B", "S"].indexOf(c.code) + 1}` : ""} / ${esc(c.tierName)}</span>
      <div class="candidate-badges">${c.recommended ? `<span class="badge badge-rec">${ICON.spark}系统推荐</span>` : ""}<span class="badge badge-${status.cls}"><i></i>${status.label}</span></div>
    </div>
    <div class="candidate-title-row"><h4>${esc(c.tierName)}</h4><span class="gsm">${c.material.gsm}<small> g/m²</small></span></div>
    <p class="candidate-tagline">${esc(c.tagline)}</p>
    <dl class="candidate-specs">
      <div><dt>纸板</dt><dd>${esc(c.material.name)}<small>厚 ${fmt(c.material.caliperMm, 2)} mm</small></dd></div>
      <div><dt>设计内尺寸</dt><dd>${fmt(c.inside.L)} × ${fmt(c.inside.W)} × ${fmt(c.inside.H)} <small class="unit-inline">mm</small></dd></div>
      <div><dt>装配余量</dt><dd>+${fmt(c.allowanceMm, 1)} <small class="unit-inline">mm 总余量</small></dd></div>
      <div><dt>主材估算</dt><dd>${plan ? money(plan.materialCostCny) : "—"}<small>${plan ? `约 ${money(plan.unitCostCny, plan.unitCostCny < 1 ? 3 : 2)} / 只` : "未排版"}</small></dd></div>
    </dl>
    <div class="cost-bar" aria-hidden="true"><span style="--bar:${costPct}%"></span></div>
    <div class="candidate-rule-count"><span class="${status.cls}">${c.validation.passCount} 通过</span>${c.validation.warnCount ? `<span class="warn">${c.validation.warnCount} 提醒</span>` : ""}${c.validation.vetoCount ? `<span class="veto">${c.validation.vetoCount} 否决</span>` : ""}<span class="total">共 ${c.validation.checks.length} 项</span></div>
    ${note ? `<p class="candidate-note ${status.cls}">${esc(note)}</p>` : `<p class="candidate-note muted">${esc(c.fit)}</p>`}
    <button class="btn ${selected ? "btn-dark" : "btn-outline-strong"} btn-small candidate-btn" type="button" data-action="select-candidate" data-candidate-id="${c.id}" aria-pressed="${selected}">${selected ? "当前查看" : c.validation.decision === "veto" ? "查看否决原因" : "查看并比较此方案"} ${selected ? "" : ICON.arrow}</button>
  </article>`;
}

function checkItem(check) {
  const meta = STATUS_META[check.status];
  return `<li class="check-item is-${meta.cls}">
    <span class="check-symbol" aria-hidden="true">${meta.glyph}</span>
    <div class="check-copy">
      <div class="check-title"><strong>${check.id} · ${esc(check.title)}</strong><span class="check-pill">${meta.label}</span></div>
      <p class="check-measured">${esc(check.measured)}</p>
      <p class="check-message">${esc(check.message)}</p>
      <details class="check-criterion"><summary>看判定标准</summary><p>${esc(check.criterion)}</p></details>
    </div>
  </li>`;
}

function isometricSvg(c, input, idSuffix = "Iso") {
  const L = c.inside.L;
  const W = c.inside.W;
  const H = c.inside.H;
  const VW = 720;
  const VH = 500;
  const depthX = 0.58;
  const depthY = 0.41;
  const s = Math.min((VW - 130) / (L + W * depthX), (VH - 100) / (H + W * depthY));
  const Ls = L * s;
  const Hs = H * s;
  const dx = W * s * depthX;
  const dz = W * s * depthY;
  const contentW = Ls + dx;
  const contentH = Hs + dz;
  const x0 = (VW - contentW) / 2;
  const y0 = (VH - contentH) / 2 + dz;
  const x1 = x0 + Ls;
  const x2 = x1 + dx;
  const yTop = y0 - dz;
  const yBottom = y0 + Hs;
  const brand = input.brand ? String(input.brand).trim().slice(0, 14) : "盒序";
  const product = String(input.productName || "折叠纸盒").trim();
  const display = Array.from(product.length > 16 ? `${product.slice(0, 15)}…` : product);
  const px = Math.max(16, Ls * 0.095);
  const py = Math.max(17, Hs * 0.11);
  const usable = Math.max(40, Ls - px * 2);
  const baseFont = Math.min(38, Math.max(19, Hs * 0.2));
  const lineChars = Math.max(3, Math.floor(usable / (baseFont * 1.02)));
  const lines = [];
  for (let i = 0; i < display.length && lines.length < 2; i += lineChars) lines.push(display.slice(i, i + lineChars).join(""));
  const longLine = Math.max(...lines.map((line) => Array.from(line).length));
  const titleFont = Math.min(baseFont, usable / Math.max(1, longLine * 1.02));
  const lineHeight = titleFont * 1.18;
  const brandFont = Math.min(20, Math.max(11, Hs * 0.075));
  const smallFont = Math.min(14, Math.max(9, Hs * 0.052));
  const titleStartY = y0 + Hs * 0.43;
  const gradFront = `isoFront${idSuffix}`;
  const gradTop = `isoTop${idSuffix}`;
  const gradSide = `isoSide${idSuffix}`;
  const shadow = `isoShadow${idSuffix}`;
  const clip = `isoClip${idSuffix}`;
  const productText = lines
    .map((line, i) => `<text x="${(x0 + px).toFixed(2)}" y="${(titleStartY + i * lineHeight).toFixed(2)}" font-family="'Noto Serif SC','STSong','SimSun',serif" font-weight="700" font-size="${titleFont.toFixed(2)}" fill="#1c352c" letter-spacing=".4">${esc(line)}</text>`)
    .join("");

  return `<svg class="iso-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" role="img" aria-label="${esc(product)} 的反插纸盒成型示意图">
    <defs>
      <linearGradient id="${gradFront}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#faf0d7"/><stop offset="1" stop-color="#e9dabf"/></linearGradient>
      <linearGradient id="${gradTop}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#e8d7b7"/><stop offset="1" stop-color="#fff7df"/></linearGradient>
      <linearGradient id="${gradSide}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cdb995"/><stop offset="1" stop-color="#bda681"/></linearGradient>
      <filter id="${shadow}" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="14"/></filter>
      <clipPath id="${clip}"><rect x="${x0}" y="${y0}" width="${Ls}" height="${Hs}" rx="1.2"/></clipPath>
    </defs>
    <ellipse cx="${(x0 + Ls / 2 + dx * 0.6).toFixed(2)}" cy="${(yBottom + 25).toFixed(2)}" rx="${(Ls * 0.55 + dx * 0.3).toFixed(2)}" ry="${Math.max(15, Hs * 0.075).toFixed(2)}" fill="#162d27" opacity=".18" filter="url(#${shadow})" />
    <polygon points="${x0},${y0} ${x1},${y0} ${x2},${yTop} ${x0 + dx},${yTop}" fill="url(#${gradTop})" stroke="#756e56" stroke-opacity=".42" stroke-width="1.2" />
    <polygon points="${x1},${y0} ${x2},${yTop} ${x2},${yTop + Hs} ${x1},${yBottom}" fill="url(#${gradSide})" stroke="#655f4c" stroke-opacity=".5" stroke-width="1.2" />
    <polygon points="${x0},${y0} ${x1},${y0} ${x1},${yBottom} ${x0},${yBottom}" fill="url(#${gradFront})" stroke="#756e56" stroke-opacity=".5" stroke-width="1.2" />
    <g clip-path="url(#${clip})">
      <circle cx="${x1 - Ls * 0.08}" cy="${y0 + Hs * 0.16}" r="${Math.max(24, Ls * 0.16)}" fill="#d95836" opacity=".085" />
      <circle cx="${x1 - Ls * 0.08}" cy="${y0 + Hs * 0.16}" r="${Math.max(13, Ls * 0.09)}" fill="none" stroke="#c54e31" stroke-width="1" opacity=".3" />
      <line x1="${x0 + px}" y1="${yBottom - py - smallFont * 1.4}" x2="${x1 - px}" y2="${yBottom - py - smallFont * 1.4}" stroke="#38493f" stroke-opacity=".22" stroke-width="1" />
    </g>
    <text x="${(x0 + px).toFixed(2)}" y="${(y0 + py + brandFont).toFixed(2)}" font-family="'Microsoft YaHei','Noto Sans SC',sans-serif" font-weight="600" font-size="${brandFont.toFixed(2)}" fill="#435546" letter-spacing="${(brandFont * 0.12).toFixed(2)}">${esc(brand)}</text>
    <rect x="${(x0 + px).toFixed(2)}" y="${(y0 + py + brandFont + 13).toFixed(2)}" width="${Math.min(42, Ls * 0.19).toFixed(2)}" height="4" rx="2" fill="#d95836" />
    ${productText}
    <text x="${(x0 + px).toFixed(2)}" y="${(yBottom - py).toFixed(2)}" font-family="'Microsoft YaHei','Noto Sans SC',sans-serif" font-size="${smallFont.toFixed(2)}" fill="#566253" letter-spacing=".5">RTE / ${c.material.gsm} g/m² / ${esc(c.tierName)}</text>
    <text x="${(x0 + Ls + dx / 2).toFixed(2)}" y="${(yTop - 14).toFixed(2)}" text-anchor="middle" font-family="'Microsoft YaHei','Noto Sans SC',sans-serif" font-size="10" letter-spacing="2.2" fill="#786f5d" opacity=".8">HÉXÙ · STRUCTURAL MOCKUP</text>
    <text x="${(x2 - 12).toFixed(2)}" y="${(yTop + Hs * 0.48).toFixed(2)}" text-anchor="middle" font-family="'Georgia',serif" font-size="13" fill="#5d5b4b" opacity=".72" transform="rotate(90 ${(x2 - 12).toFixed(2)} ${(yTop + Hs * 0.48).toFixed(2)})">BOXORDER / HX</text>
  </svg>`;
}

function previewMarkup(c, input, suffix) {
  if (state.previewMode === "iso") return isometricSvg(c, input, suffix);
  return svgMarkup(c.geometry, { input, candidate: c, includeLabels: true, standalone: false, palette: SVG_PALETTE, idSuffix: suffix });
}

function decisionTemplate() {
  const run = state.run;
  const { input, candidates } = run;
  const selected = candidates.find((c) => c.id === state.selectedId) || candidates[0];
  const feasible = candidates.filter((c) => c.cost.feasible);
  const maxCost = Math.max(...feasible.map((c) => c.cost.plan.materialCostCny), 0);
  const checksSorted = [...selected.validation.checks]
    .map((check, index) => ({ check, index }))
    .sort((a, b) => {
      const rank = { veto: 0, warn: 1, pass: 2 };
      return rank[a.check.status] - rank[b.check.status] || a.index - b.index;
    })
    .map((entry) => entry.check);
  const plan = selected.cost.plan;
  const warnings = selected.validation.checks.filter((check) => check.status === "warn");
  const vetoed = selected.validation.decision === "veto";
  const status = STATUS_META[vetoed ? "veto" : selected.validation.decision === "review" ? "warn" : "pass"];
  const counts = {
    pass: selected.validation.passCount,
    warn: selected.validation.warnCount,
    veto: selected.validation.vetoCount,
  };
  const preview = previewMarkup(selected, input, "Live");
  const product = `${input.brand ? `${input.brand} · ` : ""}${input.productName}`;
  const warningBlock = warnings.length
    ? `<div class="signoff-warning"><span class="inline-alert-icon">${ICON.alert}</span><div><strong>需要你确认的事项</strong>${warnings.map((w) => `<p>${w.id} · ${esc(w.title)}：${esc(w.message)}</p>`).join("")}<label class="ack-check"><input type="checkbox" id="ack-warnings" ${state.ackWarnings ? "checked" : ""} /><span>我已知悉以上提醒，并确认由本人对选型判断负责。</span></label></div></div>`
    : "";
  const vetoBlock = vetoed
    ? `<div class="signoff-veto"><span class="inline-alert-icon">${ICON.cross}</span><div><strong>此方案已被规则否决，不能进入签核。</strong><p>${esc(selected.validation.checks.find((c) => c.status === "veto")?.message || "")}</p><p>请在上方改选状态为“通过”或“需确认”的方案。</p></div></div>`
    : "";

  return `<div class="view view-decision">
    <div class="view-intro decision-intro">
      <div>
        <span class="view-kicker">STEP 03 / DECIDE</span>
        <h3>三个候选，不替你拍板。</h3>
        <p>它们不是同一张图换配色：材质、厚度、装配余量与整套展开几何逐档重算。比较、质疑，然后选一个。</p>
      </div>
      <div class="run-stamp"><span>RUN ID</span><strong class="mono">${esc(run.runId)}</strong><small>${esc(product)} · ${input.quantity} 只</small></div>
    </div>
    <div class="candidate-grid" aria-label="候选方案比较">${candidates.map((c) => candidateCard(c, selected.id, maxCost)).join("")}</div>
    <div class="decision-workspace">
      <section class="panel drawing-panel" aria-label="当前方案预览">
        <div class="drawing-head">
          <div><span class="overline">SELECTED SCHEME / 当前查看</span><h4>${esc(product)} <span class="tier-inline">· ${esc(selected.tierName)}</span></h4></div>
          <div class="segmented" role="tablist" aria-label="预览方式">
            <button type="button" role="tab" aria-selected="${state.previewMode === "dieline"}" class="${state.previewMode === "dieline" ? "is-active" : ""}" data-action="set-preview" data-mode="dieline">展开刀模</button>
            <button type="button" role="tab" aria-selected="${state.previewMode === "iso"}" class="${state.previewMode === "iso" ? "is-active" : ""}" data-action="set-preview" data-mode="iso">成型示意</button>
          </div>
        </div>
        <div class="drawing-canvas ${state.previewMode === "iso" ? "is-iso" : ""}" id="drawing-canvas">${preview}</div>
        <div class="drawing-caption ${state.previewMode === "iso" ? "is-iso" : ""}">${state.previewMode === "iso" ? `<span class="caption-note">成型示意仅用于方案沟通，不作为尺寸、结构或印刷依据。</span>` : `<span class="legend-item"><i class="legend-line cut"></i>切割线 CUT</span><span class="legend-item"><i class="legend-line crease"></i>压痕线 CREASE</span><span class="legend-item"><i class="legend-swatch glue"></i>上胶粘口</span><span class="caption-note">实算矢量图 · 单位 mm · 已按纸板厚度补偿。</span>`}</div>
        <dl class="metric-strip">
          <div><dt>设计内尺寸</dt><dd>${fmt(selected.inside.L)} × ${fmt(selected.inside.W)} × ${fmt(selected.inside.H)} <small>mm</small></dd></div>
          <div><dt>展开外廓</dt><dd>${fmt(selected.geometry.bounds.width)} × ${fmt(selected.geometry.bounds.height)} <small>mm</small></dd></div>
          <div><dt>盒坯面积</dt><dd>${(selected.geometry.metrics.blankAreaMm2 / 100).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} <small>cm²</small></dd></div>
          <div><dt>切割 / 压痕</dt><dd>${fmt(selected.geometry.metrics.cutLengthMm, 0)} / ${fmt(selected.geometry.metrics.creaseLengthMm, 0)} <small>mm</small></dd></div>
          <div><dt>每张产出</dt><dd>${plan ? `${plan.yieldPerSheet} <small>只 / ${esc(plan.sheetName)}</small>` : "—"}</dd></div>
        </dl>
      </section>

      <aside class="panel review-panel" aria-label="独立校验结论">
        <div class="review-head">
          <div><span class="overline">QUALITY GATE / 独立校验</span><h4>${selected.validation.checks.length} 条检查，逐条有数。</h4></div>
          <div class="verdict-badge verdict-${status.cls}"><span class="verdict-glyph">${status.glyph}</span><div><strong>${esc(selected.validation.statusLabel)}</strong><small>${counts.pass} 通过 · ${counts.warn} 提醒 · ${counts.veto} 否决</small></div></div>
        </div>
        <div class="review-product-line"><span>当前对象</span><strong>${esc(selected.tierName)} / ${esc(selected.material.name)}</strong><span class="status-dot ${status.cls}">${status.label}</span></div>
        <ul class="check-list">${checksSorted.map(checkItem).join("")}</ul>
      </aside>
    </div>

    <section class="panel signoff-panel ${vetoed ? "is-blocked" : ""}" id="signoff-panel">
      <div class="signoff-copy">
        <span class="overline">HUMAN-IN-THE-LOOP / 人工签核</span>
        <h4>机器已经给出判断，<br />接下来是你的名字。</h4>
        <p>签核即冻结当前方案。系统会保存本次设计快照、规则结论与审批人，并生成 SHA-256 设计指纹。</p>
        <div class="signoff-safety"><span>${ICON.shield}</span><p>不会自动替你选。${vetoed ? "当前方案已被否决，必须改选。" : "只有你确认后，文控才开放工程包。"}</p></div>
      </div>
      <form class="signoff-form" id="signoff-form" novalidate>
        ${vetoBlock}${warningBlock}
        <div class="signoff-fields">
          <label class="field"><span class="field-label">签核人姓名</span><input id="approver" type="text" maxlength="20" autocomplete="name" placeholder="请输入真实姓名" value="${esc(state.approver)}" ${vetoed ? "disabled" : ""} /></label>
          <label class="field"><span class="field-label">本次角色</span><select id="approver-role" ${vetoed ? "disabled" : ""}>${["设计主理人", "工程复核人", "项目负责人", "其他签核人"].map((role) => `<option ${state.approverRole === role ? "selected" : ""}>${role}</option>`).join("")}</select></label>
        </div>
        <div class="signoff-action-row">
          <p class="signoff-fineprint">签核仅确认设计取舍与文件完整性，不替代刀模厂工艺评审、跌落/堆码测试或适销合规认证。</p>
          <button class="btn btn-primary btn-large" type="submit" id="btn-seal" ${vetoed || state.isSealing ? "disabled" : ""}>${state.isSealing ? "正在封存…" : "签核并封存版本"} ${ICON.arrow}</button>
        </div>
        <div class="signoff-error" id="signoff-error" role="alert">${esc(state.signoffError)}</div>
      </form>
    </section>
  </div>`;
}

/* ————————————————————————————————————————————————————————————————
   Step 04 · 工程交接
   ———————————————————————————————————————————————————————————————— */

function fileRows(record, c, input) {
  const stem = fileStem(input, c);
  const plan = c.cost.plan;
  return [
    { kind: "dxf", tag: "DXF", accent: "red", title: "切割 / 压痕刀模", desc: "AutoCAD R12 ASCII，一刀一线；CUT 红、CREASE 蓝分层。", file: `${stem}.dxf`, action: "下载" },
    { kind: "svg", tag: "SVG", accent: "teal", title: "可编辑矢量展开图", desc: "1:1 毫米坐标；打开、标注或交给印前继续处理。", file: `${stem}.svg`, action: "下载" },
    { kind: "csv", tag: "CSV", accent: "gold", title: "主材 BOM 与成本估算", desc: plan ? `${plan.sheetsNeeded} 张 ${plan.sheetName}；仅白卡纸主材，含演示假设。` : "未排版", file: `${stem}_BOM.csv`, action: "下载" },
    { kind: "pdf", tag: "PDF", accent: "ink", title: "工程规格书与校验单", desc: "含刀模图、尺寸、11 条校验、BOM 与签核指纹。", file: `${stem}_规格书.pdf`, action: "打印 / 存PDF" },
    { kind: "json", tag: "JSON", accent: "plum", title: "完整签核与设计记录", desc: "设计快照、规则结论、智能体轨迹、审批人和 SHA-256。", file: `${stem}_设计记录.json`, action: "下载" },
  ];
}

function handoverTemplate() {
  const record = state.approval;
  const run = state.run;
  const s = record.designSnapshot;
  const c = run.candidates.find((item) => item.id === s.candidate.id);
  const input = s.input;
  const product = `${input.brand ? `${input.brand} · ` : ""}${input.productName}`;
  const plan = c.cost.plan;
  const preview = previewMarkup(c, input, "Handover");
  const files = fileRows(record, c, input);
  const allPass = s.validation.vetoCount === 0;
  const trace = record.workflow?.trace || run.trace;
  const agentName = (id) => AGENTS.find((a) => a.id === id)?.name || id;
  const agentTitle = (id) => AGENTS.find((a) => a.id === id)?.title || "";

  return `<div class="view view-handover">
    <div class="handover-hero">
      <div class="handover-hero-main">
        <span class="view-kicker">STEP 04 / HANDOVER</span>
        <h3>文件可以交给下一位了。</h3>
        <p>方案已由 <strong>${esc(record.approver)}</strong> 签核封存。下面每一份文件都来自同一个设计快照，不是重新生成的另一版。</p>
        <div class="handover-tags"><span>${ICON.check}规则校验完成</span><span>${ICON.check}人工签核完成</span><span>${ICON.check}设计指纹封存</span></div>
      </div>
      <div class="approval-seal" aria-label="已签核封存">
        <span class="seal-top">盒序 HÉXÙ</span>
        <strong>已签核</strong>
        <span class="seal-mid">APPROVED</span>
        <i></i>
        <small>${esc(dateShort(record.approvedAt))}</small>
      </div>
    </div>
    <div class="record-ribbon">
      <div><span>签核记录</span><strong class="mono">${esc(record.recordId)}</strong></div>
      <div><span>签核人</span><strong>${esc(record.approver)} <small>${esc(record.role)}</small></strong></div>
      <div><span>封存时间</span><strong>${esc(dateTime(record.approvedAt))}</strong></div>
      <div class="ribbon-hash"><span>SHA-256 设计指纹</span><code>${esc(record.designSha256.slice(0, 18))}…${esc(record.designSha256.slice(-6))}</code><button type="button" class="copy-btn" data-action="copy-hash" title="复制完整指纹">${ICON.copy}</button></div>
    </div>
    <div class="handover-grid">
      <section class="panel drawing-panel handover-drawing" aria-label="封存方案预览">
        <div class="drawing-head">
          <div><span class="overline">SEALED SNAPSHOT / 封存快照</span><h4>${esc(product)} <span class="tier-inline">· ${esc(c.tierName)}</span></h4></div>
          <div class="segmented" role="tablist" aria-label="预览方式">
            <button type="button" role="tab" aria-selected="${state.previewMode === "dieline"}" class="${state.previewMode === "dieline" ? "is-active" : ""}" data-action="set-preview" data-mode="dieline">展开刀模</button>
            <button type="button" role="tab" aria-selected="${state.previewMode === "iso"}" class="${state.previewMode === "iso" ? "is-active" : ""}" data-action="set-preview" data-mode="iso">成型示意</button>
          </div>
        </div>
        <div class="drawing-canvas ${state.previewMode === "iso" ? "is-iso" : ""}" id="drawing-canvas">${preview}</div>
        <div class="drawing-caption ${state.previewMode === "iso" ? "is-iso" : ""}">${state.previewMode === "iso" ? `<span class="caption-note">成型示意仅用于方案沟通，不作为尺寸、结构或印刷依据。</span>` : `<span class="legend-item"><i class="legend-line cut"></i>切割线</span><span class="legend-item"><i class="legend-line crease"></i>压痕线</span><span class="legend-item"><i class="legend-swatch glue"></i>上胶粘口</span><span class="caption-note">单位 mm · 与 DXF / PDF 同一几何版本。</span>`}</div>
        <dl class="metric-strip">
          <div><dt>材质</dt><dd>${c.material.gsm} g/m² <small>白卡 · ${fmt(c.material.caliperMm, 2)} mm</small></dd></div>
          <div><dt>内尺寸</dt><dd>${fmt(c.inside.L)} × ${fmt(c.inside.W)} × ${fmt(c.inside.H)} <small>mm</small></dd></div>
          <div><dt>展开外廓</dt><dd>${fmt(c.geometry.bounds.width)} × ${fmt(c.geometry.bounds.height)} <small>mm</small></dd></div>
          <div><dt>主材估算</dt><dd>${plan ? money(plan.materialCostCny) : "—"} <small>${plan ? `约 ${money(plan.unitCostCny, plan.unitCostCny < 1 ? 3 : 2)}/只` : ""}</small></dd></div>
        </dl>
      </section>

      <section class="panel package-panel" aria-label="工程文件包">
        <div class="package-head">
          <div><span class="overline">DELIVERABLES / 工程包</span><h4>五类文件，一处交接。</h4></div>
          <span class="package-count">5 FILES</span>
        </div>
        <div class="file-list">
          ${files.map((file) => `<button type="button" class="file-row" data-export="${file.kind}">
            <span class="file-tag tag-${file.accent}">${file.tag}</span>
            <span class="file-copy"><strong>${esc(file.title)}</strong><small>${esc(file.desc)}</small><code>${esc(file.file)}</code></span>
            <span class="file-action">${file.kind === "pdf" ? ICON.print : ICON.download}<small>${file.action}</small></span>
          </button>`).join("")}
        </div>
        <button type="button" class="zip-button" data-export="zip">
          <span class="zip-icon">${ICON.download}</span>
          <span><strong>下载整套工程包</strong><small>DXF · SVG · CSV · JSON · 交接说明，一次打包（.zip）</small></span>
          <span class="zip-arrow">↗</span>
        </button>
        <p class="package-note"><span class="dot"></span>PDF 由浏览器“打印 → 另存为 PDF”生成；请开启背景图形以保留刀模色层。</p>
      </section>
    </div>

    <div class="handover-lower">
      <section class="panel trace-panel">
        <div class="panel-head compact"><div><span class="overline">WORKFLOW TRACE / 协同轨迹</span><h4 class="panel-title">五个角色，一条可复盘的链。</h4></div><span class="tiny-tag">${esc(run.runId)}</span></div>
        <ol class="trace-list">
          ${trace.map((item) => `<li class="trace-item"><span class="trace-seq">${String(item.seq).padStart(2, "0")}</span><div><strong>${esc(agentName(item.agentId))}<small>${esc(agentTitle(item.agentId))}</small></strong><p>${esc(item.summary)}</p></div><span class="trace-state">${item.status === "done" ? "已交付" : esc(item.status)}</span></li>`).join("")}
        </ol>
      </section>
      <section class="panel handover-checks">
        <div class="panel-head compact"><div><span class="overline">HANDOVER NOTES / 交接备忘</span><h4 class="panel-title">签字之后，仍然要打样。</h4></div><span class="tiny-tag">${allPass ? "无否决项" : "请注意"}</span></div>
        <ul class="notes-list">
          <li><span>01</span><div><strong>这是一份打样讨论稿，不是最终生产刀版。</strong><p>纸张纹向、实际克重/厚度、模切压痕补偿、出血、印刷色序由刀模厂和印前工程师复核确认。</p></div></li>
          <li><span>02</span><div><strong>先做白样，再谈量产。</strong><p>把产品、内衬与真实包材装进去，检查开合手感、插舌松紧、压痕回弹与运输防护后再定稿。</p></div></li>
          <li><span>03</span><div><strong>成本只是白卡纸主材的相对估算。</strong><p>${plan ? `${plan.sheetsNeeded} 张${plan.sheetName}，每张 ${plan.yieldPerSheet} 只，按矩形栅格与 ${plan.wasteRatePct}% 损耗预备估算。` : ""}印刷、制版、模切、糊盒、税费、运费、内衬均未计。</p></div></li>
          <li><span>04</span><div><strong>纸盒不提供缓冲，也不替代合规认证。</strong><p>易碎、食品接触、儿童安全、运输测试等适用要求，由产品责任人另行验证。</p></div></li>
        </ul>
        <div class="handover-cta"><button class="btn btn-dark" type="button" data-action="new-design">再设计一款 ${ICON.arrow}</button><button class="btn btn-quiet" type="button" data-action="scroll-method">回看协同方法</button></div>
      </section>
    </div>
  </div>`;
}

/* ————————————————————————————————————————————————————————————————
   打印版规格书（也用于自动生成样例 PDF）
   ———————————————————————————————————————————————————————————————— */

function printCheckRow(check) {
  const meta = STATUS_META[check.status];
  return `<tr><td class="pc-id">${check.id}</td><td><strong>${esc(check.title)}</strong></td><td>${esc(check.measured)}</td><td><span class="pc-status ${meta.cls}">${meta.label}</span></td><td>${esc(check.message)}</td></tr>`;
}

function buildPrintDoc(record, run, c) {
  const s = record.designSnapshot;
  const input = s.input;
  const plan = c.cost.plan;
  const bom = buildBom(input, c);
  const product = `${input.brand ? `${input.brand} · ` : ""}${input.productName}`;
  const dieline = svgMarkup(c.geometry, {
    input,
    candidate: c,
    includeLabels: true,
    includeDimensions: true,
    standalone: false,
    palette: PRINT_PALETTE,
    idSuffix: "Print",
  });
  const status = STATUS_META[c.validation.decision === "veto" ? "veto" : c.validation.decision === "review" ? "warn" : "pass"];
  return `<article class="print-doc">
    <header class="print-cover">
      <div class="print-brandline"><span class="print-mark">盒序 HÉXÙ</span><span>BOXORDER / ENGINEERING SPECIFICATION</span></div>
      <div class="print-title-row">
        <div><p class="print-kicker">工程规格书 &amp; 校验记录</p><h1>${esc(product)}</h1><p class="print-sub">${esc(c.tierName)} · ${esc(c.material.name)} · ${input.quantity} 只小批量</p></div>
        <div class="print-stamp"><span>${status.label}</span><small>${esc(record.recordId)}</small></div>
      </div>
      <div class="print-meta-grid">
        <div><small>签核人</small><strong>${esc(record.approver)}</strong><span>${esc(record.role)}</span></div>
        <div><small>封存时间</small><strong>${esc(dateTime(record.approvedAt))}</strong><span>${esc(record.runId)}</span></div>
        <div><small>设计指纹 · SHA-256</small><code>${esc(record.designSha256)}</code></div>
      </div>
    </header>

    <section class="print-section">
      <div class="print-sec-head"><span>01</span><h2>设计输入 / Brief</h2></div>
      <div class="print-two-col">
        <table class="print-kv"><tbody>
          <tr><th>品牌</th><td>${esc(input.brand || "未填写")}</td><th>产品名称</th><td>${esc(input.productName)}</td></tr>
          <tr><th>产品外廓</th><td>${fmt(input.L)} × ${fmt(input.W)} × ${fmt(input.H)} mm</td><th>单件毛重</th><td>${fmt(input.weightG)} g</td></tr>
          <tr><th>预计批量</th><td>${input.quantity} 只</td><th>易碎 / 内衬</th><td>${input.fragile ? "易碎" : "非易碎"} / ${input.hasLiner ? "已配置内衬" : "未配置内衬"}</td></tr>
        </tbody></table>
        <div class="print-brief-quote"><small>原始简报 / ORIGINAL BRIEF</small><p>${esc((run.sourceText !== undefined ? run.sourceText : state.briefText) || "（以结构化表单为计算依据，未以自然语言简报作为输入）")}</p></div>
      </div>
    </section>

    <section class="print-section">
      <div class="print-sec-head"><span>02</span><h2>选定方案 / Design</h2></div>
      <div class="print-design-grid">
        <div class="print-figure">${dieline}<p>图 1　反插管式折叠盒（RTE）展开刀模　单位 mm　红线 CUT / 蓝虚线 CREASE / 斜纹上胶</p></div>
        <div class="print-specs">
          <table class="print-kv narrow"><tbody>
            <tr><th>盒型</th><td>反插管式折叠盒 RTE</td></tr>
            <tr><th>材质</th><td>${esc(c.material.name)}，厚 ${fmt(c.material.caliperMm, 2)} mm</td></tr>
            <tr><th>设计内尺寸</th><td>${fmt(c.inside.L)} × ${fmt(c.inside.W)} × ${fmt(c.inside.H)} mm</td></tr>
            <tr><th>展开外廓</th><td>${fmt(c.geometry.bounds.width)} × ${fmt(c.geometry.bounds.height)} mm</td></tr>
            <tr><th>装配余量</th><td>${fmt(c.allowanceMm, 1)} mm 总余量（每侧约 ${fmt(c.perSideAllowanceMm, 1)} mm）</td></tr>
            <tr><th>盒坯面积</th><td>${fmt(c.geometry.metrics.blankAreaMm2, 1)} mm²</td></tr>
            <tr><th>切割 / 压痕</th><td>${fmt(c.geometry.metrics.cutLengthMm, 1)} / ${fmt(c.geometry.metrics.creaseLengthMm, 1)} mm</td></tr>
            <tr><th>关键工艺尺寸</th><td>粘口 ${fmt(c.geometry.derived.glueWidth, 2)}；插舌深 ${fmt(c.geometry.derived.tuckDepth, 2)}；防尘翼 ${fmt(c.geometry.derived.dustHeight, 2)} mm</td></tr>
          </tbody></table>
        </div>
      </div>
    </section>

    <section class="print-section">
      <div class="print-sec-head"><span>03</span><h2>独立规则校验 / Verification</h2></div>
      <table class="print-checks"><thead><tr><th>编号</th><th>检查项</th><th>实测 / 观测</th><th>结论</th><th>说明</th></tr></thead><tbody>${c.validation.checks.map(printCheckRow).join("")}</tbody></table>
      <p class="print-small">规则集 ${esc(s.validation.rulesetVersion)}；引擎 ${esc(run.engineVersion)}；判定口径为课程原型的经验规则，须以实际打样与供应商工艺文件为准。</p>
    </section>

    <section class="print-section print-keep">
      <div class="print-sec-head"><span>04</span><h2>主材 BOM 与估算 / Cost</h2></div>
      ${plan ? `<table class="print-bom"><thead><tr><th>编码</th><th>物料</th><th>规格</th><th>数量</th><th>含损耗单价</th><th>金额估算</th></tr></thead><tbody>${bom.rows.map((row) => `<tr><td>${esc(row.code)}</td><td>${esc(row.item)}</td><td>${esc(row.spec)}</td><td>${row.quantity} ${esc(row.unit)}</td><td>${money(row.unitPriceCny)}</td><td>${money(row.amountCny)}</td></tr>`).join("")}<tr class="print-total"><td colspan="5">合计（仅白卡纸主材）</td><td>${money(bom.totalCny)}</td></tr></tbody></table>
      <div class="print-cost-grid"><div><small>排版方案</small><strong>${esc(plan.sheetName)} ${plan.sheetWidth}×${plan.sheetHeight} mm · ${plan.rotated ? "旋转 90°" : "不旋转"}</strong><p>${plan.cols} 列 × ${plan.rows} 行 = 每张 ${plan.yieldPerSheet} 只；${plan.sheetsNeeded} 张可出 ${plan.sheetsNeeded * plan.yieldPerSheet} 只（含备品/损耗预备）。整批主材约 ${money(plan.materialCostCny)}，单只约 ${money(plan.unitCostCny, plan.unitCostCny < 1 ? 3 : 2)}。</p></div><div><small>估算假设</small><ul>${bom.assumptions.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></div></div>` : `<p>当前方案未通过可排版性检查，无法给出主材估算。</p>`}
      <p class="print-small">未计入：${esc(bom.exclusions.join("、"))}。以上不是供应商报价。</p>
    </section>

    <section class="print-section print-signoff">
      <div class="print-sec-head"><span>05</span><h2>签核与责任 / Sign-off</h2></div>
      <div class="print-signoff-grid">
        <div><p class="print-signature">${esc(record.approver)}</p><small>签核人签名 · ${esc(record.role)} · ${esc(dateTime(record.approvedAt))}</small></div>
        <div><p class="print-disclaimer"><strong>交接边界：</strong>本文件由盒序 HÉXÙ ${esc(APP_VERSION)} 生成，为打样讨论与技术交流用工程稿，不是经注册工程师或刀模厂签章的最终生产文件。签核确认的是设计取舍与文件完整性，不免除实物试装、刀模校准、承重/跌落/堆码测试及适用法规合规的责任。</p></div>
      </div>
      <div class="print-footer"><span>盒序 HÉXÙ · ${esc(record.recordId)}</span><span>Engine ${esc(run.engineVersion)} / Ruleset ${esc(s.validation.rulesetVersion)} / ${esc(record.designSha256.slice(0, 16))}…</span></div>
    </section>
  </article>`;
}

function renderPrintRoot() {
  const root = $("#print-root");
  if (!state.approval || !state.run) {
    root.innerHTML = "";
    return;
  }
  const c = state.run.candidates.find((item) => item.id === state.approval.designSnapshot.candidate.id);
  root.innerHTML = buildPrintDoc(state.approval, state.run, c);
  root.dataset.recordId = state.approval.recordId;
}

/* ————————————————————————————————————————————————————————————————
   导出与下载
   ———————————————————————————————————————————————————————————————— */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    anchor.remove();
  }, 4500);
}

function enrichedRecord(record = state.approval) {
  return record;
}

function buildHandoverReadme(record, c, input, filenames) {
  const s = record.designSnapshot;
  const plan = c.cost.plan;
  return [
    "盒序 HÉXÙ · 工程包交接说明",
    "========================================",
    `设计记录：${record.recordId}`,
    `产品：${input.brand ? `${input.brand} · ` : ""}${input.productName}`,
    `方案：${c.tierName} / ${c.material.name} / 内尺寸 ${c.inside.L}×${c.inside.W}×${c.inside.H} mm`,
    `签核人：${record.approver}（${record.role}）`,
    `封存时间：${dateTime(record.approvedAt)}`,
    `设计指纹 SHA-256：${record.designSha256}`,
    "",
    "包内文件",
    "--------",
    `1. ${filenames.dxf}：切割/压痕刀模，AutoCAD R12 ASCII DXF，单位约定 mm；CUT 图层红色、CREASE 图层蓝色。`,
    `2. ${filenames.svg}：1:1 矢量展开图。`,
    `3. ${filenames.csv}：主材 BOM 与成本估算（含 UTF-8 BOM，可用 Excel 打开）。`,
    `4. ${filenames.json}：完整签核与设计记录，含设计快照、规则结论、协同轨迹与指纹。`,
    "5. 本说明。",
    "",
    "成本口径",
    "--------",
    plan ? `仅估算白卡纸主材：${plan.sheetsNeeded} 张${plan.sheetName}，每张 ${plan.yieldPerSheet} 只，含 ${plan.wasteRatePct}% 损耗预备，约 ${money(plan.materialCostCny)}。` : "当前方案未通过排版可行性检查。",
    "未计入印刷、模切/压痕制版、糊盒、打样、税费、运费及内衬。参考价是演示假设，不是供应商报价。",
    "",
    "重要边界",
    "--------",
    "1. 本包为打样讨论稿，不是刀模厂签字的最终生产刀版。请由专业人员复核纸张纹向、实际厚度、压痕补偿、模切角与出血。",
    "2. 请先做白样，与真实产品和内衬试装；检查插舌松紧、开合手感、压痕回弹、堆码与运输防护。",
    "3. 纸盒本体不提供缓冲，也不替代食品接触、儿童安全、运输测试或其他合规认证。",
    "4. 系统为课程原型，材质重量上限、价格、规则阈值均为经验假设。所有判断应由产品责任人确认。",
    "",
    `生成器：盒序 HÉXÙ v${APP_VERSION} / 几何引擎 ${ENGINE_VERSION} / 规则集 ${RULESET_VERSION}`,
    "",
  ].join("\r\n");
}

async function handleExport(kind) {
  if (!state.approval || !state.run) return;
  const record = state.approval;
  const c = state.run.candidates.find((item) => item.id === record.designSnapshot.candidate.id);
  const input = record.designSnapshot.input;
  const stem = fileStem(input, c);
  try {
    if (kind === "dxf") {
      downloadBlob(new Blob([dxfMarkup(c.geometry)], { type: "application/dxf;charset=utf-8" }), `${stem}.dxf`);
      toast("已生成 DXF 刀模文件。", "success");
    } else if (kind === "svg") {
      downloadBlob(new Blob([svgMarkup(c.geometry, { input, candidate: c, standalone: true, palette: { ...SVG_PALETTE, background: "#ffffff" }, idSuffix: "Download" })], { type: "image/svg+xml;charset=utf-8" }), `${stem}.svg`);
      toast("已生成 SVG 矢量展开图。", "success");
    } else if (kind === "csv") {
      downloadBlob(new Blob([bomCsv(input, c)], { type: "text/csv;charset=utf-8" }), `${stem}_BOM.csv`);
      toast("已生成主材 BOM。", "success");
    } else if (kind === "json") {
      downloadBlob(new Blob([JSON.stringify(record, null, 2)], { type: "application/json;charset=utf-8" }), `${stem}_设计记录.json`);
      toast("已生成签核与设计记录。", "success");
    } else if (kind === "pdf") {
      renderPrintRoot();
      setTimeout(() => window.print(), 80);
    } else if (kind === "zip") {
      const names = {
        dxf: `${stem}.dxf`,
        svg: `${stem}.svg`,
        csv: `${stem}_BOM.csv`,
        json: `${stem}_设计记录.json`,
      };
      const files = [
        { name: names.dxf, content: dxfMarkup(c.geometry) },
        { name: names.svg, content: svgMarkup(c.geometry, { input, candidate: c, standalone: true, palette: { ...SVG_PALETTE, background: "#ffffff" }, idSuffix: "Download" }) },
        { name: names.csv, content: bomCsv(input, c) },
        { name: names.json, content: JSON.stringify(record, null, 2) },
        { name: "00_交接说明_README.txt", content: buildHandoverReadme(record, c, input, names) },
      ];
      const blob = createZip(files, new Date());
      downloadBlob(blob, `${stem}_工程包.zip`);
      toast("已打包 DXF、SVG、BOM、设计记录与交接说明。", "success");
    }
  } catch (error) {
    toast(`文件生成失败：${error.message}`, "warn");
  }
}

/* ————————————————————————————————————————————————————————————————
   视图调度与交互
   ———————————————————————————————————————————————————————————————— */

function renderView() {
  let html;
  if (state.view === "brief") html = briefTemplate();
  else if (state.view === "processing") html = processingTemplate();
  else if (state.view === "decision") html = decisionTemplate();
  else html = handoverTemplate();
  appView.innerHTML = html;
  if (state.view === "handover") renderPrintRoot();
  else $("#print-root").innerHTML = "";
  if (state.view === "processing") {
    const runId = $("#processing-runid");
    if (runId) runId.textContent = "RUN INITIALIZING…";
    state.processingEvents.forEach(updateProcessingUI);
  }
}

function renderAll() {
  renderView();
  renderChrome();
  renderRecords();
}

function loadExample(id) {
  const ex = EXAMPLES.find((item) => item.id === id);
  if (!ex) return;
  state.form = { ...ex.fields };
  state.briefText = ex.brief;
  state.activeExample = id;
  state.lastEdited = "both";
  state.parsed = parseBrief(ex.brief);
  state.errors = [];
  state.signoffError = "";
  state.approval = null;
  state.run = null;
  state.view = "brief";
  renderAll();
}

function fillFromText() {
  state.briefText = $("#brief-text")?.value ?? state.briefText;
  const parsed = parseBrief(state.briefText);
  if (!parsed.recognized.length) {
    toast("没有识别出可用字段，请换一种表述或直接填右侧表单。", "warn");
    state.parsed = parsed;
    updateListenerHint();
    return;
  }
  state.form = { ...state.form, ...parsed.fields };
  state.parsed = parsed;
  state.activeExample = null;
  state.lastEdited = "brief";
  state.errors = [];
  renderView();
  renderChrome();
  toast(`已识别 ${parsed.recognized.length} 个设计要素并填入表单。`, "success");
}

function resetToBlank() {
  Object.assign(state, {
    view: "brief",
    briefText: "",
    form: { brand: "", productName: "", L: "", W: "", H: "", weightG: "", quantity: "", fragile: false, hasLiner: false },
    activeExample: null,
    lastEdited: "both",
    parsed: null,
    errors: [],
    processingEvents: [],
    run: null,
    selectedId: null,
    previewMode: "dieline",
    approver: "",
    approverRole: "设计主理人",
    ackWarnings: false,
    signoffError: "",
    isSealing: false,
    approval: null,
  });
  renderAll();
}

async function handleRun() {
  if (state.view === "processing") return;
  state.errors = [];
  state.processingEvents = [];
  state.isSealing = false;
  state.signoffError = "";
  state.approval = null;
  state.run = null;
  state.view = "processing";
  renderAll();
  scrollToStudio(false);
  const runIdEl = $("#processing-runid");
  if (runIdEl) runIdEl.textContent = "RUN INITIALIZING…";
  try {
    let runIdSet = false;
    // 明确“谁最后被编辑”：若用户刚改了结构化字段，就只以表单为准，避免被旧简报悄悄覆盖。
    const textForRun = state.lastEdited === "form" ? "" : state.briefText;
    const run = await runPipeline({
      text: textForRun,
      form: state.form,
      delayMs: 330,
      onEvent: (event) => {
        if (!runIdSet && state.view === "processing") {
          runIdEl && (runIdEl.textContent = "ORCHESTRATING · 5 AGENTS");
          runIdSet = true;
        }
        state.processingEvents.push(event);
        updateProcessingUI(event);
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 480));
    run.sourceText = textForRun;
    state.run = run;
    state.form = {
      brand: run.input.brand,
      productName: run.input.productName,
      L: run.input.L,
      W: run.input.W,
      H: run.input.H,
      weightG: run.input.weightG,
      quantity: run.input.quantity,
      fragile: run.input.fragile,
      hasLiner: run.input.hasLiner,
    };
    state.parsed = run.parsed;
    state.activeExample = null;
    state.lastEdited = "both";
    state.selectedId = run.recommendedId || run.candidates.find((c) => c.validation.decision !== "veto")?.id || run.candidates[0].id;
    state.previewMode = "dieline";
    state.approver = "";
    state.approverRole = "设计主理人";
    state.ackWarnings = false;
    state.signoffError = "";
    state.view = "decision";
    renderAll();
    scrollToStudio(false);
  } catch (error) {
    state.errors = error instanceof PipelineError ? error.messages : [error.message || "未知错误"];
    state.view = "brief";
    renderAll();
    scrollToStudio(false);
    toast("听需没有通过，请检查高亮的输入。", "warn");
  }
}

async function handleSeal(event) {
  event.preventDefault();
  if (!state.run || !state.selectedId || state.isSealing) return;
  const c = state.run.candidates.find((item) => item.id === state.selectedId);
  if (!c) return;
  if (c.validation.decision === "veto") {
    state.signoffError = "当前方案已被否决，不能签核。请先改选其他方案。";
    renderView();
    return;
  }
  const approver = String(state.approver || "").trim();
  if (approver.length < 2) {
    state.signoffError = "请先填写真实签核人姓名（至少 2 个字符）。";
    renderView();
    return;
  }
  const warnings = c.validation.checks.filter((check) => check.status === "warn");
  if (warnings.length > 0 && !state.ackWarnings) {
    state.signoffError = "存在需确认的提醒项，请勾选确认后再签核。";
    renderView();
    return;
  }
  state.isSealing = true;
  state.signoffError = "";
  renderView();
  try {
    const record = await sealApproval({
      run: state.run,
      candidateId: state.selectedId,
      approver,
      role: state.approverRole,
      acknowledgedWarnings: state.ackWarnings,
    });
    state.run.trace.push({
      seq: state.run.trace.length + 1,
      agentId: "controller",
      status: "done",
      summary: `已由 ${record.approver}（${record.role}）签核，封存版本 ${record.recordId}。`,
      detail: { recordId: record.recordId, designSha256: record.designSha256 },
      at: record.approvedAt,
      durationMs: state.run.durationMs,
    });
    record.workflow = {
      trace: JSON.parse(JSON.stringify(state.run.trace)),
      parsedNotes: [...(state.run.parsed?.notes || [])],
      sourceText: state.run.sourceText || "",
      evidence: { engineVersion: state.run.engineVersion, rulesetVersion: state.run.rulesetVersion },
    };
    state.approval = record;
    state.history = [record, ...state.history.filter((item) => item.recordId !== record.recordId)].slice(0, MAX_HISTORY);
    saveHistory(state.history);
    state.isSealing = false;
    state.signoffError = "";
    state.view = "handover";
    state.previewMode = "dieline";
    renderAll();
    scrollToStudio(false);
    toast("已签核并封存版本，工程包已解锁。", "success");
  } catch (error) {
    state.isSealing = false;
    state.signoffError = error.message || "签核失败，请重试。";
    renderView();
    renderChrome();
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function handleHistoryExport(recordId) {
  const record = state.history.find((item) => item.recordId === recordId);
  if (!record) return;
  const s = record.designSnapshot;
  const stem = `HEXU_${record.recordId}_${String(s.input.productName || "记录").replace(/[\\/:*?"<>|\s]+/g, "-")}`;
  downloadBlob(new Blob([JSON.stringify(record, null, 2)], { type: "application/json;charset=utf-8" }), `${stem}.json`);
  toast("已下载本条签核记录。", "success");
}

function bindEvents() {
  $("#hero-start-btn").addEventListener("click", () => {
    scrollToStudio(true);
    setTimeout(() => $("#brief-text")?.focus({ preventScroll: true }), 520);
  });
  $("#new-design-btn").addEventListener("click", () => {
    resetToBlank();
    scrollToStudio(true);
    setTimeout(() => $("#brief-text")?.focus({ preventScroll: true }), 520);
    toast("已新建空白设计。也可以在示例卡片里一键载入。");
  });

  appView.addEventListener("click", (event) => {
    const exportButton = event.target.closest("[data-export]");
    if (exportButton) {
      handleExport(exportButton.dataset.export);
      return;
    }
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action === "load-example") {
      loadExample(actionEl.dataset.example);
    } else if (action === "parse-brief") {
      fillFromText();
    } else if (action === "run") {
      handleRun();
    } else if (action === "select-candidate") {
      state.selectedId = actionEl.dataset.candidateId;
      state.ackWarnings = false;
      state.signoffError = "";
      renderView();
      renderChrome();
    } else if (action === "set-preview") {
      state.previewMode = actionEl.dataset.mode === "iso" ? "iso" : "dieline";
      renderView();
    } else if (action === "copy-hash") {
      if (state.approval) copyText(state.approval.designSha256).then((ok) => toast(ok ? "完整 SHA-256 指纹已复制。" : "复制失败，请从下载的 JSON 中查看。", ok ? "success" : "warn"));
    } else if (action === "new-design") {
      resetToBlank();
      scrollToStudio(true);
    } else if (action === "scroll-method") {
      $("#method").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  appView.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "brief-text") {
      state.briefText = el.value;
      state.lastEdited = "brief";
      if (state.activeExample) {
        state.activeExample = null;
        $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      }
      updateListenerHint();
      return;
    }
    if (el.dataset && el.dataset.field) {
      const field = el.dataset.field;
      state.form[field] = el.type === "checkbox" ? el.checked : el.value;
      state.lastEdited = "form";
      state.activeExample = null;
      state.errors = [];
      $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      updateListenerHint();
      return;
    }
    if (el.id === "approver") state.approver = el.value;
    if (el.id === "approver-role") state.approverRole = el.value;
  });

  appView.addEventListener("change", (event) => {
    const el = event.target;
    if (el.dataset && el.dataset.field) {
      const field = el.dataset.field;
      state.form[field] = el.type === "checkbox" ? el.checked : el.value;
      state.lastEdited = "form";
      state.activeExample = null;
      state.errors = [];
      $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      updateListenerHint();
      return;
    }
    if (el.id === "approver-role") state.approverRole = el.value;
    if (el.id === "ack-warnings") state.ackWarnings = el.checked;
  });

  appView.addEventListener("submit", (event) => {
    if (event.target.id === "signoff-form") handleSeal(event);
  });

  $("#records-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-history-export]");
    if (button) handleHistoryExport(button.dataset.historyExport);
  });

  window.addEventListener("afterprint", () => {
    /* 打印内容保留到下一次签核，便于浏览器直接再次打印。 */
  });
}

function init() {
  renderHeroDieline();
  renderAgentBoard();
  bindEvents();
  state.parsed = parseBrief(state.briefText);
  renderAll();
}

init();
