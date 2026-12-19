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
  const openRefine = async () => {
    await browser.evaluate("document.querySelector('#refine-panel').open = true");
    await sleep(160);
  };
  const scrollToSelector = async (selector, offset = 84) => {
    await browser.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return; const y=el.getBoundingClientRect().top+window.scrollY-${offset}; const prev=document.documentElement.style.scrollBehavior; document.documentElement.style.scrollBehavior='auto'; window.scrollTo(0, Math.max(0,y)); document.documentElement.style.scrollBehavior=prev; })()`);
    await sleep(180);
  };
  const runToProposals = async (action = "run-from-text") => {
    await browser.click(`[data-action="${action}"]`);
    await waitFor("document.querySelector('.view-decision.is-proposals')", 15000);
    await sleep(250);
  };
  const runToDecision = async (action = "run-from-text") => {
    await runToProposals(action);
    await browser.click('[data-action="go-decision"]');
    await waitFor("document.querySelector('.view-decision.is-decide')", 6000);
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
  await reload(900);
  await waitFor("document.querySelector('#hero-3d')?.dataset.threeState === 'ready'", 10000);
  await waitFor("document.querySelector('#hero-3d')?.dataset.openPercent === '100' && document.querySelector('#hero-3d')?.dataset.openPlaying === 'false'", 7000);
  await waitFor("document.querySelector('#brief-live-3d')?.dataset.live3d === 'ready'", 5000);
  await sleep(160);
  const home = await evaluate(`(() => ({
    title: document.title,
    h1: document.querySelector('#hero-title')?.innerText.replace(/\\s+/g,' '),
    heroState: document.querySelector('#hero-3d')?.dataset.threeState,
    heroOpen: document.querySelector('#hero-3d')?.dataset.openPercent,
    heroPlaying: document.querySelector('#hero-3d')?.dataset.openPlaying,
    heroKind: document.querySelector('#hero-3d')?.dataset.openKind,
    heroControls: !!document.querySelector('#hero-3d .box3d-controls'),
    heroButton: document.querySelector('#hero-3d .box3d-play')?.innerText || '',
    heroOverlap: Math.round(document.querySelector('#hero-3d canvas').getBoundingClientRect().bottom - document.querySelector('#hero-3d .box3d-controls').getBoundingClientRect().top),
    heroContent: document.querySelector('#hero-3d')?.dataset.contentType || '',
    live3d: document.querySelector('#brief-live-3d')?.dataset.live3d || '',
    live3dCanvas: !!document.querySelector('#brief-live-3d .live3d-canvas'),
    agentCards: document.querySelectorAll('#agent-board .method-agent').length,
    methodOnMain: !!document.querySelector('main #method'),
    helpLink: !!document.querySelector('a[href="./help.html"]'),
    recordsDialog: !!document.querySelector('dialog#records-dialog'),
    onboardingVisible: !document.querySelector('#onboarding')?.hidden,
    sliders: document.querySelectorAll('.parameter-range').length,
    examples: document.querySelectorAll('.example-card').length,
    refineOpen: document.querySelector('#refine-panel')?.open,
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
  report.flows.home = home;
  await browser.screenshot(path.join(SHOTS, "e2e-v21-hero.png"));
  await browser.screenshot(path.join(SHOTS, "e2e-v22-hero.png"));
  check("首页大字明确写「包装设计助手」；3D 打开演示只播一次并停在100%（不循环）", home.h1.includes("包装设计助手") && home.title.includes("包装设计助手") && home.heroState === "ready" && home.heroOpen === "100" && home.heroPlaying === "false" && home.heroButton.includes("收合") && home.heroControls, JSON.stringify(home));
  check("首屏 3D 已装入内容物占位体（蜡烛罐）；播放控件独立在底部工具条，不遮挡画布", home.heroContent.includes("雪松香薰蜡烛") && home.heroContent.includes("玻璃罐") && home.heroOverlap <= 0, `overlap=${home.heroOverlap}`);
  check("长说明已移出主页面：主页面无方法/智能体区，独立帮助链接与记录弹层均在", home.agentCards === 0 && home.methodOnMain === false && home.helpLink && home.recordsDialog && home.title.includes("包装设计助手"), JSON.stringify(home));
  check("需求页已有常驻 3D 草模；首次进入显示可跳过三步引导气泡，高级工艺仍折叠", home.live3d === "ready" && home.live3dCanvas && home.onboardingVisible === true && home.refineOpen === false, JSON.stringify(home));
  check("初始为需求简报视图并载入示例", home.view.includes("view-brief") && home.brand === "山见" && home.product === "雪松香薰蜡烛");
  check("v2.2 入口：4 条实时滑块、7 个可改案例、2 盒型 / 4 CMF / 2 纸种 / 4 色数 / 3 表面", home.sliders === 4 && home.examples === 7 && home.structures === 2 && home.themes === 4 && home.stockOptions === 2 && home.printColorOptions === 4 && home.finishOptions === 3, JSON.stringify(home));
  check("桌面 1440×1020 无横向溢出", home.overflow <= 0, `overflow=${home.overflow}`);
  const requestUrls = [...new Set(browser.events.filter((e) => e.method === "Network.requestWillBeSent").map((e) => e.params.request.url))];
  const external = requestUrls.filter((url) => !url.startsWith(BASE.replace(/\/$/, "")) && !url.startsWith("blob:") && !url.startsWith("data:"));
  report.externalRequests = external;
  check("全程仅加载本地静态资源，无外部 API 请求", external.length === 0, JSON.stringify(requestUrls));

  // 首屏开合可以暂停/播放；引导可关闭，后续不再显示。
  await browser.evaluate(`(() => { const el=document.querySelector('#hero-3d .box3d-open-range'); el.value='37'; el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(160);
  const pausedOpen = await evaluate("({pct:document.querySelector('#hero-3d').dataset.openPercent, playing:document.querySelector('#hero-3d').dataset.openPlaying})");
  check("首屏开合可暂停在任意角度：拖到 37% 即停", pausedOpen.pct === "37" && pausedOpen.playing === "false", JSON.stringify(pausedOpen));
  await browser.click("#hero-3d .box3d-play");
  await sleep(260);
  check("点开合演示按钮可从当前角度继续播放", (await evaluate("document.querySelector('#hero-3d').dataset.openPlaying")) === "true");
  await browser.click("#onboarding-dismiss");
  await sleep(160);
  check("首次引导可一键跳过，并记住不再出现", (await evaluate("document.querySelector('#onboarding').hidden")) === true);

  // 独立帮助页：五个工具卡片真实渲染，名称不再冒充智能体。
  await browser.goto(`${BASE}help.html`, 500);
  const helpPage = await evaluate(`({heading:document.querySelector('h1')?.innerText.replace(/\\s+/g,' '), cards:document.querySelectorAll('#agent-board .method-agent').length, text:document.querySelector('#agent-board')?.innerText.replace(/\\s+/g,' ') || '', hasBoundaries:!!document.querySelector('#boundaries'), back:!!document.querySelector('a[href="./index.html"]')})`);
  report.flows.help = helpPage;
  check("独立帮助页承载长说明、工具说明与边界，五个工具名与能力对齐", helpPage.cards === 5 && helpPage.heading.includes("说明") && helpPage.text.includes("需求解析器") && helpPage.text.includes("核价助手") && helpPage.text.includes("版本封存") && !helpPage.text.includes("智能体") && helpPage.hasBoundaries && helpPage.back, helpPage.text.slice(0, 220));
  await browser.screenshot(path.join(SHOTS, "e2e-v21-help.png"));
  await reload(750);

  // 语音主入口：用替身识别器模拟浏览器回调，验证语音→回显→解析全链路（不实际调用云端）。
  await browser.evaluate(`(() => {
    class FakeSpeechRecognition {
      start() {
        setTimeout(() => {
          const result = [{ transcript: '为品牌「声作」设计一款「语音茶罐」纸盒。成品尺寸 90×60×70 mm，单件毛重 220 g，首批 300 盒，不易碎，无需内衬。' }];
          result.isFinal = true;
          this.onresult?.({ resultIndex: 0, results: [result] });
          setTimeout(() => this.onend?.(), 80);
        }, 120);
      }
      stop() { this.onend?.(); }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: FakeSpeechRecognition, configurable: true });
  })()`);
  await browser.click('#voice-brief-btn');
  await waitFor("document.querySelector('#field-product')?.value === '语音茶罐'", 5000);
  await sleep(250);
  const voiceResult = await evaluate(`({brand:document.querySelector('#field-brand')?.value,product:document.querySelector('#field-product')?.value,L:document.querySelector('#field-L')?.value,weight:document.querySelector('#field-weight')?.value,text:document.querySelector('#brief-text')?.value.slice(0,50),label:document.querySelector('#voice-label')?.innerText, listening:document.querySelector('#voice-brief-btn')?.getAttribute('aria-pressed'), live:!!document.querySelector('#brief-live-preview svg')})`);
  report.flows.voice = voiceResult;
  check("浏览器语音转写→自然语言解析→字段回显→实时形体（无实际云调用，用替身识别器验证）", voiceResult.brand === "声作" && voiceResult.product === "语音茶罐" && voiceResult.L === "90" && voiceResult.weight === "220" && voiceResult.text.includes("「声作」") && voiceResult.label === "语音输入" && voiceResult.listening === "false" && voiceResult.live, JSON.stringify(voiceResult));
  await reload(750);

  // 滑块：拖动 L 实时更新数字与展开形体；越界数字自动夹到允许范围。
  await openRefine();
  await waitFor("document.querySelector('#brief-live-3d')?.dataset.live3d === 'ready'", 5000);
  const sliderBefore = await evaluate(`({v:document.querySelector('#field-L').value, box:document.querySelector('#brief-live-preview svg')?.getAttribute('viewBox') || '', inside:document.querySelector('#brief-live-preview')?.dataset.inside || '', rev:document.querySelector('#brief-live-3d')?.dataset.live3dRev || '', slidersInLive:document.querySelectorAll('.brief-live .live-slider-list .slider-row').length})`);
  await browser.evaluate(`(() => { const el=document.querySelector('#range-L'); el.value='110'; el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(650);
  const sliderAfter = await evaluate(`({v:document.querySelector('#field-L').value, box:document.querySelector('#brief-live-preview svg')?.getAttribute('viewBox') || '', inside:document.querySelector('#brief-live-preview')?.dataset.inside || '', rev:document.querySelector('#brief-live-3d')?.dataset.live3dRev || '', hint:document.querySelector('#listener-hint')?.innerText || ''})`);
  report.flows.liveSlider = { before: sliderBefore, after: sliderAfter };
  check("滑块常驻需求页：拖 L 78→110 时，数字同步、2D viewBox 改变，设计内尺寸 80→112 mm，且 3D 草模 rev 增长（2D+3D同时更新）", sliderBefore.slidersInLive === 4 && sliderAfter.v === "110" && sliderAfter.box !== sliderBefore.box && sliderAfter.inside === "112 × 54 × 84" && sliderBefore.inside === "80 × 54 × 84" && Number(sliderAfter.rev) > Number(sliderBefore.rev), `${JSON.stringify(sliderBefore)} → ${JSON.stringify(sliderAfter)}`);
  await browser.click('[data-action="quick-stock"][data-value="kraft"]');
  await waitFor("document.querySelector('#field-stock')?.value === 'kraft' && document.querySelector('#brief-live-3d')?.dataset.live3dStock === 'kraft' && document.querySelector('#brief-live-3d')?.dataset.live3d === 'ready'", 5000);
  await sleep(600);
  const paperLive = await evaluate(`({active:document.querySelector('.quick-toggle button.is-active')?.innerText || '', stock:document.querySelector('#field-stock')?.value, liveStock:document.querySelector('#brief-live-3d')?.dataset.live3dStock, paper:document.querySelector('#brief-live-preview')?.dataset.paper || '', liveCanvas:!!document.querySelector('#brief-live-3d .live3d-canvas')})`);
  report.flows.livePaper = paperLive;
  check("点击「牛皮卡」：纸张选项与 3D 草模同时切为 kraft，纸板信息变为牛皮卡·对应克重/卡尺", paperLive.active === "牛皮卡" && paperLive.stock === "kraft" && paperLive.liveStock === "kraft" && paperLive.paper.includes("牛皮卡") && paperLive.liveCanvas, JSON.stringify(paperLive));
  await browser.screenshot(path.join(SHOTS, "e2e-v22-brief-live.png"));
  await browser.evaluate(`(() => { const el=document.querySelector('#field-H'); const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set; s.call(el,'9999'); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await sleep(180);
  const clampedH = await evaluate("document.querySelector('#field-H').value");
  await browser.evaluate(`(() => { const el=document.querySelector('#field-weight'); const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set; s.call(el,'9999'); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await sleep(180);
  const clampedW = await evaluate("document.querySelector('#field-weight').value");
  check("越界手输数字被夹回机制范围：H 9999→300 mm，重量 9999→1000 g", clampedH === "300" && clampedW === "1000", `${clampedH} / ${clampedW}`);
  await reload(750);
  await browser.click('[data-example="perfume"]');
  await sleep(320);
  const loadedCase = await evaluate(`({style:document.querySelector('input[name="styleId"]:checked')?.value, theme:document.querySelector('input[name="artworkTheme"]:checked')?.value, stock:document.querySelector('#field-stock')?.value, colors:document.querySelector('#field-print-colors')?.value, finish:document.querySelector('#field-finish')?.value, refineOpen:document.querySelector('#refine-panel')?.open, origin:document.querySelector('.refine-origin')?.innerText || '', text:document.querySelector('#brief-text')?.value.slice(0,32), live:!!document.querySelector('#brief-live-preview svg')})`);
  report.flows.caseLibrary = loadedCase;
  check("从案例库直接起步：香水礼盒载入抽屉+月白夜航+覆哑膜并展开精修，原案例保持只读常量", loadedCase.style === "drawer" && loadedCase.theme === "yuebai" && loadedCase.stock === "white" && loadedCase.colors === "4" && loadedCase.finish === "matte" && loadedCase.refineOpen === true && loadedCase.origin.includes("来自案例") && loadedCase.origin.includes("你的版本") && loadedCase.text.includes("栎下") && loadedCase.live, JSON.stringify(loadedCase));
  await reload(750);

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
  check("编辑滑块/数字后明确提示以当前滑块/参数为准（不被旧文字覆盖）", ownershipHint.includes("以当前滑块 / 参数为准"), ownershipHint);
  await runToDecision("run");
  const soapCards = await candidateInfo();
  const soapLite = soapCards.find((c) => c.id === "candidate-lite");
  check("表单改写为 350 g 后，轻量档按 350 g 被否决（未被旧简报 110 g 覆盖）", soapLite.notes.includes("350 g") && soapLite.notes.includes("300 g"), soapLite.notes);
  check("350 g 手工皂场景推荐均衡档", soapCards.find((c) => c.id === "candidate-balanced").recommended === true);
  report.flows.formOwnership = { hint: ownershipHint, candidates: soapCards };
  await reload();

  // ——— 04 主流程：香薰蜡烛 → 三候选 → 否决 → 签核 → 交接 —————————————
  await browser.click('[data-action="run-from-text"]');
  await sleep(760);
  const processingMid = await evaluate(`({view: document.querySelector('#app-view .view')?.className, done: document.querySelectorAll('.pipeline-agent.is-done').length, running: document.querySelectorAll('.pipeline-agent.is-running').length, logs: document.querySelectorAll('.log-row').length})`);
  check("自然语言主入口直接生成方案：本地工具链运行中可见状态与日志", processingMid.logs >= 2 && processingMid.done + processingMid.running >= 2, JSON.stringify(processingMid));
  await waitFor("document.querySelector('.view-decision.is-proposals')", 15000);
  await sleep(300);
  const proposalsLanding = await evaluate(`({view:document.querySelector('#app-view .view')?.className,step:document.querySelector('#stepper li.is-current')?.dataset.step,next:!!document.querySelector('[data-action="go-decision"]'),backBrief:!!document.querySelector('[data-action="go-brief"]'),hasSignoff:!!document.querySelector('#signoff-panel'),hasCost:!!document.querySelector('[data-testid="production-panel"]'),mode:document.querySelector('.segmented-preview .is-active')?.dataset.mode,status:document.querySelector('#workspace-status-text')?.innerText})`);
  report.flows.proposals = proposalsLanding;
  check("运行结束停在独立的 Step02「看方案」，不会自动跳到决策/签核", proposalsLanding.view.includes("is-proposals") && proposalsLanding.step === "2" && proposalsLanding.next && proposalsLanding.backBrief && !proposalsLanding.hasSignoff && !proposalsLanding.hasCost && proposalsLanding.mode === "fold" && proposalsLanding.status.includes("可停留"), JSON.stringify(proposalsLanding));
  const candleCards = await candidateInfo();
  report.flows.candle = { cards: candleCards };
  check("香薰蜡烛输出三套候选", candleCards.length === 3);
  check("轻量档被否决：显示 2 项否决并给出重量依据", candleCards.find((c) => c.id === "candidate-lite").text.includes("2 否决") && candleCards.find((c) => c.id === "candidate-lite").notes.includes("装不下 320 g"));
  check("均衡档通过", candleCards.find((c) => c.id === "candidate-balanced").text.includes("11 通过"));
  check("稳固档为系统推荐且默认选中", candleCards.find((c) => c.id === "candidate-strong").recommended && candleCards.find((c) => c.id === "candidate-strong").selected);
  const traceSummary = await evaluate("[...document.querySelectorAll('.check-item')].map(x=>x.innerText.replace(/\\s+/g,' ').slice(0,90))");
  report.flows.candle.visibleChecks = traceSummary;
  // —— v2.2：折叠演示在真正进入视口时启动；只播一次，可拖进度/暂停/重播。
  await scrollToSelector("#drawing-canvas");
  await waitFor("document.querySelector('#fold3d-mount')?.dataset.foldState === 'ready'", 8000);
  await waitFor("document.querySelector('#fold3d-mount')?.dataset.foldPlaying === 'true'", 3000);
  await sleep(520);
  const foldMid = await evaluate(`({kind:document.querySelector('#fold3d-mount')?.dataset.foldKind,parts:document.querySelector('#fold3d-mount')?.dataset.foldParts,detail:document.querySelector('#fold3d-mount')?.dataset.foldDetail,pct:Number(document.querySelector('#fold3d-mount')?.dataset.foldPercent),playing:document.querySelector('#fold3d-mount')?.dataset.foldPlaying,stage:document.querySelector('#fold3d-mount')?.dataset.foldStage,controlsOutside:document.querySelector('#fold3d-mount canvas').getBoundingClientRect().bottom <= document.querySelector('#fold3d-mount .fold3d-controls').getBoundingClientRect().top})`);
  report.flows.foldMid = foldMid;
  check("看方案页默认进入「折叠过程」：13个真实刀模部件开始折起，进入视口才自动播放一次，工具条不遮模型", foldMid.kind === "RTE" && foldMid.parts === "13" && foldMid.detail === "walls+glue+2lid+2tuck+4dust" && foldMid.playing === "true" && foldMid.pct > 0 && foldMid.pct < 100 && foldMid.stage.includes("折起") && foldMid.controlsOutside, JSON.stringify(foldMid));
  await browser.screenshot(path.join(SHOTS, "e2e-v22-fold-mid.png"));
  await browser.evaluate(`(() => { const r=document.querySelector('#fold3d-mount .fold-range'); r.value='35'; r.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(220);
  const foldPaused = await evaluate("({pct:document.querySelector('#fold3d-mount')?.dataset.foldPercent,playing:document.querySelector('#fold3d-mount')?.dataset.foldPlaying,stage:document.querySelector('#fold3d-mount')?.dataset.foldStage})");
  check("折叠演示可暂停/拖动进度：停到35%并显示「四壁折起 · 粘口内折」阶段", foldPaused.pct === "35" && foldPaused.playing === "false" && foldPaused.stage === "四壁折起 · 粘口内折", JSON.stringify(foldPaused));
  await browser.click("#fold3d-mount .fold-play");
  await waitFor("document.querySelector('#fold3d-mount')?.dataset.foldPercent === '100' && document.querySelector('#fold3d-mount')?.dataset.foldPlaying === 'false'", 9000);
  const foldDone = await evaluate("({pct:document.querySelector('#fold3d-mount')?.dataset.foldPercent,playing:document.querySelector('#fold3d-mount')?.dataset.foldPlaying,stage:document.querySelector('#fold3d-mount')?.dataset.foldStage,button:document.querySelector('#fold3d-mount .fold-play')?.innerText})");
  check("折叠演示播到100%自动停止在「先折插舌再合盖 · 成型完成」，不循环；按钮变「重播折叠」", foldDone.pct === "100" && foldDone.playing === "false" && foldDone.stage === "先折插舌再合盖 · 成型完成" && foldDone.button.includes("重播"), JSON.stringify(foldDone));
  await browser.screenshot(path.join(SHOTS, "e2e-v22-fold-final.png"));

  // —— v2.2：流程可回退。Step02→Step01 保留设计，返回入口可回到同一份方案。
  await browser.click('[data-action="go-brief"]');
  await waitFor("document.querySelector('.view-brief-v21')", 5000);
  await sleep(700);
  const backFromProposals = await evaluate("({step:document.querySelector('#stepper li.is-current')?.dataset.step,resume:!!document.querySelector('.resume-run-bar [data-action=\"go-proposals\"]'),sameL:document.querySelector('#field-L')?.value,live:document.querySelector('#brief-live-3d')?.dataset.live3d})");
  check("看方案可退回修改需求：Step01高亮、设计保留、出现「返回刚才的方案」且需求页3D恢复", backFromProposals.step === "1" && backFromProposals.resume && backFromProposals.sameL === "78" && backFromProposals.live === "ready", JSON.stringify(backFromProposals));
  await browser.click('.resume-run-bar [data-action="go-proposals"]');
  await waitFor("document.querySelector('.view-decision.is-proposals')", 5000);
  await sleep(220);
  check("不修改可直接返回刚才的三套候选（无需重算）", (await evaluate("document.querySelector('#stepper li.is-current')?.dataset.step")) === "2");
  await browser.click('[data-action="go-decision"]');
  await waitFor("document.querySelector('.view-decision.is-decide')", 6000);
  await sleep(300);
  const decisionLanding = await evaluate("({step:document.querySelector('#stepper li.is-current')?.dataset.step,signoff:!!document.querySelector('#signoff-panel'),backProposals:!!document.querySelector('[data-action=\"go-proposals\"]'),backBrief:!!document.querySelector('[data-action=\"go-brief\"]')})");
  check("点「进入核价与签核」才到 Step03：签核面板出现，并保留退回看方案/修改需求两个入口", decisionLanding.step === "3" && decisionLanding.signoff && decisionLanding.backProposals && decisionLanding.backBrief, JSON.stringify(decisionLanding));
  await browser.click('[data-action="go-proposals"]');
  await waitFor("document.querySelector('.view-decision.is-proposals')", 5000);
  await browser.click('[data-action="go-decision"]');
  await waitFor("document.querySelector('.view-decision.is-decide')", 5000);
  await sleep(240);
  await browser.click('[data-action="set-preview"][data-mode="3d"]');
  await waitFor("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready'", 8000);
  await waitFor("document.querySelector('#box3d-mount')?.dataset.openPercent === '100' && document.querySelector('#box3d-mount')?.dataset.openPlaying === 'false'", 7000);
  await sleep(250);
  const v2Decision = await evaluate(`({
    productionLines: document.querySelectorAll('.cost-line').length,
    routeCards: document.querySelectorAll('.route-card').length,
    total: document.querySelector('.production-total strong')?.innerText || '',
    winner: document.querySelector('.route-card.is-winner')?.innerText.replace(/\\s+/g,' ') || '',
    warningChips: document.querySelectorAll('.production-chips span').length,
    strongCard: document.querySelector('[data-candidate-card="candidate-strong"]')?.innerText.replace(/\\s+/g,' ') || '',
    threeState: document.querySelector('#box3d-mount')?.dataset.threeState || '',
    threeStyle: document.querySelector('#box3d-mount')?.dataset.threeStyle || '',
    threeDetail: document.querySelector('#box3d-mount')?.dataset.threeDetail || '',
    canvasWidth: document.querySelector('#box3d-mount .box3d-canvas')?.width || 0,
    canvasHeight: document.querySelector('#box3d-mount .box3d-canvas')?.height || 0,
    openPercent: document.querySelector('#box3d-mount')?.dataset.openPercent || '',
    openPlaying: document.querySelector('#box3d-mount')?.dataset.openPlaying || '',
    controlsOverlap: Math.round((document.querySelector('#box3d-mount .box3d-canvas')?.getBoundingClientRect().bottom || 0) - (document.querySelector('#box3d-mount .box3d-controls')?.getBoundingClientRect().top || 0)),
    title: document.querySelector('.drawing-head h4')?.innerText.replace(/\\s+/g,' ') || ''
  })`);
  report.flows.v2Decision = v2Decision;
  check("候选卡升级为含印刷/表面/后道的综合成本估算", v2Decision.strongCard.includes("综合成本估算") && v2Decision.strongCard.includes("¥843.78") && v2Decision.strongCard.includes("数码印刷"), v2Decision.strongCard.slice(0, 260));
  check("完整核价面板：6 个成本项、2 条印刷路线、小批量推荐数码、综合 ¥843.78", v2Decision.productionLines === 6 && v2Decision.routeCards === 2 && v2Decision.total === "¥843.78" && v2Decision.winner.includes("数码印刷") && v2Decision.warningChips >= 4, JSON.stringify(v2Decision));
  check("本地 Three.js 3D 预览真实初始化（RTE、WebGL canvas有像素），并含4片防尘翼与顶插舌", v2Decision.threeState === "ready" && v2Decision.threeStyle === "RTE" && v2Decision.threeDetail === "body+inner+lid+4dust+topTuck" && v2Decision.canvasWidth > 500 && v2Decision.canvasHeight > 300 && v2Decision.title.includes("反插管式折叠盒"), JSON.stringify(v2Decision));
  check("方案页 3D 打开演示也只播一次停在100%，且底部工具条不遮模型", v2Decision.openPercent === "100" && v2Decision.openPlaying === "false" && v2Decision.controlsOverlap <= 0, JSON.stringify({ percent: v2Decision.openPercent, playing: v2Decision.openPlaying, overlap: v2Decision.controlsOverlap }));
  await scrollToSelector(".drawing-panel");
  await sleep(260);
  await browser.screenshot(path.join(SHOTS, "e2e-v2-3d-rte.png"));
  const threeRect = await evaluate("(() => { const r=document.querySelector('#box3d-mount .box3d-canvas').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()");
  const dragX = Math.round(threeRect.x + threeRect.w * 0.55);
  const dragY = Math.round(threeRect.y + threeRect.h * 0.45);
  await browser.send("Input.dispatchMouseEvent", { type: "mousePressed", x: dragX, y: dragY, button: "left", clickCount: 1 });
  await browser.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dragX + 120, y: dragY + 8, button: "left", buttons: 1 });
  await browser.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: dragX + 120, y: dragY + 8, button: "left", clickCount: 1 });
  await sleep(300);
  check("3D 视图响应真实鼠标拖动（可旋转查看外观）", (await evaluate("document.querySelector('#box3d-mount')?.dataset.userInteracted")) === "true");
  await scrollToSelector(".view-decision");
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
  await scrollToSelector(".drawing-panel");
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
    backDecision: !!document.querySelector('.view-handover [data-action="go-decision"]'),
    backBrief: !!document.querySelector('.view-handover [data-action="go-brief"]'),
    historyRows: document.querySelectorAll('.record-row').length,
    printReady: !!document.querySelector('#print-root .print-doc'),
    overflow: document.documentElement.scrollWidth - window.innerWidth
  })`);
  report.flows.handover = handover;
  check("签核后进入工程交接并生成封存记录号", handover.heading.includes("文件可以交给下一位了") && /^HX-\d{8}-\d{6}-[A-F0-9]{4}$/.test(handover.recordId), JSON.stringify({ recordId: handover.recordId, heading: handover.heading }));
  check("封存记录显示签核人桂盛馨", handover.signer.includes("桂盛馨"));
  check("六类工程文件全部就绪（新增印刷外观稿）", handover.files.length === 6 && ["dxf", "svg", "artwork", "csv", "pdf", "json"].every((k) => handover.files.some((f) => f.kind === k)) && handover.files.some((f) => f.kind === "csv" && f.text.includes("完整核价")));
  check("第五个工具「版本封存」完成轨迹，共 5 条", handover.traceCount === 5 && handover.lastTrace.includes("版本封存"), handover.lastTrace);
  check("交付不是死路：交接页提供「返回做决定 / 重新选择」与「修改需求」，签核记录保留", handover.backDecision && handover.backBrief);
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
  await openRefine();
  await browser.click("#field-liner");
  await sleep(160);
  const linerOff = await evaluate("document.querySelector('#field-liner').checked === false && document.querySelector('#listener-hint').innerText.includes('以当前滑块 / 参数为准')");
  check("取消内衬后按结构化表单值计算", linerOff === true);
  await runToDecision("run");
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
  check("警示确认后版本封存助手完成签核", secondHandover.traceLast.includes("版本封存") && secondHandover.traceLast.includes("赵淞"), secondHandover.traceLast);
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
  await browser.click("#records-toggle");
  await sleep(300);
  await browser.screenshot(path.join(SHOTS, "e2e-records-two.png"));
  const historyCount = await evaluate("document.querySelectorAll('.record-row').length");
  check("两名成员的两条签核记录均保留", historyCount === 2, `rows=${historyCount}`);
  await browser.click("#records-close");
  await sleep(180);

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
  await openRefine();
  await browser.click('input[name="styleId"][value="drawer"]');
  await sleep(240);
  const switchedStructure = await evaluate("({summary:document.querySelector('.refine-summary-meta')?.innerText.replace(/\\s+/g,' '), checked:document.querySelector('input[name=\"styleId\"][value=\"drawer\"]')?.checked, refineOpen:document.querySelector('#refine-panel')?.open})");
  check("盒型模板真实切换为抽屉礼盒（选中态与精修摘要同步，展开态保持）", switchedStructure.checked === true && switchedStructure.summary.includes("抽屉礼盒") && switchedStructure.refineOpen === true, JSON.stringify(switchedStructure));
  await select("#field-stock", "kraft");
  await sleep(180);
  await select("#field-finish", "varnish");
  await sleep(180);
  await browser.click('input[name="artworkTheme"][value="maisui"]');
  await sleep(240);
  await runToDecision("run");
  await scrollToSelector("#drawing-canvas");
  await waitFor("document.querySelector('#fold3d-mount')?.dataset.foldState === 'ready'", 8000);
  await waitFor("document.querySelector('#fold3d-mount')?.dataset.foldPlaying === 'true'", 3000);
  await sleep(520);
  const drawerFold = await evaluate("({kind:document.querySelector('#fold3d-mount')?.dataset.foldKind,stage:document.querySelector('#fold3d-mount')?.dataset.foldStage,pct:Number(document.querySelector('#fold3d-mount')?.dataset.foldPercent)})");
  report.flows.drawerFold = drawerFold;
  check("抽屉礼盒也有组装演示：默认「双件套合」，内托正在推入外袖", drawerFold.kind === "DRW" && drawerFold.stage === "内托推入外袖" && drawerFold.pct > 0 && drawerFold.pct < 100, JSON.stringify(drawerFold));
  await browser.screenshot(path.join(SHOTS, "e2e-v22-fold-drawer.png"));
  await browser.click('[data-action="set-preview"][data-mode="3d"]');
  await waitFor("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready'", 8000);
  await waitFor("document.querySelector('#box3d-mount')?.dataset.openPercent === '100' && document.querySelector('#box3d-mount')?.dataset.openPlaying === 'false'", 7000);
  await sleep(250);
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
  await scrollToSelector(".drawing-panel");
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
  await openRefine();
  await browser.click('[data-action="run"]');
  await waitFor("document.querySelector('.view-brief .alert-error')", 4000);
  const inputError = await evaluate("document.querySelector('.alert-error').innerText.replace(/\\s+/g,' ')");
  check("空表单直接运行时给出字段级错误而不是崩溃", inputError.includes("请填写有效的正面宽 L") && inputError.includes("毛重"), inputError);
  report.flows.invalidInput = inputError;

  // ——— 08 移动端响应式：完整走一遍到方案决策 —————————————————————
  await browser.setViewport(390, 844);
  await reload(700);
  const mobileHome = await evaluate("({overflow:document.documentElement.scrollWidth-window.innerWidth, width:window.innerWidth, btn:!!document.querySelector('[data-action=run-from-text]')})");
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
