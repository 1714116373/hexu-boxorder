#!/usr/bin/env python3
"""生成两份 DOCX 个人独立设计报告。TOC页码由 docs/_report_pages.json 提供（可选）。"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
from report_gui import build as build_gui  # noqa: E402
from report_zhao import build as build_zhao  # noqa: E402

DOCS = ROOT / "docs"


def main():
    pages_file = DOCS / "_report_pages.json"
    pages = json.loads(pages_file.read_text(encoding="utf-8")) if pages_file.exists() else {}
    out = {}
    for key, builder, filename in [
        ("gui", build_gui, "24121006_桂盛馨_盒序_个人独立设计报告.docx"),
        ("zhao", build_zhao, "24120985_赵淞_盒序_个人独立设计报告.docx"),
    ]:
        r = builder(pages.get(key, {}))
        path = DOCS / filename
        r.save(path)
        out[key] = {"docx": str(path), "headings": len(r.headings), "figures": r.fig_no, "tables": r.tab_no}
        print(key, path.name, f"figures={r.fig_no} tables={r.tab_no} headings={len(r.headings)} bytes={path.stat().st_size}")
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
