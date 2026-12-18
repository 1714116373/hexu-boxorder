/**
 * 盒序 HÉXÙ · 听需智能体的本地语义解析器
 * 不调用云端大模型：用透明、可复现的领域词法与正则，将一句中文需求
 * 映射到结构化的设计要素，并明确告知哪些字段没有被文本提及。
 */

export const EXAMPLES = Object.freeze([
  {
    id: "candle",
    label: "山见 · 香薰蜡烛",
    kicker: "易碎品 / 均衡升级",
    brief:
      "为品牌「山见」设计一款「雪松香薰蜡烛」的小批量纸盒。成品尺寸 78×52×82 mm，单件毛重 320 g，首批 300 盒；玻璃杯身易碎，已配 EVA 内托。",
    fields: {
      brand: "山见",
      productName: "雪松香薰蜡烛",
      L: 78,
      W: 52,
      H: 82,
      weightG: 320,
      quantity: 300,
      fragile: true,
      hasLiner: true,
    },
  },
  {
    id: "soap",
    label: "皂物 · 手工皂",
    kicker: "日常轻量 / 成本敏感",
    brief:
      "为品牌「皂物」设计一款「冷制手工皂」纸盒。成品尺寸 76×48×28 mm，单件毛重 110 g，首批 500 盒，不易碎，不需要内衬。",
    fields: {
      brand: "皂物",
      productName: "冷制手工皂",
      L: 76,
      W: 48,
      H: 28,
      weightG: 110,
      quantity: 500,
      fragile: false,
      hasLiner: false,
    },
  },
  {
    id: "mug",
    label: "砌物 · 粗陶马克杯",
    kicker: "高克重 / 触发材质否决",
    brief:
      "为品牌「砌物」设计一款「粗陶马克杯」单件纸盒。成品尺寸 118×92×102 mm，单件毛重 680 g，首批 120 盒；陶瓷易碎，已有瓦楞内衬。",
    fields: {
      brand: "砌物",
      productName: "粗陶马克杯",
      L: 118,
      W: 92,
      H: 102,
      weightG: 680,
      quantity: 120,
      fragile: true,
      hasLiner: true,
    },
  },
]);

function normalizeNumeric(text) {
  return text
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/．/g, ".")
    .replace(/，/g, ",")
    .replace(/：/g, ":")
    .replace(/；/g, ";");
}

function parseWeight(text) {
  const labeled = text.match(
    /(?:单件毛重|单件重量|单件净重|毛重|单重|重量|单件约?重)\s*(?:约|为|是|:)?\s*(\d+(?:\.\d+)?)\s*(千克|公斤|kg|KG|Kg|克|g|G)/
  );
  if (labeled) return { value: labeled[1], unit: labeled[2], explicit: true };
  const generic = text.match(/(\d+(?:\.\d+)?)\s*(kg|KG|Kg|千克|公斤)/);
  if (generic) return { value: generic[1], unit: generic[2], explicit: false };
  const grams = text.match(/(\d+(?:\.\d+)?)\s*(克|g|G)(?=[\s,;。]|$)/);
  if (grams) return { value: grams[1], unit: grams[2], explicit: false };
  return null;
}

function parseQuantity(text) {
  const labeled = text.match(
    /(?:首批|批量|数量|订量|订购量|起订量|生产|共做|需要|共计)\s*(?:约|为|是|:)?\s*(\d+)\s*(?:盒|个|件|只|套|份|pcs|PCS|Pcs)/
  );
  if (labeled) return { value: labeled[1], explicit: true };
  const generic = text.match(/(\d+)\s*(?:盒|个|件|只|套|份|pcs|PCS|Pcs)/);
  if (generic) return { value: generic[1], explicit: false };
  return null;
}

/**
 * @param {string} rawText
 * @returns {{fields: Record<string, string|number|boolean>, recognized: Array<{key:string,label:string,value:string}>, notes: string[]}}
 */
