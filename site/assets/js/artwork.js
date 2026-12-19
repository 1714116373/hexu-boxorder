/**
 * 盒序 HÉXÙ v2 · CMF / 印刷外观概念稿
 * 把品牌、产品名、纸种与主题色映射到真实刀模的各个面上。
 * 输出 RGB/SVG 概念稿与 3D 贴图用色；不是 CMYK 分色、专色或印厂 RIP 文件。
 */

import { clamp } from "./engine.js";

export const ARTWORK_THEMES = Object.freeze({
  songyan: {
    id: "songyan", name: "松烟朱砂", family: "东方草本 / 沉稳",
    surface: "#153d33", surfaceAlt: "#0f312a", side: "#c8d4bd", paper: "#f2e9d3",
    ink: "#18362e", light: "#fff6df", accent: "#e2603c", accentSoft: "#d8a77c",
    pattern: "pine", micro: "PINE · CINNABAR · SMALL BATCH",
  },
  qingci: {
    id: "qingci", name: "青瓷鎏金", family: "宋韵 / 清雅",
    surface: "#1d5e5a", surfaceAlt: "#164d49", side: "#c5d9cb", paper: "#f0f3e9",
    ink: "#17342f", light: "#fff8e4", accent: "#d8a84b", accentSoft: "#91b9ac",
    pattern: "ripple", micro: "CELADON · GILT · SMALL BATCH",
  },
  maisui: {
    id: "maisui", name: "麦穗本味", family: "自然手作 / 温暖",
    surface: "#70452c", surfaceAlt: "#593620", side: "#dcc194", paper: "#ead4ae",
    ink: "#38251a", light: "#fff1d6", accent: "#e9a656", accentSoft: "#c59565",
    pattern: "grain", micro: "EARTHY · HANDCRAFTED · SMALL BATCH",
  },
  yuebai: {
    id: "yuebai", name: "月白夜航", family: "夜色 / 礼赠",
    surface: "#203856", surfaceAlt: "#182b45", side: "#c0cedd", paper: "#eef1f4",
    ink: "#20344a", light: "#fff6de", accent: "#e4ad50", accentSoft: "#829fbd",
    pattern: "moon", micro: "MOONLIT · MIDNIGHT · SMALL BATCH",
  },
});

const STOCK_PAPER = Object.freeze({ white: "#f5eedc", kraft: "#cfa97e" });

export function getArtworkTheme(id, stockTone = "white", printColors = 4) {
  if (!Number(printColors)) {
    const paper = STOCK_PAPER[stockTone] || STOCK_PAPER.white;
    return {
      id: "plain", name: "素盒 · 不印刷", family: "只展示纸张本色", plain: true,
      surface: paper, surfaceAlt: paper, side: paper, paper, ink: "#3a3027", light: "#3a3027",
      accent: stockTone === "kraft" ? "#a47a50" : "#d6c7a7", accentSoft: paper, pattern: "none", micro: "",
    };
  }
  return ARTWORK_THEMES[id] || ARTWORK_THEMES.songyan;
}

const ESCAPE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPE[c]);
const f = (n) => Number(n.toFixed(2));

function bboxOf(poly) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function wrapByChars(text, maxChars) {
  const chars = Array.from(String(text || ""));
  const lines = [];
  for (let i = 0; i < chars.length; i += maxChars) lines.push(chars.slice(i, i + maxChars).join(""));
  return lines.slice(0, 3);
}

function roleFor(partId) {
  const map = {
    front: "hero", topLid: "emblem", back: "back", left: "side", right: "side",
    bottomLid: "paper", topTuck: "paper", bottomTuck: "paper",
    topDustLeft: "paperSoft", topDustRight: "paperSoft", bottomDustLeft: "paperSoft", bottomDustRight: "paperSoft",
    "sleeve-front": "hero", "sleeve-back": "back", "sleeve-left": "side", "sleeve-right": "side",
    "tray-bottom": "innerBase", "tray-front": "inner", "tray-back": "inner", "tray-left": "inner", "tray-right": "inner",
    "tray-tabLF": "paper", "tray-tabLB": "paper", "tray-tabRF": "paper", "tray-tabRB": "paper",
  };
  return map[partId] || "paper";
}

