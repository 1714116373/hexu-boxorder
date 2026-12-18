#!/usr/bin/env node
/**
 * GitHub OAuth Device Flow · 轮询直到用户授权，随后只把 access token 保存到用户目录。
 * 不输出 token；不写入仓库。可安全在后台运行。
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const CLIENT_ID = "178c6fc778ccc68e1d6a";
// 本机 DNS 对 github.com 的解析偶尔落到不可达地址；与 api.github.com 同区域的 GitHub 入口可正常 TLS。
// 可用 GITHUB_RESOLVE_IP 覆盖；不影响 OAuth 协议本身。
const RESOLVE_IPS = (process.env.GITHUB_RESOLVE_IP ? process.env.GITHUB_RESOLVE_IP.split(",") : [
  "140.82.116.4", "140.82.112.3", "140.82.113.3", "140.82.114.4", "20.205.243.166",
]).map((x) => x.trim()).filter(Boolean);
let ipCursor = 0;
const dir = path.join(os.homedir(), ".config", "hexu-github");
const pending = JSON.parse(await fs.readFile(path.join(dir, "device.json"), "utf8"));
let interval = Math.max(5, Number(pending.interval) || 5);
const deadline = new Date(pending.expires_at).getTime();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

while (Date.now() < deadline) {
  await sleep(interval * 1000);
  let data;
  try {
    const ip = RESOLVE_IPS[ipCursor++ % RESOLVE_IPS.length];
    const raw = execFileSync(
      "curl.exe",
      ["-sS", "--connect-timeout", "6", "--max-time", "16", "--resolve", `github.com:443:${ip}`, "-X", "POST", "https://github.com/login/oauth/access_token", "-H", "Accept: application/json", "-H", "Content-Type: application/x-www-form-urlencoded", "--data", `client_id=${CLIENT_ID}&device_code=${pending.device_code}&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code`],
      { encoding: "utf8" }
    );
    data = JSON.parse(raw);
  } catch (error) {
    console.log("network retry:", error.message);
    continue;
  }
  if (data.access_token) {
    const tokenPath = path.join(dir, "token");
    await fs.writeFile(tokenPath, data.access_token, { encoding: "utf8", mode: 0o600 });
    console.log("DEVICE_AUTH_READY");
    process.exit(0);
  }
  if (data.error === "authorization_pending") {
    console.log("pending…");
    continue;
  }
  if (data.error === "slow_down") {
    interval += 5;
    console.log("slow_down; interval", interval);
    continue;
  }
  if (data.error === "expired_token") {
    console.error("DEVICE_CODE_EXPIRED");
    process.exit(2);
  }
  if (data.error === "access_denied") {
    console.error("ACCESS_DENIED");
    process.exit(3);
  }
  console.error("Device flow error:", data.error || "unknown", data.error_description || "");
  process.exit(1);
}
console.error("DEVICE_CODE_TIMEOUT");
process.exit(2);
