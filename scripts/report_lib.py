#!/usr/bin/env python3
"""盒序 HÉXÙ · 个人独立设计报告 DOCX 排版库（python-docx）。"""
from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

PINE = "173A31"
PINE_2 = "1C463B"
INK = "182F27"
BODY = "2D4037"
MUTED = "647467"
LINE = "D9D0BD"
CREAM = "F7F0DE"
TINT = "FAF6EC"
ACCENT = "B84527"
TEAL = "176F7A"
SERIF = "Noto Serif SC"
SANS = "Noto Sans SC"
MONO = "Cascadia Code"

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "docs" / "assets"


def rgb(hexstr):
    return RGBColor.from_string(hexstr.replace("#", "").upper())


def set_run_font(run, name=SANS, size=10.5, bold=False, color=BODY, italic=False, spacing=None):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = rgb(color)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), name)
    rfonts.set(qn("w:hAnsi"), name)
    rfonts.set(qn("w:eastAsia"), name)
    if spacing is not None:
        run._element.get_or_add_rPr().append(OxmlElement("w:spacing"))
        run._element.get_or_add_rPr().find(qn("w:spacing")).set(qn("w:val"), str(int(spacing * 20)))


def set_style_font(style, name=SANS, size=10.5, bold=False, color=BODY):
    style.font.name = name
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = rgb(color)
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), name)
    rfonts.set(qn("w:hAnsi"), name)
    rfonts.set(qn("w:eastAsia"), name)


def set_paragraph_border(paragraph, edge="bottom", color=ACCENT, sz=10, space=4):
    ppr = paragraph._p.get_or_add_pPr()
    pbdr = ppr.find(qn("w:pBdr"))
    if pbdr is None:
        pbdr = OxmlElement("w:pBdr")
        ppr.append(pbdr)
    el = OxmlElement(f"w:{edge}")
    el.set(qn("w:val"), "single")
    el.set(qn("w:sz"), str(sz))
    el.set(qn("w:space"), str(space))
    el.set(qn("w:color"), color)
    pbdr.append(el)


def shade_cell(cell, fill):
    tcpr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tcpr.append(shd)


def set_cell_width(cell, cm):
    cell.width = Cm(cm)
    tcpr = cell._tc.get_or_add_tcPr()
    tcw = tcpr.find(qn("w:tcW"))
    if tcw is None:
        tcw = OxmlElement("w:tcW")
        tcpr.append(tcw)
    tcw.set(qn("w:w"), str(int(Cm(cm).emu / 635)))
    tcw.set(qn("w:type"), "dxa")


def set_table_borders(table, color=LINE, sz=4, inside=True, outside=True):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = tblPr.find(qn("w:tblBorders"))
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tblPr.append(borders)
    edges = []
    if outside:
        edges += ["top", "left", "bottom", "right"]
    if inside:
        edges += ["insideH", "insideV"]
    for edge in ["top", "left", "bottom", "right", "insideH", "insideV"]:
        el = borders.find(qn(f"w:{edge}"))
        if el is None:
            el = OxmlElement(f"w:{edge}")
            borders.append(el)
        if edge in edges:
            el.set(qn("w:val"), "single")
            el.set(qn("w:sz"), str(sz))
            el.set(qn("w:space"), "0")
            el.set(qn("w:color"), color)
        else:
            el.set(qn("w:val"), "nil")


def set_table_cell_margins(table, top=55, bottom=55, left=100, right=100):
    tblPr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for side, val in [("top", top), ("left", left), ("bottom", bottom), ("right", right)]:
        el = OxmlElement(f"w:{side}")
        el.set(qn("w:w"), str(val))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tblPr.append(mar)


def repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    tblHeader.set(qn("w:val"), "true")
    trPr.append(tblHeader)


def no_split(row):
    trPr = row._tr.get_or_add_trPr()
    el = OxmlElement("w:cantSplit")
    trPr.append(el)


def add_field(paragraph, instr, fallback="1"):
    run = paragraph.add_run()
    fld1 = OxmlElement("w:fldChar")
    fld1.set(qn("w:fldCharType"), "begin")
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = f" {instr} "
    fld2 = OxmlElement("w:fldChar")
    fld2.set(qn("w:fldCharType"), "separate")
    t = OxmlElement("w:t")
    t.text = fallback
    fld3 = OxmlElement("w:fldChar")
    fld3.set(qn("w:fldCharType"), "end")
    run._r.extend([fld1, it, fld2, t, fld3])


