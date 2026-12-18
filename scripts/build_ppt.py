#!/usr/bin/env python3
"""生成《盒序 HÉXÙ》期末答辩汇报 PPTX（16:9，原生可编辑形状 + 实机截图）。"""
from __future__ import annotations

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "docs" / "assets"
OUT = ROOT / "docs" / "盒序_答辩汇报.pptx"

PINE = "173A31"
PINE_2 = "214B3E"
PINE_SOFT = "2A5748"
PAPER = "F6F0E2"
PAPER_2 = "EFE6D3"
SURFACE = "FFFDF7"
INK = "182F27"
BODY = "2C4238"
MUTED = "68786B"
LINE = "D9D0BD"
ACCENT = "DB5735"
ACCENT_DEEP = "B84527"
ACCENT_SOFT = "FBE4D8"
TEAL = "176F7A"
TEAL_SOFT = "DCEFF0"
GREEN = "277653"
GREEN_SOFT = "E0F0E5"
GOLD = "B8873D"
GOLD_SOFT = "F9EED2"
RED = "B23A2C"
RED_SOFT = "FAE0D9"
CREAM = "FBF4E3"
SERIF = "Noto Serif SC"
SANS = "Noto Sans SC"
MONO = "Cascadia Code"

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]
TOTAL = 14


def rgb(h):
    return RGBColor.from_string(h)


def set_bg(slide, color):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = rgb(color)


def shape(slide, kind, x, y, w, h, fill=None, line=None, line_w=0.75, radius=None):
    s = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid()
        s.fill.fore_color.rgb = rgb(fill)
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = rgb(line)
        s.line.width = Pt(line_w)
    if radius is not None and kind == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            s.adjustments[0] = radius
        except Exception:
            pass
    if s.has_text_frame:
        s.text_frame.text = ""
    return s


def rect(slide, x, y, w, h, fill, line=None, line_w=0.75, radius=0.08):
    return shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h, fill, line, line_w, radius)


def line(slide, x1, y1, x2, y2, color=LINE, width=0.8):
    c = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = rgb(color)
    c.line.width = Pt(width)
    return c


def tx(slide, x, y, w, h, text, size=18, color=INK, font=SANS, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=1.12, italic=False, margin=0.0, after=0):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = Inches(margin)
    tf.margin_top = tf.margin_bottom = Inches(margin)
    tf.vertical_anchor = anchor
    lines = str(text).split("\n")
    for i, value in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.space_before = Pt(0)
        p.space_after = Pt(after)
        p.line_spacing = spacing
        r = p.add_run()
        r.text = value
        r.font.name = font
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.italic = italic
        r.font.color.rgb = rgb(color)
        # East Asian font hint (PowerPoint reads latin typeface name for both in most cases)
        try:
            from pptx.oxml.ns import qn
            r._r.get_or_add_rPr().get_or_add_ea().set("typeface", font)
        except Exception:
            pass
    return box


def picture(slide, file, x, y, w=None, h=None, descr=""):
    kw = {}
    if w is not None:
        kw["width"] = Inches(w)
    if h is not None:
        kw["height"] = Inches(h)
    p = slide.shapes.add_picture(str(ASSETS / file), Inches(x), Inches(y), **kw)
    if descr:
        p._element.nvPicPr.cNvPr.set("descr", descr)
    return p


def pill(slide, x, y, w, h, text, fill, color, size=11.5, bold=True, line=None):
    s = rect(slide, x, y, w, h, fill, line=line, radius=0.5)
    tf = s.text_frame
    tf.clear()
    tf.margin_left = tf.margin_right = Inches(0.06)
    tf.margin_top = tf.margin_bottom = Inches(0)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    r.font.name = SANS
    r.font.size = Pt(size)
    r.font.bold = bold
    r.font.color.rgb = rgb(color)
    return s


def content_header(slide, kicker, title, page, dark=False, title_size=29):
    title_color = CREAM if dark else INK
    muted = "9BB7A8" if dark else MUTED
    accent = "FFAD8C" if dark else ACCENT_DEEP
    rect(slide, 0.65, 0.48, 0.10, 0.10, accent, radius=0.03)
    tx(slide, 0.84, 0.38, 9.8, 0.30, kicker, size=10.5, color=accent, font=MONO, bold=True)
    tx(slide, 0.64, 0.70, 11.9, 0.78, title, size=title_size, color=title_color, font=SERIF, bold=True, spacing=1.08)
    line(slide, 0.65, 7.05, 12.68, 7.05, color=("31584B" if dark else LINE), width=0.65)
    tx(slide, 0.65, 7.13, 8.4, 0.2, "盒序 HÉXÙ  ·  小批量电商折叠纸盒智能设计系统", size=8.1, color=muted, font=SANS)
    tx(slide, 11.55, 7.12, 1.13, 0.22, f"{page:02d} / {TOTAL:02d}", size=8.5, color=accent, font=MONO, bold=True, align=PP_ALIGN.RIGHT)


