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
  await browser.goto(`${URL_LIVE}?verify=${Date.now()}`, 1800);
  const home = await browser.evaluate(`(() => {
    const css = getComputedStyle(document.body);
    return {
      title: document.title,
      view: document.querySelector('#app-view .view')?.className,
      hero: document.querySelectorAll('#hero-dieline polygon[data-part]').length,
      agents: document.querySelectorAll('#agent-board .method-agent').length,
      brand: document.querySelector('#field-brand')?.value,
      product: document.querySelector('#field-product')?.value,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      badge: !!document.querySelector('[data-deed-badge]'),
      cssLoaded: css.backgroundColor !== 'rgba(0, 0, 0, 0)' && document.styleSheets.length >= 2,
      moduleLoaded: typeof window.__HEXU_LOADED__ !== 'undefined' || !!document.querySelector('#hero-dieline svg'),
      h1Font: getComputedStyle(document.querySelector('#hero-title')).fontFamily
    };
  })()`);
  report.home = home;
  check("在线 URL 返回并完成浏览器渲染", home.title.includes("盒序") && home.cssLoaded, JSON.stringify(home));
  check("在线页面已加载 2 个样式表与 ES 模块逻辑", home.cssLoaded && home.hero === 13 && home.agents === 5 && home.view.includes("view-brief"));
  check("在线初始示例与宿主徽标可识别", home.brand === "山见" && home.product === "雪松香薰蜡烛" && home.badge === true);
  check("在线桌面 1440 宽无横向溢出", home.overflow <= 0, `overflow=${home.overflow}`);
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-hero.png"));

  await browser.click('[data-action="run"]');
  const start = Date.now();
  while (Date.now() - start < 15000) {
    if (await browser.evaluate("!!document.querySelector('.view-decision')")) break;
    await sleep(110);
  }
  await sleep(350);
  const cards = await browser.evaluate(`[...document.querySelectorAll('.candidate-card')].map(c=>({id:c.dataset.candidateCard, selected:c.classList.contains('is-selected'), recommended:c.classList.contains('is-recommended'), text:c.innerText.replace(/\\s+/g,' ')}))`);
  report.cards = cards;
  check("在线实际运行五智能体编排并进入方案决策", cards.length === 3);
  check("在线推荐稳固版并展示 1 否决 / 2 通过状态", cards.find((c) => c.id === "candidate-strong").recommended && cards.find((c) => c.id === "candidate-strong").selected && cards.find((c) => c.id === "candidate-lite").text.includes("2 否决") && cards.find((c) => c.id === "candidate-balanced").text.includes("11 通过"));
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
  check("在线完成签核并进入工程交接", handover.view.includes("view-handover") && /^HX-/.test(handover.recordId) && handover.files === 5 && handover.trace === 5, JSON.stringify(handover));
  await sleep(3400);
  await browser.screenshot(path.join(evidence, "screenshots", "online-live-handover.png"));

  await browser.setDownloads(OUT_DIR);
  await browser.click('[data-export="dxf"]');
  const dxfPath = await browser.waitForFile(OUT_DIR, (name) => name.endsWith(".dxf"), 10000);
  const onlineBytes = await fs.readFile(dxfPath);
  const localVerification = JSON.parse(await fs.readFile(path.join(evidence, "artifact-verification.json"), "utf8"));
  const base = path.basename(dxfPath);
  const localHash = localVerification.fileSha256[base];
  const onlineHash = sha256(onlineBytes);
  check("在线下载的 DXF 可打开且与本地验收版本字节级哈希一致", onlineBytes.length > 5000 && onlineHash === localHash, `${base} sha256=${onlineHash}`);
  report.onlineDxf = { name: base, bytes: onlineBytes.length, sha256: onlineHash, localHash };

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