export function parseBrief(rawText) {
  const text = normalizeNumeric(String(rawText ?? "").trim());
  const fields = {};
  const recognized = [];
  const notes = [];
  if (!text) return { fields, recognized, notes: ["未输入自然语言需求，将直接采用右侧结构化表单。"] };

  const put = (key, label, value, display) => {
    fields[key] = value;
    recognized.push({ key, label, value: display });
  };

  const brandMatch = text.match(/(?:品牌|Brand)\s*[「“"']\s*([^」”"']+?)\s*[」”"']/);
  if (brandMatch) put("brand", "品牌", brandMatch[1].trim().slice(0, 24), `「${brandMatch[1].trim()}」`);

  const productMatch =
    text.match(/(?:设计|制作|做)(?:一款|一个|一款名为|一个名为)?\s*[「“"]\s*([^」”"]+?)\s*[」”"]/) ||
    text.match(/(?:产品名称|产品名|品名|产品)\s*(?:为|是|:)?\s*[「“"]?\s*([^」”"\s,;。]{1,40})/);
  if (productMatch) put("productName", "产品", productMatch[1].trim().slice(0, 40), `「${productMatch[1].trim()}」`);

  let dims = text.match(
    /(\d+(?:\.\d+)?)\s*(?:mm|毫米)?\s*[×xX*乘]\s*(\d+(?:\.\d+)?)\s*(?:mm|毫米)?\s*[×xX*乘]\s*(\d+(?:\.\d+)?)\s*(?:mm|毫米)?/
  );
  if (dims) {
    const [L, W, H] = [dims[1], dims[2], dims[3]].map(Number);
    put("L", "正面宽 L", L, `${L} mm`);
    put("W", "侧宽/深 W", W, `${W} mm`);
    put("H", "高 H", H, `${H} mm`);
  } else {
    const l = text.match(/(?:长|正面宽|长度)\s*(?:约|为|是|:)?\s*(\d+(?:\.\d+)?)\s*(?:mm|毫米)?/);
    const w = text.match(/(?:宽|侧宽|深度|厚)\s*(?:约|为|是|:)?\s*(\d+(?:\.\d+)?)\s*(?:mm|毫米)?/);
    const h = text.match(/(?:高|高度)\s*(?:约|为|是|:)?\s*(\d+(?:\.\d+)?)\s*(?:mm|毫米)?/);
    if (l && w && h) {
      put("L", "正面宽 L", Number(l[1]), `${l[1]} mm`);
      put("W", "侧宽/深 W", Number(w[1]), `${w[1]} mm`);
      put("H", "高 H", Number(h[1]), `${h[1]} mm`);
    }
  }

  const weight = parseWeight(text);
  if (weight) {
    const isKg = /kg|千克|公斤/i.test(weight.unit);
    const grams = Math.round(Number(weight.value) * (isKg ? 1000 : 1) * 10) / 10;
    put("weightG", "单件毛重", grams, `${grams} g`);
    if (!weight.explicit) notes.push("毛重未带字段标签，已按数值上下文推断，请核对表单。");
  }

  const qty = parseQuantity(text);
  if (qty) {
    put("quantity", "批量", Number(qty.value), `${qty.value} 只`);
    if (!qty.explicit) notes.push("批量未带字段标签，已按数量上下文推断，请核对表单。");
  }

  if (/(不易碎|非易碎|抗摔|耐摔|不怕摔|不是易碎品)/.test(text)) {
    put("fragile", "易碎", false, "否");
  } else if (/(易碎|怕摔|易损|玻璃|陶瓷|粗陶|瓷器|陶器|杯身)/.test(text)) {
    put("fragile", "易碎", true, "是");
    notes.push("已根据“易碎/玻璃/陶瓷”等描述推断为易碎品，请核对。");
  }

  if (/(不需要内衬|无需内衬|不用内衬|没有内衬|无内衬|不带内衬|未配内衬|无需内托|没有内托)/.test(text)) {
    put("hasLiner", "内衬", false, "未配置");
  } else if (/(已配|已有|已经配|已经装|配备了?|带有?|含有?|含)[^,;。]{0,12}(?:内衬|内托|内垫|内格|缓冲)/.test(text)) {
    put("hasLiner", "内衬", true, "已配置");
  }

  const recognizedKeys = new Set(recognized.map((r) => r.key));
  const expected = ["brand", "productName", "L", "W", "H", "weightG", "quantity", "fragile", "hasLiner"];
  const missing = expected.filter((key) => !recognizedKeys.has(key));
  if (missing.length > 0) {
    const labels = { brand: "品牌（选填）", productName: "产品名", L: "L", W: "W", H: "H", weightG: "毛重", quantity: "批量", fragile: "易碎性", hasLiner: "内衬" };
    notes.push(`未在文本中找到：${missing.map((key) => labels[key]).join("、")}；这些字段保留表单当前值。`);
  }
  if (recognized.length === 0) notes.push("没有识别出可用设计要素，请检查表述或直接填写右侧表单。");

  return { fields, recognized, notes };
}