def slide_title():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PINE)
    # subtle circles
    for (x, y, w, h, col) in [(8.55, -1.1, 6.3, 6.3, "275044"), (10.4, 2.2, 4.6, 4.6, "234B40")]:
        o = shape(slide, MSO_SHAPE.OVAL, x, y, w, h, None, col, 0.9)
    rect(slide, 0.82, 0.66, 0.11, 0.11, ACCENT, radius=0.03)
    tx(slide, 1.02, 0.56, 6.2, 0.3, "智能设计理论与应用 · 期末大作业答辩", size=11.6, color="FFB08C", bold=True)
    tx(slide, 0.80, 1.06, 6.7, 1.05, "盒序 HÉXÙ", size=57, color=CREAM, font=SERIF, bold=True, spacing=1.0)
    tx(slide, 0.84, 2.15, 6.4, 0.55, "小批量电商折叠纸盒智能设计系统", size=24.5, color="E8DABD", font=SANS, bold=False)
    tx(slide, 0.84, 3.02, 6.35, 0.5, "把一句包装需求，变成可打样的工程文件。", size=18.5, color="F1AD8B", font=SERIF)
    rect(slide, 0.86, 3.82, 0.92, 0.045, ACCENT, radius=0.02)
    tx(slide, 0.85, 4.06, 6.25, 0.34, "5 个领域智能体 · 3 套真实候选 · 11 条校验 · 5 类工程文件", size=12.6, color="B7CCBF")
    line(slide, 0.85, 5.33, 6.95, 5.33, color="365C4E", width=0.8)
    tx(slide, 0.85, 5.51, 6.2, 0.30, "24121006  桂盛馨　｜　结构工程 · 工程文件 · 文档表达", size=12.2, color="F6EFD9", bold=True)
    tx(slide, 0.85, 5.92, 6.2, 0.30, "24120985  赵淞　｜　多智能体协同 · 规则校验 · 交互验收", size=12.2, color="F6EFD9", bold=True)
    tx(slide, 0.85, 6.57, 4.0, 0.26, "2026.12.18   /   HX-DEFENSE-01", size=9.0, color="8FB4A3", font=MONO)
    picture(slide, "slide-title-dieline.png", 7.62, 1.17, w=4.95, descr="盒序引擎实算的香薰蜡烛稳固版 RTE 展开刀模")
    tx(slide, 7.68, 6.02, 4.95, 0.3, "实算样例：山见 · 雪松香薰蜡烛 → 稳固版", size=10.3, color="A7C4B4", align=PP_ALIGN.CENTER)
    tx(slide, 11.65, 0.56, 1.0, 0.25, "01 / 14", size=8.8, color="F1AD8B", font=MONO, bold=True, align=PP_ALIGN.RIGHT)
    return slide


def slide_why():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "01 / WHY THIS PROBLEM", "案例给了方向，我们把它做成一个小闭环", 2)
    rect(slide, 0.65, 1.58, 5.15, 3.55, PINE, radius=0.045)
    tx(slide, 0.98, 1.88, 4.4, 0.25, "FROM THE COURSE CASE", size=9.0, color="F0A985", font=MONO, bold=True)
    tx(slide, 0.98, 2.27, 4.48, 1.72, "从一句创意，\n到一套能进工厂的\n工程文件。", size=27.5, color=CREAM, font=SERIF, bold=True, spacing=1.22)
    tx(slide, 0.99, 4.58, 4.35, 0.28, "——《亿脑万象 IIINNOW》案例讲解", size=10.0, color="9EB9A9")
    rect(slide, 0.65, 5.33, 5.15, 1.12, ACCENT_SOFT, radius=0.08)
    tx(slide, 0.92, 5.50, 4.63, 0.26, "我们的理解", size=10.2, color=ACCENT_DEEP, bold=True)
    tx(slide, 0.92, 5.78, 4.63, 0.54, "判断力不在生成里，在校验里；交付，要别人接得住。", size=13.0, color="7D3F2A", bold=True, spacing=1.25)
    items = [
        ("01", "听不懂", "把一句中文需求，翻译成可计算的设计字段；推断有说明、缺失不臆造。", ACCENT, ACCENT_SOFT),
        ("02", "信不过", "生成者与审查者分开，用真实几何、材质与成本逐项测量，有权说不。", TEAL, TEAL_SOFT),
        ("03", "不敢签", "谁选了哪一版、确认了什么风险，要用设计指纹和记录留下证据。", GOLD, GOLD_SOFT),
    ]
    y = 1.58
    for num, title, desc, color, soft in items:
        rect(slide, 6.05, y, 6.62, 1.12, SURFACE, line=LINE, radius=0.08)
        rect(slide, 6.06, y + 0.14, 0.075, 0.84, color, radius=0.03)
        tx(slide, 6.31, y + 0.21, 0.52, 0.32, num, size=15, color=color, font=MONO, bold=True)
        tx(slide, 6.93, y + 0.15, 2.0, 0.38, title, size=24, color=INK, font=SERIF, bold=True)
        tx(slide, 8.93, y + 0.18, 3.48, 0.76, desc, size=12.1, color=MUTED, spacing=1.22)
        y += 1.30
    rect(slide, 6.05, 5.62, 6.62, 0.82, PINE, radius=0.07)
    tx(slide, 6.32, 5.78, 6.1, 0.46, "所以：限定 1 种 RTE 盒型，把每一步做到可验证。", size=15.5, color=CREAM, bold=True)
    return slide


