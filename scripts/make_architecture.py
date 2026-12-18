#!/usr/bin/env python3
"""生成盒序架构图 SVG（docs/assets/architecture.svg），供报告/答辩/README 使用。"""
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "assets" / "architecture.svg"
OUT.parent.mkdir(parents=True, exist_ok=True)

SANS = "'Noto Sans SC','Microsoft YaHei','PingFang SC',sans-serif"
SERIF = "'Noto Serif SC','STZhongsong','SimSun',serif"
MONO = "'Cascadia Code','Consolas',monospace"

W, H = 1800, 1070
parts = []


def add(s):
    parts.append(s)


def text(x, y, value, size=20, fill="#294239", weight=500, family=SANS, anchor="start", spacing="", opacity=1):
    add(f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" letter-spacing="{spacing}" opacity="{opacity}">{escape(value)}</text>')


add(f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
  <filter id="shadow" x="-10%" y="-15%" width="120%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#16372c" flood-opacity=".10"/></filter>
  <linearGradient id="header" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c4a3d"/><stop offset="1" stop-color="#102d26"/></linearGradient>
  <linearGradient id="gate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e86542"/><stop offset="1" stop-color="#cb4e2e"/></linearGradient>
  <pattern id="grid" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M46 0H0V46" fill="none" stroke="#ffffff" stroke-opacity=".055" stroke-width="1"/></pattern>
  <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#c85a39"/></marker>
  <marker id="arrowLight" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#e7d8b9"/></marker>
</defs>
<rect width="{W}" height="{H}" fill="#f6f0e2"/>
<rect width="{W}" height="132" fill="url(#header)"/>
<rect width="{W}" height="132" fill="url(#grid)"/>
<circle cx="1652" cy="18" r="190" fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="1.5"/>
<circle cx="1652" cy="18" r="120" fill="none" stroke="#ffffff" stroke-opacity=".06" stroke-width="1.5"/>
<rect x="68" y="41" width="9" height="46" rx="4.5" fill="#f17c58"/>
<text x="96" y="75" font-family="{SERIF}" font-size="44" font-weight="700" fill="#fbf3df" letter-spacing="3">盒序 HÉXÙ · 五智能体协同架构</text>
<text x="98" y="105" font-family="{SANS}" font-size="18" fill="#b9d0c0" letter-spacing="2">从一句包装需求，到一份可签核、可追溯、可交接的工程包</text>
<text x="1732" y="66" text-anchor="end" font-family="{MONO}" font-size="14" font-weight="600" fill="#f4b696" letter-spacing="2">HX-ARCH-01 / LOCAL-FIRST</text>
<text x="1732" y="94" text-anchor="end" font-family="{MONO}" font-size="14" fill="#91b5a3" letter-spacing="1.5">ENGINE 1.0.0 · RULESET HX-RULES-1.0</text>
''')

agents = [
    ("01", "听需", "需求解析智能体", "BRIEF ANALYST", "听", "#d9794f", "#fbe6da", [
        "中文领域词法 · 单位换算",
        "提取品牌、尺寸、重量、批量、防护",
        "显式标注推断与缺失，不臆造字段",
    ], "OUT → 规范化 input"),
    ("02", "构形", "参数化结构智能体", "STRUCTURE DESIGNER", "构", "#c49a45", "#f9efd5", [
        "固定 RTE 反插管盒型家族",
        "材质 × 卡尺 × 余量，三档重算",
        "13 部件 / 12 压痕 / 36 段切割",
    ], "OUT → 3 candidates + geometry"),
    ("03", "算本", "主材与排版智能体", "COST ANALYST", "算", "#3f8a78", "#e1f0ea", [
        "真实盒坯外廓 × 两纸幅 × 两方向",
        "矩形栅格、旋转 90°、5% 损耗预备",
        "取整批用纸质量最小，输出 BOM",
    ], "OUT → cost.plan + 主材估算"),
    ("04", "质检", "独立规则校验智能体", "RULE GATEKEEPER", "质", "#3f6f91", "#e0edf5", [
        "R01–R10 + G00，逐条实测留痕",
        "pass / warn / veto，不替设计辩护",
        "可解释推荐；绝不绕过否决",
    ], "OUT → checks / decision / 推荐"),
]

card_y, card_w, card_h, gap, margin = 182, 398, 305, 27, 66
for i, (no, name, role, en, glyph, accent, tint, bullets, out) in enumerate(agents):
    x = margin + i * (card_w + gap)
    add(f'<g filter="url(#shadow)"><rect x="{x}" y="{card_y}" width="{card_w}" height="{card_h}" rx="25" fill="#fffdf7" stroke="#d9d0bd" stroke-width="1.3"/></g>')
    add(f'<rect x="{x}" y="{card_y}" width="{card_w}" height="9" rx="4.5" fill="{accent}"/>')
    text(x + 30, card_y + 42, f"{no} / {en}", 13, accent, 700, MONO, spacing="2")
    add(f'<rect x="{x + 28}" y="{card_y + 58}" width="61" height="61" rx="17" fill="{tint}"/>')
    text(x + 58.5, card_y + 99, glyph, 36, accent, 700, SERIF, "middle")
    text(x + 107, card_y + 88, name, 36, "#172f27", 700, SERIF, spacing="2")
    text(x + 108, card_y + 115, role, 17, "#53665a", 500)
    add(f'<line x1="{x + 28}" y1="{card_y + 143}" x2="{x + card_w - 28}" y2="{card_y + 143}" stroke="#d9d0bd" stroke-width="1"/>')
    for j, line in enumerate(bullets):
        yy = card_y + 177 + j * 33
        add(f'<circle cx="{x + 35}" cy="{yy - 6}" r="3" fill="{accent}"/>')
        text(x + 48, yy, line, 18.2, "#354d42", 450)
    add(f'<rect x="{x + 28}" y="{card_y + 258}" width="{card_w - 56}" height="29" rx="8" fill="{tint}"/>')
    text(x + 41, card_y + 278, out, 13.5, accent, 700, MONO, spacing=".3")
    if i < 3:
        ax = x + card_w + 2
        ay = card_y + 146
        add(f'<line x1="{ax}" y1="{ay}" x2="{ax + gap - 14}" y2="{ay}" stroke="#c85a39" stroke-width="3.5" marker-end="url(#arrow)"/>')

# Shared blackboard annotation between rows.
text(W / 2, 514, "同一份结构化设计黑板 · 事件轨迹可回放 · 同输入同结果 · 无云端 API", 16.5, "#788779", 500, SANS, "middle", spacing="1")

# Human gate band.
gy, gh = 537, 140
add(f'<g filter="url(#shadow)"><rect x="{margin}" y="{gy}" width="{W - 2 * margin}" height="{gh}" rx="25" fill="url(#gate)"/></g>')
add(f'<circle cx="1760" cy="{gy + gh}" r="135" fill="#ffffff" opacity=".055"/>')
add(f'<circle cx="1760" cy="{gy + gh}" r="90" fill="none" stroke="#ffffff" opacity=".09" stroke-width="1.5"/>')
text(margin + 30, gy + 38, "HUMAN GATE / 人工拍板", 14, "#ffe5d5", 700, MONO, spacing="2")
text(margin + 29, gy + 85, "机器给出判断，人来签字。", 30, "#fffaf0", 700, SERIF, spacing="1")
text(margin + 31, gy + 116, "未签核，不释放工程包", 16, "#ffe1cf", 450)

gate_steps = [("①", "选非否决方案"), ("②", "确认警示（如有）"), ("③", "姓名 + 角色"), ("④", "生成 SHA-256 快照")]
sx = margin + 505
for i, (num, label) in enumerate(gate_steps):
    bw = 276 if i != 3 else 322
    add(f'<rect x="{sx}" y="{gy + 48}" width="{bw}" height="45" rx="22.5" fill="#ffffff" fill-opacity=".14" stroke="#ffffff" stroke-opacity=".23" stroke-width="1"/>')
    text(sx + 17, gy + 78, num, 21, "#ffe8c4", 650, SANS)
    text(sx + 50, gy + 77, label, 17.3, "#fff7ec", 550, SANS)
    if i < 3:
        add(f'<path d="M{sx + bw + 8} {gy + 71} l15 0" stroke="#ffe1c4" stroke-width="2.4" marker-end="url(#arrowLight)"/>')
    sx += bw + 32

# Down arrow gate → controller.
add(f'<line x1="{W / 2}" y1="{gy + gh}" x2="{W / 2}" y2="716" stroke="#c85a39" stroke-width="3.5" marker-end="url(#arrow)"/>')

# Controller + deliverables.
ry, rh = 729, 239
cw = 465
add(f'<g filter="url(#shadow)"><rect x="{margin}" y="{ry}" width="{cw}" height="{rh}" rx="25" fill="#173a31" stroke="#173a31"/></g>')
text(margin + 29, ry + 36, "05 / DOCUMENT CONTROLLER", 12.5, "#f2ad8e", 700, MONO, spacing="1.8")
add(f'<rect x="{margin + 28}" y="{ry + 55}" width="58" height="58" rx="16" fill="#2a5447"/>')
text(margin + 57, ry + 95, "文", 34, "#f7e9c9", 700, SERIF, "middle")
text(margin + 104, ry + 88, "文控", 34, "#fbf4e3", 700, SERIF, spacing="2")
text(margin + 105, ry + 114, "签核与文档智能体", 16.5, "#bfd2c4")
for j, line in enumerate(["只接受人工选择；被否决/未确认警示拒签", "规范化设计快照 → SHA-256 指纹 + 记录号", "从同一快照生成全部导出与签核记录"]):
    yy = ry + 151 + j * 27
    add(f'<circle cx="{margin + 35}" cy="{yy - 5}" r="2.8" fill="#f1a27d"/>')
    text(margin + 47, yy, line, 15.2, "#d6e4d7", 400)

ox = margin + cw + 30
ow = W - margin - ox
add(f'<g filter="url(#shadow)"><rect x="{ox}" y="{ry}" width="{ow}" height="{rh}" rx="25" fill="#fffdf7" stroke="#d8d0bd" stroke-width="1.3"/></g>')
text(ox + 28, ry + 37, "DELIVERABLES / 工程交接包", 13, "#b3492a", 700, MONO, spacing="1.5")
text(ox + 29, ry + 76, "五类文件，一处交接。", 29, "#172f27", 700, SERIF)
text(ox + ow - 28, ry + 37, "5 FILES + ZIP", 12.5, "#7a887b", 600, MONO, "end", spacing="1")

files = [("DXF", "切割 / 压痕刀模", "红 CUT / 蓝 CREASE", "#fbe3d7", "#b3482a"),
         ("SVG", "可编辑矢量展开", "13 部件 · 1:1 mm", "#dceff0", "#146d78"),
         ("CSV", "主材 BOM", "张数 · 金额 · 假设", "#f9eed1", "#866021"),
         ("PDF", "工程规格书", "A4 · 校验 · 签名", "#173a31", "#f8f1df"),
         ("JSON", "签核与设计记录", "快照 · 轨迹 · 指纹", "#eee3f3", "#6b4d7b")]
chx = ox + 28
for tag, title, sub, bg, fg in files:
    cwid = 194
    add(f'<rect x="{chx}" y="{ry + 94}" width="{cwid}" height="78" rx="14" fill="#fbf7ed" stroke="#ddd4c3" stroke-width="1"/>')
    add(f'<rect x="{chx + 10}" y="{ry + 105}" width="46" height="46" rx="10" fill="{bg}"/>')
    text(chx + 33, ry + 134, tag, 12.2, fg, 700, MONO, "middle")
    text(chx + 65, ry + 127, title, 15.1, "#203a30", 650)
    text(chx + 65, ry + 149, sub, 10.7, "#7a887b", 450)
    chx += cwid + 9
text(ox + 30, ry + 200, "ZIP", 13.5, "#c94f30", 700, MONO)
text(ox + 70, ry + 200, "整套工程包 · DXF + SVG + CSV + JSON + 交接说明，一次带走", 15.3, "#334c41", 550)
text(ox + ow - 29, ry + 200, "↗", 27, "#c94f30", 500, SANS, "end")

text(W / 2, H - 31, "取 舍 在 人 · 校 验 在 机 · 证 据 在 链 路", 16, "#8a7b66", 500, SERIF, "middle", spacing="2.2")
add('</svg>')
OUT.write_text("\n".join(parts), encoding="utf-8")
print("wrote", OUT, "bytes", OUT.stat().st_size)
