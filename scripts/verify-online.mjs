#!/usr/bin/env node
/**
 * 对真正对外发布的在线地址做浏览器级验收：不是只看 HTTP 200，而是真实跑完
 * 听需 → 三候选 → 校验 → 人工签核 → 下载 DXF，并与本地验收产物比对哈希。
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./lib/cdp.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const evidence = path.join(ROOT, "evidence");
const deployment = JSON.parse(await fs.readFile(path.join(ROOT, "deployment.json"), "utf8"));
const URL_LIVE = deployment.url;
const OUT_DIR = path.join(evidence, "online-downloads");
const report = { startedAt: new Date().toISOString(), url: URL_LIVE, checks: [] };
const check = (name, condition, detail = "") => {
  assert.ok(condition, `${name} — ${detail}`);
  report.checks.push({ name, status: "pass", detail });
};

const sha256 = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const browser = await launch({ width: 1440, height: 1020 });
try {
  await browser.send("Network.enable");
  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_DIR, { recursive: true });
  await browser.goto(`${URL_LIVE}?verify=${Date.now()}`, 1600);
  for (let i = 0; i < 80; i += 1) {
    if (await browser.evaluate("document.querySelector('#hero-3d')?.dataset.threeState === 'ready'")) break;
    await sleep(100);
  }
  for (let i = 0; i < 70; i += 1) {
    if (await browser.evaluate("document.querySelector('#hero-3d')?.dataset.openPercent === '100' && document.querySelector('#hero-3d')?.dataset.openPlaying === 'false'")) break;
    await sleep(100);
  }
  for (let i = 0; i < 50; i += 1) {
    if (await browser.evaluate("document.querySelector('#brief-live-3d')?.dataset.live3d === 'ready'")) break;
    await sleep(100);
  }
  const home = await browser.evaluate(`(() => {
    const css = getComputedStyle(document.body);
    return {
      title: document.title,
      h1: document.querySelector('#hero-title')?.innerText.replace(/\\s+/g,' '),
      view: document.querySelector('#app-view .view')?.className,
      heroState: document.querySelector('#hero-3d')?.dataset.threeState || '',
      heroKind: document.querySelector('#hero-3d')?.dataset.openKind || '',
      heroOpen: document.querySelector('#hero-3d')?.dataset.openPercent || '',
      heroPlaying: document.querySelector('#hero-3d')?.dataset.openPlaying || '',
      heroControls: !!document.querySelector('#hero-3d .box3d-controls'),
      heroButton: document.querySelector('#hero-3d .box3d-play')?.innerText || '',
      heroOverlap: Math.round(document.querySelector('#hero-3d canvas').getBoundingClientRect().bottom - document.querySelector('#hero-3d .box3d-controls').getBoundingClientRect().top),
      heroContent: document.querySelector('#hero-3d')?.dataset.contentType || '',
      live3d: document.querySelector('#brief-live-3d')?.dataset.live3d || '',
      agentsOnMain: document.querySelectorAll('#agent-board .method-agent').length,
      methodOnMain: !!document.querySelector('main #method'),
      examples: document.querySelectorAll('.example-card').length,
      sliders: document.querySelectorAll('.parameter-range').length,
      onboardingVisible: !document.querySelector('#onboarding')?.hidden,
      helpLink: !!document.querySelector('a[href="./help.html"]'),
      brand: document.querySelector('#field-brand')?.value,
      product: document.querySelector('#field-product')?.value,
      structures: document.querySelectorAll('input[name="styleId"]').length,
      themes: document.querySelectorAll('.theme-option').length,
      version: document.querySelector('#workspace-version')?.innerText,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      badge: !!document.querySelector('[data-deed-badge]'),
      cssLoaded: css.backgroundColor !== 'rgba(0, 0, 0, 0)' && document.styleSheets.length >= 5,
      moduleLoaded: document.querySelector('#hero-3d')?.dataset.threeState === 'ready',
      h1Font: getComputedStyle(document.querySelector('#hero-title')).fontFamily
    };
  })()`);
  report.home = home;
  check("在线 URL 返回并完成浏览器渲染", home.title.includes("盒序") && home.cssLoaded, JSON.stringify(home));
  check("在线首页大字为「盒序 包装设计助手」；3D 打开演示只播一次并停在100%，底部控件不遮画布", home.cssLoaded && home.h1.includes("包装设计助手") && home.title.includes("包装设计助手") && home.heroState === "ready" && home.heroKind === "lid" && home.heroControls && home.heroOpen === "100" && home.heroPlaying === "false" && home.heroButton.includes("收合") && home.heroOverlap <= 0 && home.view.includes("view-brief-v21") && home.version === "v2.2.4", JSON.stringify(home));
  check("在线初始示例与宿主徽标可识别；内容物装载、常驻3D草模、7案例与4滑块就绪", home.brand === "山见" && home.product === "雪松香薰蜡烛" && home.badge === true && home.structures === 2 && home.themes === 4 && home.agentsOnMain === 0 && home.methodOnMain === false && home.helpLink && home.heroContent.includes("玻璃罐") && home.live3d === "ready" && home.examples === 7 && home.sliders === 4 && home.onboardingVisible === true, JSON.stringify(home));
  check("在线桌面 1440 宽无横向溢出", home.overflow <= 0, `overflow=${home.overflow}`);
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-hero.png"));

  await browser.click('[data-action="run-from-text"]');
  const start = Date.now();
  while (Date.now() - start < 15000) {
    if (await browser.evaluate("!!document.querySelector('.view-decision.is-proposals')")) break;
    await sleep(110);
  }
  await sleep(350);
  const proposalsLanding = await browser.evaluate(`({step:document.querySelector('#stepper li.is-current')?.dataset.step,next:!!document.querySelector('[data-action="go-decision"]'),back:!!document.querySelector('[data-action="go-brief"]'),signoff:!!document.querySelector('#signoff-panel'),status:document.querySelector('#workspace-status-text')?.innerText})`);
  report.proposalsLanding = proposalsLanding;
  check("在线运行后停在 Step02「看方案」：不会自动跳转，有下一步与回退入口", proposalsLanding.step === "2" && proposalsLanding.next && proposalsLanding.back && !proposalsLanding.signoff && proposalsLanding.status.includes("可停留"), JSON.stringify(proposalsLanding));
  await browser.evaluate(`(() => { const el=document.querySelector('#drawing-canvas'); const y=el.getBoundingClientRect().top+scrollY-84; const p=document.documentElement.style.scrollBehavior; document.documentElement.style.scrollBehavior='auto'; scrollTo(0,y); document.documentElement.style.scrollBehavior=p; })()`);
  await sleep(250);
  for (let i = 0; i < 50; i += 1) {
    if (await browser.evaluate("document.querySelector('#fold3d-mount')?.dataset.foldState === 'ready' && document.querySelector('#fold3d-mount')?.dataset.foldPlaying === 'true'")) break;
    await sleep(100);
  }
  await sleep(520);
  const onlineFold = await browser.evaluate(`({kind:document.querySelector('#fold3d-mount')?.dataset.foldKind,parts:document.querySelector('#fold3d-mount')?.dataset.foldParts,detail:document.querySelector('#fold3d-mount')?.dataset.foldDetail,pct:Number(document.querySelector('#fold3d-mount')?.dataset.foldPercent),playing:document.querySelector('#fold3d-mount')?.dataset.foldPlaying,stage:document.querySelector('#fold3d-mount')?.dataset.foldStage,outside:document.querySelector('#fold3d-mount canvas')?.getBoundingClientRect().bottom <= document.querySelector('#fold3d-mount .fold3d-controls')?.getBoundingClientRect().top})`);
  report.fold = onlineFold;
  check("在线「折叠过程」按13个真实刀模部件开始折起（粘口+防尘翼+盖/插舌），控件不遮模型", onlineFold.kind === "RTE" && onlineFold.parts === "13" && onlineFold.detail === "walls+glue+2lid+2tuck+4dust" && onlineFold.playing === "true" && onlineFold.pct > 0 && onlineFold.pct < 100 && onlineFold.stage.includes("折起") && onlineFold.outside, JSON.stringify(onlineFold));
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-fold.png"));
  await browser.click('[data-action="go-decision"]');
  for (let i = 0; i < 50; i += 1) {
    if (await browser.evaluate("!!document.querySelector('.view-decision.is-decide')")) break;
    await sleep(100);
  }
  await sleep(250);
  await browser.click('[data-action="set-preview"][data-mode="3d"]');
  for (let i = 0; i < 80; i += 1) {
    if (await browser.evaluate("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready' && document.querySelector('#box3d-mount')?.dataset.openPercent === '100' && document.querySelector('#box3d-mount')?.dataset.openPlaying === 'false'")) break;
    await sleep(100);
  }
  await sleep(250);
  const cards = await browser.evaluate(`[...document.querySelectorAll('.candidate-card')].map(c=>({id:c.dataset.candidateCard, selected:c.classList.contains('is-selected'), recommended:c.classList.contains('is-recommended'), text:c.innerText.replace(/\\s+/g,' ')}))`);
  report.cards = cards;
  check("在线自然语言主入口实际进入方案决策并返回三候选", cards.length === 3);
  check("在线推荐稳固版并展示 1 否决 / 2 通过状态", cards.find((c) => c.id === "candidate-strong").recommended && cards.find((c) => c.id === "candidate-strong").selected && cards.find((c) => c.id === "candidate-lite").text.includes("2 否决") && cards.find((c) => c.id === "candidate-balanced").text.includes("11 通过"));
  const onlineV2 = await browser.evaluate(`({
    three: document.querySelector('#box3d-mount')?.dataset.threeState || '',
    threeStyle: document.querySelector('#box3d-mount')?.dataset.threeStyle || '',
    costLines: document.querySelectorAll('.cost-line').length,
    routes: document.querySelectorAll('.route-card').length,
    total: document.querySelector('.production-total strong')?.innerText || '',
    winner: document.querySelector('.route-card.is-winner')?.innerText.replace(/\\s+/g,' ') || '',
    candidateText: document.querySelector('[data-candidate-card="candidate-strong"]')?.innerText.replace(/\\s+/g,' ') || ''
  })`);
  report.v2 = onlineV2;
  check("在线 v2 真实渲染 Three.js 3D 与综合成本估算", onlineV2.three === "ready" && onlineV2.threeStyle === "RTE" && onlineV2.costLines === 6 && onlineV2.routes === 2 && onlineV2.total === "¥843.78" && onlineV2.winner.includes("数码印刷") && onlineV2.candidateText.includes("综合成本估算"), JSON.stringify(onlineV2));
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-decision.png"));

  await browser.evaluate(`(() => { const el=document.querySelector('#approver'); const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set; s.call(el,'桂盛馨'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await browser.click("#btn-seal");
  const sealStart = Date.now();
  while (Date.now() - sealStart < 10000) {
    if (await browser.evaluate("!!document.querySelector('.view-handover')")) break;
    await sleep(110);
  }
  await sleep(450);
  const handover = await browser.evaluate(`({view:document.querySelector('#app-view .view')?.className, recordId:document.querySelector('.record-ribbon .mono')?.innerText, files:document.querySelectorAll('.file-row').length, trace:document.querySelectorAll('.trace-item').length})`);
  report.handover = handover;
  check("在线完成签核并进入工程交接：6 类文件与 5 条文控轨迹", handover.view.includes("view-handover") && /^HX-/.test(handover.recordId) && handover.files === 6 && handover.trace === 5, JSON.stringify(handover));
  await sleep(3400);
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-handover.png"));

  await browser.setDownloads(OUT_DIR);
  await browser.click('[data-export="dxf"]');
  const dxfPath = await browser.waitForFile(OUT_DIR, (name) => name.endsWith(".dxf"), 10000);
  const onlineBytes = await fs.readFile(dxfPath);
  const localVerification = JSON.parse(await fs.readFile(path.join(evidence, "artifact-verification.json"), "utf8"));
  const base = path.basename(dxfPath);
  const localHash = localVerification.flows.rte.fileSha256[base];
  const onlineHash = sha256(onlineBytes);
  check("在线下载的 DXF 可打开且与本地验收版本字节级哈希一致", onlineBytes.length > 5000 && onlineHash === localHash, `${base} sha256=${onlineHash}`);
  report.onlineDxf = { name: base, bytes: onlineBytes.length, sha256: onlineHash, localHash };

  // v2 第二结构族也必须在线可用：切抽屉礼盒 + 牛皮卡，真实出三候选、3D 与双件核价。
  await browser.goto(`${URL_LIVE}?verifyDrawer=${Date.now()}`, 1500);
  await browser.evaluate("document.querySelector('#refine-panel').open = true");
  await sleep(180);
  await browser.click('input[name="styleId"][value="drawer"]');
  await sleep(320);
  await browser.evaluate(`(() => { const el=document.querySelector('#field-stock'); el.value='kraft'; el.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await sleep(250);
  await browser.click('[data-action="run"]');
  const dStart = Date.now();
  while (Date.now() - dStart < 15000) {
    if (await browser.evaluate("!!document.querySelector('.view-decision.is-proposals')")) break;
    await sleep(110);
  }
  await sleep(250);
  await browser.click('[data-action="set-preview"][data-mode="3d"]');
  for (let i = 0; i < 80; i += 1) {
    if (await browser.evaluate("document.querySelector('#box3d-mount')?.dataset.threeState === 'ready' && document.querySelector('#box3d-mount')?.dataset.openPercent === '100' && document.querySelector('#box3d-mount')?.dataset.openPlaying === 'false'")) break;
    await sleep(100);
  }
  await sleep(250);
  await browser.click('[data-action="go-decision"]');
  for (let i = 0; i < 50; i += 1) {
    if (await browser.evaluate("!!document.querySelector('.view-decision.is-decide')")) break;
    await sleep(100);
  }
  await sleep(350);
  const drawerOnline = await browser.evaluate(`({
    title: document.querySelector('.drawing-head h4')?.innerText.replace(/\\s+/g,' ') || '',
    cards: document.querySelectorAll('.candidate-card').length,
    recommended: document.querySelector('.candidate-card.is-recommended')?.dataset.candidateCard || '',
    selectedText: document.querySelector('.candidate-card.is-selected')?.innerText.replace(/\\s+/g,' ') || '',
    productionLines: document.querySelectorAll('.cost-line').length,
    prodText: document.querySelector('[data-testid="production-panel"]')?.innerText.replace(/\\s+/g,' ') || '',
    three: document.querySelector('#box3d-mount')?.dataset.threeState || '',
    threeStyle: document.querySelector('#box3d-mount')?.dataset.threeStyle || '',
    overflow: document.documentElement.scrollWidth - window.innerWidth
  })`);
  report.drawer = drawerOnline;
  check("在线可切换抽屉礼盒 + 牛皮卡：出三候选、推荐稳固、3D=DRW、双件核价", drawerOnline.cards === 3 && drawerOnline.recommended === "candidate-strong" && drawerOnline.title.includes("折叠抽屉礼盒") && drawerOnline.selectedText.includes("牛皮卡纸") && drawerOnline.productionLines === 6 && drawerOnline.prodText.includes("2 副刀模") && drawerOnline.three === "ready" && drawerOnline.threeStyle === "DRW" && drawerOnline.overflow <= 0, JSON.stringify(drawerOnline).slice(0, 700));
  await browser.evaluate(`(() => { const el=document.querySelector('.drawing-panel'); const y=el.getBoundingClientRect().top+window.scrollY-84; const prev=document.documentElement.style.scrollBehavior; document.documentElement.style.scrollBehavior='auto'; window.scrollTo(0,Math.max(0,y)); document.documentElement.style.scrollBehavior=prev; })()`);
  await sleep(450);
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-drawer.png"));

  // v2.1 独立帮助页也必须在线可打开，五个工具卡片真实渲染。
  await browser.goto(`${URL_LIVE}help.html?verify=${Date.now()}`, 550);
  const onlineHelp = await browser.evaluate(`({title:document.title, heading:document.querySelector('h1')?.innerText.replace(/\\s+/g,' '), cards:document.querySelectorAll('#agent-board .method-agent').length, text:document.querySelector('#agent-board')?.innerText.replace(/\\s+/g,' ') || '', boundaries:!!document.querySelector('#boundaries')})`);
  report.help = onlineHelp;
  check("在线独立帮助页可访问：30 秒上手、五个本地工具与边界说明在线渲染", onlineHelp.title.includes("帮助与说明") && onlineHelp.heading.includes("说明") && onlineHelp.cards === 5 && onlineHelp.text.includes("需求解析器") && onlineHelp.text.includes("核价助手") && onlineHelp.text.includes("版本封存") && !onlineHelp.text.includes("智能体") && onlineHelp.boundaries, JSON.stringify(onlineHelp).slice(0, 400));

  const requests = [...new Set(browser.events.filter((e) => e.method === "Network.requestWillBeSent").map((e) => new URL(e.params.request.url).host))];
  report.requestHosts = requests;
  // 本地 E2E 已证明应用源码零外部请求。deed.page 免费托管会在 HTML 响应中注入
  // “Published with deed.page”徽标与 Cloudflare Web Analytics 信标；这是宿主层行为，
  // 不是盒序的运行依赖。验收时单列说明，不把它冒充成应用自己的请求。
  const hostInjected = new Set(["static.cloudflareinsights.com", ""]); // "" = blob: 下载地址
  const externalUnexpected = requests.filter((host) => host !== new URL(URL_LIVE).host && !hostInjected.has(host));
  report.hostInjectedAnalytics = requests.includes("static.cloudflareinsights.com");
  check(
    "在线流程的应用资源全部来自本静态站点；任何额外请求仅来自托管平台注入的 Cloudflare 信标（本地 E2E 已验证应用源码零外部请求）",
    externalUnexpected.length === 0,
    JSON.stringify(requests)
  );
  const errors = browser.events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error") || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"));
  report.runtimeErrors = errors.slice(0, 5);
  check("在线流程零浏览器异常/console.error", errors.length === 0, JSON.stringify(errors.slice(0, 1)));

  const head = await fetch(`${URL_LIVE}?head=${Date.now()}`, { cache: "no-store" });
  report.http = { status: head.status, version: head.headers.get("x-deed-version"), cache: head.headers.get("cf-cache-status"), server: head.headers.get("server"), hsts: head.headers.get("strict-transport-security") };
  check("在线发布地址 HTTP 200 且为已签名版本", head.status === 200 && head.headers.get("x-deed-version") === deployment.version, JSON.stringify(report.http));
  report.finishedAt = new Date().toISOString();
  report.result = "PASS";
  report.totalChecks = report.checks.length;
  await fs.writeFile(path.join(evidence, "online-verification.json"), JSON.stringify(report, null, 2));
  console.log(`ONLINE VERIFICATION PASS · ${report.checks.length} checks · ${URL_LIVE}`);
  console.log("dxf sha256", onlineHash);
} catch (error) {
  report.result = "FAIL";
  report.error = error.stack || String(error);
  await fs.writeFile(path.join(evidence, "online-verification.json"), JSON.stringify(report, null, 2)).catch(() => {});
  console.error("ONLINE VERIFICATION FAILED", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