def slide_overview():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "02 / SYSTEM AT A GLANCE", "一张工作台，四个阶段，从需求走到交接", 3)
    steps = [
        ("01", "需求简报", "自然语言或表单 → 9 个设计要素；推断透明、缺失可见。", ACCENT),
        ("02", "智能体协同", "听需 → 构形 → 算本 → 质检；每个结论都写回同一份黑板。", TEAL),
        ("03", "方案决策", "三档真实重算、逐条校验、可解释推荐；被否决者不能签核。", GOLD),
        ("04", "工程交接", "人工签核 → SHA-256 指纹 → 五类文件与整套 ZIP。", GREEN),
    ]
    y = 1.57
    line(slide, 0.94, 2.03, 0.94, 6.12, color="D5CCB7", width=1.5)
    for no, title, desc, color in steps:
        circ = shape(slide, MSO_SHAPE.OVAL, 0.73, y + 0.12, 0.42, 0.42, color)
        tx(slide, 0.73, y + 0.20, 0.42, 0.22, no, size=8.8, color="FFFFFF", bold=True, align=PP_ALIGN.CENTER)
        tx(slide, 1.33, y + 0.05, 4.25, 0.38, title, size=21.5, color=INK, font=SERIF, bold=True)
        tx(slide, 1.34, y + 0.48, 4.24, 0.48, desc, size=11.6, color=MUTED, spacing=1.22)
        y += 1.23
    # image card
    rect(slide, 6.10, 1.49, 6.57, 4.96, "E9DFC9", radius=0.035)
    picture(slide, "showcase-02-brief.png", 6.20, 1.59, w=6.37, descr="盒序需求简报实机截图")
    tx(slide, 6.2, 6.56, 6.38, 0.27, "实机画面：需求简报 / 暖纸、松绿与朱砂的工程图纸气质", size=9.4, color=MUTED, align=PP_ALIGN.CENTER)
    return slide


def slide_architecture():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, "112E27")
    picture(slide, "architecture.png", 0.67, 0.16, h=6.98, descr="盒序五智能体协同架构图")
    tx(slide, 12.25, 7.13, 0.45, 0.2, "04", size=8.3, color="6B9885", font=MONO, bold=True, align=PP_ALIGN.RIGHT)
    return slide


def slide_orchestration():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "03 / ORCHESTRATION IN MOTION", "协同不是动画：每个结论都来自真实计算", 5)
    rect(slide, 0.61, 1.48, 7.66, 5.53, "E8DECD", radius=0.035)
    picture(slide, "showcase-03-orchestrating.png", 0.73, 1.56, w=7.42, descr="五智能体协同界面：进行中、已完成与待人工状态")
    right_x = 8.88
    items = [
        ("听需", "9 个字段", "一句话 → 品牌、尺寸、重量、批量、防护；推断项明确说明。", ACCENT, ACCENT_SOFT),
        ("构形 + 算本 + 质检", "3 × 11", "三套几何×三套成本×每套 11 条检查；0 个云端 API。", TEAL, TEAL_SOFT),
        ("文控", "WAIT", "等待人工拍板；未签核，不释放任何工程文件。", GOLD, GOLD_SOFT),
    ]
    y = 1.58
    for role, num, desc, color, soft in items:
        rect(slide, right_x, y, 3.82, 1.42, SURFACE, line=LINE, radius=0.08)
        tx(slide, right_x + 0.22, y + 0.14, 2.1, 0.27, role, size=14.8, color=INK, bold=True)
        tx(slide, right_x + 2.35, y + 0.17, 1.27, 0.28, num, size=12.8, color=color, font=MONO, bold=True, align=PP_ALIGN.RIGHT)
        tx(slide, right_x + 0.22, y + 0.52, 3.39, 0.76, desc, size=11.15, color=MUTED, spacing=1.23)
        y += 1.57
    rect(slide, right_x, 6.33, 3.82, 0.58, PINE, radius=0.08)
    tx(slide, right_x + 0.18, 6.44, 3.51, 0.34, "纯计算约 61 ms；界面保留约 1.8 s 讲解节奏", size=10.4, color=CREAM, bold=True)
    return slide


def slide_geometry():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "04 / PARAMETRIC RTE ENGINE", "结构引擎：一条尺寸链，长出一张真刀模", 6)
    # left metrics
    metrics = [("13", "个真实部件", "面板、盖、舌、翼、粘口", ACCENT), ("12", "条压痕线", "每一折都有几何意义", TEAL), ("36", "段切割线", "从边界扣除压痕区间得到", GOLD), ("0", "内部重叠", "SAT 自检 + 极端尺寸测试", GREEN)]
    for i, (num, label, desc, color) in enumerate(metrics):
        col = i % 2
        row = i // 2
        x = 0.65 + col * 2.40
        y = 1.55 + row * 1.45
        rect(slide, x, y, 2.22, 1.28, SURFACE, line=LINE, radius=0.08)
        tx(slide, x + 0.19, y + 0.13, 0.8, 0.64, num, size=38, color=color, font=SERIF, bold=True)
        tx(slide, x + 0.93, y + 0.19, 1.17, 0.28, label, size=12.2, color=INK, bold=True)
        tx(slide, x + 0.94, y + 0.52, 1.14, 0.55, desc, size=8.9, color=MUTED, spacing=1.15)
    rect(slide, 0.65, 4.63, 4.60, 1.73, PINE, radius=0.08)
    tx(slide, 0.91, 4.83, 4.08, 0.26, "基准算例 / 香薰蜡烛 · 稳固版", size=9.5, color="F0A985", font=MONO, bold=True)
    tx(slide, 0.91, 5.17, 4.12, 0.36, "78×52×82  →  81×55×85 mm", size=18.3, color=CREAM, font=SERIF, bold=True)
    tx(slide, 0.91, 5.62, 4.12, 0.50, "设计内尺寸（+3 mm 余量） → 展开外廓 285.5×222 mm", size=10.5, color="BDD2C4", spacing=1.2)
    tx(slide, 0.65, 6.53, 4.58, 0.27, "产品外廓 + 余量 → 纸厚补偿 → 面板 / 盖 / 舌 / 翼 → 切压线", size=9.3, color=MUTED)
    rect(slide, 5.50, 1.49, 7.18, 5.60, "E8DECD", radius=0.035)
    picture(slide, "showcase-05-workspace.png", 5.60, 1.59, w=6.98, descr="方案决策工作区：展开刀模与独立校验清单")
    return slide


