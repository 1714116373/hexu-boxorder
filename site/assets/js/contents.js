import * as THREE from "../vendor/three.module.js";
/**
 * 按产品外廓生成“内容物占位体”：不是产品建模，只用于打开后检查装载、间隙与内托关系。
 * 根据常见品名选择中性造型：杯/罐/瓶/蜡烛→圆柱体；皂/茶/巧克力等→圆角感方块。
 */
export function makeContents(input, scale) {
  const name = String(input.productName || "产品");
  const group = new THREE.Group();
  let type = "block";
  let label = "内容物占位体（方块近似）";
  if (/杯|马克|保温|随行/.test(name)) {
    type = "mug"; label = `${name} · 圆柱内容物占位体（含杯把示意）`;
    const r = Math.max(0.10, input.W * scale * 0.36);
    const h = Math.max(0.24, input.H * scale * 0.82);
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xd6cfbd, roughness: 0.68, metalness: 0.02 });
    const accent = new THREE.MeshStandardMaterial({ color: 0x5a6054, roughness: 0.6, metalness: 0.05 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.76, h, 40, 1, false), ceramic);
    body.position.y = h / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, Math.max(0.01, r * 0.05), 12, 40), accent);
    rim.rotation.x = Math.PI / 2; rim.position.y = h;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(r * 0.32, Math.max(0.018, r * 0.075), 14, 28), ceramic);
    handle.position.set(r * 0.93, h * 0.5, 0); handle.rotation.z = -Math.PI / 2;
    group.add(body, rim, handle);
  } else if (/蜡烛|香薰|香水|精油|瓶|罐|精油/.test(name)) {
    type = "jar"; label = `${name} · 玻璃罐/蜡烛内容物占位体`;
    const r = Math.max(0.11, Math.min(input.L, input.W) * scale * 0.39);
    const h = Math.max(0.25, input.H * scale * 0.79);
    const glass = new THREE.MeshStandardMaterial({ color: 0xb98a59, roughness: 0.24, metalness: 0.06, transparent: true, opacity: 0.9 });
    const wax = new THREE.MeshStandardMaterial({ color: 0xf1dfb6, roughness: 0.74, metalness: 0 });
    const cap = new THREE.MeshStandardMaterial({ color: 0x3b3027, roughness: 0.54, metalness: 0.08 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 44), glass);
    body.position.y = h / 2;
    const waxTop = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.90, r * 0.90, Math.max(0.012, h * 0.025), 40), wax);
    waxTop.position.y = h * 0.88;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.93, r * 0.93, Math.max(0.04, h * 0.085), 40), cap);
    neck.position.y = h + Math.max(0.02, h * 0.04);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.008, r * 0.025), Math.max(0.008, r * 0.025), Math.max(0.03, h * 0.06), 8), new THREE.MeshStandardMaterial({ color: 0x34261d, roughness: 0.9 }));
    wick.position.y = h * 0.91;
    group.add(body, waxTop, neck, wick);
  } else {
    label = `${name} · 圆角感方块内容物占位体`;
    const w = Math.max(0.22, input.L * scale * 0.82);
    const h = Math.max(0.14, input.H * scale * 0.84);
    const d = Math.max(0.18, input.W * scale * 0.82);
    const isChocolate = /巧克力|巧可|可可/.test(name);
    const isSoap = /皂|洗手/.test(name);
    const tone = isChocolate ? 0x6b432c : isSoap ? 0xd8c7a3 : 0xcbb594;
    const bodyMat = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.72, metalness: 0.01 });
    const topMat = new THREE.MeshStandardMaterial({ color: isChocolate ? 0x54311f : isSoap ? 0xe9ddbd : 0xe0ceb0, roughness: 0.66 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.82, d), bodyMat);
    body.position.y = h * 0.41;
    const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.18, d * 0.94), topMat);
    top.position.y = h * 0.88;
    group.add(body, top);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry, 24), new THREE.LineBasicMaterial({ color: 0x4a3b2d, transparent: true, opacity: 0.22 }));
    body.add(edge);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, label, type };
}