function fillForRole(role, theme) {
  return {
    hero: theme.surface, emblem: theme.surfaceAlt, back: theme.paper, side: theme.side,
    paper: theme.paper, paperSoft: theme.accentSoft, inner: theme.surfaceAlt, innerBase: theme.accentSoft,
  }[role] || theme.paper;
}

function star(cx, cy, r, fill) {
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" opacity=".8"/>`;
}

function ornament(theme, role, b) {
  if (theme.plain || theme.pattern === "none") return "";
  const { x, y, w, h } = b;
  const min = Math.min(w, h);
  const shapes = [];
  if (role === "hero") {
    if (theme.pattern === "pine") {
      shapes.push(`<circle cx="${f(x + w * 0.82)}" cy="${f(y + h * 0.27)}" r="${f(min * 0.29)}" fill="${theme.accent}"/>`);
      shapes.push(`<circle cx="${f(x + w * 0.82)}" cy="${f(y + h * 0.27)}" r="${f(min * 0.37)}" fill="none" stroke="${theme.accent}" stroke-opacity=".32" stroke-width=".45"/>`);
      for (let i = 0; i < 3; i += 1) {
        const bx = x + w * (0.56 + i * 0.16);
        shapes.push(`<path d="M${f(bx + min * 0.11)} ${f(y + h)} L${f(bx)} ${f(y + h * 0.6 - i * h * 0.05)} L${f(bx - min * 0.11)} ${f(y + h)}" fill="none" stroke="${theme.accent}" stroke-opacity=".25" stroke-width=".5"/>`);
      }
    } else if (theme.pattern === "ripple") {
      for (let i = 0; i < 6; i += 1) {
        shapes.push(`<circle cx="${f(x + w * 0.95)}" cy="${f(y + h * 1.04)}" r="${f(min * (0.22 + i * 0.12))}" fill="none" stroke="${theme.accent}" stroke-opacity="${i === 1 ? ".8" : ".32"}" stroke-width="${i === 1 ? ".75" : ".4"}"/>`);
      }
    } else if (theme.pattern === "grain") {
      for (let i = 0; i < 7; i += 1) {
        const bx = x + w * (0.55 + i * 0.067);
        shapes.push(`<path d="M${f(bx)} ${f(y + h)} Q${f(bx - min * 0.09)} ${f(y + h * 0.48)} ${f(bx + min * 0.05)} ${f(y + h * 0.15)}" fill="none" stroke="${theme.accent}" stroke-opacity="${i % 2 ? ".28" : ".55"}" stroke-width=".45"/>`);
        for (let k = 0; k < 3; k += 1) {
          shapes.push(`<ellipse cx="${f(bx + min * 0.01)}" cy="${f(y + h * (0.36 + k * 0.1))}" rx="${f(min * 0.045)}" ry="${f(min * 0.02)}" fill="${theme.accent}" opacity=".6" transform="rotate(-34 ${f(bx)} ${f(y + h * (0.36 + k * 0.1))})"/>`);
        }
      }
    } else if (theme.pattern === "moon") {
      shapes.push(`<circle cx="${f(x + w * 0.79)}" cy="${f(y + h * 0.27)}" r="${f(min * 0.26)}" fill="${theme.accent}"/>`);
      shapes.push(`<circle cx="${f(x + w * 0.87)}" cy="${f(y + h * 0.23)}" r="${f(min * 0.23)}" fill="${theme.surface}"/>`);
      shapes.push(star(x + w * 0.55, y + h * 0.16, min * 0.016, theme.light));
      shapes.push(star(x + w * 0.63, y + h * 0.32, min * 0.011, theme.light));
      shapes.push(star(x + w * 0.92, y + h * 0.47, min * 0.018, theme.accent));
    }
  } else if (role === "emblem") {
    shapes.push(`<circle cx="${f(x + w * 0.5)}" cy="${f(y + h * 0.54)}" r="${f(min * 0.27)}" fill="none" stroke="${theme.accent}" stroke-width=".8"/>`);
    shapes.push(`<circle cx="${f(x + w * 0.5)}" cy="${f(y + h * 0.54)}" r="${f(min * 0.24)}" fill="${theme.accent}" opacity=".95"/>`);
  } else if (role === "back") {
    shapes.push(`<rect x="${f(x + w * 0.05)}" y="${f(y + h * 0.06)}" width="${f(w * 0.9)}" height="${f(h * 0.88)}" rx="1.2" fill="none" stroke="${theme.ink}" stroke-opacity=".22" stroke-width=".35"/>`);
    shapes.push(`<path d="M${f(x + w * 0.08)} ${f(y + h * 0.82)} H${f(x + w * 0.92)}" stroke="${theme.accent}" stroke-width=".65" opacity=".8"/>`);
    if (theme.pattern === "ripple") {
      for (let i = 0; i < 3; i += 1) shapes.push(`<circle cx="${f(x + w * 0.84)}" cy="${f(y + h * 0.7)}" r="${f(min * (0.09 + i * 0.05))}" fill="none" stroke="${theme.ink}" stroke-opacity=".22" stroke-width=".35"/>`);
    } else if (theme.pattern === "grain") {
      for (let i = 0; i < 4; i += 1) shapes.push(`<path d="M${f(x + w * 0.72 + i * 3)} ${f(y + h * 0.68)} q-3 -8 1 -15" fill="none" stroke="${theme.ink}" stroke-opacity=".28" stroke-width=".4"/>`);
    } else if (theme.pattern === "moon") {
      shapes.push(star(x + w * 0.86, y + h * 0.2, min * 0.025, theme.accent));
      shapes.push(star(x + w * 0.79, y + h * 0.28, min * 0.012, theme.accent));
    } else if (theme.pattern === "pine") {
      shapes.push(`<path d="M${f(x + w * 0.72)} ${f(y + h * 0.75)} l${f(min * 0.08)} -${f(min * 0.18)} l${f(min * 0.08)} ${f(min * 0.18)} Z" fill="none" stroke="${theme.ink}" stroke-opacity=".22" stroke-width=".4"/>`);
    }
  } else if (role === "side") {
    shapes.push(`<rect x="${f(x + w * 0.19)}" y="${f(y + h * 0.08)}" width="${f(w * 0.034)}" height="${f(h * 0.84)}" fill="${theme.accent}" opacity=".9"/>`);
    shapes.push(`<rect x="${f(x + w * 0.255)}" y="${f(y + h * 0.08)}" width="${f(w * 0.014)}" height="${f(h * 0.84)}" fill="${theme.ink}" opacity=".28"/>`);
  } else if (role === "innerBase") {
    shapes.push(`<circle cx="${f(x + w * 0.5)}" cy="${f(y + h * 0.5)}" r="${f(min * 0.22)}" fill="none" stroke="${theme.surface}" stroke-opacity=".28" stroke-width=".55"/>`);
  }
  return shapes.join("");
}