def slide_candidates():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "05 / GENERATE · COMPARE · DECIDE", "三个候选，不是同一张图换配色", 7)
    rect(slide, 0.61, 1.48, 7.53, 5.52, "E8DECD", radius=0.035)
    picture(slide, "showcase-04-decision.png", 0.73, 1.56, w=7.32, descr="三档候选方案比较实机截图")
    x = 8.46
    tx(slide, x, 1.52, 4.25, 0.27, "同一蜡烛（320 g · 易碎）的三种真实结果", size=10.6, color=ACCENT_DEEP, bold=True)
    outcomes = [
        ("轻量版", "否决", "300 g/m² · +1 mm", "R03 重量超上限\nR04 易碎不建议", RED, RED_SOFT),
        ("均衡版", "通过", "350 g/m² · +2 mm", "11 / 11 通过\n可人工确认签核", GREEN, GREEN_SOFT),
        ("稳固版", "系统推荐", "400 g/m² · +3 mm", "11 / 11 通过\n¥55.28 / 300 只", ACCENT, ACCENT_SOFT),
    ]
    y = 1.90
    for name, verdict, spec, result, color, soft in outcomes:
        rect(slide, x, y, 4.24, 1.27, SURFACE, line=(color if color == ACCENT else LINE), line_w=(1.6 if color == ACCENT else 0.75), radius=0.08)
        rect(slide, x + 0.01, y + 0.17, 0.075, 0.93, color, radius=0.03)
        tx(slide, x + 0.24, y + 0.15, 1.4, 0.32, name, size=15, color=INK, bold=True)
        pill(slide, x + 3.03, y + 0.16, 1.02, 0.28, verdict, soft, color, size=9.3)
        tx(slide, x + 0.24, y + 0.52, 3.86, 0.26, spec, size=10.3, color=color, font=MONO, bold=True)
        tx(slide, x + 0.24, y + 0.80, 3.86, 0.43, result.replace("\n", "　·　"), size=10.6, color=MUTED, spacing=1.15)
        y += 1.40
    rect(slide, x, 6.20, 4.24, 0.68, PINE, radius=0.08)
    tx(slide, x + 0.17, 6.30, 3.92, 0.48, "换到 680 g 粗陶杯：仅稳固版通过。", size=11.3, color=CREAM, bold=True)
    return slide


def slide_rules():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "06 / RULES WITH CONSEQUENCES", "质检有否决权，推荐不等于放行", 8)
    rect(slide, 0.61, 1.48, 7.59, 5.52, "E8DECD", radius=0.035)
    picture(slide, "showcase-12-warning-checks.png", 0.73, 1.56, w=7.38, descr="未配内衬的警示检查：R04 需确认，签核区要求勾选确认")
    x = 8.68
    rect(slide, x, 1.55, 4.02, 1.05, PINE, radius=0.08)
    tx(slide, x + 0.20, 1.69, 1.2, 0.52, "11", size=38, color="F1AD8B", font=SERIF, bold=True)
    tx(slide, x + 1.07, 1.72, 2.74, 0.30, "条检查 / 每套候选", size=14.2, color=CREAM, bold=True)
    tx(slide, x + 1.07, 2.06, 2.72, 0.30, "10 条设计规则 + G00 几何自检", size=9.3, color="A9C3B4")
    states = [("pass", "通过", "测量值在约束内", GREEN, GREEN_SOFT), ("warn", "需确认", "如 R04 未配内衬；必须勾选", GOLD, GOLD_SOFT), ("veto", "否决", "如 R03 320 g > 300 g 上限", RED, RED_SOFT)]
    y = 2.82
    for code, name, desc, color, soft in states:
        pill(slide, x, y, 0.83, 0.32, code, soft, color, size=10.0)
        tx(slide, x + 1.02, y + 0.01, 1.2, 0.3, name, size=13, color=color, bold=True)
        tx(slide, x + 2.08, y + 0.02, 1.92, 0.3, desc, size=9.0, color=MUTED)
        y += 0.52
    rect(slide, x, 4.55, 4.02, 1.70, SURFACE, line=LINE, radius=0.08)
    tx(slide, x + 0.22, 4.72, 3.58, 0.26, "两票真实否决", size=10.0, color=ACCENT_DEEP, bold=True)
    tx(slide, x + 0.22, 5.03, 3.58, 0.48, "680 g 粗陶杯", size=20.5, color=INK, font=SERIF, bold=True)
    tx(slide, x + 0.22, 5.55, 3.58, 0.52, "300 g 档：R03 + R04 否决\n350 g 档：R03 重量否决", size=10.6, color=MUTED, spacing=1.2)
    tx(slide, x, 6.48, 4.02, 0.46, "否决不可签核：按钮禁用，sealApproval 再检查。", size=10.3, color=INK, bold=True, spacing=1.2)
    return slide


