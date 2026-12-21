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
  bamboo: {
    id: "bamboo", name: "雨竹碧影", family: "竹林 / 清新",
    surface: "#1f4d3e", surfaceAlt: "#173b30", side: "#cdd9c1", paper: "#f2efde",
    ink: "#17372d", light: "#fff5df", accent: "#f0a55b", accentSoft: "#8cb39b",
    pattern: "bamboo", micro: "RAIN BAMBOO · GREEN SHADE · SMALL BATCH",
  },
  blossom: {
    id: "blossom", name: "绯桃云锦", family: "花卉 / 浪漫",
    surface: "#7d3044", surfaceAlt: "#5e2336", side: "#f2cad3", paper: "#fff1eb",
    ink: "#4d2632", light: "#fff4e8", accent: "#f0b06e", accentSoft: "#e6a4ac",
    pattern: "blossom", micro: "BLOSSOM · CORAL ROSE · SMALL BATCH",
  },
  sunrise: {
    id: "sunrise", name: "晴日金橘", family: "日光 / 活力",
    surface: "#b94e24", surfaceAlt: "#933a1d", side: "#f3d293", paper: "#fff1d0",
    ink: "#4e2d1d", light: "#fff4d8", accent: "#ffd36a", accentSoft: "#e8b27f",
    pattern: "sunrise", micro: "SUNRISE · GOLDEN CITRUS · SMALL BATCH",
  },
  constellation: {
    id: "constellation", name: "深蓝星图", family: "夜空 / 理性",
    surface: "#242746", surfaceAlt: "#171a33", side: "#b9bfd8", paper: "#eef0f8",
    ink: "#222644", light: "#fff4dc", accent: "#f0c86e", accentSoft: "#8f95c4",
    pattern: "constellation", micro: "CONSTELLATION · DEEP BLUE · SMALL BATCH",
  },
  citrus: {
    id: "citrus", name: "柠檬苏打", family: "果香 / 明快",
    surface: "#f2c73c", surfaceAlt: "#e0a728", side: "#f5edcf", paper: "#fff9e7",
    ink: "#3a3215", light: "#20382f", accent: "#2f8b7d", accentSoft: "#e99b57",
    pattern: "citrus", micro: "LEMON SODA · FRESH POP · SMALL BATCH",
  },
  terrazzo: {
    id: "terrazzo", name: "陶彩水磨", family: "陶土 / 手作",
    surface: "#b65c45", surfaceAlt: "#934431", side: "#ead4bd", paper: "#f8ead9",
    ink: "#402b23", light: "#fff3df", accent: "#f3c769", accentSoft: "#78a7a0",
    pattern: "terrazzo", micro: "TERRAZZO · WARM CLAY · SMALL BATCH",
  },
  checker: {
    id: "checker", name: "红白格调", family: "复古 / 咖啡",
    surface: "#8c2f2f", surfaceAlt: "#6d2222", side: "#ead4b4", paper: "#f8eedb",
    ink: "#4b2524", light: "#fff4dc", accent: "#2f6f6a", accentSoft: "#e1c68e",
    pattern: "checker", micro: "RETRO CHECK · COFFEE HOUSE · SMALL BATCH",
  },
  fig: {
    id: "fig", name: "无花果夜", family: "果叶 / 紫调",
    surface: "#4e345d", surfaceAlt: "#35233f", side: "#d4c6d7", paper: "#f6edf2",
    ink: "#33243d", light: "#fff2e6", accent: "#f19d73", accentSoft: "#b897bd",
    pattern: "fig", micro: "FIG LEAF · PLUM NIGHT · SMALL BATCH",
  },
});

