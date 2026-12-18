#!/usr/bin/env node
/** 生成用于 README、设计报告与答辩 PPT 的干净实机截图（本地版本，无宿主徽标）。 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./lib/cdp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs", "assets");
await fs.mkdir(OUT, { recursive: true });
const browser = await launch({ width: 1440, height: 1050 });
const evalIn = (expr) => browser.evaluate(expr);
const scrollToSel = async (selector, offset = 90) => {
  await evalIn(`window.scrollTo(0, document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().top + window.scrollY - ${offset})`);
  await sleep(320);
};
const shot = async (name) => {
  await browser.screenshot(path.join(OUT, name));
  console.log("shot", name);
};
const waitFor = async (expr, timeout = 15000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evalIn(`Boolean(${expr})`)) return;
    await sleep(100);
  }
  throw new Error(`timeout ${expr}`);
};
try {
  await browser.goto("http://127.0.0.1:4173/", 1000);
  await evalIn("window.scrollTo(0,0)");
  await sleep(250);
  await shot("showcase-01-hero.png");
  await scrollToSel(".studio-window", 92);
  await shot("showcase-02-brief.png");
  await browser.click('[data-action="run"]');
  await sleep(770);
  await scrollToSel(".studio-window", 92);
  await shot("showcase-03-orchestrating.png");
  await waitFor("document.querySelector('.view-decision')");
  await sleep(350);
  await scrollToSel(".studio-window", 92);
  await shot("showcase-04-decision.png");
  await scrollToSel(".decision-workspace", 92);
  await shot("showcase-05-workspace.png");
  await browser.click('[data-action="set-preview"][data-mode="iso"]');
  await sleep(220);
  await shot("showcase-06-isometric.png");
  await browser.click('[data-action="set-preview"][data-mode="dieline"]');
  await sleep(170);
  await evalIn(`(() => { const el=document.querySelector('#approver'); const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set; s.call(el,'桂盛馨'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await browser.click("#btn-seal");
  await waitFor("document.querySelector('.view-handover')");
  await sleep(3700);
  await scrollToSel(".studio-window", 92);
  await shot("showcase-07-handover-hero.png");
  await scrollToSel(".handover-grid", 92);
  await shot("showcase-08-handover-grid.png");
  await scrollToSel(".handover-lower", 110);
  await shot("showcase-09-handover-lower.png");
  await scrollToSel("#records", 76);
  await shot("showcase-10-records.png");

  // 警示场景：易碎但未配置内衬。仅展示，不再次签核。
  await browser.goto("http://127.0.0.1:4173/", 800);
  await browser.click("#field-liner");
  await sleep(160);
  await browser.click('[data-action="run"]');
  await waitFor("document.querySelector('.view-decision')");
  await sleep(350);
  await scrollToSel("#signoff-panel", 110);
  await shot("showcase-11-warning-signoff.png");
  await scrollToSel(".decision-workspace", 92);
  await evalIn("document.querySelector('.check-list').scrollTop = 0");
  await sleep(250);
  await shot("showcase-12-warning-checks.png");
  console.log("SHOWCASE CAPTURED");
} finally {
  await browser.close();
}