def slide_signoff():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PINE)
    content_header(slide, "07 / HUMAN-IN-THE-LOOP · SHA-256", "AI 出主意，人来签字。", 9, dark=True)
    steps = [
        ("01", "只选非否决方案", "推荐只是起点，选择由人做。"),
        ("02", "警示必须明示确认", "R04 等提醒逐项勾选；记录确认项。"),
        ("03", "姓名 + 角色", "至少 2 字符；区分设计主理 / 工程复核。"),
        ("04", "同快照 → SHA-256", "规范化设计快照 → 64 位设计指纹。"),
    ]
    y = 1.60
    for no, title, desc in steps:
        shape(slide, MSO_SHAPE.OVAL, 0.76, y + 0.02, 0.43, 0.43, ACCENT)
        tx(slide, 0.76, y + 0.10, 0.43, 0.24, no, size=9.0, color="FFFFFF", bold=True, align=PP_ALIGN.CENTER)
        tx(slide, 1.37, y - 0.02, 4.20, 0.32, title, size=17.2, color=CREAM, bold=True)
        tx(slide, 1.37, y + 0.32, 4.20, 0.32, desc, size=10.7, color="AEC8B8")
        y += 0.93
    rect(slide, 0.72, 5.47, 4.81, 1.03, "234B40", line="3E6656", radius=0.08)
    tx(slide, 0.94, 5.59, 1.6, 0.26, "TAMPER CHECK", size=8.8, color="F4B393", font=MONO, bold=True)
    tx(slide, 0.94, 5.89, 4.35, 0.36, "内尺寸改 1 mm → 指纹立即不匹配", size=14.4, color="FFDACA", bold=True)
    rect(slide, 5.95, 1.48, 6.72, 5.06, "E8DECD", radius=0.035)
    picture(slide, "showcase-07-handover-hero.png", 6.05, 1.58, w=6.52, descr="工程交接页：已签核印章、记录号、签核人与 SHA-256 指纹")
    tx(slide, 6.02, 6.63, 6.58, 0.27, "记录号混合审批人 / 角色 / 时间；设计指纹保持同一。", size=9.4, color="A9C3B4", align=PP_ALIGN.CENTER)
    return slide


def slide_outputs():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "08 / HANDOVER PACKAGE", "不是截图：五类文件，交给下一位。", 10)
    rect(slide, 0.61, 1.48, 7.65, 5.52, "E8DECD", radius=0.035)
    picture(slide, "showcase-08-handover-grid.png", 0.73, 1.56, w=7.42, descr="工程交接页实机：同一快照生成的五类文件与整套 ZIP")
    x = 8.82
    tx(slide, x, 1.55, 3.86, 0.27, "INDEPENDENT TOOLCHAIN CHECK", size=9.1, color=ACCENT_DEEP, font=MONO, bold=True)
    tx(slide, x, 1.92, 3.86, 0.44, "别人真的读得懂吗？", size=22.5, color=INK, font=SERIF, bold=True)
    rows = [
        ("DXF", "R12 ASCII · 48 LINE", "CUT 红 36 / CREASE 蓝 12", ACCENT_SOFT, ACCENT_DEEP),
        ("SVG", "13 部件 · 1:1 mm", "命名图层 cut / crease", TEAL_SOFT, TEAL),
        ("CSV", "UTF-8 BOM · ¥55.28", "20 张 · 15 只/张 · 5% 损耗", GOLD_SOFT, "8A6323"),
        ("PDF", "A4 / 2 页", "11 条校验 + 签名 + 边界", PINE, CREAM),
        ("JSON", "SHA-256 · 5 条轨迹", "改 1 mm 即验签失败", "EEE4F3", "6D4D7D"),
    ]
    y = 2.50
    for tag, title, sub, bg, fg in rows:
        rect(slide, x, y, 3.86, 0.67, SURFACE, line=LINE, radius=0.07)
        rect(slide, x + 0.10, y + 0.10, 0.56, 0.47, bg, radius=0.08)
        tx(slide, x + 0.10, y + 0.20, 0.56, 0.22, tag, size=8.9, color=fg, font=MONO, bold=True, align=PP_ALIGN.CENTER)
        tx(slide, x + 0.81, y + 0.09, 2.92, 0.26, title, size=12.2, color=INK, bold=True)
        tx(slide, x + 0.81, y + 0.36, 2.92, 0.23, sub, size=8.9, color=MUTED)
        y += 0.75
    rect(slide, x, 6.34, 3.86, 0.48, PINE, radius=0.07)
    tx(slide, x + 0.16, 6.44, 3.55, 0.28, "ZIP：五文件 + README，字节一致", size=9.9, color=CREAM, bold=True)
    return slide


