import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./lib/cdp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = path.join(ROOT, "docs", "assets", "architecture.svg");
const png = path.join(ROOT, "docs", "assets", "architecture.png");
const browser = await launch({ width: 1800, height: 1070 });
try {
  await browser.goto(pathToFileURL(svg).href, 500);
  const info = await browser.evaluate("({ns:document.documentElement.namespaceURI,w:document.documentElement.getAttribute('width'),iw:innerWidth,ih:innerHeight})");
  console.log(info);
  await browser.screenshot(png, { fullPage: false });
  console.log("rendered", png);
} finally {
  await browser.close();
}
