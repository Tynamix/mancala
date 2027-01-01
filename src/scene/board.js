// Builds the meshes that never change: board with its bowls, table, carving and number sheet.
import { BufferAttribute, BufferGeometry, CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Path, Shape, ShapeGeometry } from "../vendor/three.js";
import { HOLE, SHAPE as S, bowlHeight } from "./layout.js";

const AROUND = 64, DEEP = 14;

/** Point on the outline of a hole at the relative distance r */
function outline(h, i, r) {
  const a = (i / AROUND) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  return [h.x + c * h.r * r, h.z + s * h.r * r + (h.half ? Math.sign(Math.round(s * 1e6)) * h.half : 0)];
}
function roundedRect(hx, hz, r, n = 12) {
  const p = [];
  for (const [cx, cz, a0] of [[hx - r, hz - r, 0], [r - hx, hz - r, 1], [r - hx, r - hz, 2], [hx - r, r - hz, 3]]) for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return p;
}
const finish = (pos, nor, index) => {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(index); return g;
};
/** Loops of points at falling heights, joined to a wall: [{ inset, y, out, up }] */
function wall(pos, nor, index, hx, hz, r, rings) {
  const base = pos.length / 3; let n = 0;
  for (const k of rings) {
    const p = roundedRect(hx - k.inset, hz - k.inset, Math.max(0.01, r - k.inset)), dir = roundedRect(1, 1, 1); n = p.length;
    p.forEach(([x, z], i) => { pos.push(x, k.y, z); const [dx, dz] = dir[i], l = Math.hypot(dx, dz); nor.push(dx / l * k.out, k.up, dz / l * k.out); });
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * n + i, b = base + j * n + (i + 1) % n; index.push(a, b, a + n, b, b + n, a + n); }
}
const bevel = (size, y0, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI / 2; return { inset: size * (1 - Math.sin(a)), y: y0 - size * (1 - Math.cos(a)), out: Math.sin(a), up: Math.cos(a) }; });

export function boardGeometry() {
  const pos = [], nor = [], index = [], edge = 0.28;
  const plate = new Shape(); roundedRect(S.halfX - edge, S.halfZ - edge, S.corner - edge).forEach(([x, z], i) => (i ? plate.lineTo(x, z) : plate.moveTo(x, z))); plate.closePath();
  for (const h of HOLE) { const p = new Path(); for (let i = 0; i < AROUND; i++) { const [x, z] = outline(h, i, 1); i ? p.lineTo(x, z) : p.moveTo(x, z); } p.closePath(); plate.holes.push(p); }
  const flat = new ShapeGeometry(plate), fp = flat.attributes.position;
  for (let i = 0; i < fp.count; i++) { pos.push(fp.getX(i), 0, fp.getY(i)); nor.push(0, 1, 0); }
  index.push(...flat.index.array);
  for (const h of HOLE) {
    const base = pos.length / 3;
    for (let j = 0; j <= DEEP; j++) { const r = 1 - (j / DEEP) ** 1.15; for (let i = 0; i < AROUND; i++) { const [x, z] = outline(h, i, r); pos.push(x, bowlHeight(r), z); nor.push(0, 1, 0); } }
    for (let j = 0; j < DEEP; j++) for (let i = 0; i < AROUND; i++) { const a = base + j * AROUND + i, b = base + j * AROUND + (i + 1) % AROUND; index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND); }
  }
  wall(pos, nor, index, S.halfX, S.halfZ, S.corner, [...bevel(edge, 0), { inset: 0, y: -S.thickness + 0.14, out: 1, up: 0 }, { inset: 0.14, y: -S.thickness, out: 0.7, up: -0.7 }]);
  return finish(pos, nor, index);
}

export function tableGeometry() {
  const y = -S.thickness, hx = S.tableHalfX, hz = S.tableHalfZ, e = 0.25, pos = [], nor = [], index = [];
  roundedRect(hx - e, hz - e, 1).forEach(([x, z], i, all) => { pos.push(x, y, z); nor.push(0, 1, 0); if (i > 1) index.push(0, i - 1, i); });
  wall(pos, nor, index, hx, hz, 1 + e, [...bevel(e, y), { inset: 0, y: y - 1.5, out: 1, up: 0 }]);
  return finish(pos, nor, index);
}

