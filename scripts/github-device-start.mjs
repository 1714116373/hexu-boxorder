#!/usr/bin/env node
/**
 * GitHub OAuth Device Flow · 发起步骤（仅用于在用户明确同意后创建公开课程仓库）
 * 说明：使用 GitHub CLI 的公开 OAuth client id；不会读取密码。device_code 暂存在用户目录，
 * 不写入项目仓库。
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const CLIENT_ID = "178c6fc778ccc68e1d6a";
const RESOLVE_IP = process.env.GITHUB_RESOLVE_IP || "20.205.243.166";
const dir = path.join(os.homedir(), ".config", "hexu-github");
await fs.mkdir(dir, { recursive: true });
// 在某些网络环境中 Node 内置 fetch 访问 github.com 会被重置；curl 可正常通过同一网络。
const raw = execFileSync(
  "curl.exe",
  ["-sS", "--max-time", "40", "--resolve", `github.com:443:${RESOLVE_IP}`, "-X", "POST", "https://github.com/login/device/code", "-H", "Accept: application/json", "-H", "Content-Type: application/x-www-form-urlencoded", "--data", `client_id=${CLIENT_ID}&scope=public_repo`],
  { encoding: "utf8" }
);
const data = JSON.parse(raw);
if (data.error) {
  console.error("Device flow start failed:", data.error, data.error_description || "");
  process.exit(1);
}
const pending = {
  device_code: data.device_code,
  user_code: data.user_code,
  verification_uri: data.verification_uri,
  expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
  interval: data.interval || 5,
};
await fs.writeFile(path.join(dir, "device.json"), JSON.stringify(pending), "utf8");
console.log(`VERIFICATION_URI=${data.verification_uri}`);
console.log(`USER_CODE=${data.user_code}`);
console.log(`EXPIRES_IN=${data.expires_in}`);
console.log(`SCOPE=public_repo`);