function text(color, size, x, y, value, extra = "") {
  return `<text x="${f(x)}" y="${f(y)}" fill="${color}" font-size="${f(size)}" ${extra}>${esc(value)}</text>`;
}

function designText(theme, role, b, input) {
  if (theme.plain || !["hero", "emblem", "back", "side"].includes(role)) return "";
  const { x, y, w, h } = b;
  const serif = `font-family="'Noto Serif SC','Source Han Serif SC','SimSun','Songti SC',serif"`;
  const sans = `font-family="'Noto Sans CJK SC','Microsoft YaHei','PingFang SC',sans-serif"`;
  const brand = String(input.brand || "盒序").slice(0, 24);
  const name = String(input.productName || "未命名产品").slice(0, 40);
  if (role === "hero") {
    const pad = Math.max(4.8, Math.min(w, h) * 0.075);
    const brandFs = clamp(w * 0.062, 2.8, 4.5);
    const glyphs = Math.max(4, Array.from(name).length);
    const nameFs = clamp(Math.min((w - 2 * pad) / glyphs * 0.94, h * 0.165), 5.2, 12.5);
    const maxChars = Math.max(3, Math.floor((w - 2 * pad) / (nameFs * 1.03)));
    const lines = wrapByChars(name, maxChars);
    const lh = nameFs * 1.18;
    const bottom = y + h - pad;
    const nameTop = bottom - lines.length * lh - Math.min(1.8, h*.026);
    const parts = [];
    parts.push(text(theme.light, brandFs, x + pad, y + pad + brandFs, brand.toUpperCase(), `${sans} font-weight="700" letter-spacing="${f(brandFs * 0.15)}"`));
    parts.push(`<rect x="${f(x + pad)}" y="${f(y + pad + brandFs + 2.2)}" width="${f(Math.min(15, w * 0.23))}" height="${f(Math.max(0.55, brandFs * 0.22))}" fill="${theme.accent}"/>`);
    lines.forEach((line, i) => parts.push(text(theme.light, nameFs, x + pad, nameTop + nameFs + i * lh - nameFs * 0.12, line, `${serif} font-weight="700"`)));
    parts.push(text(theme.light, clamp(w * 0.032, 1.8, 2.6), x + pad, bottom - 0.2, theme.micro, `${sans} letter-spacing="${f(clamp(w * 0.008, 0.35, 0.62))}" opacity=".78"`));
    return parts.join("");
  }
  if (role === "emblem") {
    const glyph = Array.from(brand || name)[0] || "盒";
    const fs = clamp(Math.min(w, h) * 0.32, 7, 19);
    return text(theme.surfaceAlt, fs, x + w * 0.5, y + h * 0.54 + fs * 0.35, glyph, `${serif} font-weight="700" text-anchor="middle"`);
  }
  if (role === "back") {
    const pad = Math.max(4.2, Math.min(w, h) * 0.07);
    const brandFs = clamp(w * 0.055, 2.5, 4.1);
    const nameFs = clamp(w * 0.07, 3.2, 5.5);
    const lines = wrapByChars(name, Math.max(4, Math.floor((w - 2 * pad) / (nameFs * 1.02))));
    const parts = [];
    parts.push(text(theme.ink, brandFs, x + pad, y + pad + brandFs, brand.toUpperCase(), `${sans} font-weight="700" letter-spacing="${f(brandFs * 0.12)}"`));
    lines.forEach((line, i) => parts.push(text(theme.ink, nameFs, x + pad, y + h * 0.36 + i * nameFs * 1.25, line, `${serif} font-weight="700"`)));
    parts.push(text(theme.ink, clamp(w * 0.02, 1.55, 2.05), x + pad, y + h - pad - 1.2, theme.micro, `${sans} letter-spacing=".22" opacity=".64"`));
    return parts.join("");
  }
  if (role === "side") {
    const fs = clamp(Math.min(w, h) * 0.125, 2.7, 4.4);
    const label = brand.toUpperCase();
    return `<g transform="translate(${f(x + w * 0.55)} ${f(y + h * 0.5)}) rotate(-90)">${text(theme.ink, fs, 0, fs * 0.35, label, `${sans} font-weight="700" text-anchor="middle" letter-spacing="${f(fs * 0.18)}" opacity=".82"`)}</g>`;
  }
  return "";
}

