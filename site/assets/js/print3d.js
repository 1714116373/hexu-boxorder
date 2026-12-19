import * as THREE from "../vendor/three.module.js";
import { getArtworkTheme, panelArtwork } from "./artwork.js";

// BoxGeometry material order: +X, -X, +Y, -Y, +Z, -Z.
// Match the hinge chain in unfold.js, including the quarter-turn on sleeve sides.
export function printMaterials(renderer, candidate, input, refresh = () => {}) {
  const theme = getArtworkTheme(input.artworkTheme, input.stockTone, input.printColors);
  const parts = new Map(candidate.geometry.parts.map(p => [p.id, p]));
  const blank = color => new THREE.MeshBasicMaterial({color, toneMapped:false});
  const opening = () => new THREE.MeshBasicMaterial({colorWrite:false, depthWrite:false});
  function face(id, turns = 0) {
    const {fill, marks, bounds:{x,y,w,h}} = panelArtwork(parts.get(id), candidate.geometry.bounds.height, theme, input);
    const mat = blank(fill);
    mat.name = id;
    if (!marks) return mat;
    const scale = Math.min(16, 1536 / Math.max(w,h));
    const width = Math.ceil(w*scale), height = Math.ceil(h*scale);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>${marks}</svg>`;
    const image = new Image();
    let disposed = false;
    mat.addEventListener("dispose", () => { disposed = true; });
    image.onload = () => {
      if (disposed) return;
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      canvas.getContext("2d").drawImage(image,0,0);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
      map.center.set(.5,.5);
      map.rotation = turns*Math.PI/2;
      mat.map = map;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
      refresh();
    };
    image.onerror = () => console.warn("无法加载印刷面",id);
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    return mat;
  }
  return {
    face, blank,
    body: (top = face("topLid",2)) => [face("left"),face("right"),top,face("bottomLid"),face("front"),face("back")],
    sleeve: () => [face("sleeve-left",-1),face("sleeve-right",1),face("sleeve-front"),face("sleeve-back",2),opening(),opening()],
    tray: () => [face("tray-right"),face("tray-left"),opening(),face("tray-bottom"),face("tray-front"),face("tray-back")].map(m => {m.side=THREE.DoubleSide;return m;})
  };
}