def slide_tests():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "09 / VERIFICATION", "让证据说话：四层验收，全部通过。", 11)
    cards = [
        ("37 / 37", "Node 单元 / 集成", "引擎 · 规则 · 解析 · 导出\n签核 · 异常分支 · ZIP", ACCENT, "FBE5D9"),
        ("49 / 49", "Edge 真实浏览器 E2E", "本地全流程 · 两成员签核\n下载 · 刷新 · 390px 移动端", TEAL, TEAL_SOFT),
        ("10 / 10", "独立格式与完整性", "ezdxf · pypdf · zipfile\n独立重算 SHA-256", GOLD, GOLD_SOFT),
        ("11 / 11", "公网在线验收", "在线签核与下载\nDXF 与本地字节一致", GREEN, GREEN_SOFT),
    ]
    for i, (num, label, desc, color, tint) in enumerate(cards):
        x = 0.65 + i * 3.08
        rect(slide, x, 1.58, 2.88, 2.60, SURFACE, line=LINE, radius=0.06)
        rect(slide, x, 1.58, 2.88, 0.085, color, radius=0.03)
        tx(slide, x + 0.22, 1.83, 2.45, 0.78, num, size=42, color=color, font=SERIF, bold=True)
        tx(slide, x + 0.22, 2.72, 2.45, 0.31, label, size=14.2, color=INK, bold=True)
        tx(slide, x + 0.22, 3.16, 2.45, 0.76, desc, size=10.0, color=MUTED, spacing=1.25)
    # bottom strip
    rect(slide, 0.65, 4.62, 12.08, 1.32, PINE, radius=0.07)
    metrics = [("61 ms", "纯计算平均（30 次）"), ("256 KB", "11 个静态文件"), ("0", "运行时依赖 / 外部字体"), ("0", "本地 E2E 外部请求")]
    for i, (val, label) in enumerate(metrics):
        x = 0.86 + i * 2.98
        if i:
            line(slide, x - 0.18, 4.85, x - 0.18, 5.70, color="386253", width=0.8)
        tx(slide, x, 4.85, 2.50, 0.48, val, size=28, color="FFD0B4" if i == 0 else CREAM, font=SERIF, bold=True)
        tx(slide, x, 5.41, 2.55, 0.30, label, size=9.7, color="B6CEC0")
    tx(slide, 0.68, 6.28, 12.0, 0.38, "最贵的一步不是生成，是签字；最硬的一步不是模型，是验证。", size=15.4, color=INK, font=SERIF, align=PP_ALIGN.CENTER, bold=True)
    return slide


def slide_lessons():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "10 / WHAT WE FIXED", "三个真坑，换来三条工程习惯", 12)
    cards = [
        ("D01", "数据权威", "改表单重量为 350 g，运行仍按旧简报 110 g。", "lastEdited：最后编辑者优先，界面明示数据来源。", "E2E：轻量档按 350 g 被 R03 否决。", ACCENT, ACCENT_SOFT),
        ("D02", "空值不是 0", "空表单竟被报“当前 0 mm”，新用户一脸问号。", "空值转 NaN；缺失 / 越界分开提示具体字段。", "E2E：空表单给出字段级错误，不崩溃。", GOLD, GOLD_SOFT),
        ("D04", "同一快照", "ZIP 内 SVG 与单项下载字节不同，违背同一快照承诺。", "统一生成参数；同一快照的投影必须完全一致。", "zipfile 独立校验：包内四文件逐字节相等。", TEAL, TEAL_SOFT),
    ]
    for i, (code, title, problem, fix, proof, color, soft) in enumerate(cards):
        x = 0.65 + i * 4.10
        rect(slide, x, 1.55, 3.88, 4.35, SURFACE, line=LINE, radius=0.06)
        rect(slide, x, 1.55, 3.88, 0.095, color, radius=0.03)
        pill(slide, x + 0.24, 1.80, 0.70, 0.31, code, soft, color, size=9.6)
        tx(slide, x + 1.07, 1.78, 2.56, 0.34, title, size=20.5, color=INK, font=SERIF, bold=True)
        tx(slide, x + 0.24, 2.40, 3.42, 0.22, "现象 / BUG", size=8.7, color=MUTED, font=MONO, bold=True)
        tx(slide, x + 0.24, 2.66, 3.42, 0.78, problem, size=11.2, color=BODY, spacing=1.27)
        tx(slide, x + 0.24, 3.52, 3.42, 0.22, "修复 / FIX", size=8.7, color=color, font=MONO, bold=True)
        tx(slide, x + 0.24, 3.78, 3.42, 0.80, fix, size=11.2, color=BODY, spacing=1.27)
        rect(slide, x + 0.20, 4.72, 3.48, 0.81, soft, radius=0.08)
        tx(slide, x + 0.36, 4.84, 3.19, 0.20, "回归证据", size=8.4, color=color, bold=True)
        tx(slide, x + 0.36, 5.08, 3.19, 0.36, proof, size=9.7, color=INK, bold=True, spacing=1.15)
    rect(slide, 0.65, 6.10, 12.08, 0.64, PINE, radius=0.07)
    tx(slide, 0.91, 6.22, 11.55, 0.40, "D03 记录号碰撞：同一秒 + 不同审批人可能同号  →  审批人/角色/时间参与记录号，不改设计指纹。", size=10.9, color=CREAM, bold=True)
    return slide