// Both the printable sheet and the 3D panels use these exact SVG elements.
export function panelArtwork(part, H, theme, input) {
  const poly = part.poly.map(([x,y]) => [x,H-y]);
  const bounds = bboxOf(poly);
  const role = part.role || (["glue","sleeve-glue"].includes(part.id) ? "glue" : roleFor(part.id));
  const fill = ({door:theme.surfaceAlt,band:theme.surfaceAlt,grip:theme.accent})[role] || fillForRole(role,theme);
  const design=part.covered?{...bounds,y:bounds.y+part.covered,h:bounds.h-part.covered}:bounds;
  let marks = ornament(theme,role,design) + designText(theme,role,design,input);
  const {x,y,w,h}=bounds;
  if(!theme.plain && role==="band"){
    const stripe=Math.min(w,h)*.08;
    marks=`<rect x="${x+stripe}" y="${y+stripe}" width="${w-2*stripe}" height="${h-2*stripe}" rx="${stripe*.4}" fill="none" stroke="${theme.accent}" stroke-width=".45"/>`;
    for(let i=0;i<7;i++){
      const cx=x+w*(.5+(i-3)*.055),cy=y+h/2,r=Math.min(w*.017,h*.15)*(1-.16*Math.abs(i-3));
      marks+=`<path d="M ${cx} ${cy-r} l ${r} ${r} -${r} ${r} -${r} -${r} Z" fill="${theme.accent}"/>`;
    }
  }
  if(!theme.plain && role==="door"){
    const cx=x+(part.half>0?0:w),cy=y+h/2,r=Math.min(2*w,h)*.29;
    marks=Array.from({length:6},(_,i)=>`<circle cx="${cx}" cy="${cy}" r="${r*(1+i*.12)}" fill="${i?'none':theme.accent}" stroke="${theme.accent}" stroke-width=".34" stroke-opacity="${1-i*.13}"/>`).join("");
    for(let i=0;i<12;i++)marks+=`<ellipse cx="${cx}" cy="${cy-r*.48}" rx="${r*.19}" ry="${r*.44}" transform="rotate(${i*30} ${cx} ${cy})" stroke="${theme.surfaceAlt}" stroke-width=".4" fill="none"/>`;
    marks+=`<circle cx="${cx}" cy="${cy}" r="${r*.18}" fill="${theme.surfaceAlt}"/>`;
  }
  if(part.turn && marks)marks=`<g transform="rotate(${part.turn} ${x+w/2} ${y+h/2})">${marks}</g>`;
  // The top hinges from the rear wall. Its mark should read from the front.
  if (role === "emblem" && marks) {
    const {x,y,w,h} = bounds;
    marks = `<g transform="rotate(180 ${x+w/2} ${y+h/2})">${marks}</g>`;
  }
  return {poly,bounds,role,fill,marks};
}

