#!/usr/bin/env python3
"""读取由 Word 标题样式导出的 PDF 书签，生成 DOCX 目录所需的标题→页码映射。"""
import json
import re
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"


def norm(text):
    return re.sub(r"\s+", " ", str(text).replace("\u00a0", " ")).strip()


def walk(outline, reader, mapping):
    for item in outline:
        if isinstance(item, list):
            walk(item, reader, mapping)
        elif hasattr(item, "title"):
            mapping[norm(item.title)] = reader.get_destination_page_number(item) + 1


def main():
    result = {}
    for key, filename in [
        ("gui", "24121006_桂盛馨_盒序_个人独立设计报告.pdf"),
        ("zhao", "24120985_赵淞_盒序_个人独立设计报告.pdf"),
    ]:
        reader = PdfReader(str(DOCS / filename))
        mapping = {"摘 要": 2, "个人贡献速览": 3}
        walk(reader.outline, reader, mapping)
        result[key] = mapping
        print(key, "headings", len(mapping), "pages", len(reader.pages))
    path = DOCS / "_report_pages.json"
    path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", path)


if __name__ == "__main__":
    main()
