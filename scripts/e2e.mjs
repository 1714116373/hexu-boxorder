#!/usr/bin/env node
/**
 * 盒序 HÉXÙ · 端到端验收（真实 Edge 浏览器 / CDP）
 * 前提：本地服务已运行（默认 http://127.0.0.1:4173）。
 * 用法：node scripts/e2e.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./lib/cdp.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173/";
const EVIDENCE = path.join(ROOT, "evidence");
const DOWNLOADS = path.join(EVIDENCE, "e2e-downloads");
const SHOTS = path.join(EVIDENCE, "screenshots");
const report = { startedAt: new Date().toISOString(), baseUrl: BASE, checks: [], downloads: {}, flows: {} };

const check = (name, condition, detail = "") => {
  assert.ok(condition, `${name}${detail ? ` — ${detail}` : ""}`);
  report.checks.push({ name, status: "pass", detail });
};

const browser = await launch({ width: 1440, height: 1020 });
try {
  await browser.send("Network.enable");
  await browser.send("Runtime.enable");
  await browser.send("Log.enable");

  const evaluate = (expression) => browser.evaluate(expression);
  const reload = async (waitMs = 650) => {
    await browser.goto(BASE, waitMs);
  };
  const waitFor = async (expression, timeout = 12000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await browser.evaluate(`Boolean(${expression})`)) return;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for: ${expression}`);
  };
  const fill = async (selector, value) => {
    const result = await browser.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false };
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, value: el.value };
    })()`);
    assert.equal(result.ok, true, `missing input ${selector}`);
    assert.equal(result.value, value);
  };
  const select = async (selector, value) => {
    const ok = await browser.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return el.value === ${JSON.stringify(value)};
    })()`);
    assert.equal(ok, true, `unable to select ${value} in ${selector}`);
  };
  const runToDecision = async () => {
    await browser.click('[data-action="run"]');
    await waitFor("document.querySelector('.view-decision')", 15000);
    await sleep(250);
  };
  const candidateInfo = () =>
    evaluate(`[...document.querySelectorAll('.candidate-card')].map(card => ({
      id: card.dataset.candidateCard,
      text: card.innerText.replace(/\\s+/g,' ').trim(),
      classes: card.className,
      selected: card.classList.contains('is-selected'),
      recommended: card.classList.contains('is-recommended'),
      notes: card.querySelector('.candidate-note')?.innerText || ''
    }))`);
  const download = async (selector, dir, predicate) => {
    await browser.setDownloads(dir);
    await browser.click(selector);
    const file = await browser.waitForFile(dir, predicate, 10000);
    const stat = await fs.stat(file);
    return { path: file, size: stat.size, name: path.basename(file) };
  };

  await fs.rm(DOWNLOADS, { recursive: true, force: true });
  await fs.mkdir(DOWNLOADS, { recursive: true });
  await fs.mkdir(SHOTS, { recursive: true });

  // ——— 01 首页加载与零外部请求 ————————————————————————————————
  await reload(1000);
  const home = await evaluate(`(() => ({
    title: document.title,
    hero: !!document.querySelector('#hero-dieline svg'),
    heroParts: document.querySelectorAll('#hero-dieline polygon[data-part]').length,
    agentCards: document.querySelectorAll('#agent-board .method-agent').length,
    view: document.querySelector('#app-view .view')?.className,
    brand: document.querySelector('#field-brand')?.value,
    product: document.querySelector('#field-product')?.value,
    structures: document.querySelectorAll('input[name="styleId"]').length,
    themes: document.querySelectorAll('.theme-option').length,
    stockOptions: document.querySelectorAll('#field-stock option').length,
    printColorOptions: document.querySelectorAll('#field-print-colors option').length,
    finishOptions: document.querySelectorAll('#field-finish option').length,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    records: document.querySelectorAll('.record-row').length
  }))()`);
  check("首页标题与首屏模块加载", home.title.includes("盒序") && home.hero && home.agentCards === 5, JSON.stringify(home));
  check("首屏渲染真实几何：13 个部件", home.heroParts === 13);
  check("初始为需求简报视图并载入示例", home.view.includes("view-brief") && home.brand === "山见" && home.product === "雪松香薰蜡烛");
  check("v2 简报可选：2 盒型模板 / 4 CMF 主题 / 白卡+牛皮卡 / 4 色数档 / 3 表面处理", home.structures === 2 && home.themes === 4 && home.stockOptions === 2 && home.printColorOptions === 4 && home.finishOptions === 3, JSON.stringify(home));
  check("桌面 1440×1020 无横向溢出", home.overflow <= 0, `overflow=${home.overflow}`);
  const requestUrls = [...new Set(browser.events.filter((e) => e.method === "Network.requestWillBeSent").map((e) => e.params.request.url))];
  const external = requestUrls.filter((url) => !url.startsWith(BASE.replace(/\/$/, "")) && !url.startsWith("blob:") && !url.startsWith("data:"));
  report.externalRequests = external;
  check("全程仅加载本地静态资源，无外部 API 请求", external.length === 0, JSON.stringify(requestUrls));
  report.flows.home = home;

  // ——— 02 听需：从自然语言识别并填入结构化表单 —————————————————————
  const newBrief = "为品牌「测试号」设计一款「云杉香氛」纸盒。成品尺寸 66×44×33 mm，单件毛重 88 g，首批 200 盒，不易碎，无需内衬。";
  await fill("#brief-text", newBrief);
  await browser.click('[data-action="parse-brief"]');
  await sleep(220);
  const parsedForm = await evaluate(`(() => {
    const v = id => document.querySelector(id).value;
    return {brand:v('#field-brand'),product:v('#field-product'),L:v('#field-L'),W:v('#field-W'),H:v('#field-H'),weight:v('#field-weight'),qty:v('#field-qty'),fragile:document.querySelector('#field-fragile').checked,liner:document.querySelector('#field-liner').checked,hint:document.querySelector('#listener-hint').innerText};
  })()`);
  check(
    "听需解析结果写回表单并可继续编辑",
    parsedForm.brand === "测试号" && parsedForm.product === "云杉香氛" && parsedForm.L === "66" && parsedForm.W === "44" && parsedForm.H === "33" && parsedForm.weight === "88" && parsedForm.qty === "200" && parsedForm.fragile === false && parsedForm.liner === false,
    JSON.stringify(parsedForm)
  );
  report.flows.briefParser = parsedForm;

  // ——— 03 结构化字段优先：手工改写后不被旧简报覆盖 —————————————————
  await reload();
  await browser.click('[data-action="load-example"][data-example="soap"]');
  await sleep(180);
  await fill("#field-weight", "350");
  const ownershipHint = await evaluate("document.querySelector('#listener-hint').innerText");
  check("编辑表单后明确提示以右侧表单为准", ownershipHint.includes("以右侧表单为准"), ownershipHint);
  await runToDecision();
  const soapCards = await candidateInfo();
  const soapLite = soapCards.find((c) => c.id === "candidate-lite");
  check("表单改写为 350 g 后，轻量档按 350 g 被否决（未被旧简报 110 g 覆盖）", soapLite.notes.includes("350 g") && soapLite.notes.includes("300 g"), soapLite.notes);
  check("350 g 手工皂场景推荐均衡档", soapCards.find((c) => c.id === "candidate-balanced").recommended === true);
  report.flows.formOwnership = { hint: ownershipHint, candidates: soapCards };
  await reload();

  // ——— 04 主流程：香薰蜡烛 → 三候选 → 否决 → 签核 → 交接 —————————————
  await browser.click('[data-action="run"]');
  await sleep(760);
  const processingMid = await evaluate(`({view: document.querySelector('#app-view .view')?.className, done: document.querySelectorAll('.pipeline-agent.is-done').length, running: document.querySelectorAll('.pipeline-agent.is-running').length, logs: document.querySelectorAll('.log-row').length})`);
  check("协同运行中可见运行态与日志", processingMid.logs >= 2 && processingMid.done + processingMid.running >= 2, JSON.stringify(processingMid));
  await waitFor("document.querySelector('.view-decision')", 15000);
  await sleep(300);
  const candleCards = await candidateInfo();
  report.flows.candle = { cards: candleCards };
  check("香薰蜡烛输出三套候选", candleCards.length === 3);
  check("轻量档被否决：显示 2 项否决并给出重量依据", candleCards.find((c) => c.id === "candidate-lite").text.includes("2 否决") && candleCards.find((c) => c.id === "candidate-lite").notes.includes("装不下 320 g"));
  check("均衡档通过", candleCards.find((c) => c.id === "candidate-balanced").text.includes("11 通过"));
  check("稳固档为系统推荐且默认选中", candleCards.find((c) => c.id === "candidate-strong").recommended && candleCards.find((c) => c.id === "candidate-strong").selected);
  const traceSummary = await evaluate("[...document.querySelectorAll('.check-item')].map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,90))");
  report.flows.candle.visibleChecks = traceSummary;
  await waitFor("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready'", 8000);
  await sleep(450);
  const v2Decision = await evaluate(`({
    productionLines: document.querySelectorAll('.cost-line').length,
    routeCards: document.querySelectorAll('.route-card').length,
    total: document.querySelector('.production-total strong')?.innerText || '',
    winner: document.querySelector('.route-card.is-winner')?.innerText.replace(/\\s+/g,' ') || '',
    warningChips: document.querySelectorAll('.production-chips span').length,
    strongCard: document.querySelector('[data-candidate-card="candidate-strong"]')?.innerText.replace(/\\s+/g,' ') || '',
    threeState: document.querySelector('#box3d-mount')?.dataset.threeState || '',
    threeStyle: document.querySelector('#box3d-mount')?.dataset.threeStyle || '',
    canvasWidth: document.querySelector('.box3d-canvas')?.width || 0,
    canvasHeight: document.querySelector('.box3d-canvas')?.height || 0,
    title: document.querySelector('.drawing-head h4')?.innerText.replace(/\\s+/g,' ') || ''
  })`);
  report.flows.v2Decision = v2Decision;
  check("候选卡升级为含印刷/表面/后道的综合成本估算", v2Decision.strongCard.includes("综合成本估算") && v2Decision.strongCard.includes("¥843.78") && v2Decision.strongCard.includes("数码印刷"), v2Decision.strongCard.slice(0, 260));
  check("完整核价面板：6 个成本项、2 条印刷路线、小批量推荐数码、综合 ¥843.78", v2Decision.productionLines === 6 && v2Decision.routeCards === 2 && v2Decision.total === "¥843.78" && v2Decision.winner.includes("数码印刷") && v2Decision.warningChips >= 4, JSON.stringify(v2Decision));
  check("本地 Three.js 3D 预览真实初始化（RTE、WebGL canvas 有像素尺寸）", v2Decision.threeState === "ready" && v2Decision.threeStyle === "RTE" && v2Decision.canvasWidth > 500 && v2Decision.canvasHeight > 300 && v2Decision.title.includes("反插管式折叠盒"), JSON.stringify(v2Decision));
  await browser.evaluate("document.querySelector('.drawing-panel').scrollIntoView()");
  await sleep(360);
  await browser.screenshot(path.join(SHOTS, "e2e-v2-3d-rte.png"));
  const threeRect = await evaluate("(() => { const r=document.querySelector('.box3d-canvas').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()");
  const dragX = Math.round(threeRect.x + threeRect.w * 0.55);
  const dragY = Math.round(threeRect.y + threeRect.h * 0.45);
  await browser.send("Input.dispatchMouseEvent", { type: "mousePressed", x: dragX, y: dragY, button: "left", clickCount: 1 });
  await browser.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dragX + 120, y: dragY + 8, button: "left", buttons: 1 });
  await browser.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: dragX + 120, y: dragY + 8, button: "left", clickCount: 1 });
  await sleep(300);
  check("3D 视图响应真实鼠标拖动（可旋转查看外观）", (await evaluate("document.querySelector('#box3d-mount')?.dataset.userInteracted")) === "true");
  await browser.evaluate("document.querySelector('.view-decision').scrollIntoView()");
  await sleep(200);
  await browser.screenshot(path.join(SHOTS, "e2e-decision-top.png"));

  // 否决方案只能查看，禁止签核。
  await browser.click('[data-action="select-candidate"][data-candidate-id="candidate-lite"]');
  await sleep(220);
  const vetoState = await evaluate(`({btn: document.querySelector('#btn-seal').disabled, veto: document.querySelector('.signoff-veto')?.innerText || '', checks: [...document.querySelectorAll('.check-item')].slice(0,4).map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,70))})`);
  check("选择被否决方案时签核按钮禁用并解释原因", vetoState.btn === true && vetoState.veto.includes("不能进入签核"), JSON.stringify(vetoState));
  check("被否决方案的两条否决项排在最前", vetoState.checks[0].includes("R03") && vetoState.checks[1].includes("R04"), JSON.stringify(vetoState.checks));
  report.flows.vetoInspection = vetoState;
  await browser.screenshot(path.join(SHOTS, "e2e-decision-veto.png"));

  await browser.click('[data-action="select-candidate"][data-candidate-id="candidate-balanced"]');
  await sleep(180);
  const balancedEnabled = await evaluate("document.querySelector('#btn-seal').disabled === false && !document.querySelector('.signoff-veto')");
  check("改选通过项后恢复签核资格", balancedEnabled === true);

  await browser.click('[data-action="set-preview"][data-mode="dieline"]');
  await sleep(260);
  const dielineOk = await evaluate("document.querySelectorAll('#drawing-canvas g#dieline polygon[data-part]').length === 13 && !!document.querySelector('#drawing-canvas #cut') && document.querySelector('.drawing-caption')?.innerText.includes('切割线 CUT')");
  check("展开刀模可切回：13 个真实部件、CUT/CREASE 图层与图例齐全", dielineOk === true);
  await browser.click('[data-action="set-preview"][data-mode="artwork"]');
  await sleep(420);
  const artworkOk = await evaluate(`(() => { const s=document.querySelector('#artwork-preview svg'); return { svg:!!s, art:!!s?.querySelector('#artwork'), overlay:!!s?.querySelector('#dieline-overlay'), hero:!!s?.querySelector('[data-part="front"]'), text:(s?.textContent||'').includes('雪松香薰蜡烛'), caption:document.querySelector('.drawing-caption.is-artwork')?.innerText || '' }; })()`);
  check("CMF 印刷外观稿模式：主题稿与刀模叠对层同时可查看，并标注 RGB 概念稿边界", artworkOk.svg && artworkOk.art && artworkOk.overlay && artworkOk.hero && artworkOk.text && artworkOk.caption.includes("RGB 概念稿"), JSON.stringify(artworkOk));
  await browser.evaluate("document.querySelector('.drawing-panel').scrollIntoView()");
  await sleep(260);
  await browser.screenshot(path.join(SHOTS, "e2e-v2-artwork.png"));
  await browser.click('[data-action="set-preview"][data-mode="3d"]');
  await waitFor("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready'", 8000);
  await sleep(250);
  await browser.click('[data-action="select-candidate"][data-candidate-id="candidate-strong"]');
  await sleep(200);
  await browser.click("#btn-seal");
  await sleep(180);
  let signoffError = await evaluate("document.querySelector('#signoff-error')?.innerText || ''");
  check("未填签核人时被拦截", signoffError.includes("真实签核人姓名"), signoffError);
  await fill("#approver", "桂");
  await browser.click("#btn-seal");
  await sleep(180);
  signoffError = await evaluate("document.querySelector('#signoff-error')?.innerText || ''");
  check("签核人姓名过短被拦截", signoffError.includes("真实签核人姓名"), signoffError);
  await fill("#approver", "桂盛馨");
  await browser.click("#btn-seal");
  await waitFor("document.querySelector('.view-handover')", 10000);
  await sleep(500);
  const handover = await evaluate(`({
    title: document.title,
    heading: document.querySelector('.handover-hero h3')?.innerText,
    signer: document.querySelector('.record-ribbon > div:nth-child(2) strong')?.innerText,
    recordId: document.querySelector('.record-ribbon .mono')?.innerText,
    files: [...document.querySelectorAll('.file-row')].map(x=>({kind:x.dataset.export, text:x.innerText.replace(/\\s+/g,' '), code:x.querySelector('code')?.innerText})),
    traceCount: document.querySelectorAll('.trace-item').length,
    lastTrace: document.querySelector('.trace-item:last-child')?.innerText.replace(/\\s+/g,' '),
    historyRows: document.querySelectorAll('.record-row').length,
    printReady: !!document.querySelector('#print-root .print-doc'),
    overflow: document.documentElement.scrollWidth - window.innerWidth
  })`);
  report.flows.handover = handover;
  check("签核后进入工程交接并生成封存记录号", handover.heading.includes("文件可以交给下一位了") && /^HX-\d{8}-\d{6}-[A-F0-9]{4}$/.test(handover.recordId), JSON.stringify({ recordId: handover.recordId, heading: handover.heading }));
  check("封存记录显示签核人桂盛馨", handover.signer.includes("桂盛馨"));
  check("六类工程文件全部就绪（新增印刷外观稿）", handover.files.length === 6 && ["dxf", "svg", "artwork", "csv", "pdf", "json"].every((k) => handover.files.some((f) => f.kind === k)) && handover.files.some((f) => f.kind === "csv" && f.text.includes("完整核价")));
  check("第五个智能体文控完成轨迹，共 5 条", handover.traceCount === 5 && handover.lastTrace.includes("文控"), handover.lastTrace);
  check("签核记录同步写入本地列表", handover.historyRows >= 1);
  check("A4 规格书打印 DOM 已准备", handover.printReady);
  check("交接视图无横向溢出", handover.overflow <= 0, `overflow=${handover.overflow}`);
  await sleep(3500); // 等 toast 自动退场后拍干净的验收截图
  await browser.screenshot(path.join(SHOTS, "e2e-handover-hero.png"));

  const candleDir = path.join(DOWNLOADS, "candle-桂盛馨");
  await fs.mkdir(candleDir, { recursive: true });
  await browser.setDownloads(candleDir);
  const dl = {};
  for (const [kind, ext] of [["dxf", ".dxf"], ["svg", ".svg"], ["artwork", "印刷外观稿.svg"], ["csv", ".csv"], ["json", ".json"], ["zip", ".zip"]]) {
    const result = await download(`[data-export="${kind}"]`, candleDir, (name) => name.endsWith(ext) && !name.endsWith(".crdownload"));
    dl[kind] = result;
    check(`下载 ${kind.toUpperCase()} 文件`, result.size > 100, `${result.name} (${result.size} bytes)`);
  }
  const pdfName = handover.files.find((f) => f.kind === "pdf").code.replace(/\.pdf$/i, ".pdf");
  const pdfData = await browser.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
  const pdfPath = path.join(candleDir, pdfName);
  await fs.writeFile(pdfPath, Buffer.from(pdfData.data, "base64"));
  dl.pdf = { path: pdfPath, size: (await fs.stat(pdfPath)).size, name: pdfName };
  check("打印版规格书可生成真实 PDF", dl.pdf.size > 100000, `${dl.pdf.name} (${dl.pdf.size} bytes)`);
  await fs.writeFile(path.join(candleDir, "download-manifest.json"), JSON.stringify(dl, null, 2));
  report.downloads.candle = dl;

  // 刷新后，签核历史仍应存在。
  await reload(900);
  const persisted = await evaluate(`({rows:document.querySelectorAll('.record-row').length, text:document.querySelector('#records-list').innerText.replace(/\\s+/g,' ')})`);
  check("刷新页面后签核记录从 localStorage 恢复", persisted.rows === 1 && persisted.text.includes("桂盛馨") && persisted.text.includes("稳固版"), persisted.text.slice(0, 220));
  const historyDir = path.join(DOWNLOADS, "history");
  await fs.mkdir(historyDir, { recursive: true });
  const hist = await download("[data-history-export]", historyDir, (name) => name.endsWith(".json") && !name.endsWith(".crdownload"));
  report.downloads.historyJson = hist;
  check("记录列表可回下载历史 JSON", hist.size > 1000);

  // ——— 05 警示确认流程：易碎但未配内衬 → 必须勾选确认 → 赵淞签核 ————————————
  await reload();
  await browser.click("#field-liner");
  await sleep(160);
  const linerOff = await evaluate("document.querySelector('#field-liner').checked === false && document.querySelector('#listener-hint').innerText.includes('以右侧表单为准')");
  check("取消内衬后按结构化表单值计算", linerOff === true);
  await runToDecision();
  const warningState = await evaluate(`({
    selected: document.querySelector('.candidate-card.is-selected')?.dataset.candidateCard,
    warningText: document.querySelector('.signoff-warning')?.innerText.replace(/\\s+/g,' ') || '',
    hasAck: !!document.querySelector('#ack-warnings'),
    warnRows: [...document.querySelectorAll('.check-item.is-warn')].map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,90))
  })`);
  check("易碎未配内衬触发 R04 人工确认提醒", warningState.selected === "candidate-strong" && warningState.hasAck && warningState.warningText.includes("未配置内衬") && warningState.warnRows.some((t) => t.includes("R04")), JSON.stringify(warningState));
  report.flows.warningReview = warningState;
  await browser.screenshot(path.join(SHOTS, "e2e-decision-warning.png"));
  await fill("#approver", "赵淞");
  await select("#approver-role", "工程复核人");
  await browser.click("#btn-seal");
  await sleep(220);
  signoffError = await evaluate("document.querySelector('#signoff-error')?.innerText || ''");
  check("有警示但未勾选确认时不能签核", signoffError.includes("需确认"), signoffError);
  await browser.click("#ack-warnings");
  await sleep(100);
  await browser.click("#btn-seal");
  await waitFor("document.querySelector('.view-handover')", 10000);
  await sleep(500);
  const secondHandover = await evaluate(`({
    recordId: document.querySelector('.record-ribbon .mono')?.innerText,
    ribbon: document.querySelector('.record-ribbon')?.innerText.replace(/\\s+/g,' '),
    traceLast: document.querySelector('.trace-item:last-child')?.innerText.replace(/\\s+/g,' '),
    historyRows: document.querySelectorAll('.record-row').length,
    printBrief: document.querySelector('#print-root .print-brief-quote')?.innerText.replace(/\\s+/g,' ')
  })`);
  check("勾选确认后由赵淞以工程复核人签核", secondHandover.ribbon.includes("赵淞") && secondHandover.ribbon.includes("工程复核人"), secondHandover.ribbon.slice(0, 180));
  check("警示确认后文控完成封存", secondHandover.traceLast.includes("文控") && secondHandover.traceLast.includes("赵淞"), secondHandover.traceLast);
  check("打印规格书使用表单作为依据，不展示过期旧简报", secondHandover.printBrief.includes("以结构化表单为计算依据"), secondHandover.printBrief);
  report.flows.warningHandover = secondHandover;
  const warningDir = path.join(DOWNLOADS, "candle-赵淞-未配内衬");
  await fs.mkdir(warningDir, { recursive: true });
  const warningJson = await download('[data-export="json"]', warningDir, (n) => n.endsWith(".json") && !n.endsWith(".crdownload"));
  const warningRecord = JSON.parse(await fs.readFile(warningJson.path, "utf8"));
  report.flows.warningRecord = { approver: warningRecord.approver, role: warningRecord.role, ack: warningRecord.acknowledgedWarningIds, schema: warningRecord.schema };
  check("JSON 记录含警示确认与角色信息", warningRecord.approver === "赵淞" && warningRecord.role === "工程复核人" && JSON.stringify(warningRecord.acknowledgedWarningIds) === '["R04"]' && warningRecord.schema === "hexu.approval.v1");
  await sleep(3500);
  const recordsDir = path.join(DOWNLOADS, "records-two");
  await fs.mkdir(recordsDir, { recursive: true });
  await browser.setDownloads(recordsDir);
  await browser.evaluate("window.scrollTo(0, document.querySelector('#records').offsetTop - 70)");
  await sleep(300);
  await browser.screenshot(path.join(SHOTS, "e2e-records-two.png"));
  const historyCount = await evaluate("document.querySelectorAll('.record-row').length");
  check("两名成员的两条签核记录均保留", historyCount === 2, `rows=${historyCount}`);

  // ——— 06 680 g 粗陶杯：检查全部候选的真实否决 —————————————————————
  await reload();
  await browser.click('[data-action="load-example"][data-example="mug"]');
  await sleep(150);
  await runToDecision();
  const mugCards = await candidateInfo();
  report.flows.mug = { cards: mugCards };
  check("680 g 粗陶杯：轻量档与均衡档均被否决", mugCards.find((c) => c.id === "candidate-lite").notes.includes("600") === false && mugCards.find((c) => c.id === "candidate-lite").text.includes("2 否决") && mugCards.find((c) => c.id === "candidate-balanced").text.includes("1 否决"));
  check("680 g 粗陶杯：仅稳固档通过并推荐", mugCards.find((c) => c.id === "candidate-strong").recommended && mugCards.find((c) => c.id === "candidate-strong").text.includes("11 通过"));
  await browser.screenshot(path.join(SHOTS, "e2e-decision-mug.png"));

  // ——— 06B v2 第二盒型：抽屉礼盒 + 牛皮卡 + 麦穗本味 + 过哑油 → 3D / 印刷稿 / 核价 / 交接 ———
  await reload();
  await browser.click('input[name="styleId"][value="drawer"]');
  await sleep(240);
  const switchedStructure = await evaluate("({scope:document.querySelector('.scope-stamp')?.innerText.replace(/\\s+/g,' '), checked:document.querySelector('input[name=\"styleId\"][value=\"drawer\"]')?.checked})");
  check("盒型模板真实切换为抽屉礼盒（选中态与范围戳同步）", switchedStructure.checked === true && switchedStructure.scope.includes("DRW") && switchedStructure.scope.includes("折叠抽屉礼盒"), JSON.stringify(switchedStructure));
  await select("#field-stock", "kraft");
  await sleep(180);
  await select("#field-finish", "varnish");
  await sleep(180);
  await browser.click('input[name="artworkTheme"][value="maisui"]');
  await sleep(240);
  await runToDecision();
  await waitFor("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready'", 8000);
  await sleep(450);
  const drawerDecision = await evaluate(`({
    cards: document.querySelectorAll('.candidate-card').length,
    recommended: document.querySelector('.candidate-card.is-recommended')?.dataset.candidateCard || '',
    title: document.querySelector('.drawing-head h4')?.innerText.replace(/\\s+/g,' ') || '',
    selectedText: document.querySelector('.candidate-card.is-selected')?.innerText.replace(/\\s+/g,' ') || '',
    productionLines: document.querySelectorAll('.cost-line').length,
    productionText: document.querySelector('[data-testid="production-panel"]')?.innerText.replace(/\\s+/g,' ') || '',
    metric: document.querySelector('.metric-strip')?.innerText.replace(/\\s+/g,' ') || '',
    threeState: document.querySelector('#box3d-mount')?.dataset.threeState || '',
    threeStyle: document.querySelector('#box3d-mount')?.dataset.threeStyle || '',
    overflow: document.documentElement.scrollWidth - window.innerWidth
  })`);
  report.flows.drawerDecision = drawerDecision;
  check("抽屉礼盒产出三档并推荐稳固版；展开为两件（外袖/内托）实算几何", drawerDecision.cards === 3 && drawerDecision.recommended === "candidate-strong" && drawerDecision.title.includes("折叠抽屉礼盒") && drawerDecision.title.includes("稳固版"), drawerDecision.title);
  check("牛皮卡 + 过哑油 + 抽屉双件按不同面积重算：6 项核价含 2 副刀模、推荐数码印刷", drawerDecision.selectedText.includes("牛皮卡纸") && drawerDecision.selectedText.includes("过哑油") && drawerDecision.productionLines === 6 && drawerDecision.productionText.includes("2 副刀模") && drawerDecision.productionText.includes("表面处理（过哑油）") && drawerDecision.productionText.includes("推荐 数码印刷") && drawerDecision.metric.includes("外袖 36 件/张") && drawerDecision.metric.includes("内托 15 件/张"), drawerDecision.productionText.slice(0, 700));
  check("抽屉礼盒 3D 预览按外袖+内托结构渲染（DRW，WebGL）", drawerDecision.threeState === "ready" && drawerDecision.threeStyle === "DRW" && drawerDecision.overflow <= 0, JSON.stringify({ state: drawerDecision.threeState, style: drawerDecision.threeStyle, overflow: drawerDecision.overflow }));
  await browser.evaluate("document.querySelector('.drawing-panel').scrollIntoView()");
  await sleep(340);
  await browser.screenshot(path.join(SHOTS, "e2e-v2-3d-drawer.png"));
  await browser.click('[data-action="set-preview"][data-mode="artwork"]');
  await sleep(480);
  const drawerArt = await evaluate(`(() => { const s=document.querySelector('#artwork-preview svg'); return {sleeve:!!s?.querySelector('[data-part="sleeve-front"]'),tray:!!s?.querySelector('[data-part="tray-bottom"]'),tabs:[...s?.querySelectorAll('[data-part^="tray-tab"]')||[]].length,text:(s?.textContent||'').includes('雪松香薰蜡烛')}; })()`);
  check("抽屉礼盒印刷外观稿同时映射外袖主展示面、内托各壁与 4 个粘舌", drawerArt.sleeve && drawerArt.tray && drawerArt.tabs === 4 && drawerArt.text, JSON.stringify(drawerArt));
  await sleep(260);
  await browser.screenshot(path.join(SHOTS, "e2e-v2-artwork-drawer.png"));
  await fill("#approver", "桂盛馨");
  await browser.click("#btn-seal");
  await waitFor("document.querySelector('.view-handover')", 10000);
  await sleep(500);
  const drawerHandover = await evaluate(`({
    ribbon: document.querySelector('.record-ribbon')?.innerText.replace(/\\s+/g,' '),
    files: [...document.querySelectorAll('.file-row')].map(x=>({kind:x.dataset.export, code:x.querySelector('code')?.innerText})),
    heading: document.querySelector('.drawing-head h4')?.innerText.replace(/\\s+/g,' '),
    exportNote: document.querySelector('.package-note')?.innerText || ''
  })`);
  check("抽屉礼盒可签核封存并生成 6 类交接文件（DXF/SVG/CMF/CSV/PDF/JSON）", drawerHandover.ribbon.includes("桂盛馨") && drawerHandover.files.length === 6 && drawerHandover.files.some((f) => f.kind === "artwork" && f.code.includes("印刷外观稿")) && drawerHandover.heading.includes("折叠抽屉礼盒"), JSON.stringify(drawerHandover).slice(0, 500));
  const drawerDir = path.join(DOWNLOADS, "drawer-桂盛馨-kraft");
  await fs.mkdir(drawerDir, { recursive: true });
  await browser.setDownloads(drawerDir);
  const drawerDl = {};
  for (const [kind, ext] of [["dxf", ".dxf"], ["svg", ".svg"], ["artwork", "印刷外观稿.svg"], ["csv", ".csv"], ["json", ".json"], ["zip", ".zip"]]) {
    const result = await download(`[data-export="${kind}"]`, drawerDir, (name) => name.endsWith(ext) && !name.endsWith(".crdownload"));
    drawerDl[kind] = result;
    check(`下载抽屉礼盒 ${kind.toUpperCase()} 文件`, result.size > 100, `${result.name} (${result.size} bytes)`);
  }
  const drawerPdfName = drawerHandover.files.find((f) => f.kind === "pdf").code.replace(/\.pdf$/i, ".pdf");
  const drawerPdfData = await browser.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
  const drawerPdfPath = path.join(drawerDir, drawerPdfName);
  await fs.writeFile(drawerPdfPath, Buffer.from(drawerPdfData.data, "base64"));
  drawerDl.pdf = { path: drawerPdfPath, size: (await fs.stat(drawerPdfPath)).size, name: drawerPdfName };
  check("抽屉礼盒 A4 规格书（含 CMF 图、核价单）可生成真实 PDF", drawerDl.pdf.size > 150000, `${drawerDl.pdf.name} (${drawerDl.pdf.size} bytes)`);
  await fs.writeFile(path.join(drawerDir, "download-manifest.json"), JSON.stringify(drawerDl, null, 2));
  report.downloads.drawer = drawerDl;
  report.flows.drawerHandover = drawerHandover;
  await sleep(3300);
  await browser.screenshot(path.join(SHOTS, "e2e-v2-drawer-handover.png"));

  // ——— 07 非法输入在听需阶段被拦截 ——————————————————————————————
  await reload();
  await browser.click("#new-design-btn");
  await sleep(180);
  await browser.click('[data-action="run"]');
  await waitFor("document.querySelector('.view-brief .alert-error')", 4000);
  const inputError = await evaluate("document.querySelector('.alert-error').innerText.replace(/\\s+/g,' ')");
  check("空表单直接运行时给出字段级错误而不是崩溃", inputError.includes("请填写有效的正面宽 L") && inputError.includes("毛重"), inputError);
  report.flows.invalidInput = inputError;

  // ——— 08 移动端响应式：完整走一遍到方案决策 —————————————————————
  await browser.setViewport(390, 844);
  await reload(700);
  const mobileHome = await evaluate("({overflow:document.documentElement.scrollWidth-window.innerWidth, width:window.innerWidth, btn:!!document.querySelector('[data-action=run]')})");
  check("移动端 390×844 需求页无横向溢出", mobileHome.overflow <= 0 && mobileHome.width === 390, JSON.stringify(mobileHome));
  await browser.screenshot(path.join(SHOTS, "e2e-mobile-brief.png"), { fullPage: true });
  await runToDecision();
  const mobileDecision = await evaluate("({overflow:document.documentElement.scrollWidth-window.innerWidth, cards:document.querySelectorAll('.candidate-card').length, workspace:!!document.querySelector('.decision-workspace')})");
  check("移动端方案页三候选与工作区可用且无横向溢出", mobileDecision.overflow <= 0 && mobileDecision.cards === 3 && mobileDecision.workspace, JSON.stringify(mobileDecision));
  await browser.screenshot(path.join(SHOTS, "e2e-mobile-decision.png"), { fullPage: true });
  report.flows.mobile = { home: mobileHome, decision: mobileDecision };
  await browser.setViewport(1440, 1020);

  // ——— 09 运行期错误收集 ——————————————————————————————————————
  const runtimeErrors = browser.events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error") || e.method === "Runtime.consoleAPICalled" && e.params.type === "error");
  report.runtimeErrors = runtimeErrors.slice(0, 10);
  check("全流程浏览器零未捕获异常、零 console.error", runtimeErrors.length === 0, JSON.stringify(runtimeErrors.slice(0, 2)));
  report.finishedAt = new Date().toISOString();
  report.result = "PASS";
  report.totalChecks = report.checks.length;
  await fs.writeFile(path.join(EVIDENCE, "e2e-report.json"), JSON.stringify(report, null, 2));
  console.log(`E2E PASS · ${report.checks.length} checks · ${report.downloads.candle ? Object.keys(report.downloads.candle).length : 0} candle artifacts`);
  console.log("recordIds", report.flows.handover?.recordId, report.flows.warningHandover?.recordId);
  console.log("downloads", JSON.stringify(Object.fromEntries(Object.entries(report.downloads.candle || {}).map(([k, v]) => [k, `${v.name} (${v.size})`])), null, 2));
} catch (error) {
  report.result = "FAIL";
  report.error = error.stack || String(error);
  await fs.mkdir(EVIDENCE, { recursive: true }).catch(() => {});
  await fs.writeFile(path.join(EVIDENCE, "e2e-report.json"), JSON.stringify(report, null, 2)).catch(() => {});
  try {
    await browser.screenshot(path.join(SHOTS, "e2e-FAILURE.png"));
  } catch {}
  console.error("E2E FAILED:", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