def slide_boundaries():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PAPER)
    content_header(slide, "11 / BOUNDARIES & NEXT", "先说不做什么，再说还能走多远", 13)
    rect(slide, 0.65, 1.55, 5.95, 3.96, "EEF4EB", line="BED6C5", radius=0.06)
    tx(slide, 0.94, 1.77, 5.38, 0.36, "已经做到 / WHAT WORKS", size=10.5, color=GREEN, font=MONO, bold=True)
    tx(slide, 0.94, 2.20, 5.38, 0.36, "可运行、可复现、可验证", size=22.5, color=INK, font=SERIF, bold=True)
    checks = ["真实 RTE 几何、三档候选、11 条校验与可解释推荐", "真实 DXF / SVG / BOM / PDF / JSON，经独立工具验证", "人工签核 + 警示确认 + SHA-256 设计指纹", "零依赖纯静态，桌面与 390px 移动端真实 E2E"]
    yy = 2.79
    for text in checks:
        shape(slide, MSO_SHAPE.OVAL, 0.98, yy + 0.06, 0.27, 0.27, GREEN)
        tx(slide, 0.98, yy + 0.095, 0.27, 0.18, "✓", size=10, color="FFFFFF", bold=True, align=PP_ALIGN.CENTER)
        tx(slide, 1.39, yy, 4.87, 0.44, text, size=11.6, color=BODY, spacing=1.16)
        yy += 0.58
    rect(slide, 6.83, 1.55, 5.90, 3.96, "FBEDE7", line="E9C1B0", radius=0.06)
    tx(slide, 7.11, 1.77, 5.4, 0.36, "尚不声称 / NOT YET", size=10.5, color=ACCENT_DEEP, font=MONO, bold=True)
    tx(slide, 7.11, 2.20, 5.4, 0.36, "不是工厂生产软件", size=22.5, color=INK, font=SERIF, bold=True)
    nos = ["不是最终生产刀版：无出血、刀缝、桥位与压痕补偿", "未做实物白样、承载 / 跌落 / 堆码 / 运输实验", "只算白卡主材；价格与阈值是演示 / 经验假设", "localStorage 本地记录 ≠ 多用户账本 / 法定电子签"]
    yy = 2.79
    for text in nos:
        shape(slide, MSO_SHAPE.OVAL, 7.16, yy + 0.06, 0.27, 0.27, RED)
        tx(slide, 7.16, yy + 0.095, 0.27, 0.18, "×", size=10, color="FFFFFF", bold=True, align=PP_ALIGN.CENTER)
        tx(slide, 7.59, yy, 4.88, 0.44, text, size=11.6, color=BODY, spacing=1.16)
        yy += 0.58
    tx(slide, 0.65, 5.80, 3.0, 0.28, "下一步 / NEXT", size=9.4, color=ACCENT_DEEP, font=MONO, bold=True)
    nexts = [("3D 折叠干涉", "看清折起来是否刮擦"), ("真实打样校准", "用白样修正纸厚与余量"), ("E 楞 / 更多盒型", "同一套自检与验收"), ("多人审计链", "本地核心 + 后端签名")]
    for i, (title, desc) in enumerate(nexts):
        x = 0.65 + i * 3.08
        rect(slide, x, 6.15, 2.88, 0.67, PINE, radius=0.08)
        tx(slide, x + 0.16, 6.24, 2.58, 0.24, title, size=11.2, color=CREAM, bold=True)
        tx(slide, x + 0.16, 6.50, 2.58, 0.22, desc, size=8.6, color="B5CDBE")
    return slide


def slide_closing():
    slide = prs.slides.add_slide(BLANK)
    set_bg(slide, PINE)
    for (x, y, w, h, col) in [(8.8, -1.4, 6.6, 6.6, "275044"), (10.8, 3.3, 4.2, 4.2, "234B40")]:
        shape(slide, MSO_SHAPE.OVAL, x, y, w, h, None, col, 0.9)
    rect(slide, 0.82, 0.67, 0.11, 0.11, ACCENT, radius=0.03)
    tx(slide, 1.02, 0.57, 6.2, 0.30, "谢谢聆听 · Q & A", size=11.8, color="FFB08C", bold=True)
    tx(slide, 0.82, 1.30, 7.65, 1.70, "交付的标准，\n是别人接得住。", size=42, color=CREAM, font=SERIF, bold=True, spacing=1.17)
    rect(slide, 0.86, 3.51, 0.94, 0.05, ACCENT, radius=0.02)
    tx(slide, 0.86, 3.78, 7.35, 0.58, "盒序 HÉXÙ —— 从一句需求，到一份可签核的工程包。", size=18.5, color="E7D8BC", font=SERIF)
    tx(slide, 0.86, 4.74, 7.25, 0.32, "24121006 桂盛馨　｜　结构工程 · 工程文件 · 文档表达", size=12.5, color=CREAM, bold=True)
    tx(slide, 0.86, 5.19, 7.25, 0.32, "24120985 赵淞　｜　多智能体协同 · 规则校验 · 交互验收", size=12.5, color=CREAM, bold=True)
    tx(slide, 0.86, 5.97, 7.15, 0.30, "《智能设计理论与应用》期末大作业答辩　·　2026.12.18", size=10.2, color="9BB7A8")
    # QR card
    rect(slide, 9.91, 1.38, 2.74, 3.36, "FFFDF7", radius=0.05)
    picture(slide, "online-qr.png", 10.31, 1.62, w=1.94, descr="盒序在线体验二维码")
    tx(slide, 10.09, 3.75, 2.38, 0.30, "扫码在线体验", size=13.2, color=PINE, bold=True, align=PP_ALIGN.CENTER)
    tx(slide, 10.09, 4.10, 2.38, 0.42, "约 2 秒出三套候选", size=9.3, color=MUTED, align=PP_ALIGN.CENTER)
    tx(slide, 9.25, 5.10, 3.60, 0.70, "https://hexu-boxorder-24121006-24120985.deed.page/", size=9.6, color="B6CEC0", font=MONO, align=PP_ALIGN.CENTER, spacing=1.3)
    tx(slide, 12.28, 0.56, 0.42, 0.23, "14", size=8.8, color="8FB4A3", font=MONO, bold=True, align=PP_ALIGN.RIGHT)
    return slide


