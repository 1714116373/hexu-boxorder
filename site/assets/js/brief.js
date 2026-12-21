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
      styleId: "rte", stockTone: "white", printColors: 4, printSides: 1, surfaceFinish: "matte", artworkTheme: "songyan",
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
      styleId: "rte", stockTone: "white", printColors: 4, printSides: 1, surfaceFinish: "matte", artworkTheme: "songyan",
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
      styleId: "rte", stockTone: "white", printColors: 4, printSides: 1, surfaceFinish: "matte", artworkTheme: "songyan",
    },
  },
  {
    id: "perfume",
    label: "栎下 · 香水礼盒",
    kicker: "礼赠 / 抽屉礼盒 / 月白夜航",
    brief:
      "为品牌「栎下」设计一款「岩兰草香水礼盒」。成品尺寸 112×86×40 mm，单件毛重 430 g，首批 200 盒；玻璃瓶身易碎，已有植绒内托。用折叠抽屉礼盒，白卡纸，四色印刷、单面印刷，覆哑膜，月白夜航主题。",
    fields: {
      brand: "栎下", productName: "岩兰草香水礼盒", L: 112, W: 86, H: 40, weightG: 430, quantity: 200, fragile: true, hasLiner: true,
      styleId: "drawer", stockTone: "white", printColors: 4, printSides: 1, surfaceFinish: "matte", artworkTheme: "yuebai",
    },
  },
  {
    id: "tea",
    label: "山野 · 冷萃茶礼盒",
    kicker: "食品茶礼 / 抽屉 / 麦穗本味",
    brief:
      "为品牌「山野」设计一款「冷萃茶礼盒」。成品尺寸 176×118×62 mm，单件毛重 620 g，首批 150 盒，不易碎，已有纸质分隔内托。用抽屉礼盒，牛皮卡纸，双色印刷、单面印刷，过哑油，麦穗本味主题。",
    fields: {
      brand: "山野", productName: "冷萃茶礼盒", L: 176, W: 118, H: 62, weightG: 620, quantity: 150, fragile: false, hasLiner: true,
      styleId: "drawer", stockTone: "kraft", printColors: 2, printSides: 1, surfaceFinish: "varnish", artworkTheme: "maisui",
    },
  },
  {
    id: "earbuds",
    label: "声屿 · 耳机充电盒",
    kicker: "数码小件 / 青瓷鎏金",
    brief:
      "为品牌「声屿」设计一款「无线耳机充电盒」纸盒。成品尺寸 68×44×30 mm，单件毛重 95 g，首批 1000 盒，不易碎，已有纸卡内托。用反插盒，白卡纸，双色印刷、单面印刷，过哑油，青瓷鎏金主题。",
    fields: {
      brand: "声屿", productName: "无线耳机充电盒", L: 68, W: 44, H: 30, weightG: 95, quantity: 1000, fragile: false, hasLiner: true,
      styleId: "rte", stockTone: "white", printColors: 2, printSides: 1, surfaceFinish: "varnish", artworkTheme: "qingci",
    },
  },
  {
    id: "mini-candle",
    label: "微光 · 迷你香薰蜡烛",
    kicker: "牛皮小罐 / 单色 / 松烟朱砂",
    brief:
      "为品牌「微光」设计一款「迷你香薰蜡烛」小纸盒。成品尺寸 58×58×66 mm，单件毛重 180 g，首批 800 盒；玻璃小罐易碎，已有纸托内衬。用反插盒，牛皮卡纸，单色印刷、单面印刷，过哑油，松烟朱砂主题。",
    fields: {
      brand: "微光", productName: "迷你香薰蜡烛", L: 58, W: 58, H: 66, weightG: 180, quantity: 800, fragile: true, hasLiner: true,
      styleId: "rte", stockTone: "kraft", printColors: 1, printSides: 1, surfaceFinish: "varnish", artworkTheme: "songyan",
    },
  },
  {
    "id": "gift-lift",
    "label": "天地盖 · 雪松香薰蜡烛",
    "kicker": "天地盖 / 松烟朱砂",
    "brief": "为品牌「山见」设计一款「雪松香薰蜡烛」天地盖。产品尺寸 78×60×65 mm，单件毛重 260 g，首批 300 盒，易碎，已有纸托内衬。白卡纸，四色印刷、单面印刷，覆哑膜，松烟朱砂主题。",
    "fields": {
      "brand": "山见",
      "productName": "雪松香薰蜡烛",
      "L": 78,
      "W": 60,
      "H": 65,
      "weightG": 260,
      "quantity": 300,
      "fragile": true,
      "hasLiner": true,
      "styleId": "lift",
      "stockTone": "white",
      "printColors": 4,
      "printSides": 1,
      "surfaceFinish": "matte",
      "artworkTheme": "songyan"
    }
  },
  {
    "id": "gift-gate",
    "label": "双开门礼盒 · 月夜茶礼",
    "kicker": "双开门礼盒 / 月白夜航",
    "brief": "为品牌「山见」设计一款「月夜茶礼」双开门礼盒。产品尺寸 112×82×48 mm，单件毛重 150 g，首批 300 盒，不易碎，无需内衬。白卡纸，四色印刷、单面印刷，覆哑膜，月白夜航主题。",
    "fields": {
      "brand": "山见",
      "productName": "月夜茶礼",
      "L": 112,
      "W": 82,
      "H": 48,
      "weightG": 150,
      "quantity": 300,
      "fragile": false,
      "hasLiner": false,
      "styleId": "gate",
      "stockTone": "white",
      "printColors": 4,
      "printSides": 1,
      "surfaceFinish": "matte",
      "artworkTheme": "yuebai"
    }
  },
  {
    "id": "gift-gable",
    "label": "屋顶手提盒 · 麦香曲奇",
    "kicker": "屋顶手提盒 / 麦穗本味",
    "brief": "为品牌「山见」设计一款「麦香曲奇」屋顶手提盒。产品尺寸 96×56×68 mm，单件毛重 180 g，首批 300 盒，不易碎，无需内衬。白卡纸，四色印刷、单面印刷，覆哑膜，麦穗本味主题。",
    "fields": {
      "brand": "山见",
      "productName": "麦香曲奇",
      "L": 96,
      "W": 56,
      "H": 68,
      "weightG": 180,
      "quantity": 300,
      "fragile": false,
      "hasLiner": false,
      "styleId": "gable",
      "stockTone": "white",
      "printColors": 4,
      "printSides": 1,
      "surfaceFinish": "matte",
      "artworkTheme": "maisui"
    }
  },
  {
    id: "round-candle", label: "栖木 · 圆罐香薰蜡烛", kicker: "圆筒礼盒 / 墨黑卡 / 雨竹碧影",
    brief: "为品牌「栖木」设计一款「圆罐香薰蜡烛」圆筒礼盒。产品尺寸 78×78×58 mm，单件毛重 210 g，首批 300 盒；不易碎，无需内衬。墨黑卡纸，四色印刷、单面印刷，覆哑膜，雨竹碧影主题。",
    fields: { brand: "栖木", productName: "圆罐香薰蜡烛", L: 78, W: 78, H: 58, weightG: 210, quantity: 300, fragile: false, hasLiner: false, styleId: "round", stockTone: "black", printColors: 4, printSides: 1, surfaceFinish: "matte", artworkTheme: "bamboo" },
  },
  {
    id: "hex-tea", label: "野丛 · 六角茶罐", kicker: "六角礼盒 / 苔绿卡 / 雨竹碧影",
    brief: "为品牌「野丛」设计一款「六角茶罐」六角礼盒。产品尺寸 86×86×92 mm，单件毛重 260 g，首批 200 盒；不易碎，无需内衬。苔绿卡纸，双色印刷、单面印刷，过哑油，雨竹碧影主题。",
    fields: { brand: "野丛", productName: "六角茶罐", L: 86, W: 86, H: 92, weightG: 260, quantity: 200, fragile: false, hasLiner: false, styleId: "hex", stockTone: "moss", printColors: 2, printSides: 1, surfaceFinish: "varnish", artworkTheme: "bamboo" },
  },
  {
    id: "oct-fig", label: "拾光 · 无花果礼盒", kicker: "八角礼盒 / 陶粉卡 / 无花果夜",
    brief: "为品牌「拾光」设计一款「无花果香氛礼盒」八角礼盒。产品尺寸 104×104×46 mm，单件毛重 280 g，首批 180 盒；不易碎，无需内衬。陶粉卡纸，四色印刷、单面印刷，覆哑膜，无花果夜主题。",
    fields: { brand: "拾光", productName: "无花果香氛礼盒", L: 104, W: 104, H: 46, weightG: 280, quantity: 180, fragile: false, hasLiner: false, styleId: "oct", stockTone: "clay", printColors: 4, printSides: 1, surfaceFinish: "matte", artworkTheme: "fig" },
  }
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

  // v2.1：把盒型、纸张、印刷与 CMF 偏好也从口语里听懂；未提及则保留表单/默认值。
  if (/天地盖|上下盖/.test(text)) put("styleId","盒型模板","lift","天地盖礼盒");
  else if (/双开门|双扉|对开盒/.test(text)) put("styleId","盒型模板","gate","双开门礼盒");
  else if (/屋顶|手提盒|手提礼盒/.test(text)) put("styleId","盒型模板","gable","屋顶手提盒");
  else if (/圆筒(?:礼盒)?|圆形(?:礼盒|套盖)|圆罐|圆盒/.test(text)) put("styleId","盒型模板","round","圆筒礼盒");
  else if (/六角(?:礼盒|罐|盒)?/.test(text)) put("styleId","盒型模板","hex","六角礼盒");
  else if (/八角(?:礼盒|罐|盒)?/.test(text)) put("styleId","盒型模板","oct","八角礼盒");
  else if (/抽屉(礼盒|盒)?|抽拉(礼盒|盒)/.test(text)) {
    put("styleId", "盒型模板", "drawer", "折叠抽屉礼盒 DRW");
  } else if (/反插(盒|管式)?|反向插舌|管式插舌|RTE/i.test(text)) {
    put("styleId", "盒型模板", "rte", "反插管式折叠盒 RTE");
  }
  if (/墨黑卡|黑卡纸?/.test(text)) put("stockTone", "纸张", "black", "墨黑卡纸");
  else if (/珠光(?:白)?卡|珠光纸/.test(text)) put("stockTone", "纸张", "pearl", "珠光白卡纸");
  else if (/雾蓝卡|雾蓝纸/.test(text)) put("stockTone", "纸张", "mist", "雾蓝卡纸");
  else if (/陶粉卡|陶粉纸/.test(text)) put("stockTone", "纸张", "clay", "陶粉卡纸");
  else if (/苔绿卡|苔绿纸/.test(text)) put("stockTone", "纸张", "moss", "苔绿卡纸");
  else if (/砂金卡|砂金纸/.test(text)) put("stockTone", "纸张", "sand", "砂金卡纸");
  else if (/牛皮卡|牛皮纸|牛卡纸?/.test(text)) put("stockTone", "纸张", "kraft", "牛皮卡纸");
  else if (/白卡纸?/.test(text)) put("stockTone", "纸张", "white", "白卡纸");

  if (/不印刷|无印刷|素盒|不上色/.test(text)) put("printColors", "印刷色数", 0, "不印刷（素盒）");
  else if (/四色|CMYK|彩印/.test(text)) put("printColors", "印刷色数", 4, "四色 CMYK");
  else if (/双色|两色|2\s*色/.test(text)) put("printColors", "印刷色数", 2, "双色");
  else if (/单色|一色|单黑|1\s*色/.test(text)) put("printColors", "印刷色数", 1, "单色");

  if (/双面印刷|双面印|两面印/.test(text)) put("printSides", "印刷面数", 2, "双面");
  else if (/单面印刷|单面印|一面印/.test(text)) put("printSides", "印刷面数", 1, "单面");

  if (/无表面处理|不做表面|不覆膜|不过油|不上油/.test(text)) put("surfaceFinish", "表面处理", "none", "无表面处理");
  else if (/覆哑膜|哑膜|覆膜/.test(text)) put("surfaceFinish", "表面处理", "matte", "覆哑膜");
  else if (/过哑油|过油|上哑油|上光油?/.test(text)) put("surfaceFinish", "表面处理", "varnish", "过哑油");

  if (/松烟|朱砂/.test(text)) put("artworkTheme", "CMF 主题", "songyan", "松烟朱砂");
  else if (/青瓷|鎏金/.test(text)) put("artworkTheme", "CMF 主题", "qingci", "青瓷鎏金");
  else if (/麦穗|本味/.test(text)) put("artworkTheme", "CMF 主题", "maisui", "麦穗本味");
  else if (/月白|夜航/.test(text)) put("artworkTheme", "CMF 主题", "yuebai", "月白夜航");
  else if (/雨竹|碧影/.test(text)) put("artworkTheme", "CMF 主题", "bamboo", "雨竹碧影");
  else if (/绯桃|云锦/.test(text)) put("artworkTheme", "CMF 主题", "blossom", "绯桃云锦");
  else if (/晴日|金橘/.test(text)) put("artworkTheme", "CMF 主题", "sunrise", "晴日金橘");
  else if (/深蓝星图|星图/.test(text)) put("artworkTheme", "CMF 主题", "constellation", "深蓝星图");
  else if (/柠檬|苏打/.test(text)) put("artworkTheme", "CMF 主题", "citrus", "柠檬苏打");
  else if (/陶彩|水磨/.test(text)) put("artworkTheme", "CMF 主题", "terrazzo", "陶彩水磨");
  else if (/红白格|棋盘/.test(text)) put("artworkTheme", "CMF 主题", "checker", "红白格调");
  else if (/无花果|夜紫/.test(text)) put("artworkTheme", "CMF 主题", "fig", "无花果夜");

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
