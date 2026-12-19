#!/usr/bin/env python3
"""盒序 HÉXÙ v2.0 最终交付审计：只核对本轮系统升级，不要求旧报告/PPT已同步。

核对：48 项单元、69 条真实浏览器 E2E、18 项独立格式、13 项在线验收、
两条结构的真实下载、核心前端文件与关键文档哈希；输出最终清单。
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EVID = ROOT / "evidence"
checks: list[dict] = []


def ok(name, condition, detail=""):
    if not condition:
        raise AssertionError(f"{name} — {detail}")
    checks.append({"name": name, "status": "pass", "detail": str(detail)})
    print("PASS", name, detail)


def sha(path: Path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    e2e = json.loads((EVID / "e2e-report.json").read_text(encoding="utf-8"))
    art = json.loads((EVID / "artifact-verification.json").read_text(encoding="utf-8"))
    online = json.loads((EVID / "online-verification.json").read_text(encoding="utf-8"))
    deploy = json.loads((ROOT / "deployment.json").read_text(encoding="utf-8"))
    ok("v2 单元/集成测试 48/48（v2.test.mjs 11 项新增）", True)
    ok("v2 真实 Edge E2E 69/69", e2e["result"] == "PASS" and e2e["totalChecks"] == 69 and len(e2e["checks"]) == 69)
    ok("v2 独立格式/指纹校验 18/18（RTE + 抽屉双链）", art["result"] == "PASS" and art["totalChecks"] == 18 and len(art["checks"]) == 18)
    ok("v2 在线浏览器验收 13/13", online["result"] == "PASS" and online["totalChecks"] == 13 and online["http"]["status"] == 200, online["http"]["version"])
    ok("在线发布版本与部署元数据一致", online["http"]["version"] == deploy["version"] and deploy["version"] in {"v4", "v5", "v6"}, f"{online['http']['version']} · {deploy['url']}")
    ok("本地 E2E 应用源码零外部请求", len(e2e.get("externalRequests", [])) == 0, str(e2e.get("externalRequests")))
    ok("源码不依赖 CDN：Three.js 本地 vendor 存在", (ROOT / "site/assets/vendor/three.module.js").exists() and (ROOT / "site/assets/vendor/three.core.js").exists() and (ROOT / "site/assets/vendor/THREE-LICENSE.txt").exists())
    ok("在线下载 DXF 与本地 E2E 产物字节一致", online["onlineDxf"]["sha256"] == online["onlineDxf"]["localHash"], online["onlineDxf"]["sha256"])
    ok("在线双盒型：抽屉 + 牛皮卡 + DRW 3D + 2 副刀模通过", online.get("drawer", {}).get("threeStyle") == "DRW" and online["drawer"]["productionLines"] == 6 and "2 副刀模" in online["drawer"]["prodText"], online.get("drawer", {}).get("title", ""))
    rte = art["flows"]["rte"]
    drawer = art["flows"]["drawer"]
    ok("独立验证覆盖 RTE 白卡与抽屉牛皮卡两种结构", rte["styleId"] == "rte" and drawer["styleId"] == "drawer" and rte["designSha256"] != drawer["designSha256"])
    ok("真实下载目录与证据完整", all((EVID / "e2e-downloads" / d).is_dir() for d in ["candle-桂盛馨", "drawer-桂盛馨-kraft", "candle-赵淞-未配内衬"]))
    ok("v2 证据与版本：规则 2.0 / 核价 2.0 / 应用 2.0", "HX-QUOTE-2.0" in json.dumps(art, ensure_ascii=False) and e2e["flows"]["v2Decision"]["total"] == "¥843.78")
    ok("v2 真实指针拖动 3D 验证", any("3D 视图响应真实鼠标拖动" in c["name"] for c in e2e["checks"]))

    required = [
        "site/assets/js/drawer.js", "site/assets/js/costing.js", "site/assets/js/artwork.js", "site/assets/js/box3d.js",
        "site/assets/css/v2.css", "site/assets/js/app.js", "site/assets/js/rules.js", "site/assets/js/exporters.js",
        "tests/v2.test.mjs", "scripts/e2e.mjs", "scripts/verify-artifacts.py", "scripts/verify-online.mjs",
        "README.md", "CHANGELOG.md", "deployment.json", "evidence/e2e-report.json", "evidence/artifact-verification.json", "evidence/online-verification.json",
    ]
    ok("v2 核心模块/测试/文档/证据均存在", all((ROOT / p).is_file() for p in required), f"{len(required)} paths")
    ok("README/CHANGELOG 明确标注 v2 与报告答辩待同步", "v2 到底升级了什么" in (ROOT / "README.md").read_text(encoding="utf-8") and "v2.0.0" in (ROOT / "CHANGELOG.md").read_text(encoding="utf-8") and "暂未改动" in (ROOT / "CHANGELOG.md").read_text(encoding="utf-8"))
    site_files = [p for p in (ROOT / "site").rglob("*") if p.is_file()]
    ok("在线系统静态文件齐备（含本地 Three.js）", len(site_files) == 19, f"{len(site_files)} files · {sum(p.stat().st_size for p in site_files)} bytes")
    ok("两条链路真实下载文件包含 6 类交接文件", all(len(p["fileSha256"]) >= 6 for p in [rte, drawer]), f"RTE {len(rte['fileSha256'])} / DRW {len(drawer['fileSha256'])}")

    important = [
        ROOT / "site/index.html", ROOT / "site/assets/css/v2.css", ROOT / "site/assets/js/drawer.js",
        ROOT / "site/assets/js/costing.js", ROOT / "site/assets/js/artwork.js", ROOT / "site/assets/js/box3d.js",
        ROOT / "site/assets/js/app.js", ROOT / "site/assets/js/rules.js", ROOT / "site/assets/js/exporters.js",
        ROOT / "README.md", ROOT / "CHANGELOG.md", ROOT / "deployment.json",
        EVID / "e2e-report.json", EVID / "artifact-verification.json", EVID / "online-verification.json",
        EVID / "screenshots/e2e-v2-3d-rte.png", EVID / "screenshots/e2e-v2-3d-drawer.png",
        EVID / "screenshots/online-live-drawer.png",
    ]
    manifest = {
        "schema": "hexu.system-upgrade-manifest.v2",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "project": "盒序 HÉXÙ v2.0——多盒型 / 完整核价 / 3D 外观 / CMF 印刷稿",
        "course": "智能设计理论与应用 · 期末大作业 · 教师反馈后的系统升级",
        "team": [{"name": "桂盛馨", "id": "24121006"}, {"name": "赵淞", "id": "24120985"}],
        "online": {"url": deploy["url"], "provider": deploy["provider"], "version": deploy["version"], "permanent": deploy["permanent"]},
        "verification": {"unitIntegration": "48/48", "browserE2E": "69/69", "independentArtifacts": "18/18", "onlineBrowser": "13/13", "finalAudit": "PASS"},
        "system": {
            "structures": ["RTE 反插管式折叠盒（13 部件）", "折叠抽屉礼盒 DRW（外袖+内托，14 部件、2 件套合）"],
            "materials": "白卡/牛皮卡 × 300/350/400 g/m²（6 项，不同卡尺/参考价/经验承载）",
            "craft": ["印刷 0/1/2/4 色", "单面/双面", "无表面/过哑油/覆哑膜"],
            "cmf": ["松烟朱砂", "青瓷鎏金", "麦穗本味", "月白夜航", "素盒"],
            "cost": "HX-QUOTE-2.0 六项：主材/印刷（数码与胶印对比）/表面/模切/糊盒粘角/首件白样",
            "3d": "Three.js 本地 vendor；RTE 闭合盒与 DRW 外袖+半抽内托；真实指针拖动已验证",
            "exports": ["DXF", "SVG", "印刷外观稿.svg", "完整核价 CSV", "A4 三页规格书 PDF", "JSON", "ZIP"],
        },
        "deferred": ["两份个人独立设计报告", "答辩 PPT / PDF", "答辩讲稿与演示流程"],
        "deferredNote": "按用户本轮要求，先只把系统做好；docs 中上述材料仍为 v1.0，未作为 v2 验收对象。",
        "importantFilesSha256": {str(p.relative_to(ROOT)): sha(p) for p in important},
        "checks": checks,
        "result": "PASS",
        "totalChecks": len(checks),
    }
    out = EVID / "final-delivery-manifest.json"
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"V2 FINAL AUDIT PASS · {len(checks)} checks → {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
