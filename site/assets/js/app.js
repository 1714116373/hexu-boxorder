import {createGift3D} from "./gift3d.js";
import { paperTransition } from "./unfold.js";
/**
 * 盒序 HÉXÙ · 前端交互与视图
 * 原生 ES Modules，无构建步骤、无第三方运行时、无云端请求。
 */

import { ENGINE_VERSION, buildGeometry } from "./engine.js";
import { EXAMPLES, parseBrief } from "./brief.js";
import { AGENTS, APP_VERSION, PipelineError, designSnapshot, runPipeline, sealApproval } from "./agents.js";
import {
  COST_ASSUMPTIONS,
  DEFAULT_DESIGN_OPTIONS,
  PRINT_COLOR_OPTIONS,
  RULESET_VERSION,
  STRUCTURE_LIBRARY,
  STOCK_LIBRARY,
  SURFACE_OPTIONS,
  SYSTEM_SCOPE,
  generateCandidates,
  normalizeInput,
} from "./rules.js";
import { ARTWORK_THEMES, artworkMeta, artworkSvgMarkup, getArtworkTheme } from "./artwork.js";
import { PRODUCTION_RATES, QUOTE_VERSION, estimateProduction } from "./costing.js";
import { createBox3D } from "./box3d.js";
import { createLiveBox3D } from "./live3d.js";
import { createFold3D } from "./fold3d.js";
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
const VIEW_STEP = { brief: 1, processing: 2, proposals: 2, decision: 3, handover: 4 };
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
  form: { ...DEFAULT_DESIGN_OPTIONS, ...defaultExample.fields },
  activeExample: defaultExample.id,
  lastEdited: "both",
  parsed: null,
  errors: [],
  processingEvents: [],
  run: null,
  runDirty: false,
  selectedId: null,
  previewMode: "3d",
  approver: "",
  approverRole: "设计主理人",
  ackWarnings: false,
  signoffError: "",
  isSealing: false,
  approval: null,
  history: loadHistory(),
  refineOpen: false,
  voiceListening: false,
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
   首屏 3D 成果、签核记录弹层与实时形体
   ———————————————————————————————————————————————————————————————— */

let hero3dController = null;

function mountHeroShowcase() {
  const mount = $("#hero-3d");
  if (!mount) return;
  try {
    const input = normalizeInput({ ...DEFAULT_DESIGN_OPTIONS, ...defaultExample.fields });
    const candidates = generateCandidates(input);
    const candidate = candidates.find((c) => c.tierId === "strong") || candidates[0];
    hero3dController = createBox3D(mount, candidate, input, { hero: true, autoOpen: true });
    if (!hero3dController) {
      mount.dataset.threeState = "fallback";
      mount.innerHTML = `<div class="hero-3d-fallback">${svgMarkup(candidate.geometry, { input, candidate, includeLabels: false, standalone: false, palette: SVG_PALETTE, idSuffix: "Hero" })}</div>`;
    }
  } catch (error) {
    mount.dataset.threeState = "error";
    mount.dataset.threeError = String(error.message || error);
  }
}

let briefPreviewFrame = 0;
let brief3dController = null;
let brief3dTimer = 0;
let lastBrief3dAt = 0;

function briefPreviewModel() {
  try {
    const input = normalizeInput({ ...DEFAULT_DESIGN_OPTIONS, ...state.form });
    const dimsOk = ["L", "W", "H"].every((k) => Number.isFinite(input[k]) && input[k] >= SYSTEM_SCOPE[k].min && input[k] <= SYSTEM_SCOPE[k].max);
    if (!dimsOk) return null;
    const candidates = generateCandidates(input);
    return { input, candidate: candidates.find((c) => c.tierId === "balanced") || candidates[0] };
  } catch {
    return null;
  }
}

function liveBriefPreviewMarkup() {
  const model = briefPreviewModel();
  if (!model) return `<div class="brief-preview-empty"><span>↔</span><p>填好 L / W / H，这里会立刻显示真实展开形体。</p></div>`;
  try {
    const { input, candidate } = model;
    const stock = STOCK_LIBRARY[input.stockTone] || STOCK_LIBRARY.white;
    const structure = STRUCTURE_LIBRARY[input.styleId] || STRUCTURE_LIBRARY.rte;
    const svg = svgMarkup(candidate.geometry, { input, candidate, includeLabels: false, standalone: false, palette: SVG_PALETTE, idSuffix: "BriefLive" });
    return `<div class="brief-preview-svg">${svg}</div>
      <dl class="brief-preview-meta">
        <div><dt>模板</dt><dd>${esc(structure.shortName)}</dd></div>
        <div><dt>设计内尺寸</dt><dd>${fmt(candidate.inside.L)} × ${fmt(candidate.inside.W)} × ${fmt(candidate.inside.H)} mm</dd></div>
        <div><dt>纸板</dt><dd>${esc(stock.shortName)} · ${candidate.material.gsm} g/m² · ${fmt(candidate.material.caliperMm, 2)} mm</dd></div>
        <div><dt>展开外廓</dt><dd>${fmt(candidate.geometry.bounds.width)} × ${fmt(candidate.geometry.bounds.height)} mm</dd></div>
      </dl>`;
  } catch {
    return `<div class="brief-preview-empty"><span>↔</span><p>调整尺寸或模板后，实时形体将在这里重绘。</p></div>`;
  }
}

function updateBriefLivePreview() {
  const mount = $("#brief-live-preview");
  if (!mount) return;
  mount.innerHTML = liveBriefPreviewMarkup();
  const model = briefPreviewModel();
  if (model) {
    mount.dataset.inside = `${fmt(model.candidate.inside.L)} × ${fmt(model.candidate.inside.W)} × ${fmt(model.candidate.inside.H)}`;
    mount.dataset.outline = `${fmt(model.candidate.geometry.bounds.width)} × ${fmt(model.candidate.geometry.bounds.height)}`;
    mount.dataset.paper = `${model.candidate.material.stock === "kraft" ? "牛皮卡" : "白卡"} · ${model.candidate.material.gsm} g/m² · ${fmt(model.candidate.material.caliperMm, 2)} mm`;
  } else {
    delete mount.dataset.inside; delete mount.dataset.outline; delete mount.dataset.paper;
  }
}

function disposeBrief3D() {
  clearTimeout(brief3dTimer);
  brief3dTimer = 0;
  if (brief3dController) {
    try { brief3dController.dispose(); } catch { /* DOM 已被替换，忽略 */ }
    brief3dController = null;
  }
}

function updateBriefLive3D() {
  if (!brief3dController) return;
  const model = briefPreviewModel();
  if (!model) return;
  try { brief3dController.update(model.candidate, model.input); } catch (error) { brief3dController?.dispose?.(); brief3dController = null; const mount = $("#brief-live-3d"); if (mount) { mount.dataset.live3d = "error"; mount.innerHTML = `<p class="live3d-fallback">3D 草模暂不可用：调整 L/W/H 后重试；2D 刀模仍会实时更新。</p>`; } }
}

function mountBriefLive3D() {
  disposeBrief3D();
  disposeFold3D();
  const mount = $("#brief-live-3d");
  if (!mount) return;
  if (!briefPreviewModel()) { mount.innerHTML = `<div class="live3d-empty"><span>3D</span><small>填好尺寸，这里同步安装模型</small></div>`; return; }
  try {
    brief3dController = createLiveBox3D(mount);
  } catch (error) {
    mount.dataset.live3d = "error";
    mount.dataset.live3dError = String(error.message || error);
    brief3dController = null;
  }
  if (!brief3dController) {
    mount.innerHTML = `<p class="live3d-fallback">当前浏览器未启用 WebGL；2D 工程刀模仍会实时更新，正式生成后可查看外观稿。</p>`;
    return;
  }
  updateBriefLive3D();
}

function scheduleBriefPreview() {
  if (briefPreviewFrame) return;
  briefPreviewFrame = requestAnimationFrame(() => {
    briefPreviewFrame = 0;
    updateBriefLivePreview();
  });
  // 3D 重建纹理比重绘 SVG 昂贵，约 60ms 一次；拖动中持续尾随刷新，不饿死也不卡手。
  if (!brief3dTimer) {
    brief3dTimer = setTimeout(() => {
      brief3dTimer = 0;
      lastBrief3dAt = performance.now();
      updateBriefLive3D();
    }, Math.max(0, 60 - (performance.now() - lastBrief3dAt)));
  }
}

