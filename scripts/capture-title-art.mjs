#!/usr/bin/env node
/** Capture a clean, high-resolution title-slide crop of the live dieline card (no floating notes). */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./lib/cdp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs", "assets", "slide-title-dieline-raw.png");
const browser = await launch({ width: 1440, height: 1000 });
try {
  await browser.goto("http://127.0.0.1:4173/", 1000);
  await browser.evaluate("document.querySelectorAll('.floating-note').forEach(el => el.remove()); window.scrollTo(0,0); true");
  await sleep(250);
  const r = await browser.evaluate("(() => { const r = document.querySelector('.blueprint-card').getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height }; })()");
  const { data } = await browser.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: true,
    clip: { x: Math.floor(r.x), y: Math.floor(r.y), width: Math.ceil(r.w), height: Math.ceil(r.h), scale: 2 },
  });
  await fs.writeFile(OUT, Buffer.from(data, "base64"));
  console.log("captured", OUT, r);
} finally {
  await browser.close();
}