/**
 * 主入口：生成可预览、可下载的印刷外观概念稿 SVG。
 * 保留 artwork / dieline-overlay 两个命名图层，方便识别“图案”与“刀模检查层”。
 */
export function artworkSvgMarkup(geometry, candidate, input) {
  const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
  const H = geometry.bounds.height;
  const W = geometry.bounds.width;
  const paperBase = STOCK_PAPER[input.stockTone] || STOCK_PAPER.white;
  const defs = [];
  const shapes = [];
  for (const part of geometry.parts) {
    const {poly,role,fill,marks} = panelArtwork(part,H,theme,input);
    const points = poly.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
    defs.push(`<clipPath id="ap-${esc(part.id)}"><polygon points="${points}"/></clipPath>`);
    if (role === "glue") {
      shapes.push(`<polygon points="${points}" fill="${paperBase}" opacity=".55" data-role="glue"/>`);
      continue;
    }
    shapes.push(`<g clip-path="url(#ap-${esc(part.id)})" data-part="${esc(part.id)}" data-role="${role}">`);
    shapes.push(`<polygon points="${points}" fill="${fill}"/>`);
    shapes.push(marks);
    if(part.slot)shapes.push(`<polygon points="${part.slot.map(([u,v])=>u+","+f(H-v)).join(" ")}" fill="#f5f2e9"/>`);
    shapes.push("</g>");
  }
  const cut = geometry.cutSegments.map((s) => `<line x1="${f(s.x1)}" y1="${f(H - s.y1)}" x2="${f(s.x2)}" y2="${f(H - s.y2)}"/>`).join("");
  const crease = geometry.creases.map((s) => `<line x1="${f(s.x1)}" y1="${f(H - s.y1)}" x2="${f(s.x2)}" y2="${f(H - s.y2)}"/>`).join("");
  const title = `${input.brand || "盒序"} · ${input.productName || "包装"} · ${theme.name} · RGB 印刷外观概念稿`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}" width="${f(W)}mm" height="${f(H)}mm" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<desc>按真实展开几何生成的 CMF 外观概念稿，RGB 色彩，非 CMYK 分色/专色制版文件。dieline-overlay 为检查层，正式印刷前需由设计方与印厂确认出血、色样与叠印。</desc>` +
    `<defs>${defs.join("")}</defs>` +
    `<rect width="${f(W)}" height="${f(H)}" fill="#eee8da" opacity=".55"/>` +
    `<g id="artwork">${shapes.join("")}</g>` +
    `<g id="dieline-overlay" fill="none" stroke-width=".28" opacity=".82"><g stroke="#d24a32" stroke-dasharray="3.2 1.6">${cut}</g><g stroke="#1d75a9" stroke-dasharray="1.2 1.5">${crease}</g></g>` +
    `</svg>`;
}

export function artworkMeta(input) {
  const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
  return { themeId: theme.id, name: theme.name, family: theme.family, plain: Boolean(theme.plain), printColors: Number(input.printColors ?? 4) };
}
