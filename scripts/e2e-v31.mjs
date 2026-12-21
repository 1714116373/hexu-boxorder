#!/usr/bin/env node
/**
 * v3.1 新增能力的真实浏览器验收：8 盒型 / 8 纸材 / 12 外观 / 13 案例，以及径向 3D 开合与导出预览。
 * 用法：先运行 node scripts/serve.mjs 4173，再运行 npm run test:e2e:v31。
 * 也可以设 E2E_BASE_URL 对线上地址执行。
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./lib/cdp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173/";
const report = { startedAt: new Date().toISOString(), baseUrl: BASE, checks: [] };
const check = (name, condition, detail = "") => {
  assert.ok(condition, `${name}${detail ? " — " + detail : ""}`);
  report.checks.push({ name, status: "pass", detail });
};
const browser = await launch({ width: 1600, height: 1000 });
const ev = (expr) => browser.evaluate(expr);
const wait = async (expr, timeout = 15000) => { const start = Date.now(); while (Date.now() - start < timeout) { if (await ev(`Boolean(${expr})`)) return true; await sleep(120); } return false; };
try {
  await browser.send("Runtime.enable"); await browser.send("Log.enable");
  await browser.goto(BASE + (BASE.includes("?") ? "&" : "?") + "v31check=" + Date.now(), 1800);
  check("页面加载并呈现 v3.1.0 设计工作台", await wait("document.querySelectorAll('[data-shape]').length===8"), "shape buttons");
  const first = await ev(`({title:document.title,version:document.querySelector('#workspace-version')?.innerText,shapes:[...document.querySelectorAll('[data-shape]')].map(b=>[b.dataset.shape,b.innerText.trim()]),themes:[...document.querySelectorAll('[data-theme-id]')].map(b=>[b.dataset.themeId,b.innerText.trim()]),stocks:[...document.querySelectorAll('[data-field=stockTone] option')].map(o=>[o.value,o.textContent]),samples:document.querySelectorAll('#samples option').length,model:document.querySelector('#model').innerHTML})`);
  check("首页三组选择器：8盒型", first.shapes.length === 8 && ["round", "hex", "oct"].every((id) => first.shapes.some((s) => s[0] === id)), JSON.stringify(first.shapes));
  check("首页三组选择器：12套配色图案", first.themes.length === 12 && new Set(first.themes.map((t) => t[1])).size === 12, JSON.stringify(first.themes));
  check("首页三组选择器：8种纸材", first.stocks.length === 8 && ["black", "pearl", "mist", "clay", "moss", "sand"].every((id) => first.stocks.some((s) => s[0] === id)), JSON.stringify(first.stocks));
  check("案例库：13个案例 + 占位项", first.samples === 14 && first.version === "v3.1.0", `${first.samples} options / ${first.version}`);
  check("首屏已有实时3D成品，不是静态占位", first.model.includes("live3d-canvas"), first.model.slice(0, 70));

  await browser.click('[data-shape="round"]');
  check("点选圆筒：模型画布与罐盖印刷贴图就绪", await wait(`document.querySelector('#model canvas.live3d-canvas')?.parentElement?.dataset.radialStyle==='RND' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`), "round canvas/texture");
  const round = await ev(`({pressed:document.querySelector('[data-shape=round]').getAttribute('aria-pressed'),w:document.querySelector('#app-view [data-field=W]').value,measure:document.querySelector('#measure').innerText,offers:document.querySelectorAll('#offers [data-tier]').length,cards:document.querySelector('#offers').innerText,label:document.querySelector('#shapeHint').innerText})`);
  check("圆筒自动设为直径 L=W，显示真实内尺寸", round.pressed === "true" && round.w === "78" && round.measure.includes("81 × 81 × 85"), round.measure);
  check("圆筒输出三档材质/余量选择与对应核价", round.offers === 3 && /¥\d/.test(round.cards) && round.cards.includes("300 g/m²") && round.cards.includes("350 g/m²") && round.cards.includes("400 g/m²"), round.cards.slice(0, 160));

  await browser.click('[data-theme-id="constellation"]'); await sleep(320);
  await ev(`(() => { const s=document.querySelector('[data-field=stockTone]'); s.value='black'; s.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  check("新主题深蓝星图 + 新纸材墨黑卡可选中且3D继续加载", await wait(`document.querySelector('[data-theme-id=constellation]')?.getAttribute('aria-pressed')==='true' && document.querySelector('[data-field=stockTone]')?.value==='black' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTheme==='constellation' && document.querySelector('#model canvas')?.parentElement?.dataset.radialStock==='black' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`), "new theme and stock");
  await browser.screenshot(path.join(ROOT, "work/v31-round-constellation.png"));

  await ev(`(() => { const s=document.querySelector('#samples'); s.value='round-candle'; s.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  check("新案例「栖木·圆罐香薰蜡烛」可一键带入", await wait(`document.querySelector('[data-field=brand]')?.value==='栖木' && document.querySelector('[data-shape=round]')?.getAttribute('aria-pressed')==='true' && document.querySelector('[data-theme-id=bamboo]')?.getAttribute('aria-pressed')==='true' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTheme==='bamboo' && document.querySelector('#model canvas')?.parentElement?.dataset.radialStock==='black' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`), "round-candle example");
  await browser.screenshot(path.join(ROOT, "work/v31-round-bamboo.png"));

  await browser.click('[data-xmode="open"]'); await sleep(500);
  check("圆筒「开盒」有独立模型和控制条", await wait(`document.querySelector('#model .box3d-controls') && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`), "open controls");
  await browser.click('#model .box3d-play');
  check("圆筒开盒可播放并停在100%「已打开」", await wait(`document.querySelector('#model .fold-stage-label')?.innerText==='已打开'`, 4000), "open progress");
  const opened = await ev(`({value:document.querySelector('#model input[type=range]').value,label:document.querySelector('#model .fold-stage-label').innerText,button:document.querySelector('#model .box3d-play').innerText})`);
  check("开盒终点状态与按钮文案一致", opened.value === "100" && opened.label === "已打开" && opened.button === "重播", JSON.stringify(opened));
  await browser.screenshot(path.join(ROOT, "work/v31-round-open.png"));

  await browser.click('[data-xmode="fold"]'); await sleep(500);
  check("圆筒「折叠演示」是罐盖落下套合而非空白", await wait(`document.querySelector('#model .fold3d-controls') && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`), "fold controls");
  await browser.click('#model .box3d-play');
  check("套合演示可播放到100%「套合完成」", await wait(`document.querySelector('#model .fold-stage-label')?.innerText==='套合完成'`, 4500), "fold progress");
  const folded = await ev(`({value:document.querySelector('#model input[type=range]').value,label:document.querySelector('#model .fold-stage-label').innerText})`);
  check("折叠终点状态正确", folded.value === "100" && folded.label === "套合完成", JSON.stringify(folded));
  await browser.screenshot(path.join(ROOT, "work/v31-round-folded.png"));

  await browser.click('[data-xmode="net"]'); await sleep(500);
  const net = await ev(`({parts:document.querySelectorAll('#model svg polygon[data-part]').length,text:document.querySelector('#model').innerText})`);
  check("圆筒展开图：42片真实部件（罐底 + 20身瓣 + 盖顶 + 20盖瓣）", net.parts === 42 && net.text.includes("盖顶") && net.text.includes("身侧瓣 20") && net.text.includes("盖侧瓣 20"), `${net.parts} parts`);
  await browser.screenshot(path.join(ROOT, "work/v31-round-net.png"));
  await browser.click('[data-xmode="art"]'); await sleep(500);
  const art = await ev(`({parts:document.querySelectorAll('#model [data-part]').length,marks:document.querySelector('#model').innerHTML.includes('data-part=\"cap-root\"'),len:document.querySelector('#model').innerHTML.length})`);
  check("圆筒印刷稿：罐身/盖顶全部42片都有外观图层", art.parts === 42 && art.marks && art.len > 30000, JSON.stringify(art));

  for (const [id, label] of [["hex", "六角礼盒"], ["oct", "八角礼盒"]]) {
    await browser.click(`[data-shape="${id}"]`); await wait(`document.querySelector('[data-shape=${id}]')?.getAttribute('aria-pressed')==='true'`);
    await browser.click('[data-xmode="live"]');
    check(`新盒型「${label}」：实时模型与说明就绪`, await wait(`document.querySelector('#model canvas.live3d-canvas')?.parentElement?.dataset.radialStyle==='${id === "hex" ? "HEX" : "OCT"}' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded' && document.querySelector('#shapeHint')?.innerText.includes('${id === "hex" ? "六角分瓣" : "八角切面"}')`), label);
    await browser.screenshot(path.join(ROOT, `work/v31-${id}.png`));
  }

  // 对全部12主题和8纸材逐一点选，确认选择器真的可操作且不触发运行时异常。
  await browser.click('[data-shape="round"]'); await wait(`document.querySelector('#model canvas.live3d-canvas')?.parentElement?.dataset.radialStyle==='RND' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`);
  for (const theme of first.themes.map((t) => t[0])) {
    await browser.click(`[data-theme-id="${theme}"]`);
    await wait(`document.querySelector('[data-theme-id=${theme}]')?.getAttribute('aria-pressed')==='true' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTheme==='${theme}' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`);
  }
  const allThemes = await ev(`({pressed:document.querySelectorAll('[data-theme-id][aria-pressed=true]').length,themes:[...document.querySelectorAll('[data-theme-id]')].map(b=>b.dataset.themeId),canvas:!!document.querySelector('#model canvas.live3d-canvas')})`);
  check("12套色板/图案逐一切换后仅一套选中、画布保持可用", allThemes.pressed === 1 && allThemes.themes.length === 12 && allThemes.canvas, JSON.stringify(allThemes));
  for (const stock of first.stocks.map((s) => s[0])) {
    await ev(`(() => { const s=document.querySelector('[data-field=stockTone]'); s.value='${stock}'; s.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    await wait(`document.querySelector('[data-field=stockTone]')?.value==='${stock}' && document.querySelector('#model canvas')?.parentElement?.dataset.radialStock==='${stock}' && document.querySelector('#model canvas')?.parentElement?.dataset.radialTop==='loaded'`);
  }
  const allStocks = await ev(`({value:document.querySelector('[data-field=stockTone]')?.value,options:document.querySelectorAll('[data-field=stockTone] option').length,canvas:!!document.querySelector('#model canvas.live3d-canvas'),price:document.querySelector('#offers').innerText})`);
  check("8种纸材逐一切换后状态保留，报价仍为三档", allStocks.value === "sand" && allStocks.options === 8 && allStocks.canvas && allStocks.price.includes("400 g/m²"), allStocks.value);
  await browser.screenshot(path.join(ROOT, "work/v31-all-themes-options.png"));

  const errors = browser.events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error"));
  check("整个交互过程运行时异常 / 错误日志为0", errors.length === 0, errors.map((e) => e.params.exceptionDetails?.exception?.description || e.params.entry?.text).join(" | ").slice(0, 500));
  report.errors = errors.length;
} catch (error) {
  report.failed = String(error?.stack || error);
  await fs.mkdir(path.join(ROOT, "work"), { recursive: true });
  await fs.writeFile(path.join(ROOT, "work/v31-e2e-report.json"), JSON.stringify(report, null, 2));
  console.error("E2E v3.1 FAILED:", String(error?.message || error));
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  if (!report.failed) {
    await fs.mkdir(path.join(ROOT, "work"), { recursive: true });
    await fs.writeFile(path.join(ROOT, "work/v31-e2e-report.json"), JSON.stringify(report, null, 2));
    console.log(`E2E v3.1 PASS · ${report.checks.length} checks · ${BASE}`);
  }
  await browser.close();
}