const STOCK_PAPER = Object.freeze({
  white: "#f5eedc", kraft: "#cfa97e", black: "#25292c", pearl: "#eee9dc", mist: "#a9c4c9",
  clay: "#d7a79a", moss: "#a8b696", sand: "#d2bb8d",
});
export function stockInsideTone(stock) {
  return ({ white: "#f0e6d2", kraft: "#c9a478", black: "#3b4044", pearl: "#f3eee2", mist: "#d3e0df", clay: "#ecd1c8", moss: "#d6dfcc", sand: "#e7d7b4" })[stock] || "#f0e6d2";
}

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
    wrap: theme.surface, wrapAlt: theme.surfaceAlt, lidFace: theme.surfaceAlt,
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
  if (role === "hero" || role === "wrap" || role === "wrapAlt" || role === "lidFace") {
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
    } else if (theme.pattern === "bamboo") {
      for (let i = 0; i < 5; i += 1) {
        const bx = x + w * (0.50 + i * 0.105), sway = min * 0.035 * (i % 2 ? 1 : -1);
        shapes.push(`<path d="M${f(bx)} ${f(y + h)} Q${f(bx + sway)} ${f(y + h * 0.55)} ${f(bx - sway * 0.5)} ${f(y + h * 0.1)}" fill="none" stroke="${theme.accent}" stroke-opacity="${i % 2 ? ".32" : ".62"}" stroke-width="${f(min * 0.022)}"/><path d="M${f(bx - min * 0.13)} ${f(y + h * (0.5 + i * 0.035))} q${f(min * 0.12)} -${f(min * 0.065)} ${f(min * 0.22)} -${f(min * 0.015)} q-${f(min * 0.09)} ${f(min * 0.07)} -${f(min * 0.22)} ${f(min * 0.015)} Z" fill="${theme.accent}" opacity=".66"/>`);
      }
    } else if (theme.pattern === "blossom") {
      const flowers = [[0.76, 0.29, 0.17], [0.56, 0.47, 0.095], [0.87, 0.59, 0.075], [0.68, 0.68, 0.055]];
      for (const [px, py, rr] of flowers) for (let i = 0; i < 5; i += 1) {
        const a = i * Math.PI * 2 / 5 - Math.PI / 2;
        shapes.push(`<circle cx="${f(x + w * px + Math.cos(a) * min * rr * 0.55)}" cy="${f(y + h * py + Math.sin(a) * min * rr * 0.55)}" r="${f(min * rr * 0.46)}" fill="${i % 2 ? theme.accent : theme.accentSoft}" opacity=".8"/>`);
      }
    } else if (theme.pattern === "sunrise") {
      shapes.push(`<circle cx="${f(x + w * 0.73)}" cy="${f(y + h * 0.61)}" r="${f(min * 0.27)}" fill="${theme.accent}"/>`);
      for (let i = 1; i <= 3; i += 1) shapes.push(`<path d="M${f(x + w * (0.42 - i * 0.03))} ${f(y + h * (0.76 + i * 0.055))} Q${f(x + w * 0.73)} ${f(y + h * (0.57 - i * 0.09))} ${f(x + w * (1.04 + i * 0.03))} ${f(y + h * (0.76 + i * 0.055))}" fill="none" stroke="${theme.accent}" stroke-opacity=".55" stroke-width=".55"/>`);
    } else if (theme.pattern === "constellation") {
      const pts = [[0.57,0.29],[0.69,0.18],[0.80,0.34],[0.90,0.23],[0.75,0.53],[0.87,0.66],[0.63,0.69]];
      shapes.push(`<path d="M${pts.map(([px,py]) => `${f(x+w*px)} ${f(y+h*py)}`).join(" L")}" fill="none" stroke="${theme.accentSoft}" stroke-opacity=".55" stroke-width=".42"/>`);
      for (const [px, py] of pts) shapes.push(`<circle cx="${f(x+w*px)}" cy="${f(y+h*py)}" r="${f(min*0.028)}" fill="${theme.accent}"/>`);
      for (let i = 0; i < 10; i += 1) shapes.push(`<circle cx="${f(x+w*(.52+.085*i))}" cy="${f(y+h*(.14+((i*7)%11)*.07))}" r="${f(min*(i%3?.008:.015))}" fill="${theme.light}" opacity=".7"/>`);
    } else if (theme.pattern === "citrus") {
      for (const [px, py, rr] of [[0.78,0.36,0.23],[0.58,0.69,0.12],[0.9,0.71,0.09]]) {
        const cx=x+w*px, cy=y+h*py, r=min*rr;
        shapes.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${theme.light}" stroke="${theme.accent}" stroke-width=".8"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r*.86)}" fill="none" stroke="${theme.accent}" stroke-opacity=".65" stroke-width=".45"/>`);
        for(let i=0;i<8;i+=1){const a=i*Math.PI/4;shapes.push(`<path d="M${f(cx)} ${f(cy)} L${f(cx+Math.cos(a)*r*.84)} ${f(cy+Math.sin(a)*r*.84)}" stroke="${theme.accent}" stroke-width=".45" opacity=".68"/>`)}
      }
    } else if (theme.pattern === "terrazzo") {
      for (let i = 0; i < 24; i += 1) {
        const px = x + w * (0.52 + ((i * 37) % 47) / 100), py = y + h * (((i * 23) % 83) / 100), s = min * (0.025 + (i % 4) * 0.019);
        const col = [theme.accent, theme.accentSoft, theme.light][i % 3];
        shapes.push(`<path d="M${f(px)} ${f(py)} l${f(s)} ${f(-s*.6)} l${f(s*.8)} ${f(s*.7)} l${f(-s*.35)} ${f(s*.9)} Z" fill="${col}" opacity="${i % 3 ? ".68" : ".5"}"/>`);
      }
    } else if (theme.pattern === "checker") {
      const cols = 6, rows = Math.max(4, Math.round(cols * h / w));
      for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) if ((r + c) % 2 === 0)
        shapes.push(`<rect x="${f(x + c * w / cols)}" y="${f(y + r * h / rows)}" width="${f(w / cols)}" height="${f(h / rows)}" fill="${theme.accentSoft}" opacity=".84"/>`);
    } else if (theme.pattern === "fig") {
      for (const [px, py, rot, sc] of [[0.77,0.34,-28,1],[0.59,0.62,32,.62],[0.9,0.69,55,.48]]) {
        shapes.push(`<g transform="translate(${f(x+w*px)} ${f(y+h*py)}) rotate(${rot}) scale(${sc})"><path d="M0 ${f(min*.28)} C${f(-min*.34)} ${f(min*.08)} ${f(-min*.28)} ${f(-min*.22)} 0 ${f(-min*.3)} C${f(min*.28)} ${f(-min*.22)} ${f(min*.34)} ${f(min*.08)} 0 ${f(min*.28)}Z" fill="${theme.accentSoft}" opacity=".65"/><path d="M0 ${f(min*.25)} V${f(-min*.25)} M0 ${f(min*.06)} l${f(min*.14)} -${f(min*.1)} M0 ${f(min*.1)} l-${f(min*.14)} -${f(min*.11)}" stroke="${theme.surfaceAlt}" stroke-opacity=".55" stroke-width=".5" fill="none"/></g>`);
      }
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
  if (theme.plain || !["hero", "emblem", "back", "side", "lidFace"].includes(role)) return "";
  const { x, y, w, h } = b;
  const serif = `font-family="'Noto Serif SC','Source Han Serif SC','SimSun','Songti SC',serif"`;
  const sans = `font-family="'Noto Sans CJK SC','Microsoft YaHei','PingFang SC',sans-serif"`;
  const brand = String(input.brand || "盒序").slice(0, 24);
  const name = String(input.productName || "未命名产品").slice(0, 40);
  if (role === "lidFace") {
    const glyph = Array.from(brand || name)[0] || "盒";
    const cx = x + w * .5, cy = y + h * .5, r = Math.min(w, h) * .17, fs = r * 1.1;
    return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${theme.surface}" stroke="${theme.accent}" stroke-width="${f(Math.max(.35, r * .035))}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * .86)}" fill="none" stroke="${theme.accent}" stroke-opacity=".55" stroke-width=".35"/>${text(theme.light, fs, cx, cy + fs * .35, glyph, `font-family="'Noto Serif SC','SimSun',serif" font-weight="700" text-anchor="middle"`)}`;
  }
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
