#!/usr/bin/env python3
"""对 E2E 真实下载的 v2 工程文件做独立第三方格式校验并输出证据 JSON。

覆盖两条完整链路：
  RTE 反插盒（白卡、四色、覆哑膜、300 只）
  抽屉礼盒（牛皮卡、麦穗本味、过哑油、双件外袖+内托）
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import unicodedata
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET

import ezdxf
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
DOWNLOADS = ROOT / "evidence" / "e2e-downloads"
OUT = ROOT / "evidence" / "artifact-verification.json"


def canonical_json(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def verify_design_fingerprint(record):
    digest = hashlib.sha256(canonical_json(record["designSnapshot"]).encode("utf-8")).hexdigest()
    return digest == record["designSha256"], digest


def pdf_text(path):
    reader = PdfReader(str(path))
    # 浏览器内嵌中文字体时，pypdf 可能把部分汉字映射成康熙部首码位；NFKC 仅用于文本抽取断言。
    text = unicodedata.normalize("NFKC", "\n".join((p.extract_text() or "") for p in reader.pages))
    return text.replace("⻅", "见"), reader


def main():
    result = {
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "checks": [],
        "flows": {},
    }

    def ok(name, detail=""):
        result["checks"].append({"name": name, "status": "pass", "detail": str(detail)})
        print(f"PASS {name} {detail}")

    def verify_flow(key, dirname, label):
        flow_dir = DOWNLOADS / dirname
        assert flow_dir.is_dir(), flow_dir
        dxf_path = next(flow_dir.glob("*.dxf"))
        artwork_path = next(flow_dir.glob("*_印刷外观稿.svg"))
        svg_path = next(p for p in flow_dir.glob("*.svg") if p != artwork_path)
        csv_path = next(flow_dir.glob("*.csv"))
        json_path = next(p for p in flow_dir.glob("*.json") if "设计记录" in p.name)
        zip_path = next(flow_dir.glob("*.zip"))
        pdf_path = next(flow_dir.glob("*.pdf"))
        record = json.loads(json_path.read_text(encoding="utf-8"))
        snap = record["designSnapshot"]
        geom = snap["geometry"]
        cost = snap["cost"]
        production = cost["production"]
        plan = cost["plan"]
        is_drawer = snap["candidate"]["styleId"] == "drawer"
        result["flows"][key] = {
            "recordId": record["recordId"],
            "styleId": snap["candidate"]["styleId"],
            "styleName": snap["candidate"]["styleName"],
            "materialId": snap["candidate"]["materialId"],
            "designSha256": record["designSha256"],
            "appVersion": record["app"]["version"],
            "engineVersion": record["app"]["engineVersion"],
            "rulesetVersion": record["app"]["rulesetVersion"],
            "quoteVersion": production["version"],
            "artifactDirectory": str(flow_dir.relative_to(ROOT)),
        }

        # ── DXF：独立解析真正的 R12，图层、颜色、实体数与快照度量一致 ─────────────
        doc = ezdxf.readfile(dxf_path)
        msp = doc.modelspace()
        lines = list(msp.query("LINE"))
        cut = [e for e in lines if e.dxf.layer == "CUT"]
        crease = [e for e in lines if e.dxf.layer == "CREASE"]
        assert doc.dxfversion == "AC1009", doc.dxfversion
        assert doc.layers.has_entry("CUT") and doc.layers.has_entry("CREASE")
        assert doc.layers.get("CUT").color == 1 and doc.layers.get("CREASE").color == 5
        assert all(e.dxftype() == "LINE" for e in msp)
        assert len(cut) == geom["metrics"]["cutSegmentCount"], (len(cut), geom["metrics"]["cutSegmentCount"])
        assert len(crease) == geom["metrics"]["creaseCount"], (len(crease), geom["metrics"]["creaseCount"])
        assert len(cut) == geom["metrics"]["cutSegmentCount"]
        assert len(crease) == geom["metrics"]["creaseCount"]
        coords = [(e.dxf.start.x, e.dxf.start.y, e.dxf.end.x, e.dxf.end.y) for e in lines]
        xs = [v for c in coords for v in (c[0], c[2])]
        ys = [v for c in coords for v in (c[1], c[3])]
        assert min(xs) >= -1e-6 and min(ys) >= -1e-6
        width, height = max(xs) - min(xs), max(ys) - min(ys)
        assert abs(width - geom["bounds"]["width"]) < 0.021, (width, geom["bounds"]["width"])
        assert abs(height - geom["bounds"]["height"]) < 0.021, (height, geom["bounds"]["height"])
        assert all(abs(e.dxf.start.z) < 1e-9 and abs(e.dxf.end.z) < 1e-9 for e in lines)
        ok(
            f"{label} DXF：ezdxf 独立解析 AC1009/R12，图层/颜色/度量全吻合",
            f"{len(lines)} LINE · CUT {len(cut)} / CREASE {len(crease)} · bbox {width:.2f}×{height:.2f} mm",
        )

        # ── 技术 SVG：独立解析 XML，部件数/切压线数量与快照逐项相等 ───────────────
        tree = ET.parse(svg_path)
        svg = tree.getroot()
        ns = {"s": "http://www.w3.org/2000/svg"}
        assert svg.tag.endswith("svg")
        parts = svg.findall(".//s:polygon[@data-part]", ns)
        assert len(parts) == geom["metrics"]["partCount"], (len(parts), geom["metrics"]["partCount"])
        assert svg.find(".//s:g[@id='dieline']", ns) is not None
        cut_g = svg.find(".//s:g[@id='cut']", ns)
        crease_g = svg.find(".//s:g[@id='crease']", ns)
        assert cut_g is not None and crease_g is not None
        assert cut_g.attrib.get("data-layer") == "CUT" and crease_g.attrib.get("data-layer") == "CREASE"
        ds = [p.attrib["d"] for p in cut_g.findall(".//s:path", ns)]
        cr = [p.attrib["d"] for p in crease_g.findall(".//s:path", ns)]
        assert len(ds) == 1 and ds[0].count("M ") == geom["metrics"]["cutSegmentCount"]
        assert len(cr) == 1 and cr[0].count("M ") == geom["metrics"]["creaseCount"]
        ok(
            f"{label} 刀模 SVG：XML 可独立解析，部件与切/压线数量和快照一致",
            f"{len(parts)} 个部件 · {len(cut)} 段切割 / {len(crease)} 条压痕 · {svg_path.stat().st_size} bytes",
        )

        # ── CMF 印刷外观稿：独立命名图层、真实主题色、与刀模相同叠对线数 ─────────────
        art_root = ET.parse(artwork_path).getroot()
        assert art_root.tag.endswith("svg")
        assert art_root.find(".//s:g[@id='artwork']", ns) is not None
        overlay = art_root.find(".//s:g[@id='dieline-overlay']", ns)
        assert overlay is not None
        art_groups = art_root.findall(".//s:g[@id='artwork']//s:g[@data-part]", ns)
        assert len(art_groups) == len(parts) - 1, (len(art_groups), len(parts))
        assert len(overlay.findall(".//s:line", ns)) == geom["metrics"]["cutSegmentCount"] + geom["metrics"]["creaseCount"]
        art_xml = artwork_path.read_text(encoding="utf-8")
        theme_colors = {"songyan": "#153d33", "qingci": "#1d5e5a", "maisui": "#70452c", "yuebai": "#203856"}
        if not is_drawer:
            assert theme_colors["songyan"] in art_xml
            assert "雪松香薰蜡烛" in art_xml and "PINE · CINNABAR" in art_xml
        else:
            assert theme_colors["maisui"] in art_xml
            assert art_root.find(".//s:g[@data-part='sleeve-front']", ns) is not None
            assert art_root.find(".//s:g[@data-part='tray-bottom']", ns) is not None
            assert len(art_root.findall(".//s:g[@data-part='tray-tabLF']", ns)) == 1
            assert "SMALL BATCH" in art_xml
        assert "dieline-overlay" in art_xml
        assert "<script" not in art_xml.lower()
        ok(
            f"{label} CMF 印刷外观稿：artwork / dieline-overlay 独立图层，色板与双件映射正确",
            f"{len(art_groups)} 个着色部件 · {artwork_path.stat().st_size} bytes · RGB 概念稿",
        )

        # ── CSV：Excel BOM、真实张数、完整六项核价与推荐印刷路线 ───────────────
        raw = csv_path.read_text(encoding="utf-8-sig")
        rows = list(csv.reader(io.StringIO(raw)))
        assert rows[0][0].startswith("盒序 HÉXÙ v2 成本与物料估算")
        material_rows = [r for r in rows if r and r[0].startswith("HX-")]
        assert len(material_rows) == (2 if is_drawer else 1), len(material_rows)
        expected_mats = [r for r in rows if r and r[0].startswith("HX-")]
        for row in expected_mats:
            assert len(row) >= 8 and row[3] == "张" and int(row[4]) > 0
        subtotal = next(r for r in rows if r and r[0] == "小计")
        assert abs(float(subtotal[6]) - plan["materialCostCny"]) <= 0.02, (subtotal[6], plan["materialCostCny"])
        assert abs(float(subtotal[6]) - sum(float(r[6]) for r in material_rows)) <= 0.02
        cost_lines = [r for r in rows if r and r[0] == "成本估算"]
        assert len(cost_lines) == 6
        assert abs(sum(float(r[6]) for r in cost_lines) - production["totalCny"]) <= 0.02
        total_row = next(r for r in rows if r and r[0] == "合计（综合核价）")
        assert abs(float(total_row[6]) - production["totalCny"]) <= 0.01
        assert "印刷路线比选" in raw and "示例工厂费率" in raw and "未计入费用" in raw
        assert "数码印刷" in raw and "胶印" in raw
        if is_drawer:
            assert "外袖（主材）" in raw and "内托（主材）" in raw and "2 副刀模" in raw and "内托粘角" in raw
        ok(
            f"{label} CSV：UTF-8 BOM、{len(material_rows)} 条物料、6 项核价与总额守恒",
            f"主材 ¥{float(subtotal[6]):.2f} · 综合 ¥{production['totalCny']:.2f} · {len(rows)} rows",
        )

        # ── JSON 设计记录：v2 快照、完整性、独立重算、篡改检测 ───────────────────
        assert record["schema"] == "hexu.approval.v1"
        assert record["app"]["version"] == "2.3.0"
        assert record["approver"] == "桂盛馨" and record["role"] == "设计主理人"
        assert snap["candidate"]["tierId"] == "strong"
        assert snap["candidate"]["styleId"] == ("drawer" if is_drawer else "rte")
        assert geom["styleName"].startswith(snap["candidate"]["styleName"])
        assert snap["candidate"]["materialId"] == ("kraft-400" if is_drawer else "400")
        assert snap["validation"]["rulesetVersion"] == "HX-RULES-2.0"
        assert all(c["status"] == "pass" for c in snap["validation"]["checks"]) and len(snap["validation"]["checks"]) == 11
        assert record["acknowledgedWarningIds"] == []
        assert len(record["workflow"]["trace"]) == 5 and record["workflow"]["trace"][-1]["agentId"] == "controller"
        assert record["workflow"]["evidence"]["engineVersion"] == "2.0.0"
        assert geom["selfCheck"]["ok"] is True and geom["metrics"].get("componentCount", 1) == (2 if is_drawer else 1)
        assert production["version"] == "HX-QUOTE-2.0" and production["feasible"] is True
        assert abs(production["oneTimeCny"] + production["recurringCny"] - production["totalCny"]) <= 0.02
        assert snap["artwork"]["printColors"] == 4 and snap["artwork"]["themeId"] == ("maisui" if is_drawer else "songyan")
        assert snap["artwork"]["surfaceFinish"] == ("varnish" if is_drawer else "matte")
        valid, digest = verify_design_fingerprint(record)
        assert valid and digest == record["designSha256"], (valid, digest, record["designSha256"])
        tampered = json.loads(json.dumps(record))
        tampered["designSnapshot"]["candidate"]["inside"]["L"] += 1
        valid_tampered, _ = verify_design_fingerprint(tampered)
        assert not valid_tampered
        tampered_cost = json.loads(json.dumps(record))
        tampered_cost["designSnapshot"]["cost"]["production"]["totalCny"] += 1
        valid_tampered_cost, _ = verify_design_fingerprint(tampered_cost)
        assert not valid_tampered_cost
        ok(
            f"{label} JSON：v2 快照含盒型/核价/外观；5 条轨迹、SHA-256 独立重算吻合",
            f"{record['recordId']} · {record['designSha256'][:20]}…",
        )
        ok(
            f"{label} JSON 抗篡改：改 1 mm 内尺寸或改 ¥1 综合成本，都会立即验签失败",
            "inner-size & production-total tamper both detected",
        )

        # ── ZIP：CRC + 6 个文件与实际单项下载逐字节一致，README 含 v2 边界 ─────────
        with zipfile.ZipFile(zip_path) as archive:
            assert archive.testzip() is None
            names = archive.namelist()
            assert len(names) == 6, names
            expected_names = {dxf_path.name, svg_path.name, artwork_path.name, csv_path.name, json_path.name, "00_交接说明_README.txt"}
            assert set(names) == expected_names, names
            for local in [dxf_path, svg_path, artwork_path, csv_path, json_path]:
                assert archive.read(local.name) == local.read_bytes(), local.name
            readme = archive.read("00_交接说明_README.txt").decode("utf-8-sig")
            assert "打样讨论稿" in readme and "不是刀模厂签字的最终生产刀版" in readme
            assert record["recordId"] in readme
            assert "综合估算" in readme and "印刷外观概念稿" in readme and "核价 HX-QUOTE-2.0" in readme
            assert "RGB 概念稿" in readme and "不是 CMYK" in readme
        ok(
            f"{label} ZIP：CRC 通过，DXF/SVG/CMF/CSV/JSON 与单项下载逐字节一致，README 含 v2 交接口径",
            f"{len(names)} files · {zip_path.stat().st_size} bytes",
        )

        # ── PDF：A4 工程规格书 + 核价单 + 外观稿 + 11 条校验 ───────────────────
        text, reader = pdf_text(pdf_path)
        assert len(reader.pages) == 3, len(reader.pages)
        expected_pdf = [
            "工程规格书", "核价单", "山见", "雪松香薰蜡烛", "稳固版",
            record["approver"], record["recordId"], "综合估算合计", "CMF", "签核与责任",
            snap["candidate"]["styleName"], production["recommendedPrintLabel"],
        ]
        for needle in expected_pdf:
            assert needle in text, f"PDF missing {needle}"
        for rid in ["R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09", "R10", "G00"]:
            assert rid in text, f"PDF missing check {rid}"
        assert f"¥{production['totalCny']:.2f}" in text, (production["totalCny"], text[-500:])
        fmt1 = lambda n: f"{n:.1f}".rstrip("0").rstrip(".")
        bbox_text = f"{fmt1(geom['bounds']['width'])} × {fmt1(geom['bounds']['height'])} mm"
        assert bbox_text in text.replace(",", ""), (bbox_text, text[-500:])
        for p in reader.pages:
            w, h = float(p.mediabox.width), float(p.mediabox.height)
            assert abs(w - 595) < 2 and abs(h - 842) < 2, (w, h)
        ok(
            f"{label} PDF：A4/3 页真实工程规格书，含 CMF 图、核价单、全部 11 条校验与指纹",
            f"{pdf_path.name} ({pdf_path.stat().st_size} bytes)",
        )

        manifest = {}
        for p in sorted(flow_dir.iterdir()):
            if p.is_file() and not p.name.endswith(".json"):
                manifest[p.name] = hashlib.sha256(p.read_bytes()).hexdigest()
        flow_result = result["flows"][key]
        flow_result["fileSha256"] = manifest
        flow_result["record"] = record
        return flow_result

    rte = verify_flow("rte", "candle-桂盛馨", "RTE 反插盒")
    drawer = verify_flow("drawer", "drawer-桂盛馨-kraft", "抽屉礼盒")
    result["recordId"] = rte["recordId"]
    result["designSha256"] = rte["designSha256"]
    result["warningRecordId"] = None

    # 警示流程（R04 review）记录也必须可独立验签且包含新增成本/外观快照字段。
    warning_json = next(p for p in DOWNLOADS.rglob("*.json") if "未配内衬" in str(p) and "设计记录" in p.name)
    warning_record = json.loads(warning_json.read_text(encoding="utf-8"))
    assert warning_record["approver"] == "赵淞" and warning_record["role"] == "工程复核人"
    assert warning_record["acknowledgedWarningIds"] == ["R04"]
    assert warning_record["designSnapshot"]["validation"]["decision"] == "review"
    assert warning_record["designSnapshot"]["cost"]["production"]["version"] == "HX-QUOTE-2.0"
    assert warning_record["designSnapshot"]["artwork"]["themeId"] == "songyan"
    valid_warning, _ = verify_design_fingerprint(warning_record)
    assert valid_warning
    ok("警示确认流程 JSON：赵淞/工程复核人、R04、review、v2 核价快照与有效指纹", warning_record["recordId"])
    result["warningRecordId"] = warning_record["recordId"]

    # 跨流程：两种结构必须产出不同盒型、不同材料、不同核价，而不是同一模板换文案。
    assert rte["record"]["designSnapshot"]["geometry"]["style"] == "RTE"
    assert drawer["record"]["designSnapshot"]["geometry"]["style"] == "DRW"
    assert rte["record"]["designSnapshot"]["geometry"]["metrics"]["partCount"] == 13
    assert drawer["record"]["designSnapshot"]["geometry"]["metrics"]["partCount"] == 14
    assert drawer["record"]["designSnapshot"]["geometry"]["metrics"]["componentCount"] == 2
    assert rte["record"]["designSnapshot"]["cost"]["production"]["recommendedPrintRoute"] == "digital"
    assert drawer["record"]["designSnapshot"]["cost"]["production"]["recommendedPrintRoute"] == "digital"
    assert rte["record"]["designSha256"] != drawer["record"]["designSha256"]
    ok(
        "跨链路：RTE 单件 13 部件 / 抽屉双件 14 部件同源不同几何，核价与指纹各自独立",
        f"RTE ¥{rte['record']['designSnapshot']['cost']['production']['totalCny']:.2f} · DRW ¥{drawer['record']['designSnapshot']['cost']['production']['totalCny']:.2f}",
    )
    result["result"] = "PASS"
    result["totalChecks"] = len(result["checks"])
    # 不在主证据中重复嵌入完整记录（防止证据 JSON 体积膨胀）；仅保留摘要和哈希。
    for flow in result["flows"].values():
        flow.pop("record", None)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"ARTIFACT VERIFICATION PASS · {len(result['checks'])} checks → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
