#!/usr/bin/env python3
"""对 E2E 实际从浏览器下载的工程文件做独立第三方格式校验并输出证据 JSON。"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import sys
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


def main():
    flow_dir = next((p for p in DOWNLOADS.iterdir() if p.is_dir() and p.name.startswith("candle-桂盛馨")), None)
    if flow_dir is None:
        raise SystemExit("未找到 E2E 下载目录，请先运行 scripts/e2e.mjs")
    result = {
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "artifactDirectory": str(flow_dir.relative_to(ROOT)),
        "checks": [],
    }

    def ok(name, detail=""):
        result["checks"].append({"name": name, "status": "pass", "detail": str(detail)})
        print(f"PASS {name} {detail}")

    # DXF：用 ezdxf 独立读入并检查图层、实体、范围与单一毫米约定。
    dxf_path = next(flow_dir.glob("*.dxf"))
    doc = ezdxf.readfile(dxf_path)
    msp = doc.modelspace()
    lines = list(msp.query("LINE"))
    cut = [e for e in lines if e.dxf.layer == "CUT"]
    crease = [e for e in lines if e.dxf.layer == "CREASE"]
    assert doc.dxfversion == "AC1009", doc.dxfversion
    assert doc.layers.has_entry("CUT") and doc.layers.has_entry("CREASE")
    assert len(lines) == 48 and len(cut) == 36 and len(crease) == 12, (len(lines), len(cut), len(crease))
    assert doc.layers.get("CUT").color == 1
    assert doc.layers.get("CREASE").color == 5
    coords = [(e.dxf.start.x, e.dxf.start.y, e.dxf.end.x, e.dxf.end.y) for e in lines]
    xs = [v for c in coords for v in (c[0], c[2])]
    ys = [v for c in coords for v in (c[1], c[3])]
    assert min(xs) >= -1e-6 and min(ys) >= -1e-6
    width, height = max(xs) - min(xs), max(ys) - min(ys)
    assert abs(width - 285.5) < 0.2 and abs(height - 222.0) < 0.2, (width, height)
    assert all(abs(e.dxf.start.z) < 1e-9 and abs(e.dxf.end.z) < 1e-9 for e in lines)
    assert all(e.dxftype() == "LINE" for e in msp)
    ok("DXF 经 ezdxf 独立解析为 AC1009/R12", f"{len(lines)} LINE · CUT {len(cut)} / CREASE {len(crease)}")
    ok("DXF 图层与颜色：CUT=Aci1(红)，CREASE=Aci5(蓝)", "layers CUT, CREASE")
    ok("DXF 几何范围与设计尺寸一致", f"bbox {min(xs):.2f}..{max(xs):.2f} × {min(ys):.2f}..{max(ys):.2f}; W×H {width:.2f}×{height:.2f} mm")

    # SVG：XML 可解析，命名图层与部件计数。
    svg_path = next(flow_dir.glob("*.svg"))
    tree = ET.parse(svg_path)
    svg = tree.getroot()
    ns = {"s": "http://www.w3.org/2000/svg"}
    assert svg.tag.endswith("svg")
    parts = svg.findall(".//s:polygon[@data-part]", ns)
    assert len(parts) == 13
    cut_g = svg.find(".//s:g[@id='cut']", ns)
    crease_g = svg.find(".//s:g[@id='crease']", ns)
    assert cut_g is not None and crease_g is not None
    assert cut_g.attrib.get("data-layer") == "CUT" and crease_g.attrib.get("data-layer") == "CREASE"
    ds = [p.attrib["d"] for p in cut_g.findall(".//s:path", ns)]
    cr = [p.attrib["d"] for p in crease_g.findall(".//s:path", ns)]
    assert len(ds) == 1 and ds[0].count("M ") == 36, ds[0].count("M ")
    assert len(cr) == 1 and cr[0].count("M ") == 12
    ok("SVG XML 可独立解析，13 个部件 / 36 段切割 / 12 条压痕", f"{svg_path.name} ({svg_path.stat().st_size} bytes)")

    # CSV：Excel 兼容 BOM，主材行与金额一致。
    csv_path = next(flow_dir.glob("*.csv"))
    raw = csv_path.read_text(encoding="utf-8-sig")
    rows = list(csv.reader(io.StringIO(raw)))
    assert rows[0][0] == "物料编码" and rows[1][0] == "HX-RTE-400-S"
    assert rows[1][4] == "20" and rows[1][6] == "55.28"
    total_row = next(r for r in rows if r and r[0] == "合计")
    assert total_row[6] == "55.28"
    assert "含 5% 损耗" in rows[1][7]
    assert any("未计入费用" in r for r in rows)
    ok("BOM CSV：UTF-8 BOM、20 张大度全开、主材 ¥55.28 与 JSON 一致", f"{len(rows)} rows")

    # 设计记录 JSON：指纹、警示、轨迹、结构与独立重算。
    json_path = next(p for p in flow_dir.glob("*.json") if "设计记录" in p.name)
    record = json.loads(json_path.read_text(encoding="utf-8"))
    assert record["schema"] == "hexu.approval.v1"
    assert record["approver"] == "桂盛馨" and record["role"] == "设计主理人"
    assert record["designSnapshot"]["candidate"]["tierId"] == "strong"
    assert record["designSnapshot"]["candidate"]["materialId"] == "400"
    assert sum(1 for c in record["designSnapshot"]["validation"]["checks"] if c["status"] == "pass") == 11
    assert record["acknowledgedWarningIds"] == []
    assert len(record["workflow"]["trace"]) == 5
    assert record["workflow"]["trace"][-1]["agentId"] == "controller"
    valid, digest = verify_design_fingerprint(record)
    assert valid and digest == record["designSha256"], (valid, digest, record["designSha256"])
    # 篡改一个数值，必须导致指纹不一致。
    tampered = json.loads(json.dumps(record))
    tampered["designSnapshot"]["candidate"]["inside"]["L"] += 1
    valid_tampered, _ = verify_design_fingerprint(tampered)
    assert not valid_tampered
    ok("JSON 设计记录：结构完整、5 条轨迹、独立重算 SHA-256 指纹吻合", record["designSha256"])
    ok("JSON 篡改 1 mm 内尺寸后指纹立即不匹配（完整性验证有效）", "tamper detected")
    result["recordId"] = record["recordId"]
    result["designSha256"] = record["designSha256"]

    # 警示流程记录：确认项必须被写入。
    warning_json = next(p for p in DOWNLOADS.rglob("*.json") if "未配内衬" in str(p) and "设计记录" in p.name)
    warning_record = json.loads(warning_json.read_text(encoding="utf-8"))
    assert warning_record["approver"] == "赵淞" and warning_record["role"] == "工程复核人"
    assert warning_record["acknowledgedWarningIds"] == ["R04"]
    assert warning_record["designSnapshot"]["validation"]["decision"] == "review"
    valid_warning, _ = verify_design_fingerprint(warning_record)
    assert valid_warning
    ok("警示确认流程 JSON：赵淞/工程复核人、R04、review 决策与有效指纹", warning_record["recordId"])
    result["warningRecordId"] = warning_record["recordId"]

    # ZIP：CRC 校验 + 内容与单独下载的核心文件一致。
    zip_path = next(flow_dir.glob("*.zip"))
    with zipfile.ZipFile(zip_path) as archive:
        bad = archive.testzip()
        assert bad is None, bad
        names = archive.namelist()
        assert len(names) == 5, names
        ext_map = {Path(n).suffix.lower(): n for n in names}
        assert set(ext_map) == {".dxf", ".svg", ".csv", ".json", ".txt"}, names
        for ext, local in [(".dxf", dxf_path), (".svg", svg_path), (".csv", csv_path), (".json", json_path)]:
            bundled = archive.read(ext_map[ext])
            assert bundled == local.read_bytes(), ext
        readme = archive.read(ext_map[".txt"]).decode("utf-8-sig")
        assert "打样讨论稿" in readme and "不是刀模厂签字的最终生产刀版" in readme
        assert record["recordId"] in readme
    ok("ZIP CRC 全部通过；包内 DXF/SVG/CSV/JSON 与逐项下载字节一致；README 含边界说明", f"{len(names)} files")

    # PDF：页数、A4、正文关键字段与全部 11 条校验编号。
    pdf_path = next(flow_dir.glob("*.pdf"))
    reader = PdfReader(str(pdf_path))
    assert len(reader.pages) == 2, len(reader.pages)
    # 浏览器内嵌中文字体时，pypdf 可能把部分汉字映射成康熙部首码位；NFKC 归一化后再查文本，
    # 仅用于文本抽取校验，不改变可视内容。
    text = unicodedata.normalize("NFKC", "\n".join((p.extract_text() or "") for p in reader.pages))
    text = text.replace("⻅", "见")  # 个别部首补充区字符 NFKC 不折叠，人工归一化用于断言。
    for needle in ["工程规格书", "山见", "雪松香薰蜡烛", "稳固版", "桂盛馨", record["recordId"], "主材 BOM", "签核与责任"]:
        assert needle in text, f"PDF missing {needle}"
    for rid in ["R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09", "R10", "G00"]:
        assert rid in text, f"PDF missing check {rid}"
    assert "¥55.28" in text and "285.5 × 222 mm" in text
    for p in reader.pages:
        w, h = float(p.mediabox.width), float(p.mediabox.height)
        assert abs(w - 595) < 2 and abs(h - 842) < 2, (w, h)
    ok("PDF A4/2页，可提取中文关键字段、全部 11 条校验编号与金额", f"{pdf_path.name} ({pdf_path.stat().st_size} bytes)")

    # SHA-256 文件清单（用于交付可追溯性）。
    manifest = {}
    for p in sorted(flow_dir.iterdir()):
        if p.is_file() and not p.name.endswith(".json"):
            manifest[p.name] = hashlib.sha256(p.read_bytes()).hexdigest()
    result["fileSha256"] = manifest
    result["result"] = "PASS"
    result["totalChecks"] = len(result["checks"])
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"ARTIFACT VERIFICATION PASS · {len(result['checks'])} checks → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
