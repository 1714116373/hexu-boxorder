// Minimal Chrome DevTools Protocol driver for the bundled headless Edge.
// Uses Node 24's built-in WebSocket and fetch; no npm packages are needed.
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launch({ width = 1280, height = 800, port = 0, downloadDir } = {}) {
  const actualPort = port || 9300 + Math.floor(Math.random() * 400);
  const profile = path.resolve("work", `edge-profile-${Date.now()}-${Math.floor(Math.random() * 1e6)}`);
  await fs.mkdir(profile, { recursive: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-edge-extensions",
    "--disable-sync",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--remote-debugging-port=${actualPort}`,
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    "about:blank",
  ];
  const proc = spawn(EDGE, args, { stdio: "ignore", windowsHide: true });
  let target;
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${actualPort}/json/list`);
      const list = await res.json();
      target = list.find((item) => item.type === "page");
      if (target) break;
    } catch {}
    await sleep(125);
  }
  if (!target) {
    proc.kill();
    throw new Error("Edge did not expose a CDP page target");
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  const events = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
      else p.resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
      for (const fn of listeners.get(msg.method) || []) fn(msg.params);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const once = (method, timeout = 15000) =>
    new Promise((resolve, reject) => {
      const handler = (params) => {
        clearTimeout(timer);
        const arr = listeners.get(method);
        arr.splice(arr.indexOf(handler), 1);
        resolve(params);
      };
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), timeout);
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(handler);
    });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("DOM.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  let downloads = downloadDir ? path.resolve(downloadDir) : null;
  if (downloads) {
    await fs.mkdir(downloads, { recursive: true });
    await send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  }

  const api = {
    proc,
    ws,
    send,
    events,
    async evaluate(expression, options = {}) {
      const result = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
        ...options,
      });
      if (result.exceptionDetails) {
        const desc = result.exceptionDetails.exception?.description || result.exceptionDetails.text;
        throw new Error(`evaluation failed: ${desc}\nExpression: ${expression.slice(0, 500)}`);
      }
      return result.result?.value;
    },
    async goto(url, waitMs = 200) {
      const loaded = once("Page.loadEventFired", 30000);
      await send("Page.navigate", { url });
      await loaded;
      await api.evaluate("document.fonts.ready.then(() => true)");
      await sleep(waitMs);
    },
    async setViewport(w = 1280, h = 800) {
      await send("Emulation.setDeviceMetricsOverride", {
        width: w,
        height: h,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(220);
    },
    async screenshot(file, { fullPage = false } = {}) {
      await fs.mkdir(path.dirname(path.resolve(file)), { recursive: true });
      const params = { format: "png", fromSurface: true, captureBeyondViewport: fullPage };
      if (fullPage) {
        const metrics = await send("Page.getLayoutMetrics");
        const c = metrics.cssContentSize;
        params.clip = { x: 0, y: 0, width: c.width, height: c.height, scale: 1 };
      }
      const { data } = await send("Page.captureScreenshot", params);
      await fs.writeFile(file, Buffer.from(data, "base64"));
      return path.resolve(file);
    },
    async click(selector) {
      const ok = await api.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(
        selector
      )}); if (!el) return false; el.click(); return true; })()`);
      if (!ok) throw new Error(`No element for click: ${selector}`);
    },
    async press(selector, key = "Enter") {
      await api.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(
        key
      )},bubbles:true})); el.dispatchEvent(new KeyboardEvent('keyup',{key:${JSON.stringify(
        key
      )},bubbles:true})); })()`);
    },
    async setFile(selector, file) {
      const object = await send("Runtime.evaluate", {
        expression: `document.querySelector(${JSON.stringify(selector)})`,
      });
      if (!object.result.objectId) throw new Error(`No file input: ${selector}`);
      await send("DOM.setFileInputFiles", {
        objectId: object.result.objectId,
        files: [path.resolve(file)],
      });
      await sleep(120);
    },
    async setDownloads(dir) {
      downloads = path.resolve(dir);
      await fs.mkdir(downloads, { recursive: true });
      await send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    },
    async waitForFile(dir, predicate, timeout = 10000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const names = await fs.readdir(dir);
        const hit = names.find(predicate);
        if (hit) {
          const p = path.join(dir, hit);
          const a = await fs.stat(p).catch(() => null);
          if (a && a.size > 0) {
            await sleep(250);
            const b = await fs.stat(p).catch(() => null);
            if (b && b.size === a.size) return p;
          }
        }
        await sleep(120);
      }
      throw new Error(`Timed out waiting for download in ${dir}`);
    },
    async close() {
      try {
        await Promise.race([send("Browser.close"), sleep(1500)]);
      } catch {}
      try {
        ws.close();
      } catch {}
      if (!proc.killed) proc.kill();
      await sleep(250);
      try {
        await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      } catch {}
    },
  };
  return api;
}

export { sleep, pathToFileURL };