class Report:
    def __init__(self, meta):
        self.meta = meta
        self.doc = Document()
        self.fig_no = 0
        self.tab_no = 0
        self.headings = []
        self.pending_gap = False
        self._setup()

    def _setup(self):
        doc = self.doc
        sec = doc.sections[0]
        sec.page_width = Cm(21.0)
        sec.page_height = Cm(29.7)
        sec.top_margin = Cm(2.25)
        sec.bottom_margin = Cm(2.05)
        sec.left_margin = Cm(2.15)
        sec.right_margin = Cm(2.15)
        sec.header_distance = Cm(0.95)
        sec.footer_distance = Cm(0.8)
        sec.different_first_page_header_footer = True

        normal = doc.styles["Normal"]
        set_style_font(normal, SANS, 10.4, False, BODY)
        normal.paragraph_format.line_spacing = 1.62
        normal.paragraph_format.space_after = Pt(4.5)
        normal.paragraph_format.space_before = Pt(0)
        normal.paragraph_format.widow_control = True

        h1 = doc.styles["Heading 1"]
        set_style_font(h1, SERIF, 19.0, True, PINE)
        h1.paragraph_format.space_before = Pt(0)
        h1.paragraph_format.space_after = Pt(11)
        h1.paragraph_format.keep_with_next = True
        h1.paragraph_format.page_break_before = True
        h1.paragraph_format.line_spacing = 1.25
        h2 = doc.styles["Heading 2"]
        set_style_font(h2, SANS, 13.2, True, PINE)
        h2.paragraph_format.space_before = Pt(13)
        h2.paragraph_format.space_after = Pt(5)
        h2.paragraph_format.keep_with_next = True
        h2.paragraph_format.line_spacing = 1.3
        h3 = doc.styles["Heading 3"]
        set_style_font(h3, SANS, 11.0, True, self.meta.get("accent", ACCENT))
        h3.paragraph_format.space_before = Pt(9)
        h3.paragraph_format.space_after = Pt(3)
        h3.paragraph_format.keep_with_next = True
        h3.paragraph_format.line_spacing = 1.3

        # Header / footer for all pages after cover.
        header = sec.header
        hp = header.paragraphs[0]
        hp.paragraph_format.tab_stops.add_tab_stop(Cm(16.65), WD_TAB_ALIGNMENT.RIGHT)
        r = hp.add_run("盒序 HÉXÙ  ·  个人独立设计报告")
        set_run_font(r, SANS, 8.1, True, PINE)
        r = hp.add_run(f"\t{self.meta['student_id']}  {self.meta['name']}  ·  {self.meta['short_role']}")
        set_run_font(r, SANS, 8.1, False, MUTED)
        set_paragraph_border(hp, "bottom", LINE, 4, 3)
        hp.paragraph_format.space_after = Pt(0)

        footer = sec.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = fp.add_run("—  ")
        set_run_font(r, SANS, 8.0, False, MUTED)
        add_field(fp, "PAGE", "1")
        for run in fp.runs:
            set_run_font(run, SANS, 8.0, True, PINE)
        r = fp.add_run("  —")
        set_run_font(r, SANS, 8.0, False, MUTED)
        set_paragraph_border(fp, "top", LINE, 4, 4)

    # —————————————— rich text helpers ——————————————
    def rich(self, paragraph, text, size=10.4, color=BODY, base_font=SANS, bold_color=INK, code_color=None):
        accent = self.meta.get("accent", ACCENT)
        code_color = code_color or accent
        tokens = re.split(r"(\*\*.*?\*\*|`.*?`)", text)
        for token in tokens:
            if not token:
                continue
            if token.startswith("**") and token.endswith("**"):
                r = paragraph.add_run(token[2:-2])
                set_run_font(r, base_font, size, True, bold_color)
            elif token.startswith("`") and token.endswith("`"):
                r = paragraph.add_run(token[1:-1])
                set_run_font(r, MONO, size - 0.8, False, code_color)
            else:
                r = paragraph.add_run(token)
                set_run_font(r, base_font, size, False, color)
        return paragraph

    # —————————————— blocks ——————————————
    def p(self, text, lead=False, size=10.4, color=BODY, indent=True, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=None):
        para = self.doc.add_paragraph()
        if self.pending_gap:
            para.paragraph_format.space_before = Pt(5)
            self.pending_gap = False
        para.alignment = align
        pf = para.paragraph_format
        if indent:
            pf.first_line_indent = Pt(size * 2)
        if space_after is not None:
            pf.space_after = Pt(space_after)
        if lead:
            pf.first_line_indent = Pt(0)
            pf.left_indent = Pt(10)
            # A thin accent bar rendered as a table would be heavier; use accented opening mark.
            r = para.add_run("▎ ")
            set_run_font(r, SANS, size, True, self.meta.get("accent", ACCENT))
        self.rich(para, text, size=size, color=color)
        return para

    def bullets(self, items, size=10.2):
        for idx, item in enumerate(items):
            para = self.doc.add_paragraph()
            if idx == 0 and self.pending_gap:
                para.paragraph_format.space_before = Pt(5)
                self.pending_gap = False
            para.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            pf = para.paragraph_format
            pf.left_indent = Pt(17)
            pf.first_line_indent = Pt(-11)
            pf.space_after = Pt(2.2)
            r = para.add_run("•  ")
            set_run_font(r, SANS, size, True, self.meta.get("accent", ACCENT))
            self.rich(para, item, size=size)

    def h1(self, text):
        self.pending_gap = False
        self.headings.append((1, text))
        p = self.doc.add_heading(text, level=1)
        set_paragraph_border(p, "bottom", self.meta.get("accent", ACCENT), 11, 5)
        return p

    def h2(self, text):
        self.pending_gap = False
        self.headings.append((2, text))
        p = self.doc.add_heading(text, level=2)
        return p

    def h3(self, text):
        self.pending_gap = False
        p = self.doc.add_heading(text, level=3)
        return p

    def fig(self, file, caption, width_cm=16.0, compact=False):
        self.pending_gap = False
        self.fig_no += 1
        path = ASSETS / file
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        p.add_run().add_picture(str(path), width=Cm(width_cm))
        cap = self.doc.add_paragraph()
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cap.paragraph_format.space_after = Pt(9)
        r = cap.add_run(f"图 {self.fig_no}　{caption}")
        set_run_font(r, SANS, 8.4, False, MUTED)
        return cap

    def table(self, caption, headers, rows, widths, size=8.8, header_size=8.5, first_col_bold=True, caption_above=True, align_right=None):
        self.pending_gap = False
        self.tab_no += 1
        if caption:
            cap = self.doc.add_paragraph()
            cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
            cap.paragraph_format.space_before = Pt(3)
            cap.paragraph_format.space_after = Pt(3)
            cap.paragraph_format.keep_with_next = True
            r = cap.add_run(f"表 {self.tab_no}　{caption}")
            set_run_font(r, SANS, 8.5, True, MUTED)
        table = self.doc.add_table(rows=1, cols=len(headers))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        set_table_borders(table, LINE, 4)
        set_table_cell_margins(table)
        hdr = table.rows[0]
        repeat_header(hdr)
        no_split(hdr)
        for i, h in enumerate(headers):
            cell = hdr.cells[i]
            set_cell_width(cell, widths[i])
            shade_cell(cell, PINE)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if i == 0 else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.18
            r = p.add_run(h)
            set_run_font(r, SANS, header_size, True, CREAM)
        for ri, row in enumerate(rows):
            cells = table.add_row().cells
            no_split(table.rows[-1])
            for ci, val in enumerate(row):
                cell = cells[ci]
                set_cell_width(cell, widths[ci])
                cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                if ri % 2 == 1:
                    shade_cell(cell, TINT)
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.25
                if align_right and ci in align_right:
                    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                for token in re.split(r"(\*\*.*?\*\*|`.*?`)", str(val)):
                    if not token:
                        continue
                    if token.startswith("**") and token.endswith("**"):
                        r = p.add_run(token[2:-2])
                        set_run_font(r, SANS, size, True, INK)
                    elif token.startswith("`") and token.endswith("`"):
                        r = p.add_run(token[1:-1])
                        set_run_font(r, MONO, max(size - 0.65, 7), False, self.meta.get("accent", ACCENT))
                    else:
                        r = p.add_run(token)
                        set_run_font(r, SANS, size, bool(first_col_bold and ci == 0), PINE if ci == 0 else BODY)
        # 不用独立空段做间隔：独立小段可能在分页处成为一页空白；由下一段的前间距负责。
        self.pending_gap = True
        return table

    def callout(self, title, text, fill="FBF1E8", accent=None, title_color=None):
        self.pending_gap = False
        accent = accent or self.meta.get("accent", ACCENT)
        table = self.doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        set_table_borders(table, fill, 1, inside=False, outside=False)
        cell = table.cell(0, 0)
        set_cell_width(cell, 16.55)
        shade_cell(cell, fill)
        set_table_cell_margins(table, top=130, bottom=130, left=210, right=180)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.35
        if title:
            r = p.add_run(title)
            set_run_font(r, SANS, 9.1, True, title_color or accent)
        p2 = cell.add_paragraph()
        p2.paragraph_format.space_after = Pt(0)
        p2.paragraph_format.line_spacing = 1.56
        self.rich(p2, text, size=9.7, color=BODY)
        self.pending_gap = True

    def divider(self):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(5)
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run("·  ·  ·")
        set_run_font(r, SERIF, 12, False, LINE)

    def page_break(self):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.add_run().add_break(WD_BREAK.PAGE)

    # —————————————— cover / front matter ——————————————
    def cover(self):
        accent = self.meta.get("accent", ACCENT)
        doc = self.doc
        # top breathing room
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run("H É X Ù   ·   B O X O R D E R")
        set_run_font(r, MONO, 9.6, True, accent, spacing=1.0)
        r = p.add_run("     智能设计理论与应用 · 期末大作业")
        set_run_font(r, SANS, 9.2, False, MUTED)
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(1)
        r = p.add_run("盒序 HÉXÙ")
        set_run_font(r, SERIF, 37, True, PINE, spacing=1.5)
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(6)
        r = p.add_run("小批量电商折叠纸盒智能设计系统")
        set_run_font(r, SANS, 16.2, False, PINE)
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(13)
        r = p.add_run("把一句包装需求，变成可打样的工程文件。")
        set_run_font(r, SERIF, 13.2, False, accent)
        set_paragraph_border(p, "bottom", accent, 18, 8)

        # dark title card
        card = doc.add_table(rows=1, cols=1)
        card.alignment = WD_TABLE_ALIGNMENT.CENTER
        card.autofit = False
        set_table_borders(card, PINE, 1, inside=False, outside=False)
        cell = card.cell(0, 0)
        set_cell_width(cell, 16.65)
        shade_cell(cell, PINE)
        set_table_cell_margins(card, top=190, bottom=175, left=330, right=250)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run("PERSONAL INDEPENDENT DESIGN REPORT")
        set_run_font(r, MONO, 8.5, True, "F1AD8B", spacing=1.2)
        p = cell.add_paragraph()
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run("个人独立设计报告")
        set_run_font(r, SERIF, 27, True, "FBF4E3", spacing=2)
        p = cell.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(self.meta["role_line"])
        set_run_font(r, SANS, 11.6, False, "C7D9CC")
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(9)
        p.paragraph_format.space_after = Pt(6)
        r = p.add_run(self.meta.get("report_code", "HX-RPT-2026"))
        set_run_font(r, MONO, 8.0, False, MUTED, spacing=0.8)
        r = p.add_run("    " + self.meta.get("report_line", "结构工程 · 参数化刀模 · 工程文件表达"))
        set_run_font(r, SANS, 10.5, True, accent)

        # identity table
        idt = doc.add_table(rows=0, cols=2)
        idt.alignment = WD_TABLE_ALIGNMENT.CENTER
        idt.autofit = False
        for k, v in self.meta["identity"]:
            cells = idt.add_row().cells
            set_cell_width(cells[0], 3.45)
            set_cell_width(cells[1], 13.2)
            shade_cell(cells[0], "F1E8D3")
            set_cell_width(cells[0], 3.45)
            c0 = cells[0].paragraphs[0]
            c0.paragraph_format.space_after = Pt(0)
            c0.paragraph_format.line_spacing = 1.2
            r = c0.add_run(k)
            set_run_font(r, SANS, 8.9, True, MUTED)
            c1 = cells[1].paragraphs[0]
            c1.paragraph_format.space_after = Pt(0)
            c1.paragraph_format.line_spacing = 1.2
            r = c1.add_run(v)
            set_run_font(r, SANS, 9.5, k not in ("团队成员",), PINE)
        # minimal borders
        for row in idt.rows:
            for c in row.cells:
                tcpr = c._tc.get_or_add_tcPr()
                b = OxmlElement("w:tcBorders")
                for e in ("top", "left", "right", "bottom"):
                    el = OxmlElement(f"w:{e}")
                    el.set(qn("w:val"), "single")
                    el.set(qn("w:sz"), "3")
                    el.set(qn("w:color"), "E8DFCD")
                    b.append(el)
                tcpr.append(b)
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(13)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run("HÉXÙ  /  FROM A BRIEF TO A SIGNABLE ENGINEERING PACKAGE")
        set_run_font(r, MONO, 7.4, False, MUTED, spacing=0.45)
        self.page_break()

    def abstract(self):
        accent = self.meta.get("accent", ACCENT)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(6)
        r = p.add_run("摘　要")
        set_run_font(r, SERIF, 21, True, PINE, spacing=3)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(9)
        r = p.add_run("ABSTRACT")
        set_run_font(r, MONO, 8.1, True, accent, spacing=1.4)
        for para in self.meta["abstract"]:
            paragraph = self.p(para, indent=True, size=9.9, space_after=3.2)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run("关键词　")
        set_run_font(r, SANS, 9.7, True, PINE)
        r = p.add_run(self.meta["keywords"])
        set_run_font(r, SANS, 9.7, False, BODY)
        self.page_break()

    def contribution_page(self):
        accent = self.meta.get("accent", ACCENT)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(3)
        r = p.add_run("个人贡献速览")
        set_run_font(r, SERIF, 22, True, PINE, spacing=2)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(12)
        r = p.add_run("CONTRIBUTION AT A GLANCE  /  ROLE · EVIDENCE · HAND-OFF")
        set_run_font(r, MONO, 8.1, True, accent, spacing=0.8)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(10)
        r = p.add_run("以下不是工作计划，而是可以从最终仓库、自动化验收与在线系统中定位到的个人交付。")
        set_run_font(r, SANS, 10.1, False, MUTED)
        self.callout("我的工作边界", self.meta["contribution_glance"], fill="EAF4F4" if accent == TEAL else "FBF1E8", title_color=accent)
        self.table("本人负责工作的可验证结果", ["模块", "交付物 / 证据", "结果"], self.meta["glance_table"], [3.25, 8.75, 4.5], size=8.8)
        self.callout("证据原则", "本报告优先使用**实际运行结果**：真实浏览器下载的文件、独立解析器读数、可复跑测试与被引用的截图。预期、计划或尚未完成的设想不会写成已实现的能力。", fill="F7F3E9", title_color=accent)
        self.page_break()

    def toc(self, page_numbers=None):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run("目　录")
        set_run_font(r, SERIF, 22, True, PINE, spacing=3)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(15)
        r = p.add_run("CONTENTS")
        set_run_font(r, MONO, 8.1, True, self.meta.get("accent", ACCENT), spacing=1.4)
        # We accept a prepared TOC list from meta; page numbers computed externally if provided.
        for entry in self.meta["toc"]:
            level = entry["level"]
            text = entry["text"]
            para = self.doc.add_paragraph()
            pf = para.paragraph_format
            pf.space_after = Pt(1.6 if level == 2 else 2.4)
            pf.space_before = Pt(5.5 if level == 1 else 0)
            pf.left_indent = Cm(0 if level == 1 else 0.72)
            pf.line_spacing = 1.28
            # dotted tab to right-aligned page number
            pf.tab_stops.add_tab_stop(Cm(16.25), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
            r = para.add_run(text)
            set_run_font(r, SANS if level == 2 else SERIF, 9.5 if level == 2 else 11.4, level == 1, PINE if level == 1 else BODY)
            norm = re.sub(r"\s+", " ", text).strip()
            r = para.add_run("\t" + (str(page_numbers.get(norm, page_numbers.get(text, ""))) if page_numbers else ""))
            set_run_font(r, MONO, 8.8, False, MUTED)
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(16)
        r = p.add_run("阅读提示　本报告中的“团队共同成果”与“本人独立负责”已分节标明；所有数据来自仓库内可复跑的测试与真实下载产物，未将规划当作已完成。")
        set_run_font(r, SANS, 8.8, False, MUTED)
        self.page_break()

    def save(self, path):
        self.doc.save(str(path))
        return path