SLIDES = [slide_title, slide_why, slide_overview, slide_architecture, slide_orchestration, slide_geometry, slide_candidates, slide_rules, slide_signoff, slide_outputs, slide_tests, slide_lessons, slide_boundaries, slide_closing]

NOTES = {
    1: "各位老师好，我们是24121006桂盛馨、24120985赵淞。我们的题目是盒序HÉXÙ——小批量电商折叠纸盒智能设计系统。用一句话说，我们想把一句包装需求，变成一份可签核、可打样的工程文件。",
    2: "课程案例给我们的最大启发不是‘大模型什么都能做’，而是生成之后必须有校验，最后必须有人签字。我们把它收缩到一个很小但真实的闭环：小批量电商的RTE折叠纸盒。对应用户的三处断点：听不懂、信不过、不敢签。",
    3: "系统是一张五个岗位的工作台，分四个阶段：需求简报把中文变字段；智能体协同完成生成、成本和规则检查；方案决策由人比较和签核；工程交接输出同一快照对应的五类文件。整个系统纯静态，本地运行，不需要任何云端大模型或API Key。",
    4: "这张架构图对应我们的五个领域智能体：听需、构形、算本、质检，以及人工拍板后才工作的文控。注意红色的人工拍板带，它不是装饰，而是权限边界。下面我按这条链的关键难点展开。",
    5: "协同过程不是预先写好的动画。界面上每张卡片的已完成摘要、每一条日志都来自实际运行结果。纯算法约61毫秒；我们保留约1.8秒的演示节奏，是让评审看清谁做了什么。",
    6: "结构引擎是我队友桂盛馨负责的核心。它用一条真实的尺寸链生成13个部件、12条压痕、36段切割线；切割线是从边界里扣掉折线得到的，不是手描的。并且用分离轴自检保证展开图没有内部重叠，所有样例和极端尺寸测试通过。",
    7: "三档候选不是同一张图换标题：300、350、400克纸板，加上1、2、3毫米总余量，每档几何整套重算。比如320克的易碎蜡烛：轻量档因为重量和易碎被两条规则否决，均衡档通过，但结合保护与成本我们推荐稳固版。用户仍然可以自己选。换到680克粗陶杯，只有稳固版能过。",
    8: "质检是独立角色，不是设计者的自评。每套候选11条检查，每条都指向测量值。严重度有三档，其中veto就是否决：按钮禁用，签核函数里也会再次拒绝。有警示时，比如易碎却没配内衬，必须由人勾选确认，才能继续。推荐只在非否决方案中产生，不能绕过硬约束。",
    9: "签字是系统真正的放行开关。用户必须选非否决方案、确认警示、输入真实姓名与角色，然后文控冻结一份规范化设计快照并计算SHA-256。修改快照里1毫米内尺寸，指纹马上不匹配。记录号与设计指纹分开：审批人、角色、时间改变记录号，但不改变设计指纹。",
    10: "签核之后输出五类文件：DXF R12带红蓝两图层、SVG矢量图、BOM CSV、A4两页PDF规格书、带轨迹的JSON记录，还有整套ZIP。这些不是截图：我们让第三方的ezdxf、pypdf、zipfile独立读取真实下载的文件，并重算指纹，全部通过。",
    11: "验收做了四层：37项单元集成测试、49条真实Edge浏览器断言、10项第三方格式与完整性校验、11项公网在线验收。全部通过。系统只有256KB、零运行时依赖，本地E2E零外部请求，390px移动端也真实走通。",
    12: "我们不是一次做对的。最有价值的三个坑：第一，改表单后旧简报会覆盖，后来定为最后编辑者优先；第二，空值被当成0，后来分清缺失与越界；第三，ZIP里的SVG和单项下载字节不同，后来统一参数并保留逐字节断言。我们相信把失败写进回归测试，才是真的优化。",
    13: "边界必须清楚：它是打样讨论稿，不是刀模厂最终刀版，也没有真实承载、跌落测试与合规认证。下一步希望做3D折叠干涉、真实打样校准、E楞更多盒型与多人审计链，但前提是保持可验证。",
    14: "最后用课程案例里的一句话结束：交付的标准，是别人接得住。盒序愿意从一个小纸盒、一套可复现证据开始，认真回答这个问题。谢谢各位老师，欢迎提问。二维码是我们的在线体验地址。",
}


def main():
    for fn in SLIDES:
        s = fn()
        notes = NOTES.get(len(prs.slides))
        if notes:
            s.notes_slide.notes_text_frame.text = notes
    OUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(OUT))
    print(f"wrote {OUT} · {len(prs.slides)} slides · {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