/** Height map of the carving: 0.5 is the plain surface, darker is cut in, brighter stands out */
export function carvingTexture() {
  const W = 2048, H = 786, k = W / (2 * S.halfX), c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); g.fillStyle = "#808080"; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2); g.scale(k, k); g.lineCap = g.lineJoin = "round";
  const cut = (w, tone = "#2c2c2c") => { g.strokeStyle = tone; g.lineWidth = w; g.stroke(); };
  const leaf = (x, y, a, l, w = 0.42) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -l * w, l * 0.7, -l * w * 0.85, l, 0); g.bezierCurveTo(l * 0.7, l * w * 0.85, l * 0.25, l * w, 0, 0);
    const f = g.createRadialGradient(l * 0.45, 0, 0, l * 0.45, 0, l * 0.55); f.addColorStop(0, "#9a9a9a"); f.addColorStop(1, "#5c5c5c"); g.fillStyle = f; g.fill(); cut(0.045, "#1c1c1c");
    g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.86, 0); for (const t of [0.3, 0.5, 0.68]) { g.moveTo(l * t, 0); g.lineTo(l * (t + 0.16), -l * w * 0.42); g.moveTo(l * t, 0); g.lineTo(l * (t + 0.16), l * w * 0.42); } cut(0.026, "#303030"); g.restore();
  };
  const blossom = (x, y, r) => { for (let i = 0; i < 5; i++) leaf(x, y, i * Math.PI * 0.4 - Math.PI / 2, r, 0.5); g.beginPath(); g.arc(x, y, r * 0.24, 0, 7); g.fillStyle = "#b8b8b8"; g.fill(); cut(0.04); };
  // Vine between the rows, mirrored at a blossom in the middle
  for (const side of [1, -1]) {
    g.save(); g.scale(side, side);
    const wave = (x) => 0.2 * Math.sin((x - 0.5) * 2.05);
    g.beginPath(); for (let x = 0.5; x <= 6.55; x += 0.05) x === 0.5 ? g.moveTo(x, wave(x)) : g.lineTo(x, wave(x)); cut(0.07);
    for (let i = 0; i < 10; i++) { const x = 0.85 + i * 0.6, up = i % 2 ? 1 : -1; leaf(x, wave(x), up * 0.75, 0.52); }
    leaf(6.5, wave(6.5), -0.1, 0.5); g.restore();
  }
  blossom(0, 0, 0.5);
  // Fine double line along the edge
  for (const [inset, w] of [[0.4, 0.05], [0.5, 0.022]]) { g.beginPath(); roundedRect(S.halfX - inset, S.halfZ - inset, S.corner - inset, 16).forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); cut(w); }
  const t = new CanvasTexture(soften(c, 1.2)); t.flipY = false; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
/** Blur without canvas filters, which Safari lacks: draw shifted copies on top of each other */
function soften(src, d) {
  const c = document.createElement("canvas"); c.width = src.width; c.height = src.height; const g = c.getContext("2d"); let n = 0;
  for (const [x, y] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) { g.globalAlpha = 1 / ++n; g.drawImage(src, x, y); }
  return c;
}

/** Numbers 0 to 79 in a grid of 10 by 8. Red: digits, green: soft shadow around them */
export function digitTexture() {
  const s = 96, c = document.createElement("canvas"); c.width = s * 10; c.height = s * 8; const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "lighter"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${s * 0.7}px Figtree, sans-serif`;
  for (let i = 0; i < 80; i++) {
    const x = (i % 10 + 0.5) * s, y = (Math.floor(i / 10) + 0.53) * s;
    g.shadowColor = "#0f0"; g.shadowBlur = 11; g.fillStyle = "#0f0"; g.fillText(i, x, y); g.fillText(i, x, y); g.shadowBlur = 0; g.fillStyle = "#f00"; g.fillText(i, x, y); if (i === 6 || i === 9) g.fillRect(x - s * 0.17, y + s * 0.3, s * 0.34, s * 0.06); // told apart upside down
  }
  const t = new CanvasTexture(c); t.flipY = false; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4; return t;
}