function renderAgentBoard() {
  const board = $("#agent-board");
  if (!board) return;
  board.innerHTML = AGENTS.map(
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
          <p>${esc(c.styleName || "反插管式折叠盒")} · ${esc(c.tierName)} · ${esc(c.materialName)} · 内尺寸 ${c.inside.L}×${c.inside.W}×${c.inside.H} mm · ${s.input.quantity} 只</p>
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
    processing: "工具链计算中",
    proposals: "方案已生成 · 可停留查看",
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
    : "盒序 HÉXÙ｜包装设计助手 · 折叠纸盒设计";
}

/* ————————————————————————————————————————————————————————————————
   Step 01 · 需求简报
   ———————————————————————————————————————————————————————————————— */

function listenerHintMarkup() {
  if (state.lastEdited === "form") {
    return `<span class="hint-orb">${ICON.spark}</span><span><strong>已按当前参数计算</strong>　刀模与 3D 已更新；想从文字重算，再点一次生成。</span>`;
  }
  const parsed = state.parsed || parseBrief(state.briefText);
  if (!String(state.briefText || "").trim()) {
    return `<span class="hint-orb">${ICON.spark}</span><span>写一句需求，或选个案例。右侧可直接拖尺寸、换纸张。</span>`;
  }
  if (!parsed.recognized.length) {
    return `<span class="hint-orb">${ICON.spark}</span><span>还没有读到明确字段。试试“品牌「…」、一款「…」、78×52×82 mm、320 g、300 盒、易碎、已配内衬”这样的表述。</span>`;
  }
  const labels = parsed.recognized.map((item) => item.label).join(" · ");
  const notes = parsed.notes.length ? `<span class="hint-note">${parsed.notes.length} 条说明</span>` : "";
  return `<span class="hint-orb">${ICON.spark}</span><span><strong>已识别 ${parsed.recognized.length} 项</strong>　${esc(labels)} ${notes}</span>`;
}

function updateListenerHint() {
  const hint = $("#listener-hint");
  if (hint) hint.innerHTML = listenerHintMarkup();
}

function briefTemplate() {
  const f = state.form;
  const selectedStructure = STRUCTURE_LIBRARY[f.styleId] || STRUCTURE_LIBRARY.rte;
  const selectedTheme = ARTWORK_THEMES[f.artworkTheme] || ARTWORK_THEMES.songyan;
  const currentColors = String(f.printColors ?? DEFAULT_DESIGN_OPTIONS.printColors);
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
      <div class="scope-stamp"><span>当前盒型家族</span><strong>${esc(selectedStructure.code)}<small>${esc(selectedStructure.name)}</small></strong></div>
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
          <div class="field field-span structure-field">
            <span class="field-label">盒型模板 <small>选模板 → 重新推导整套几何与规则</small></span>
            <div class="structure-picker" role="radiogroup" aria-label="盒型模板">
              ${Object.values(STRUCTURE_LIBRARY).map((s) => `<label class="structure-option ${f.styleId === s.id ? "is-selected" : ""}">
                <input type="radio" name="styleId" data-field="styleId" value="${s.id}" ${f.styleId === s.id ? "checked" : ""} />
                <span class="structure-glyph">${esc(s.code)}</span>
                <span class="structure-copy"><strong>${esc(s.shortName)}<em>${esc(s.bestFor)}</em></strong><small>${esc(s.tagline)}</small><p>${esc(s.description)}</p></span>
              </label>`).join("")}
            </div>
          </div>
          <div class="field-span craft-fieldset">
            <label class="field"><span class="field-label">纸张 / 质感</span><select id="field-stock" data-field="stockTone">${Object.values(STOCK_LIBRARY).map((s) => `<option value="${s.id}" title="${esc(s.description)}" ${f.stockTone === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
            <label class="field"><span class="field-label">印刷色数</span><select id="field-print-colors" data-field="printColors">${PRINT_COLOR_OPTIONS.map((o) => `<option value="${o.value}" ${String(o.value) === currentColors ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>
            <label class="field"><span class="field-label">印刷面数</span><select id="field-print-sides" data-field="printSides"><option value="1" ${Number(f.printSides) !== 2 ? "selected" : ""}>单面印刷（常规）</option><option value="2" ${Number(f.printSides) === 2 ? "selected" : ""}>双面印刷</option></select></label>
            <label class="field"><span class="field-label">表面处理</span><select id="field-finish" data-field="surfaceFinish">${SURFACE_OPTIONS.map((o) => `<option value="${o.id}" ${f.surfaceFinish === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label>
          </div>
          <div class="field field-span theme-field">
            <span class="field-label">CMF 外观主题 <small>同步到 3D 预览与印刷外观稿；色数为 0 时按素盒显示</small></span>
            <div class="theme-picker ${currentColors === "0" ? "is-disabled" : ""}" role="radiogroup" aria-label="CMF 外观主题">
              ${Object.values(ARTWORK_THEMES).map((t) => `<label class="theme-option" style="--sw-surface:${t.surface};--sw-alt:${t.surfaceAlt};--sw-accent:${t.accent};--sw-paper:${t.paper}">
                <input type="radio" name="artworkTheme" data-field="artworkTheme" value="${t.id}" ${(f.artworkTheme || "songyan") === t.id ? "checked" : ""} />
                <span class="theme-chips" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                <span class="theme-copy"><strong>${esc(t.name)}</strong><small>${esc(t.family)}</small></span>
              </label>`).join("")}
            </div>
            <p class="field-hint">当前：${esc(selectedTheme.name)}。这是用于方案沟通的 RGB 概念稿，不等于印厂 CMYK 分色文件。</p>
          </div>
        </div>
        <div class="form-footnote"><span class="dot"></span>生成时会自动加装配余量；纸张克重/卡尺/参考价与全部工厂费率均为透明示例假设，须以供应商报价单替换。</div>
      </section>
    </div>
    ${errorBox}
    <div class="brief-submit-row">
      <p class="scope-line"><strong>本版适用边界</strong>　单件毛重 1–1000 g；L 30–240、W 20–160、H 25–300 mm；支持五种盒型，仍是打样讨论稿，不替代工厂承重、跌落与合规测试。</p>
      <button class="btn btn-primary btn-large" type="button" data-action="run">启动协同设计 ${ICON.arrow}</button>
    </div>
  </div>`;
}

/* ————————————————————————————————————————————————————————————————
    Step 02 · 本地工具链运行态
   ———————————————————————————————————————————————————————————————— */

/**
 * v2.1 · 打开即用工作台：自然语言/语音是第一入口，实时形体在旁，
 * 案例卡片直接载入，结构化字段折叠为“精修参数”。长说明已移至 help.html。
 */
function workspaceBriefTemplate() {
  const f = state.form;
  const selectedStructure = STRUCTURE_LIBRARY[f.styleId] || STRUCTURE_LIBRARY.rte;
  const selectedTheme = ARTWORK_THEMES[f.artworkTheme] || ARTWORK_THEMES.songyan;
  const currentColors = String(f.printColors ?? DEFAULT_DESIGN_OPTIONS.printColors);
  const selectedStock = STOCK_LIBRARY[f.stockTone] || STOCK_LIBRARY.white;
  const activeEx = EXAMPLES.find((ex) => ex.id === state.activeExample);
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
  const sliderRow = (key, symbol, label, min, max, step, fallback, unit = "mm") => {
    const raw = f[key];
    const num = Number(raw);
    const rangeValue = String(raw ?? "").trim() !== "" && Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : fallback;
    const id = key === "weightG" ? "weight" : key;
    return `<div class="slider-row">
      <span class="slider-name"><b>${symbol}</b><small>${label}</small></span>
      <input id="range-${key}" class="parameter-range" data-range-for="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${rangeValue}" aria-label="${label} 滑块" />
      <span class="slider-number"><input id="field-${id}" data-field="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${esc(raw ?? "")}" aria-label="${label} 精确输入" /><i>${unit}</i></span>
    </div>`;
  };
  const actions = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="2.5" width="6" height="10" rx="3"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v3M7 18h6"/></svg>`;

  return `<div class="view view-brief view-brief-v21">
    <div class="brief-hero-line">
      <div><span class="view-kicker">第 1 步 · 需求</span><h3>要装什么？说一句就行。</h3></div>
      <span class="brief-ease-badge"><i></i>本地计算</span>
    </div>
    ${errorBox}
    ${state.run && !state.runDirty ? `<div class="resume-run-bar"><span><i></i>已有一份生成好的方案，可继续查看；需要修改就拖右侧参数或改文字，再重新生成。</span><button class="btn btn-outline-strong btn-small" type="button" data-action="go-proposals">返回刚才的方案 →</button></div>` : ""}
    <div class="brief-primary">
      <section class="panel brief-nlp" aria-labelledby="nlp-title">
        <div class="panel-head">
          <div><span class="overline">需求</span><label class="panel-title" id="nlp-title" for="brief-text">一句话需求</label></div>
          <button class="voice-btn ${state.voiceListening ? "is-listening" : ""}" id="voice-brief-btn" type="button" data-action="voice-brief" aria-pressed="${state.voiceListening}" title="使用浏览器自带语音识别（可能依赖浏览器厂商的服务）；不支持时请用文字或案例。">${actions}<span id="voice-label">${state.voiceListening ? "正在听…" : "语音输入"}</span></button>
        </div>
        <div class="textarea-wrap">
          <textarea id="brief-text" name="briefText" rows="5" spellcheck="false" placeholder="例如：为品牌「山见」做一款易碎品的小纸盒，78×52×82 mm，320 g，300 盒，已有内衬……">${esc(state.briefText)}</textarea>
          <span class="textarea-corner" aria-hidden="true">✎</span>
        </div>
        <div class="live-hint" id="listener-hint" aria-live="polite">${listenerHintMarkup()}</div>
        <div class="brief-nlp-actions">
          <button class="btn btn-primary btn-large" type="button" data-action="run-from-text">生成三套方案 ${ICON.arrow}</button>
          <button class="btn btn-quiet btn-small" type="button" data-action="parse-brief">只填入参数</button>
        </div>
        <p class="voice-privacy">语音由浏览器识别，可能联网；其余计算在本机完成。</p>
      </section>
      <aside class="panel brief-live" aria-label="实时形体预览">
        <div class="brief-live-head"><div><span class="overline">实时预览</span><h4>拖一下，刀模和 3D 一起变。</h4></div><span class="live-preview-badge">2D + 3D</span></div>
        <div class="live-pair">
          <section class="live-pane live-pane-2d" aria-label="2D 实时展开刀模">
            <div class="live-pane-top"><span>展开刀模</span><small>实时重算</small></div>
            <div id="brief-live-preview" class="brief-live-preview" aria-live="polite"></div>
          </section>
          <section class="live-pane live-pane-3d" aria-label="3D 实时草模">
            <div class="live-pane-top"><span>3D 草模</span><small>可拖动旋转</small></div>
            <div id="brief-live-3d" class="brief-live3d-mount" data-live3d="loading"></div>
          </section>
        </div>
        <div class="live-quick-row">
          <span class="live-quick-label">纸张</span>
          <div class="quick-toggle" role="group" aria-label="纸张快捷切换">
            <button type="button" data-action="quick-stock" data-value="white" class="${f.stockTone === "white" ? "is-active" : ""}" aria-pressed="${f.stockTone === "white"}">${esc(STOCK_LIBRARY.white.shortName)}</button>
            <button type="button" data-action="quick-stock" data-value="kraft" class="${f.stockTone === "kraft" ? "is-active" : ""}" aria-pressed="${f.stockTone === "kraft"}">${esc(STOCK_LIBRARY.kraft.shortName)}</button>
          </div>
          <span class="live-quick-note">拖尺寸滑块或换纸，2D 刀模与右侧 3D 草模同时更新</span>
        </div>
        <div class="slider-list live-slider-list">
          ${sliderRow("L", "L", "正面宽", SYSTEM_SCOPE.L.min, SYSTEM_SCOPE.L.max, 1, 80)}
          ${sliderRow("W", "W", "侧宽 / 深", SYSTEM_SCOPE.W.min, SYSTEM_SCOPE.W.max, 1, 50)}
          ${sliderRow("H", "H", "高", SYSTEM_SCOPE.H.min, SYSTEM_SCOPE.H.max, 1, 60)}
          ${sliderRow("weightG", "g", "单件毛重", 1, 1000, 1, 300, "g")}
        </div>
        <p class="brief-live-note">草模只示意尺寸与外观；正式方案会比较三档材质与余量。</p>
      </aside>
    </div>
    <section class="panel brief-cases" id="cases-anchor" aria-labelledby="cases-title">
      <div class="brief-cases-head"><div><span class="overline">从案例开始</span><h4 id="cases-title">选一个相近的，直接改。</h4></div><span class="cases-count">${EXAMPLES.length} 个案例</span></div>
      <div class="example-grid example-grid-rich">${examples}</div>
    </section>
    <details class="panel refine-panel" id="refine-panel" ${state.refineOpen ? "open" : ""}>
      <summary>
        <span class="refine-summary-main"><span class="overline">更多设置</span><strong>精修参数</strong><small>盒型 · 纸张 · 印刷 · 外观</small></span>
        <span class="refine-summary-meta">${selectedStructure.shortName} · ${esc(selectedStock.shortName)} · ${esc(selectedTheme.name)} <b>展开精修</b></span>
      </summary>
      <div class="refine-body">
        <div class="refine-origin">${activeEx ? `来自案例「${esc(activeEx.label)}」。修改后就是你的版本，原案例不变。` : "自定义设计"}</div>
        <div class="form-grid">
          <label class="field"><span class="field-label">品牌 <small>选填</small></span><input id="field-brand" data-field="brand" type="text" maxlength="24" autocomplete="off" value="${esc(f.brand)}" placeholder="例如：山见" /></label>
          <label class="field"><span class="field-label">产品名称</span><input id="field-product" data-field="productName" type="text" maxlength="40" autocomplete="off" value="${esc(f.productName)}" placeholder="例如：雪松香薰蜡烛" /></label>
          <div class="field quantity-field"><span class="field-label">预计批量</span><span class="input-unit"><input id="field-qty" data-field="quantity" type="number" inputmode="numeric" min="1" max="50000" step="1" value="${esc(f.quantity)}" /><i>只 / 盒</i></span><div class="quantity-chips">${[100, 300, 500, 1000, 5000].map((n) => `<button type="button" data-action="set-quantity" data-value="${n}" class="${Number(f.quantity) === n ? "is-active" : ""}">${n}</button>`).join("")}</div></div>
          <div class="field-span toggle-grid">
            <label class="toggle-card"><input type="checkbox" id="field-fragile" data-field="fragile" ${f.fragile ? "checked" : ""} /><span class="toggle-track"><i></i></span><span class="toggle-copy"><strong>内容物易碎</strong><small>玻璃、陶瓷等怕磕碰的产品</small></span></label>
            <label class="toggle-card"><input type="checkbox" id="field-liner" data-field="hasLiner" ${f.hasLiner ? "checked" : ""} /><span class="toggle-track"><i></i></span><span class="toggle-copy"><strong>已有内衬 / 内托</strong><small>仅指缓冲内衬，不等同抽屉盒内托</small></span></label>
          </div>
          <div class="field field-span structure-field">
            <span class="field-label">盒型模板 <small>选模板 → 重新推导整套几何与规则</small></span>
            <div class="structure-picker" role="radiogroup" aria-label="盒型模板">
              ${Object.values(STRUCTURE_LIBRARY).map((s) => `<label class="structure-option ${f.styleId === s.id ? "is-selected" : ""}">
                <input type="radio" name="styleId" data-field="styleId" value="${s.id}" ${f.styleId === s.id ? "checked" : ""} />
                <span class="structure-glyph">${esc(s.code)}</span>
                <span class="structure-copy"><strong>${esc(s.shortName)}<em>${esc(s.bestFor)}</em></strong><small>${esc(s.tagline)}</small><p>${esc(s.description)}</p></span>
              </label>`).join("")}
            </div>
          </div>
          <div class="field-span craft-fieldset">
            <label class="field"><span class="field-label">纸张 / 质感</span><select id="field-stock" data-field="stockTone">${Object.values(STOCK_LIBRARY).map((s) => `<option value="${s.id}" title="${esc(s.description)}" ${f.stockTone === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
            <label class="field"><span class="field-label">印刷色数</span><select id="field-print-colors" data-field="printColors">${PRINT_COLOR_OPTIONS.map((o) => `<option value="${o.value}" ${String(o.value) === currentColors ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>
            <label class="field"><span class="field-label">印刷面数</span><select id="field-print-sides" data-field="printSides"><option value="1" ${Number(f.printSides) !== 2 ? "selected" : ""}>单面印刷</option><option value="2" ${Number(f.printSides) === 2 ? "selected" : ""}>双面印刷</option></select></label>
            <label class="field"><span class="field-label">表面处理</span><select id="field-finish" data-field="surfaceFinish">${SURFACE_OPTIONS.map((o) => `<option value="${o.id}" ${f.surfaceFinish === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label>
          </div>
          <div class="field field-span theme-field">
            <span class="field-label">CMF 外观主题 <small>同步到 3D 与印刷外观稿；色数为 0 时按素盒显示</small></span>
            <div class="theme-picker ${currentColors === "0" ? "is-disabled" : ""}" role="radiogroup" aria-label="CMF 外观主题">
              ${Object.values(ARTWORK_THEMES).map((t) => `<label class="theme-option" style="--sw-surface:${t.surface};--sw-alt:${t.surfaceAlt};--sw-accent:${t.accent};--sw-paper:${t.paper}">
                <input type="radio" name="artworkTheme" data-field="artworkTheme" value="${t.id}" ${(f.artworkTheme || "songyan") === t.id ? "checked" : ""} />
                <span class="theme-chips" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                <span class="theme-copy"><strong>${esc(t.name)}</strong><small>${esc(t.family)}</small></span>
              </label>`).join("")}
            </div>
            <p class="field-hint">当前：${esc(selectedTheme.name)}。这是用于方案沟通的 RGB 概念稿，不等于印厂 CMYK 分色文件。</p>
          </div>
        </div>
        <div class="refine-foot">
          <p class="scope-line"><strong>边界</strong>　单件毛重 1–1000 g；L 30–240、W 20–160、H 25–300 mm；RTE / 抽屉礼盒均为打样讨论级参数模型，生产前须工程复核。</p>
          <button class="btn btn-primary btn-large" type="button" data-action="run">按精修参数生成 ${ICON.arrow}</button>
        </div>
      </div>
    </details>
  </div>`;
}

function processingTemplate() {
  const cards = AGENTS.map(
    (agent) => `<li class="pipeline-agent is-idle" data-agent-card="${agent.id}">
      <div class="pa-top"><span class="pa-order">${agent.order}</span><span class="pa-state"><i></i><span data-agent-status>待命</span></span></div>
      <div class="pa-glyph" aria-hidden="true">${esc(agent.name.slice(0, 1))}</div>
      <h4>${agent.name}<small>${agent.title}</small></h4>
      <p class="pa-summary" data-agent-summary></p>
    </li>`
  ).join("");
  return `<div class="view view-processing">
    <div class="view-intro processing-intro">
      <div>
        <span class="view-kicker">正在生成</span>
        <h3>正在生成三套方案。</h3>
        <p>需求、结构、核价、校验依次完成，每一步都会留在运行记录里。</p>
      </div>
      <div class="processing-meter"><span class="meter-ring" aria-hidden="true"></span><div><strong>本地处理会话</strong><small>不调用任何云端 API</small></div></div>
    </div>
    <div class="processing-body">
      <ol class="pipeline">${cards}</ol>
      <div class="processing-log">
        <div class="log-head"><span>实时运行轨迹 <small>LIVE TRACE</small></span><span class="mono" id="processing-runid">INITIALIZING…</span></div>
        <div class="log-list" id="processing-log-list"><p class="log-empty">运行会话已建立，等待第一个工具…</p></div>
      </div>
      <div class="processing-foot-row"><p class="processing-foot"><span class="pulse-dot"></span>所有计算都在本机完成。完成后会停在「看方案」。</p><button class="btn btn-quiet btn-small" type="button" data-action="cancel-processing">← 取消并返回</button></div>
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
  const prod = c.production?.feasible ? c.production : null;
  const selected = selectedId === c.id;
  const status = STATUS_META[c.validation.decision === "ready" ? "pass" : c.validation.decision === "review" ? "warn" : "veto"];
  const shownCost = prod ? prod.totalCny : plan?.materialCostCny || 0;
  const costPct = maxCost > 0 ? Math.max(9, Math.round((shownCost / maxCost) * 100)) : 0;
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
      <div><dt>印刷 / 表面</dt><dd>${prod ? esc(prod.colorLabel) : "—"}<small>${prod ? `${prod.sides} 面 · ${esc(prod.finishLabel)}` : "未核价"}</small></dd></div>
      <div><dt>综合成本估算</dt><dd>${prod ? money(prod.totalCny) : plan ? money(plan.materialCostCny) : "—"}<small>${prod ? `约 ${money(prod.unitTotalCny, prod.unitTotalCny < 1 ? 3 : 2)} / 只 · ${esc(prod.recommendedPrintLabel)}` : "未核价"}</small></dd></div>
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
  if (state.previewMode === "fold") return `<div class="fold-mount" id="fold3d-mount"></div>`;
  if (state.previewMode === "3d") return `<div class="three-mount" id="box3d-mount" data-three-mount></div>`;
  if (state.previewMode === "artwork") return `<div class="artwork-preview" id="artwork-preview">${artworkSvgMarkup(c.geometry, c, input)}</div>`;
  return svgMarkup(c.geometry, { input, candidate: c, includeLabels: true, standalone: false, palette: SVG_PALETTE, idSuffix: suffix });
}

let box3dController = null;
let fold3dController = null;

function disposeBox3D() {
  if (box3dController) {
    try { box3dController.dispose(); } catch { /* 已被 DOM 移除，忽略 */ }
    box3dController = null;
  }
}

function disposeFold3D() {
  if (fold3dController) {
    try { fold3dController.dispose(); } catch { /* DOM 已被替换，忽略 */ }
    fold3dController = null;
  }
}

function mountActivePreview() {
  disposeBox3D();
  disposeFold3D();
  if (!["3d", "fold"].includes(state.previewMode) || !state.run) return;
  let c = null;
  if (state.view === "proposals" || state.view === "decision") c = state.run.candidates.find((item) => item.id === state.selectedId);
  else if (state.view === "handover" && state.approval) c = state.run.candidates.find((item) => item.id === state.approval.designSnapshot.candidate.id);
  if (!c) return;
  if (state.previewMode === "fold") {
    const mount = $("#fold3d-mount");
    if (!mount) return;
    try { fold3dController = createFold3D(mount, c, state.run.input, { autoPlay: false }); }
    catch (error) { mount.dataset.foldState = "error"; mount.dataset.foldError = String(error.message || error); fold3dController = null; }
    if (!fold3dController) mount.innerHTML = `<div class="three-fallback">${isometricSvg(c, state.run.input, "FoldFallback")}<p>当前浏览器未启用 WebGL，已回退为成型示意；折叠演示需要 WebGL。</p></div>`;
    return;
  }
  const mount = $("#box3d-mount");
  if (!mount) return;
  try {
    box3dController = createBox3D(mount, c, state.run.input);
  } catch (error) {
    mount.dataset.threeState = "error";
    mount.dataset.threeError = String(error.message || error);
    box3dController = null;
  }
  if (!box3dController) {
    const fallback = c.geometry.gift || c.geometry.style === "DRW"
      ? artworkSvgMarkup(c.geometry, c, state.run.input)
      : isometricSvg(c, state.run.input, "Fallback");
    mount.innerHTML = `<div class="three-fallback">${fallback}<p>当前浏览器未启用 WebGL，已回退为平面外观示意；几何、核价与文件导出不受影响。</p></div>`;
  }
}

function previewTabsMarkup() {
  const modes = [["dieline", "展开刀模"], ["fold", "折叠过程"], ["3d", "3D 预览"], ["artwork", "印刷外观稿"]];
  return `<div class="segmented segmented-preview" role="tablist" aria-label="预览方式">${modes.map(([id, label]) => `<button type="button" role="tab" aria-selected="${state.previewMode === id}" class="${state.previewMode === id ? "is-active" : ""}" data-action="set-preview" data-mode="${id}">${label}</button>`).join("")}</div>`;
}

function previewModeClass() {
  return ["3d", "fold", "artwork", "iso"].includes(state.previewMode) ? `is-${state.previewMode}` : "";
}

function previewCaptionMarkup() {
  if (state.previewMode === "fold") {
    const style = state.run?.candidates.find((c) => c.id === state.selectedId)?.geometry.style || state.run?.candidates?.[0]?.geometry.style;
    if(["LID","GAT","GBL"].includes(style))return '<span class="caption-note">沿压痕组装 · 可拖动进度条</span>';
    if(["RND","HEX","OCT"].includes(style))return '<span class="caption-note">罐盖从上方落下并套合 · 可拖动进度条</span>';
    return style === "DRW"
      ? `<span class="legend-item"><i class="legend-dot three"></i>双件套合演示</span><span class="legend-item">外袖 + 内托 · 可暂停/拖进度</span><span class="legend-item">自动只播一次</span><span class="caption-note">抽屉礼盒演示内托推入外袖的装配关系；不是折盒机运动学。</span>`
      : `<span class="legend-item"><i class="legend-dot three"></i>从平面到 3D · 13部件</span><span class="legend-item">四壁+粘口 / 4片防尘翼 / 上下盖 / 上下插舌</span><span class="legend-item">可暂停/拖进度</span><span class="caption-note">四壁与粘口折成盒管 → 底防尘翼内折、底插舌相对底盖预折 → 底盖带着插舌合拢 → 顶防尘翼内折、顶插舌相对上盖预折 → 上盖带着插舌合拢 → 盒子落桌成型。插舌先折、盖板后合，按真实刀模部件铰接；非完整糊盒机运动学。</span>`;
  }
  if (state.previewMode === "3d") return `<span class="legend-item"><i class="legend-dot three"></i>拖动旋转</span><span class="legend-item">开合可暂停在任意角度</span><span class="legend-item">方向键 / 空格 / O</span><span class="caption-note">按真实内尺寸与 CMF 生成 · 内容物为占位体，只用于看装载关系 · 外观不等同实物色样。</span>`;
  if (state.previewMode === "artwork") return `<span class="legend-item"><i class="legend-line cut"></i>刀模叠对</span><span class="legend-item">RGB 概念稿</span><span class="caption-note">${esc(getArtworkTheme(state.run?.input?.artworkTheme, state.run?.input?.stockTone, state.run?.input?.printColors).name)} · 非 CMYK 分色/专色 RIP 文件；正式印刷须确认出血、色样与叠印。</span>`;
  if (state.previewMode === "iso") return `<span class="caption-note">成型示意仅用于方案沟通，不作为尺寸、结构或印刷依据。</span>`;
  return `<span class="legend-item"><i class="legend-line cut"></i>切割线 CUT</span><span class="legend-item"><i class="legend-line crease"></i>压痕线 CREASE</span><span class="legend-item"><i class="legend-swatch glue"></i>上胶粘口</span><span class="caption-note">实算矢量图 · 单位 mm · 已按纸板厚度补偿。</span>`;
}

function productionPanel(c) {
  const p = c.production;
  if (!p?.feasible) {
    return `<section class="panel production-panel" aria-label="完整成本核价" data-testid="production-panel"><div class="panel-head compact"><div><span class="overline">核价估算</span><h4 class="panel-title">当前方案暂时无法核价。</h4></div></div><p class="production-unavailable">${esc(p?.reason || c.cost?.reason || "主材排版不可行，请调整尺寸或盒型。")}</p></section>`;
  }
  const routeFor = (id) => p.printRoutes.find((r) => r.route === id);
  const digital = routeFor("digital");
  const offset = routeFor("offset");
  const routeCard = (route, name, note) => {
    const active = p.recommendedPrintRoute === route;
    return `<div class="route-card ${active ? "is-winner" : ""}">
      <div class="route-top"><strong>${name}</strong>${active ? `<span class="route-tag">本批推荐</span>` : `<span class="route-tag muted">备选</span>`}</div>
      <span class="route-price">${money(p.colors === 0 ? 0 : route === "digital" ? digital.totalCny : offset.totalCny)}</span>
      <small>${note}</small>
    </div>`;
  };
  return `<section class="panel production-panel" aria-label="完整成本核价" data-testid="production-panel">
    <div class="production-head">
      <div><span class="overline">核价估算 · ${esc(QUOTE_VERSION)}</span><h4>完整核价估算</h4><p>主材、印刷、表面、模切、糊盒、打样逐项列出。按当前批量比较数码与胶印；费率为示例，不是供应商报价。</p></div>
      <div class="production-total"><span>本批综合估算</span><strong>${money(p.totalCny)}</strong><small>${p.quantity} 只 · 单只约 ${money(p.unitTotalCny, p.unitTotalCny < 1 ? 3 : 2)}</small></div>
    </div>
    <div class="production-chips">
      <span><i></i>推荐 ${esc(p.recommendedPrintLabel)}</span>
      <span>用纸 ${p.sheets} 张</span>
      <span>一次性投入 ${money(p.oneTimeCny)}</span>
      <span>经常性成本约 ${money(p.unitRecurringCny, p.unitRecurringCny < 1 ? 3 : 2)}/只</span>
    </div>
    <div class="production-grid">
      <div class="cost-breakdown">
        <h5>成本拆解 <small>按本批 ${p.quantity} 只估算</small></h5>
        <ol class="cost-lines">
          ${p.lines.map((line) => `<li class="cost-line cost-${line.key}">
            <div class="cost-line-top"><strong>${esc(line.label)}</strong><span>${money(line.amountCny)}<small>${fmt(p.sharesPct[line.key], 1)}%</small></span></div>
            <div class="cost-meter" aria-hidden="true"><i style="--share:${Math.min(100, Math.max(2, p.sharesPct[line.key]))}%"></i></div>
            <p>${esc(line.note)}</p>
          </li>`).join("")}
        </ol>
      </div>
      <div class="print-compare">
        <h5>印刷路线比选 <small>${esc(p.colorLabel)} × ${p.sides} 面</small></h5>
        ${p.colors === 0 ? `<div class="no-print-note">本方案为素盒：不印刷，仅发生主材、模切、糊盒与打样费用。</div>` : `<div class="route-grid">${routeCard("digital", "数码印刷", `开机 ¥${PRODUCTION_RATES.digital.setupCny} · 按张计费，无印版`)}${routeCard("offset", "胶印", `制版+校准 ¥${PRODUCTION_RATES.offset.plateCnyPerColorSide + PRODUCTION_RATES.offset.makeReadyCnyPerColorSide}/色/面 · 走量更省`)}</div>
        <p class="route-saving"><strong>本批推荐 ${esc(p.recommendedPrintLabel)}</strong>：印刷费 ${money(p.printCostCny)}，比另一条路线${p.printCostCny <= p.otherPrintCostCny ? "少" : "多"} ${money(p.printSavingsCny)}。${p.breakEven ? `适合继续走量的平衡点：${esc(p.breakEven.note)}` : ""}</p>`}
        <div class="production-split">
          <div><small>一次性投入（本批）</small><strong>${money(p.oneTimeCny)}</strong><span>刀模、开机校准、首件打样等；换款会重新发生</span></div>
          <div><small>经常性成本（本批）</small><strong>${money(p.recurringCny)}</strong><span>约 ${money(p.unitRecurringCny, p.unitRecurringCny < 1 ? 3 : 2)}/只；随数量和工艺线性变化</span></div>
        </div>
      </div>
    </div>
    <details class="rate-details">
      <summary>查看透明核价假设（示例工厂费率，非正式报价）</summary>
      <div class="rate-grid">
        <p>${esc(p.assumptionsNote)}</p>
        <ul>
          <li><strong>数码：</strong>开机 ¥${PRODUCTION_RATES.digital.setupCny} + 每面次 ¥${PRODUCTION_RATES.digital.perSheetSideBaseCny} + 每色 ¥${PRODUCTION_RATES.digital.perSheetSidePerColorCny} × 用纸张数 × 印刷面数。</li>
          <li><strong>胶印：</strong>每色每面 CTP ¥${PRODUCTION_RATES.offset.plateCnyPerColorSide} + 校准 ¥${PRODUCTION_RATES.offset.makeReadyCnyPerColorSide}；走纸 ¥${PRODUCTION_RATES.offset.impressionCnyPerColorSheetSide}/色/面/张。</li>
          <li><strong>后道：</strong>模切刀模 ¥${PRODUCTION_RATES.die.plateCnyPerComponent}/副·件；糊盒/粘角开机 ¥${PRODUCTION_RATES.gluing.setupCnyPerComponent}/道；首件白样 ¥${PRODUCTION_RATES.sample.feeCny}/单。</li>
          <li><strong>未计入：</strong>税费、运费、内衬、加急、专色/专版、局部UV、刀模修改与实际打样差异。</li>
        </ul>
      </div>
    </details>
  </section>`;
}

function decisionTemplate(stage = "decision") {
  const isReview = stage === "proposals";
  const run = state.run;
  const { input, candidates } = run;
  const selected = candidates.find((c) => c.id === state.selectedId) || candidates[0];
  const feasible = candidates.filter((c) => c.cost.feasible);
  const maxCost = Math.max(...feasible.map((c) => c.production?.feasible ? c.production.totalCny : c.cost.plan.materialCostCny), 0);
  const checksSorted = [...selected.validation.checks]
    .map((check, index) => ({ check, index }))
    .sort((a, b) => {
      const rank = { veto: 0, warn: 1, pass: 2 };
      return rank[a.check.status] - rank[b.check.status] || a.index - b.index;
    })
    .map((entry) => entry.check);
  const plan = selected.cost.plan;
  const production = selected.production;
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

  return `<div class="view view-decision ${isReview ? "is-proposals" : "is-decide"}">
    <div class="view-intro decision-intro">
      <div>
        <span class="view-kicker">${isReview ? "第 2 步 · 看方案" : "第 3 步 · 决定"}</span>
        <h3>${isReview ? "先看方案。" : "选一套，然后签核。"}</h3>
        <p>${isReview ? "三套候选都在这里。点选切换预览，看完再进入核价与签核。" : "核对细节与核价，选定方案并填写签核人。拿不准可以退回「看方案」。"}</p>
      </div>
      <div class="run-stamp"><span>RUN ID</span><strong class="mono">${esc(run.runId)}</strong><small>${esc(product)} · ${input.quantity} 只</small></div>
    </div>
    <div class="candidate-grid" aria-label="候选方案比较">${candidates.map((c) => candidateCard(c, selected.id, maxCost)).join("")}</div>
    <div class="decision-workspace">
      <section class="panel drawing-panel" aria-label="当前方案预览">
        <div class="drawing-head">
          <div><span class="overline">当前方案</span><h4>${esc(product)} <span class="tier-inline">· ${esc(selected.styleName || "")} · ${esc(selected.tierName)}</span></h4></div>
          ${previewTabsMarkup()}
        </div>
        <div class="drawing-canvas ${previewModeClass()}" id="drawing-canvas">${preview}</div>
        <div class="drawing-caption ${previewModeClass()}">${previewCaptionMarkup()}</div>
        <dl class="metric-strip">
          <div><dt>设计内尺寸</dt><dd>${fmt(selected.inside.L)} × ${fmt(selected.inside.W)} × ${fmt(selected.inside.H)} <small>mm</small></dd></div>
          <div><dt>展开外廓</dt><dd>${fmt(selected.geometry.bounds.width)} × ${fmt(selected.geometry.bounds.height)} <small>mm</small></dd></div>
          <div><dt>盒坯面积</dt><dd>${(selected.geometry.metrics.blankAreaMm2 / 100).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} <small>cm²</small></dd></div>
          <div><dt>切割 / 压痕</dt><dd>${fmt(selected.geometry.metrics.cutLengthMm, 0)} / ${fmt(selected.geometry.metrics.creaseLengthMm, 0)} <small>mm</small></dd></div>
          <div><dt>排版方式</dt><dd>${plan?.multi ? `${plan.pieces.map((p) => `${esc(p.pieceName)} ${p.yieldPerSheet} 件/张`).join(" · ")}` : plan ? `${plan.yieldPerSheet} <small>只 / ${esc(plan.sheetName)}</small>` : "—"}</dd></div>
        </dl>
      </section>

      <aside class="panel review-panel" aria-label="独立校验结论">
        <div class="review-head">
          <div><span class="overline">规则校验</span><h4>${selected.validation.checks.length} 项检查</h4></div>
          <div class="verdict-badge verdict-${status.cls}"><span class="verdict-glyph">${status.glyph}</span><div><strong>${esc(selected.validation.statusLabel)}</strong><small>${counts.pass} 通过 · ${counts.warn} 提醒 · ${counts.veto} 否决</small></div></div>
        </div>
        <div class="review-product-line"><span>当前对象</span><strong>${esc(selected.tierName)} / ${esc(selected.material.name)}</strong><span class="status-dot ${status.cls}">${status.label}</span></div>
        <ul class="check-list">${checksSorted.map(checkItem).join("")}</ul>
      </aside>
    </div>

    ${isReview ? `<section class="panel stage-next-bar" aria-label="下一步">
      <div><span class="overline">下一步</span><h4>这套可以吗？</h4><p>当前选择：<strong>${esc(selected.tierName)}</strong>。下一步查看核价明细并签核。</p></div>
      <div class="stage-nav-actions"><button class="btn btn-quiet" type="button" data-action="go-brief">← 返回修改需求</button><button class="btn btn-primary btn-large" type="button" data-action="go-decision">进入核价与签核 ${ICON.arrow}</button></div>
    </section>` : `${productionPanel(selected)}
    <div class="stage-back-row"><button class="btn btn-quiet btn-small" type="button" data-action="go-proposals">← 返回看方案</button><button class="btn btn-quiet btn-small" type="button" data-action="go-brief">↩ 修改需求</button><span>退回不会清空当前设计；需要重新运行或重新签核时由你决定。</span></div>
    <section class="panel signoff-panel ${vetoed ? "is-blocked" : ""}" id="signoff-panel">
      <div class="signoff-copy">
        <span class="overline">人工签核</span>
        <h4>确认方案，<br />然后签核。</h4>
        <p>签核会冻结当前方案，保存设计快照、规则结论与审批人，并生成 SHA-256 指纹。</p>
        <div class="signoff-safety"><span>${ICON.shield}</span><p>${vetoed ? "当前方案已被否决，请改选。" : "需要你主动确认；签核后才会开放工程文件。"}</p></div>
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
    </section>`}
  </div>`;
}

/* ————————————————————————————————————————————————————————————————
   Step 04 · 工程交接
   ———————————————————————————————————————————————————————————————— */

function fileRows(record, c, input) {
  const stem = fileStem(input, c);
  const plan = c.cost.plan;
  const p = c.production;
  const art = artworkMeta(input);
  return [
    { kind: "dxf", tag: "DXF", accent: "red", title: "切割 / 压痕刀模", desc: "AutoCAD R12 ASCII，一刀一线；CUT 红、CREASE 蓝分层。", file: `${stem}.dxf`, action: "下载" },
    { kind: "svg", tag: "SVG", accent: "teal", title: "可编辑矢量展开图", desc: "1:1 毫米坐标；打开、标注或交给印前继续处理。", file: `${stem}.svg`, action: "下载" },
    { kind: "artwork", tag: "CMF", accent: "rose", title: "印刷外观概念稿（SVG）", desc: `${art.name}${art.plain ? " · 素盒" : ` · ${p?.colorLabel || "印刷"} · ${p?.finishLabel || ""}`}；含品牌文案、主题色与刀模叠对层。`, file: `${stem}_印刷外观稿.svg`, action: "下载" },
    { kind: "csv", tag: "CSV", accent: "gold", title: "物料 BOM 与完整核价", desc: p?.feasible ? `主材 ${p.sheets} 张；综合 ${money(p.totalCny)}，含印刷路线对比与逐项口径。` : "未排版", file: `${stem}_BOM.csv`, action: "下载" },
    { kind: "pdf", tag: "PDF", accent: "ink", title: "工程规格书、核价单与校验", desc: `含刀模、CMF 外观稿、11 条校验、完整成本拆解与签核指纹。`, file: `${stem}_规格书.pdf`, action: "打印 / 存PDF" },
    { kind: "json", tag: "JSON", accent: "plum", title: "完整签核与设计记录", desc: "设计快照、规则结论、工具链轨迹、审批人和 SHA-256。", file: `${stem}_设计记录.json`, action: "下载" },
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
  const production = c.production;
  const preview = previewMarkup(c, input, "Handover");
  const files = fileRows(record, c, input);
  const allPass = s.validation.vetoCount === 0;
  const trace = record.workflow?.trace || run.trace;
  const agentName = (id) => AGENTS.find((a) => a.id === id)?.name || id;
  const agentTitle = (id) => AGENTS.find((a) => a.id === id)?.title || "";

  return `<div class="view view-handover">
    <div class="handover-hero">
      <div class="handover-hero-main">
        <span class="view-kicker">第 4 步 · 交付</span>
        <h3>文件可以交给下一位了。</h3>
        <p>方案已由 <strong>${esc(record.approver)}</strong> 签核封存。以下文件都来自同一份设计快照。</p>
        <div class="handover-tags"><span>${ICON.check}规则校验完成</span><span>${ICON.check}人工签核完成</span><span>${ICON.check}设计指纹封存</span></div>
        <div class="handover-back"><button class="btn btn-quiet btn-small" type="button" data-action="go-decision">← 返回做决定 / 重新选择</button><button class="btn btn-quiet btn-small" type="button" data-action="go-brief">↩ 修改需求</button><span>已生成的签核记录保留在右上角「签核记录」；返回后可重新比较或再次签核。</span></div>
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
          <div><span class="overline">封存快照</span><h4>${esc(product)} <span class="tier-inline">· ${esc(c.styleName || "")} · ${esc(c.tierName)}</span></h4></div>
          ${previewTabsMarkup()}
        </div>
        <div class="drawing-canvas ${previewModeClass()}" id="drawing-canvas">${preview}</div>
        <div class="drawing-caption ${previewModeClass()}">${previewCaptionMarkup()}</div>
        <dl class="metric-strip">
          <div><dt>材质</dt><dd>${c.material.gsm} g/m² <small>${esc(c.material.stock === "kraft" ? "牛皮卡" : "白卡")} · ${fmt(c.material.caliperMm, 2)} mm</small></dd></div>
          <div><dt>内尺寸</dt><dd>${fmt(c.inside.L)} × ${fmt(c.inside.W)} × ${fmt(c.inside.H)} <small>mm</small></dd></div>
          <div><dt>展开外廓</dt><dd>${fmt(c.geometry.bounds.width)} × ${fmt(c.geometry.bounds.height)} <small>mm</small></dd></div>
          <div><dt>综合成本估算</dt><dd>${production?.feasible ? money(production.totalCny) : plan ? money(plan.materialCostCny) : "—"} <small>${production?.feasible ? `${money(production.unitTotalCny, production.unitTotalCny < 1 ? 3 : 2)}/只 · ${esc(production.recommendedPrintLabel)}` : "仅主材"}</small></dd></div>
        </dl>
      </section>

      <section class="panel package-panel" aria-label="工程文件包">
        <div class="package-head">
          <div><span class="overline">工程文件</span><h4>六类文件</h4></div>
          <span class="package-count">6 FILES</span>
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
          <span><strong>下载整套工程包</strong><small>DXF · SVG · 印刷外观稿 · CSV 核价 · JSON · 交接说明，一次打包（.zip）</small></span>
          <span class="zip-arrow">↗</span>
        </button>
        <p class="package-note"><span class="dot"></span>PDF 由浏览器“打印 → 另存为 PDF”生成；请开启背景图形以保留刀模色层。</p>
      </section>
    </div>

    <div class="handover-lower">
      <section class="panel trace-panel">
        <div class="panel-head compact"><div><span class="overline">运行记录</span><h4 class="panel-title">从需求到封存</h4></div><span class="tiny-tag">${esc(run.runId)}</span></div>
        <ol class="trace-list">
          ${trace.map((item) => `<li class="trace-item"><span class="trace-seq">${String(item.seq).padStart(2, "0")}</span><div><strong>${esc(agentName(item.agentId))}<small>${esc(agentTitle(item.agentId))}</small></strong><p>${esc(item.summary)}</p></div><span class="trace-state">${item.status === "done" ? "已交付" : esc(item.status)}</span></li>`).join("")}
        </ol>
      </section>
      <section class="panel handover-checks">
        <div class="panel-head compact"><div><span class="overline">交接备忘</span><h4 class="panel-title">签字之后，仍然要打样。</h4></div><span class="tiny-tag">${allPass ? "无否决项" : "请注意"}</span></div>
        <ul class="notes-list">
          <li><span>01</span><div><strong>这是一份打样讨论稿，不是最终生产刀版。</strong><p>纸张纹向、实际克重/厚度、模切压痕补偿、出血、印刷色序由刀模厂和印前工程师复核确认。</p></div></li>
          <li><span>02</span><div><strong>先做白样，再谈量产。</strong><p>把产品、内衬与真实包材装进去，检查开合手感、插舌松紧、压痕回弹与运输防护后再定稿。</p></div></li>
          <li><span>03</span><div><strong>成本是含工艺的透明估算，不是供应商报价。</strong><p>${production?.feasible ? `本批约 ${money(production.totalCny)}、单只约 ${money(production.unitTotalCny, 2)}；按${esc(production.colorLabel)}、${production.sides} 面、${esc(production.finishLabel)}测算，含主材 ${plan.sheetsNeeded} 张与推荐${esc(production.recommendedPrintLabel)}。` : ""}一次性投入与经常性成本已拆开；税费、运费、内衬、加急与特殊专版工艺未计，须用真实供应商报价单复核。</p></div></li>
          <li><span>04</span><div><strong>纸盒不提供缓冲，也不替代合规认证。</strong><p>易碎、食品接触、儿童安全、运输测试等适用要求，由产品责任人另行验证。</p></div></li>
        </ul>
        <div class="handover-cta"><button class="btn btn-dark" type="button" data-action="new-design">再设计一款 ${ICON.arrow}</button><button class="btn btn-quiet" type="button" data-action="scroll-method">打开帮助与说明</button></div>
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
  const production = c.production;
  const bom = buildBom(input, c);
  const theme = artworkMeta(input);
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
  const artwork = artworkSvgMarkup(c.geometry, c, input);
  const isDrawer = c.geometry.style === "DRW";
  const keyTech = c.geometry.gift ? c.geometry.derived.note : isDrawer
    ? `套合总间隙 ${fmt(c.geometry.derived.slideClearanceTotal, 1)} mm（单侧约 ${fmt(c.geometry.derived.slidePerSide, 2)}）；折角粘舌 ${fmt(c.geometry.derived.cornerTabDepth, 1)}；内托壁高 ${fmt(c.geometry.derived.trayWallHeight, 1)} mm`
    : `粘口 ${fmt(c.geometry.derived.glueWidth, 2)}；插舌深 ${fmt(c.geometry.derived.tuckDepth, 2)}；防尘翼 ${fmt(c.geometry.derived.dustHeight, 2)} mm`;
  const layoutText = plan?.multi
    ? plan.pieces.map((p) => `${p.pieceName}：${p.sheetName} ${p.cols}×${p.rows} = ${p.yieldPerSheet} 件/张，${p.sheetsNeeded} 张`).join("；")
    : plan ? `${plan.cols} 列 × ${plan.rows} 行 = 每张 ${plan.yieldPerSheet} 只；${plan.sheetsNeeded} 张可出 ${plan.sheetsNeeded * plan.yieldPerSheet} 只（含备品/损耗预备）。` : "";
  const status = STATUS_META[c.validation.decision === "veto" ? "veto" : c.validation.decision === "review" ? "warn" : "pass"];
  return `<article class="print-doc">
    <header class="print-cover">
      <div class="print-brandline"><span class="print-mark">盒序 HÉXÙ</span><span>BOXORDER / ENGINEERING SPECIFICATION</span></div>
      <div class="print-title-row">
        <div><p class="print-kicker">工程规格书 · 核价单 &amp; 校验记录</p><h1>${esc(product)}</h1><p class="print-sub">${esc(c.styleName || "")} · ${esc(c.tierName)} · ${esc(c.material.name)} · ${input.quantity} 只小批量</p></div>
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
          <tr><th>盒型模板</th><td>${esc(c.styleName || "")} ${esc(c.styleCode || "")}</td><th>外观 / 工艺</th><td>${esc(theme.name)}；${esc(production?.colorLabel || "—")} × ${production?.sides || "—"} 面；${esc(production?.finishLabel || "—")}</td></tr>
        </tbody></table>
        <div class="print-brief-quote"><small>原始简报 / ORIGINAL BRIEF</small><p>${esc((run.sourceText !== undefined ? run.sourceText : state.briefText) || "（以结构化表单为计算依据，未以自然语言简报作为输入）")}</p></div>
      </div>
    </section>

    <section class="print-section">
      <div class="print-sec-head"><span>02</span><h2>选定方案 / Design</h2></div>
      <div class="print-design-grid">
        <div class="print-figure-group">
          <div class="print-figure">${dieline}<p>图 1　${esc(c.styleName || "折叠纸盒")}展开刀模　单位 mm　红线 CUT / 蓝虚线 CREASE / 斜纹区域为粘口或粘舌</p></div>
          <div class="print-figure print-figure-art">${artwork}<p>图 2　${esc(theme.name)} · CMF 印刷外观概念稿（RGB，非 CMYK 分色文件；dieline-overlay 仅供刀模叠对检查）</p></div>
        </div>
        <div class="print-specs">
          <table class="print-kv narrow"><tbody>
            <tr><th>盒型</th><td>${esc(c.styleName || "")} ${esc(c.styleCode || "")}${c.geometry.metrics.componentCount > 1 ? ` · ${c.geometry.metrics.componentCount} 件（外袖 + 内托）` : ""}</td></tr>
            <tr><th>材质</th><td>${esc(c.material.name)}，厚 ${fmt(c.material.caliperMm, 2)} mm</td></tr>
            <tr><th>设计内尺寸</th><td>${fmt(c.inside.L)} × ${fmt(c.inside.W)} × ${fmt(c.inside.H)} mm</td></tr>
            <tr><th>展开外廓</th><td>${fmt(c.geometry.bounds.width)} × ${fmt(c.geometry.bounds.height)} mm</td></tr>
            <tr><th>装配余量</th><td>${fmt(c.allowanceMm, 1)} mm 总余量（每侧约 ${fmt(c.perSideAllowanceMm, 1)} mm）</td></tr>
            <tr><th>盒坯面积</th><td>${fmt(c.geometry.metrics.blankAreaMm2, 1)} mm²</td></tr>
            <tr><th>切割 / 压痕</th><td>${fmt(c.geometry.metrics.cutLengthMm, 1)} / ${fmt(c.geometry.metrics.creaseLengthMm, 1)} mm</td></tr>
            <tr><th>关键工艺尺寸</th><td>${esc(keyTech)}</td></tr>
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
      <div class="print-sec-head"><span>04</span><h2>物料 BOM 与完整核价 / Cost</h2></div>
      ${plan ? `<table class="print-bom"><thead><tr><th>编码</th><th>物料</th><th>规格</th><th>数量</th><th>含损耗单价</th><th>金额估算</th></tr></thead><tbody>${bom.rows.map((row) => `<tr><td>${esc(row.code)}</td><td>${esc(row.item)}</td><td>${esc(row.spec)}</td><td>${row.quantity} ${esc(row.unit)}</td><td>${money(row.unitPriceCny)}</td><td>${money(row.amountCny)}</td></tr>`).join("")}<tr class="print-total"><td colspan="5">纸张主材小计</td><td>${money(plan.materialCostCny)}</td></tr></tbody></table>
      <div class="print-cost-grid"><div><small>排版方案</small><strong>${plan.multi ? "外袖 / 内托分件排版" : `${esc(plan.sheetName)} ${plan.sheetWidth}×${plan.sheetHeight} mm · ${plan.rotated ? "旋转 90°" : "不旋转"}`}</strong><p>${esc(layoutText)} 整批主材约 ${money(plan.materialCostCny)}，单只主材约 ${money(plan.unitCostCny, plan.unitCostCny < 1 ? 3 : 2)}。</p></div><div><small>耗材依据</small><ul>${bom.assumptions.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></div></div>` : `<p>当前方案未通过可排版性检查，无法给出主材估算。</p>`}
      ${production?.feasible ? `
      <div class="print-production-head"><strong>全成本估算 · ${esc(QUOTE_VERSION)}</strong><span>${esc(production.colorLabel)} × ${production.sides} 面 · ${esc(production.finishLabel)} · 推荐 ${esc(production.recommendedPrintLabel)}</span></div>
      <table class="print-bom print-production"><thead><tr><th>成本项目</th><th>计价口径</th><th>金额估算</th><th>占比</th></tr></thead><tbody>${production.lines.map((line) => `<tr><td>${esc(line.label)}</td><td>${esc(line.note)}</td><td>${money(line.amountCny)}</td><td>${fmt(production.sharesPct[line.key], 1)}%</td></tr>`).join("")}<tr class="print-total"><td colspan="2">综合估算合计（本批 ${production.quantity} 只）</td><td>${money(production.totalCny)}</td><td>100%</td></tr></tbody></table>
      <div class="print-cost-grid"><div><small>单只综合成本</small><strong>${money(production.unitTotalCny, production.unitTotalCny < 1 ? 3 : 2)} / 只</strong><p>本批总投入 ${money(production.totalCny)}；其中一次性费用 ${money(production.oneTimeCny)}，经常性成本 ${money(production.recurringCny)}（约 ${money(production.unitRecurringCny, 2)}/只）。用纸 ${production.sheets} 张、${production.componentCount} 个结构件。</p></div><div><small>数码 / 胶印路线对比</small><ul>${production.colors === 0 ? "<li>素盒不印刷，不发生印刷费用。</li>" : production.printRoutes.map((route) => `<li>${esc(route.name)}：${money(route.totalCny)}${route.route === production.recommendedPrintRoute ? "（本批推荐）" : ""}</li>`).join("") + (production.breakEven ? `<li>${esc(production.breakEven.note)}</li>` : "")}</ul></div></div>
      <p class="print-small">${esc(production.assumptionsNote)}</p>` : `<p>当前方案未通过主材排版，无法继续完整核价。</p>`}
      <p class="print-small">未计入：${esc(bom.exclusions.join("、"))}。以上均为透明示例费率，不是供应商报价。</p>
    </section>

    <section class="print-section print-signoff">
      <div class="print-sec-head"><span>05</span><h2>签核与责任 / Sign-off</h2></div>
      <div class="print-signoff-grid">
        <div><p class="print-signature">${esc(record.approver)}</p><small>签核人签名 · ${esc(record.role)} · ${esc(dateTime(record.approvedAt))}</small></div>
        <div><p class="print-disclaimer"><strong>交接边界：</strong>本文件由盒序 HÉXÙ ${esc(APP_VERSION)} 生成，为打样讨论与技术交流用工程稿，不是经注册工程师或刀模厂签章的最终生产文件。签核确认的是设计取舍与文件完整性，不免除实物试装、刀模校准、承重/跌落/堆码测试及适用法规合规的责任。</p></div>
      </div>
      <div class="print-footer"><span>盒序 HÉXÙ · ${esc(record.recordId)}</span><span>Engine ${esc(run.engineVersion)} / Rules ${esc(s.validation.rulesetVersion)} / Quote ${esc(QUOTE_VERSION)} / ${esc(record.designSha256.slice(0, 16))}…</span></div>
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
  const p = c.production;
  const meta = artworkMeta(input);
  return [
    "盒序 HÉXÙ · 工程包交接说明",
    "========================================",
    `设计记录：${record.recordId}`,
    `产品：${input.brand ? `${input.brand} · ` : ""}${input.productName}`,
    `方案：${c.styleName || "折叠纸盒"} / ${c.tierName} / ${c.material.name} / 内尺寸 ${c.inside.L}×${c.inside.W}×${c.inside.H} mm`,
    `签核人：${record.approver}（${record.role}）`,
    `封存时间：${dateTime(record.approvedAt)}`,
    `设计指纹 SHA-256：${record.designSha256}`,
    "",
    "包内文件",
    "--------",
    `1. ${filenames.dxf}：切割/压痕刀模，AutoCAD R12 ASCII DXF，单位约定 mm；CUT 图层红色、CREASE 图层蓝色。`,
    `2. ${filenames.svg}：1:1 矢量展开图。`,
    `3. ${filenames.artwork}：${meta.name} · CMF 印刷外观概念稿（SVG，含刀模叠对检查层）。RGB 概念稿，不是 CMYK 分色/专色文件。`,
    `4. ${filenames.csv}：物料 BOM 与完整核价（含 UTF-8 BOM，可用 Excel 打开）。`,
    `5. ${filenames.json}：完整签核与设计记录，含设计快照、规则结论、核价明细、工具链轨迹与指纹。`,
    "6. 本说明。",
    "",
    "成本口径",
    "--------",
    p?.feasible ? `综合估算（含主材、印刷、表面处理、模切、糊盒/粘角、首件打样）：本批 ${p.quantity} 只约 ${money(p.totalCny)}，单只约 ${money(p.unitTotalCny, 2)}。推荐 ${p.recommendedPrintLabel}（${p.colorLabel} × ${p.sides} 面，${p.finishLabel}）。` : "当前方案未通过排版可行性检查，无法核价。",
    p?.feasible ? `其中一次性费用 ${money(p.oneTimeCny)}，经常性成本 ${money(p.recurringCny)}；数码印刷 ${money(p.printRoutes[0].totalCny)}，胶印 ${money(p.printRoutes[1].totalCny)}。${p.breakEven ? p.breakEven.note : ""}` : "",
    p?.feasible ? p.assumptionsNote : "",
    "费率是课程原型的透明示例假设，不是供应商报价。未计入税费、运费、内衬、加急、特殊专版/专色/局部UV等工艺。",
    "",
    "重要边界",
    "--------",
    "1. 本包为打样讨论稿，不是刀模厂签字的最终生产刀版。请由专业人员复核纸张纹向、实际厚度、压痕补偿、模切角与出血。",
    "2. 请先做白样，与真实产品和内衬试装；检查插舌松紧、开合手感、压痕回弹、堆码与运输防护。",
    "3. 纸盒本体不提供缓冲，也不替代食品接触、儿童安全、运输测试或其他合规认证。",
    "4. 系统为课程原型，材质重量上限、价格、规则阈值均为经验假设。所有判断应由产品责任人确认。",
    "",
    `生成器：盒序 HÉXÙ v${APP_VERSION} / 几何引擎 ${ENGINE_VERSION} / 规则集 ${RULESET_VERSION} / 核价 ${QUOTE_VERSION}`,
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
    } else if (kind === "artwork") {
      downloadBlob(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${artworkSvgMarkup(c.geometry, c, input)}`], { type: "image/svg+xml;charset=utf-8" }), `${stem}_印刷外观稿.svg`);
      toast("已生成印刷外观概念稿（RGB/SVG）。", "success");
    } else if (kind === "csv") {
      downloadBlob(new Blob([bomCsv(input, c)], { type: "text/csv;charset=utf-8" }), `${stem}_BOM.csv`);
      toast("已生成物料 BOM 与完整核价明细。", "success");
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
        artwork: `${stem}_印刷外观稿.svg`,
        csv: `${stem}_BOM.csv`,
        json: `${stem}_设计记录.json`,
      };
      const files = [
        { name: names.dxf, content: dxfMarkup(c.geometry) },
        { name: names.svg, content: svgMarkup(c.geometry, { input, candidate: c, standalone: true, palette: { ...SVG_PALETTE, background: "#ffffff" }, idSuffix: "Download" }) },
        { name: names.artwork, content: `<?xml version="1.0" encoding="UTF-8"?>\n${artworkSvgMarkup(c.geometry, c, input)}` },
        { name: names.csv, content: bomCsv(input, c) },
        { name: names.json, content: JSON.stringify(record, null, 2) },
        { name: "00_交接说明_README.txt", content: buildHandoverReadme(record, c, input, names) },
      ];
      const blob = createZip(files, new Date());
      downloadBlob(blob, `${stem}_工程包.zip`);
      toast("已打包 DXF、SVG、印刷外观稿、核价 BOM、设计记录与交接说明。", "success");
    }
  } catch (error) {
    toast(`文件生成失败：${error.message}`, "warn");
  }
}

/* ————————————————————————————————————————————————————————————————
   视图调度与交互
   ———————————————————————————————————————————————————————————————— */

function renderView({ preserveRefine = false } = {}) {
  stopPaperMove();
  const refine = $("#refine-panel");
  if (refine && !preserveRefine) state.refineOpen = refine.open;
  disposeBox3D();
  disposeBrief3D();
  disposeFold3D();
  let html;
  if (state.view === "brief") html = studioTemplate();
  else if (state.view === "processing") html = processingTemplate();
  else if (state.view === "proposals" || state.view === "decision") html = decisionTemplate(state.view);
  else html = handoverTemplate();
  appView.innerHTML = html;
  if (state.view === "brief") { liveRun=null; mountedMode=""; refreshDesk(); }
  if (state.view === "handover") renderPrintRoot();
  else $("#print-root").innerHTML = "";
  if ((state.view === "proposals" || state.view === "decision" || state.view === "handover") && state.previewMode !== "dieline" && state.previewMode !== "artwork") mountActivePreview();
  if (state.view === "processing") {
    const runId = $("#processing-runid");
    if (runId) runId.textContent = "RUN INITIALIZING…";
    state.processingEvents.forEach(updateProcessingUI);
  }
}

function renderAll(options = {}) {
  renderView(options);
  renderChrome();
  renderRecords();
}

function loadExample(id) {
  const ex = EXAMPLES.find((item) => item.id === id);
  if (!ex) return;
  state.form = { ...DEFAULT_DESIGN_OPTIONS, ...ex.fields };
  state.briefText = ex.brief;
  state.activeExample = id;
  state.lastEdited = "both";
  state.parsed = parseBrief(ex.brief);
  state.errors = [];
  state.signoffError = "";
  state.approval = null;
  state.run = null;
  state.runDirty = false;
  state.view = "brief";
  state.refineOpen = true;
  state.voiceListening = false;
  renderAll({ preserveRefine: true });
}

function fillFromText({ announce = true } = {}) {
  state.briefText = $("#brief-text")?.value ?? state.briefText;
  const parsed = parseBrief(state.briefText);
  if (!parsed.recognized.length) {
    toast("没有识别出可用字段，请换一种说法，或在左侧面板直接填写。", "warn");
    state.parsed = parsed;
    updateListenerHint();
    return false;
  }
  state.form = { ...state.form, ...parsed.fields };
  if (state.run) state.runDirty = true;
  state.parsed = parsed;
  state.activeExample = null;
  state.lastEdited = "brief";
  state.errors = [];
  renderView();
  renderChrome();
  if (announce) toast(`已识别 ${parsed.recognized.length} 个设计要素并填入参数。`, "success");
  return true;
}

async function handleRunFromText() {
  if (state.view === "processing") return;
  if (fillFromText({ announce: false })) {
    await handleRun();
  }
}

function resetToBlank() {
  Object.assign(state, {
    view: "brief",
    briefText: "",
    form: { brand: "", productName: "", L: "", W: "", H: "", weightG: "", quantity: "", fragile: false, hasLiner: false, ...DEFAULT_DESIGN_OPTIONS },
    activeExample: null,
    lastEdited: "both",
    parsed: null,
    errors: [],
    processingEvents: [],
    run: null,
    runDirty: false,
    selectedId: null,
    previewMode: "3d",
    approver: "",
    approverRole: "设计主理人",
    ackWarnings: false,
    signoffError: "",
    isSealing: false,
    approval: null,
    refineOpen: false,
    voiceListening: false,
  });
  renderAll();
}

let runToken = 0;

async function handleRun() {
  if (state.view === "processing") return;
  const token = ++runToken;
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
        if (token !== runToken) return;
        if (!runIdSet && state.view === "processing") {
          runIdEl && (runIdEl.textContent = "ORCHESTRATING · 5 AGENTS");
          runIdSet = true;
        }
        state.processingEvents.push(event);
        updateProcessingUI(event);
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 480));
    if (token !== runToken) return;
    run.sourceText = textForRun;
    state.run = run;
    state.runDirty = false;
    state.form = { ...run.input };
    state.parsed = run.parsed;
    state.activeExample = null;
    state.lastEdited = "both";
    state.selectedId = run.recommendedId || run.candidates.find((c) => c.validation.decision !== "veto")?.id || run.candidates[0].id;
    state.previewMode = "fold";
    state.approver = "";
    state.approverRole = "设计主理人";
    state.ackWarnings = false;
    state.signoffError = "";
    state.view = "proposals";
    renderAll();
    scrollToStudio(false);
  } catch (error) {
    if (token !== runToken) return;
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
    state.previewMode = "3d";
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

/* ————————————————————————————————————————————————————————————————
   v2.1 · 自然语言与浏览器语音主入口
   ———————————————————————————————————————————————————————————————— */

let voiceRecognizer = null;
const ONBOARDING_KEY = "hexu.onboarding.v21.dismissed";

function showOnboardingIfFirstVisit() {
  let dismissed = false;
  try { dismissed = localStorage.getItem(ONBOARDING_KEY) === "1"; } catch { /* 存储不可用时本次仍显示 */ }
  const bar = $("#onboarding");
  if (bar && !dismissed) bar.hidden = false;
}

function dismissOnboarding() {
  const bar = $("#onboarding");
  if (bar) bar.hidden = true;
  try { localStorage.setItem(ONBOARDING_KEY, "1"); } catch { /* 忽略存储限制 */ }
  toast("已收起上手指引；随时可在右上角「帮助与说明」查看。", "success");
}

function updateVoiceUI() {
  const btn = $("#voice-brief-btn");
  const label = $("#voice-label");
  if (btn) {
    btn.classList.toggle("is-listening", state.voiceListening);
    btn.setAttribute("aria-pressed", String(state.voiceListening));
  }
  if (label) label.textContent = state.voiceListening ? "正在听…" : "语音输入";
}

function startVoiceInput() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast("当前浏览器未提供语音识别，请直接输入文字或点选下方案例；其他功能不受影响。", "warn");
    return;
  }
  if (state.voiceListening && voiceRecognizer) {
    voiceRecognizer.stop();
    return;
  }
  try {
    const recognition = new SR();
    recognition.lang = "zh-CN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    voiceRecognizer = recognition;
    state.voiceListening = true;
    updateVoiceUI();
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) finalText += transcript;
        else interimText += transcript;
      }
      const text = (finalText || interimText).trim();
      if (!text) return;
      state.briefText = text;
      state.lastEdited = "brief";
      state.activeExample = null;
      state.parsed = parseBrief(text);
      const ta = $("#brief-text");
      if (ta) ta.value = text;
      updateListenerHint();
    };
    recognition.onerror = (event) => {
      if (voiceRecognizer !== recognition) return;
      const reasons = {
        "not-allowed": "没有麦克风权限，请在浏览器地址栏允许麦克风后再试。",
        "service-not-allowed": "浏览器禁止了语音服务，请改用文字或案例。",
        "no-speech": "没有听到语音，请靠近麦克风再说一次。",
        "audio-capture": "没有检测到可用的麦克风。",
        network: "浏览器语音服务暂时不可用，请改用文字输入。",
        aborted: "语音输入已取消。",
      };
      toast(reasons[event.error] || "语音输入没有完成，请改用文字或案例。", "warn");
    };
    recognition.onend = () => {
      if (voiceRecognizer !== recognition) return;
      voiceRecognizer = null;
      state.voiceListening = false;
      updateVoiceUI();
      const text = String(state.briefText || "").trim();
      if (text) {
        const ok = fillFromText({ announce: false });
        if (ok) toast("语音已转写并解析成参数；可继续改滑块或直接生成方案。", "success");
      }
    };
    recognition.start();
  } catch (error) {
    voiceRecognizer = null;
    state.voiceListening = false;
    updateVoiceUI();
    toast(`无法启动语音输入：${error.message || "浏览器限制"}。请改用文字或案例。`, "warn");
  }
}

function bindEvents() {
  $("#hero-start-btn").addEventListener("click", async () => {
    loadExample(defaultExample.id);
    await handleRun();
  });
  $("#new-design-btn").addEventListener("click", () => {
    resetToBlank();
    scrollToStudio(true);
    setTimeout(() => $("#samples")?.focus({ preventScroll: true }), 520);
    toast("已新建空白设计。也可以在案例列表里一键载入。");
  });
  const recordsDialog = $("#records-dialog");
  $("#records-toggle")?.addEventListener("click", () => {
    renderRecords();
    recordsDialog?.showModal();
  });
  $("#records-close")?.addEventListener("click", () => recordsDialog?.close());
  recordsDialog?.addEventListener("click", (event) => {
    if (event.target === recordsDialog) recordsDialog.close();
  });
  $("#onboarding-dismiss")?.addEventListener("click", dismissOnboarding);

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
    } else if (action === "run-from-text") {
      handleRunFromText();
    } else if (action === "voice-brief") {
      startVoiceInput();
    } else if (action === "run") {
      handleRun();
    } else if (action === "cancel-processing") {
      runToken++;
      state.view = "brief";
      state.processingEvents = [];
      renderAll();
      scrollToStudio(false);
      toast("已取消本次生成并回到需求，输入仍保留。", "info");
    } else if (action === "go-proposals") {
      if (!state.run || state.runDirty) return;
      state.view = "proposals";
      state.signoffError = "";
      state.ackWarnings = false;
      renderAll();
      scrollToStudio(false);
    } else if (action === "go-decision") {
      if (!state.run) return;
      state.view = "decision";
      state.signoffError = "";
      renderAll();
      scrollToStudio(false);
    } else if (action === "go-brief") {
      if (state.view === "processing") return;
      state.view = "brief";
      state.signoffError = "";
      renderAll();
      scrollToStudio(false);
    } else if (action === "quick-stock") {
      const tone = ["white", "kraft"].includes(actionEl.dataset.value) ? actionEl.dataset.value : "white";
      if (state.form.stockTone === tone) return;
      state.form.stockTone = tone;
      if (state.run) state.runDirty = true;
      state.lastEdited = "form";
      state.activeExample = null;
      state.errors = [];
      const sel = $("#field-stock");
      if (sel) sel.value = tone;
      renderView();
      renderChrome();
      refreshDesk();
    } else if (action === "set-quantity") {
      const qty = Number(actionEl.dataset.value);
      state.form.quantity = qty;
      if (state.run) state.runDirty = true;
      const input = $("#field-qty");
      if (input) input.value = String(qty);
      $$("[data-action='set-quantity']").forEach((b) => b.classList.toggle("is-active", Number(b.dataset.value) === qty));
      state.lastEdited = "form";
      state.activeExample = null;
      $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      state.errors = [];
      updateListenerHint();
      refreshDesk();
    } else if (action === "dismiss-onboarding") {
      dismissOnboarding();
    } else if (action === "select-candidate") {
      state.selectedId = actionEl.dataset.candidateId;
      state.ackWarnings = false;
      state.signoffError = "";
      renderView();
      renderChrome();
    } else if (action === "set-preview") {
      state.previewMode = ["dieline", "fold", "3d", "artwork", "iso"].includes(actionEl.dataset.mode) ? actionEl.dataset.mode : "dieline";
      renderView();
    } else if (action === "copy-hash") {
      if (state.approval) copyText(state.approval.designSha256).then((ok) => toast(ok ? "完整 SHA-256 指纹已复制。" : "复制失败，请从下载的 JSON 中查看。", ok ? "success" : "warn"));
    } else if (action === "new-design") {
      resetToBlank();
      scrollToStudio(true);
    } else if (action === "scroll-method") {
      if ($("#method")) $("#method").scrollIntoView({ behavior: "smooth", block: "start" });
      else window.location.href = "./help.html#method";
    }
  });

  appView.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "brief-text") {
      state.briefText = el.value;
      if (state.run) state.runDirty = true;
      state.lastEdited = "brief";
      if (state.activeExample) {
        state.activeExample = null;
        $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      }
      updateListenerHint();
      return;
    }
    if (el.dataset && el.dataset.rangeFor) {
      const field = el.dataset.rangeFor;
      state.form[field] = el.value;
      if (state.run) state.runDirty = true;
      const paired = $(`#app-view [data-field="${field}"]`);
      if (paired) paired.value = el.value;
      state.lastEdited = "form";
      state.activeExample = null;
      state.errors = [];
      $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      updateListenerHint();
      refreshDesk();
      return;
    }
    if (el.dataset && el.dataset.field) {
      const field = el.dataset.field;
      state.form[field] = el.type === "checkbox" ? el.checked : el.value;
      if (state.run) state.runDirty = true;
      state.lastEdited = "form";
      state.activeExample = null;
      state.errors = [];
      $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      updateListenerHint();
      if (["L", "W", "H", "weightG"].includes(field) && el.type === "number") {
        const range = $(`#app-view [data-range-for="${field}"]`);
        if (range && String(el.value).trim() !== "" && Number.isFinite(Number(el.value))) {
          const min = Number(range.min), max = Number(range.max);
          range.value = String(Math.min(max, Math.max(min, Number(el.value))));
        }
        refreshDesk();
      }
      return;
    }
    if (el.id === "approver") state.approver = el.value;
    if (el.id === "approver-role") state.approverRole = el.value;
  });

  appView.addEventListener("change", (event) => {
    const el = event.target;
    if (el.dataset && el.dataset.field) {
      const field = el.dataset.field;
      let value = el.type === "checkbox" ? el.checked : el.value;
      if (["L", "W", "H", "weightG"].includes(field) && el.type === "number") {
        const min = field === "weightG" ? 1 : SYSTEM_SCOPE[field].min;
        const max = field === "weightG" ? 1000 : SYSTEM_SCOPE[field].max;
        const n = Number(value);
        if (String(value).trim() !== "" && Number.isFinite(n)) {
          value = String(Math.min(max, Math.max(min, n)));
          el.value = value;
          const range = $(`#app-view [data-range-for="${field}"]`);
          if (range) range.value = value;
        }
      }
      if (field === "quantity") {
        const n = Number(value);
        if (String(value).trim() !== "" && Number.isFinite(n)) {
          value = String(Math.min(50000, Math.max(1, Math.round(n))));
          el.value = value;
          $$("[data-action='set-quantity']").forEach((b) => b.classList.toggle("is-active", Number(b.dataset.value) === n));
        }
      }
      state.form[field] = value;
      if (state.run) state.runDirty = true;
      state.lastEdited = "form";
      state.activeExample = null;
      state.errors = [];
      $$(".example-card").forEach((card) => card.classList.remove("is-active"));
      updateListenerHint();
      if (["L", "W", "H", "weightG", "quantity"].includes(field)) refreshDesk();
      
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
  bindDesk();
  bindEvents();
  state.parsed = parseBrief(state.briefText);
  renderAll();

}

let studioMode="live", chosenTier="", liveRun=null, liveSeq=0, liveTimer, mountedMode="", expanded=false;
function styleTiles(id){
 const paths={
 rte:"M10 11 24 5 38 10 24 17Z M10 11V29L24 36 38 29V10 M24 17V36 M16 14 29 7",
 drawer:"M4 12 19 5 37 11 21 19Z M4 12V24L21 31V19 M37 11V20 M21 19 29 23 44 15 37 12 M29 23V34L44 26V15 M21 31 29 34 M34 26 39 23",
 lift:"M6 10 22 3 42 10 26 17Z M6 10V15L26 22 42 15V10 M26 17V22 M8 21 25 27 40 21V30L25 37 8 30Z M25 27V37",
 gate:"M10 18 25 11 39 17 24 25Z M10 18V29L24 36 39 28V17 M24 25V36 M10 18 5 9 20 2 25 11 M24 25 30 13 45 5 39 17",
 gable:"M7 17 17 9 35 4 42 14V30L24 36 7 30Z M7 17 24 23 42 14 M24 23 35 9 17 14 7 17 M17 14V9 M35 4V9 M24 23V36 M22 10 30 8",
 round:"M24 7C33 7 41 12 41 19C41 26 33 32 24 32C15 32 7 26 7 19C7 12 15 7 24 7Z M7 19H41 M24 7V32 M13 12C16 17 32 17 35 12",
 hex:"M24 5 39 13V27L24 35 9 27V13Z M9 13 24 20 39 13 M24 20V35 M17 11 24 16 31 11",
 oct:"M17 6H31L41 16V26L31 34H17L7 26V16Z M7 16 17 20 24 15 31 20 41 16 M17 20V34 M31 20V34"
 };
 return `<div class="shape-picker" role="group" aria-label="选择盒型">${Object.values(STRUCTURE_LIBRARY).map(s=>`<button type="button" title="${s.tagline}" data-shape="${s.id}" aria-label="${s.shortName}" aria-pressed="${id===s.id}"><svg aria-hidden="true" viewBox="0 0 48 40"><path d="${paths[s.id]}"/></svg>${({gate:"双开门",gable:"手提盒",drawer:"抽屉盒"})[s.id]||s.shortName}</button>`).join("")}</div>`;
}
function studioTemplate(){
 const f=state.form;
 const opt=(key,label,arr)=>`<label>${label}<select data-field="${key}">${arr.map(([v,n])=>`<option value="${esc(v)}" ${String(f[key])===String(v)?"selected":""}>${esc(n)}</option>`).join("")}</select></label>`;
 const row=(key,label,unit="mm")=>{
 const {min,max}=SYSTEM_SCOPE[key]||{min:1,max:1000};
 return `<label class="xr"><span>${label}</span><input type="range" data-range-for="${key}" min="${min}" max="${max}" value="${esc(f[key])}" aria-label="${label}滑块"><input type="number" data-field="${key}" min="${min}" max="${max}" value="${esc(f[key])}" aria-label="${label}"><small>${unit}</small></label>`;
 };
 return `<div class="desk">
 <aside class="params">
 <div class="xhead"><h3>产品参数</h3><button id="describe">一句话填写 ↗</button></div>
 <select aria-label="加载案例" id="samples"><option value="">从案例载入…</option>${EXAMPLES.map(e=>`<option value="${e.id}" ${state.activeExample===e.id?"selected":""}>${esc(e.label)}</option>`).join("")}</select>
 <div class="xpair"><label>品牌<input data-field="brand" maxlength="24" value="${esc(f.brand)}"></label><label>产品名称<input data-field="productName" maxlength="40" value="${esc(f.productName)}"></label></div>
 ${row("L","正面宽")}${row("W","进深")}${row("H","高度")}${row("weightG","重量","g")}
 <div class="xchecks">${[["fragile","易碎品"],["hasLiner","已有缓冲内衬"]].map(([k,n])=>`<label><input type="checkbox" data-field="${k}" ${f[k]?"checked":""}>${n}</label>`).join("")}</div>
 <hr><h3>盒型与材质</h3>
 ${styleTiles(f.styleId)}
 <div class="shape-note"><span id="shapeHint">${STRUCTURE_LIBRARY[f.styleId]?.tagline||""}</span>${opt("stockTone","纸张",Object.values(STOCK_LIBRARY).map(s=>[s.id,s.shortName]))}</div>
 <div class="themes">${Object.values(ARTWORK_THEMES).map(t=>`<button data-theme-id="${t.id}" aria-pressed="${f.artworkTheme===t.id}"><i style="background:linear-gradient(115deg,${t.surface} 67%,${t.accent} 67%)"></i>${t.name}</button>`).join("")}</div>
 <details ${expanded?"open":""} id="craft"><summary>印刷与表面处理</summary>
 ${opt("printColors","色数",PRINT_COLOR_OPTIONS.map(o=>[o.value,o.label]))}${opt("printSides","印刷面",[[1,"单面"],[2,"双面"]])}${opt("surfaceFinish","表面",SURFACE_OPTIONS.map(o=>[o.id,o.name]))}</details>
 </aside>
 <section class="stage">
 <div class="xtabs">${[["live","3D 成品"],["open","开盒"],["net","展开图"],["fold","折叠演示"],["art","印刷稿"]].map(([k,n])=>`<button data-xmode="${k}" aria-pressed="${studioMode===k}">${n}</button>`).join("")}</div>
 <div id="model"></div><div class="xcaption"><strong id="measure"></strong><span id="gestures"></span></div>
 </section>
 <aside class="results"><div class="xhead"><h3>方案与报价</h3><span>● 本地估算</span></div>
 <label class="xqty">生产数量<input type="number" min="1" max="50000" data-field="quantity" value="${esc(f.quantity)}">盒</label>
 <div id="offers"></div>
 <button id="confirmPlan" disabled>确认方案并核价 →</button>
 </aside>
 <dialog id="describeBox"><div class="xhead"><h3>描述你的产品</h3><button id="dismiss">关闭 ×</button></div><textarea id="brief-text" rows="5" placeholder="例如：玻璃杯，80×80×120 mm，350 g，500 盒">${esc(state.lastEdited==="form"?"":state.briefText)}</textarea><div id="listener-hint">${listenerHintMarkup()}</div><div class="xhead"><button data-action="voice-brief" id="voice-brief-btn"><span id="voice-label">语音输入</span></button><button data-action="parse-brief">应用到参数 →</button></div></dialog></div>`;
}
function refreshDesk(){
 if(state.view!=="brief")return;
 clearTimeout(liveTimer);
 const seq=++liveSeq;
 $("#confirmPlan").disabled=true;
 const compute=async()=>{
 try{
 const run=await runPipeline({text:"",form:{...state.form},delayMs:0});
 if(seq!==liveSeq||state.view!=="brief")return;
 liveRun=run;drawDesk();
 }catch(e){
 if(seq!==liveSeq||state.view!=="brief")return;
 liveRun=null;$("#offers").innerHTML='<p class="issue">'+esc(e.messages?.join?.(" ")||e.message)+'</p>';
 clearStage();$("#measure").textContent="请检查输入参数";$("#gestures").textContent="";
 }
 };if(!liveRun)compute();else liveTimer=setTimeout(compute,45);
}
function clearStage(){
 stopPaperMove();
 disposeBrief3D();disposeBox3D();disposeFold3D();mountedMode="";
 if($("#model"))$("#model").replaceChildren();
}
function currentPlan(){
 return liveRun.candidates.find(c=>c.tierId===chosenTier)||liveRun.candidates.find(c=>c.id===liveRun.recommendedId)||liveRun.candidates[0];
}
function drawDesk(){
 stopPaperMove();
 if(!liveRun||state.view!=="brief")return;
 const c=currentPlan(),input=liveRun.input,p=c.production,v=c.validation;
 const issue=v.checks.find(x=>x.status==="veto")||v.checks.find(x=>x.status==="warn");
 $("#offers").innerHTML=`<div class="xquote"><small>预计单价 / 盒</small><strong>${p?.feasible?money(p.unitTotalCny,3):"—"}</strong><span>合计估算　${p?.feasible?money(p.totalCny):"无法排版"}</span></div>
 <h4>选择方案</h4>${liveRun.candidates.map(x=>`<button data-tier="${x.tierId}" aria-pressed="${c===x}"><span><b>${esc(x.tierName)}</b> ${x.recommended?"<em>推荐</em>":""}<small>${x.material.gsm} g/m² · 余量 +${fmt(x.allowanceMm)} mm</small></span><b>${x.validation.decision==="veto"?"受限":x.production?.feasible?money(x.production.unitTotalCny,3):"—"}</b></button>`).join("")}
 <div class="xreason"><b>${v.decision==="veto"?"需调整设计":issue?"需确认风险":"✓ 结构校验通过"}</b><p>${esc(issue?.message||c.recommendationReason||c.tagline)}</p></div>`;
 $("#confirmPlan").disabled=false;
 $("#confirmPlan").textContent=v.decision==="veto"?"查看限制与其他方案 →":"查看核价与签核 →";
 $("#measure").textContent="盒内尺寸　"+["L","W","H"].map(k=>fmt(c.inside[k])).join(" × ")+" mm";
 $("#gestures").textContent=({live:"拖动旋转 · 滚轮缩放 · 双击复位",open:"拖动开合滑杆查看内部",net:"实线裁切 · 虚线折叠",art:"印刷外观示意",fold:"点击播放或拖动进度条"})[studioMode];
 const m=$("#model");
 if(c.geometry.gift||brief3dController?.gift||mountedMode!=="live"||studioMode!=="live")clearStage();
 mountedMode=studioMode;
 if(studioMode==="net"){m.innerHTML=svgMarkup(c.geometry,{input,candidate:c,includeLabels:true,standalone:false,palette:SVG_PALETTE,idSuffix:"Desk"});return}
 if(studioMode==="art"){m.innerHTML=artworkSvgMarkup(c.geometry,c,input);return}
 try{
 if(studioMode==="live"){
 if(!brief3dController){m.innerHTML='<div class="brief-live3d-mount" id="brief-live-3d"></div>';brief3dController=c.geometry.gift?createGift3D(m.firstChild,c,input,"live"):createLiveBox3D(m.firstChild);
 m.firstChild.insertAdjacentHTML("beforeend",'<div class="view-tools"><button data-zoom="0.87" aria-label="缩小">−</button><button data-zoom="0">重置视角</button><button data-zoom="1.15" aria-label="放大">＋</button></div>')}
 brief3dController.update?.(c,input);
 }else if(studioMode==="open"){
 m.innerHTML='<div class="three-mount" id="box3d-mount"></div>';box3dController=createBox3D(m.firstChild,c,input,{autoOpen:false});if(!box3dController)throw Error();
 }else{
 m.innerHTML='<div class="fold-mount" id="fold3d-mount"></div>';fold3dController=createFold3D(m.firstChild,c,input,{autoPlay:false});if(!fold3dController)throw Error();
 }
 }catch(e){console.warn(e);clearStage();m.innerHTML=c.geometry.gift?artworkSvgMarkup(c.geometry,c,input):isometricSvg(c,input,"Desk");$("#gestures").textContent="3D 不可用，当前显示静态示意图"}
}
let paperMove=null;
function stopPaperMove(){
 if(!paperMove)return;
 paperMove.abort();
 paperMove=null;
 const m=$("#model");
 if(m){
   m.querySelectorAll(".unfold-layer,.held-sheet").forEach(el=>el.remove());
   if(m.firstElementChild)m.firstElementChild.style.visibility="";
   m.removeAttribute("aria-busy");
 }
}
async function switchPreview(button){
 const next=button.dataset.xmode;
 if(button.getAttribute("aria-pressed")==="true")return;
 stopPaperMove();
 const m=$("#model"),previous=mountedMode;
 const flat=v=>v==="net"||v==="art";
 const reverse=flat(previous);
 const mode=reverse?next:previous, sheet=reverse?previous:next;
 $$("[data-xmode]").forEach(t=>t.setAttribute("aria-pressed",t===button));
 studioMode=next;
 if(liveRun&&currentPlan().geometry.round){drawDesk();return}
 if(!liveRun||!previous||flat(previous)===flat(next)||matchMedia("(prefers-reduced-motion: reduce)").matches){
   drawDesk();return;
 }
 const c=currentPlan(),input=liveRun.input;
 const art=artworkSvgMarkup(c.geometry,c,input);
 const output=sheet==="art"?art:svgMarkup(c.geometry,{input,candidate:c,includeLabels:true,standalone:false,palette:SVG_PALETTE,idSuffix:"Desk"});
 let held;
 if(reverse){
   held=m.querySelector("svg");
   drawDesk();
   if(mode==="fold")fold3dController?.setProgress(1);
   if(held){held.classList.add("held-sheet");m.firstElementChild.style.visibility="hidden";m.append(held)}
 }
 const controller=mode==="live"?brief3dController:mode==="fold"?fold3dController:box3dController;
 if(!controller){held?.remove();drawDesk();return}
 const token=new AbortController();
 paperMove=token;
 m.setAttribute("aria-busy","true");
 $("#gestures").textContent=reverse?"沿压痕折回成品":"沿压痕展开纸盒";
 try{
   await paperTransition({mount:m,candidate:c,mode,flat:sheet,source:controller.paperSource(),art,output,reverse,signal:token.signal});
 }catch(error){console.warn("纸板展开过渡不可用",error)}
 if(token.signal.aborted||!m.isConnected)return;
 paperMove=null;
 held?.remove();
 m.removeAttribute("aria-busy");
 if(!reverse)drawDesk();
 else{
   if(m.firstElementChild)m.firstElementChild.style.visibility="";
   $("#gestures").textContent=({live:"拖动旋转 · 滚轮缩放 · 双击复位",open:"拖动开合滑杆查看内部",fold:"点击重播或拖动进度条"})[mode];
 }
}
function bindDesk(){
 appView.addEventListener("click",e=>{
 if(state.view!=="brief")return;
 const b=e.target.closest("button");if(!b)return;
 if(b.id==="describe")$("#describeBox").showModal();
 if(b.id==="dismiss")$("#describeBox").close();
 if(b.dataset.xmode)switchPreview(b);
 if(b.dataset.zoom)brief3dController?.adjust(Number(b.dataset.zoom));
 if(b.dataset.tier){chosenTier=b.dataset.tier;drawDesk()}
 if(b.dataset.shape){
   state.form.styleId=b.dataset.shape;state.lastEdited="form";state.runDirty=true;
   if(["round","hex","oct"].includes(b.dataset.shape)&&Number(state.form.L)!==Number(state.form.W)){
     state.form.W=state.form.L;
     $$('#app-view [data-field="W"], #app-view [data-range-for="W"]').forEach(el=>{el.value=state.form.W});
   }
   $("#samples").value="";$("#shapeHint").textContent=STRUCTURE_LIBRARY[b.dataset.shape].tagline;
   $$("[data-shape]").forEach(t=>t.setAttribute("aria-pressed",t===b));refreshDesk();
 }
 if(b.dataset.themeId){state.form.artworkTheme=b.dataset.themeId;state.lastEdited="form";state.runDirty=true;$$("[data-theme-id]").forEach(t=>t.setAttribute("aria-pressed",t===b));refreshDesk()}
 if(b.id==="confirmPlan"&&liveRun&&!b.disabled){
 state.run=liveRun;state.selectedId=currentPlan().id;state.runDirty=false;state.approval=null;state.ackWarnings=false;state.signoffError="";state.previewMode="dieline";state.view=currentPlan().validation.decision==="veto"?"proposals":"decision";renderAll();scrollToStudio(false);
 }
 });
 appView.addEventListener("input",e=>{if(e.target.dataset.field||e.target.dataset.rangeFor){$("#samples").value="";refreshDesk()}});
 appView.addEventListener("change",e=>{if(e.target.id==="samples"&&e.target.value){chosenTier="";studioMode="live";loadExample(e.target.value)}else if(e.target.dataset.field)refreshDesk()});
 appView.addEventListener("toggle",e=>{if(e.target.id==="craft")expanded=e.target.open},true);
}


init();
