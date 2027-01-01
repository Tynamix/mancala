// The glass stones: where they lie, how they fall, how they travel. Knows holes, but no rules.
//
// A stone is a flat ellipsoid. Two stones may come as close as the sum of their extents along the line
// between them, so flat stones stack flat and lean against each other.
import { CustomBlending, AddEquation, DoubleSide, DstColorFactor, ZeroFactor, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Scene, ShaderMaterial } from "../vendor/three.js";
import { CAUSTIC_FRAGMENT, CAUSTIC_VERTEX, GLASS_FRAGMENT, GLASS_VERTEX } from "./glsl.js";
import { HOLE, SHAPE } from "./layout.js";

export const MAX = 72;
// A stone calms down between these ages (seconds since it was last disturbed) and then lies still
const CALM_FROM = 0.3, CALM_TO = 1.05;
const FLAT = 0.335, TALL = 0.225, GRAVITY = -26, STEP = 1 / 120;
// How strongly red, green and blue are swallowed per unit of glass
const TINTS = [
  [3.4, 1.15, 0.12], // cobalt
  [2.9, 0.35, 1.5],  // emerald
  [0.12, 0.95, 3.6], // amber
  [0.16, 3.4, 2.6],  // ruby
  [2.3, 0.3, 0.38],  // aqua
  [0.95, 2.6, 0.45], // amethyst
  [0.16, 0.1, 0.07], // clear
  [0.12, 1.7, 0.95], // rose
];

/** Repeatable random numbers, so that a colour mix looks the same after a reload */
function randomizer(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Stones {
  constructor(uniforms) {
    const geometry = new IcosahedronGeometry(1, 3);
    this.tint = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.seed = new InstancedBufferAttribute(new Float32Array(MAX), 1);
    geometry.setAttribute("tint", this.tint); geometry.setAttribute("seed", this.seed);
    this.mesh = new InstancedMesh(geometry, new ShaderMaterial({ vertexShader: GLASS_VERTEX, fragmentShader: GLASS_FRAGMENT, uniforms }), MAX);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    // The same stones as coloured light on the wood
    this.light = new InstancedMesh(geometry, new ShaderMaterial({ vertexShader: CAUSTIC_VERTEX, fragmentShader: CAUSTIC_FRAGMENT, side: DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: DstColorFactor, blendDst: ZeroFactor }), MAX);
    this.light.frustumCulled = false; this.light.instanceMatrix = this.mesh.instanceMatrix; this.lightScene = new Scene(); this.lightScene.add(this.light);
    this.all = []; this.holes = HOLE.map(() => []); this.hand = []; this.awake = new Set(); this.matrix = new Matrix4(); this.random = Math.random; this.onClink = null; this.rest = 0; this.dirty = true;
  }
  get moving() { return this.awake.size > 0 || this.hand.length > 0 || this.all.some((s) => s.flight); }

  /** Puts a whole position on the board at once */
  set(board, seed = 1) {
    const rnd = this.random = randomizer(seed), total = board.reduce((a, b) => a + b, 0);
    this.all = []; this.holes = HOLE.map(() => []); this.hand = []; this.awake.clear();
    for (let i = 0; i < total; i++) {
      const size = 0.94 + rnd() * 0.12, oval = 1 + (rnd() - 0.5) * 0.14;
      this.all.push({ x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, ux: 0, uy: 1, uz: 0, tx: 0, ty: 1, tz: 0, yaw: rnd() * 6.3, a: FLAT * size, c: TALL * size, oval, hole: -1, flight: null, landed: true, age: 0, loose: 1 });
      const t = TINTS[Math.floor(rnd() * TINTS.length)], s = 0.85 + rnd() * 0.3;
      this.tint.setXYZ(i, t[0] * s, t[1] * s, t[2] * s); this.seed.setX(i, rnd());
    }
    this.tint.needsUpdate = this.seed.needsUpdate = true;
    let n = 0;
    board.forEach((count, hole) => { for (let i = 0; i < count; i++) { const s = this.all[n++]; this.over(s, hole, 0.1 + i * 0.16); this.holes[hole].push(s); s.hole = hole; } });
    for (let i = 0; i < 260; i++) { if (i < 120) for (const s of this.all) s.age = 0; for (let h = 0; h < 14; h++) if (this.holes[h].length) this.solve(h, STEP * 1.5); }
    for (const s of this.all) { s.vx = s.vy = s.vz = 0; s.age = CALM_TO; }
    this.mesh.count = this.light.count = total; this.dirty = true;
  }
  over(s, hole, y) {
    const h = HOLE[hole], a = this.random() * 6.3, r = Math.sqrt(this.random()) * h.r * 0.5;
    s.x = s.px = h.x + Math.cos(a) * r; s.z = s.pz = h.z + Math.sin(a) * r + (this.random() * 2 - 1) * h.half; s.y = s.py = y;
  }

  /** Takes all stones of a hole into the hand */
  lift(hole) { const list = this.holes[hole]; this.holes[hole] = []; this.awake.delete(hole); list.sort((a, b) => b.y - a.y); this.hand.push(...list); for (const s of list) { s.hole = -1; s.vx = s.vy = s.vz = 0; } this.carry(HOLE[hole].x, 1.5, HOLE[hole].z); }
  /** Moves the hand; the stones follow softly */
  carry(x, y, z) { this.hand.forEach((s, i) => { const r = 0.27 * Math.sqrt(i), a = i * 2.4; s.gx = x + Math.cos(a) * r; s.gz = z + Math.sin(a) * r; s.gy = y + (i % 3) * 0.1; }); }
  /** One stone from the hand falls into a hole */
  drop(hole) {
    const s = this.hand.pop(), h = HOLE[hole]; if (!s) return;
    const reach = h.r * 0.45; s.x = Math.min(h.x + reach, Math.max(h.x - reach, s.x)); s.z = Math.min(h.z + reach + h.half, Math.max(h.z - reach - h.half, s.z));
    this.release(s, hole, -5);
  }
  release(s, hole, speed = -2) { s.hole = hole; s.landed = false; s.age = 0; s.flight = null; s.vx *= 0.1; s.vz *= 0.1; s.vy = speed; s.ux += (this.random() - 0.5) * 0.9; s.uz += (this.random() - 0.5) * 0.9; this.holes[hole].push(s); this.wake(hole); }
  /** All stones of a hole fly in an arc into another one. Returns how long it takes. */
  fly(from, to, duration, gap) {
    const list = this.holes[from]; this.holes[from] = []; this.awake.delete(from); const h = HOLE[to];
    list.sort((a, b) => b.y - a.y).forEach((s, i) => { const a = this.random() * 6.3, r = h.r * 0.4 * this.random(); s.hole = -1; s.flight = { t: -i * gap, d: duration, x: s.x, y: s.y, z: s.z, ex: h.x + Math.cos(a) * r, ez: h.z + Math.sin(a) * r + (this.random() * 1.6 - 0.8) * h.half, to }; });
    return duration + gap * list.length;
  }
  /** A new stone nudges the others, but those already lying only give way a little */
  wake(hole) { this.awake.add(hole); for (const s of this.holes[hole]) s.age = Math.min(s.age, (CALM_FROM + CALM_TO) / 2); }

  solve(hole, dt) {
    const list = this.holes[hole], h = HOLE[hole];
    for (const s of list) { s.loose = 1 - Math.min(1, Math.max(0, (s.age - CALM_FROM) / (CALM_TO - CALM_FROM))); s.vy += GRAVITY * dt * (0.1 + 0.9 * s.loose); s.px = s.x; s.py = s.y; s.pz = s.z; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.touch = 0; s.nx = s.ny = s.nz = 0; }
    for (let k = 0; k < 5; k++) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const p = list[i], q = list[j]; let dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z; const d2 = dx * dx + dy * dy + dz * dz, reach = p.a + q.a; if (d2 > reach * reach * 1.1) continue;
        const d = Math.sqrt(d2) || 1e-4; dx /= d; dy /= d; dz /= d;
        const pu = dx * p.ux + dy * p.uy + dz * p.uz, qu = dx * q.ux + dy * q.uy + dz * q.uz;
        const gap = d - Math.sqrt(p.a * p.a * (1 - pu * pu) + p.c * p.c * pu * pu) - Math.sqrt(q.a * q.a * (1 - qu * qu) + q.c * q.c * qu * qu);
        if (gap >= 0) continue; const m = gap * 0.5;
        p.x += dx * m; p.y += dy * m; p.z += dz * m; q.x -= dx * m; q.y -= dy * m; q.z -= dz * m; p.touch++; q.touch++;
        if (dy > 0.5) { q.nx += dx; q.ny += dy; q.nz += dz; } else if (dy < -0.5) { p.nx -= dx; p.ny -= dy; p.nz -= dz; }
        if (!p.landed || !q.landed) this.clink(p.landed ? q : p, false);
      }
      for (const s of list) {
        const cz = h.half ? Math.min(h.z + h.half, Math.max(h.z - h.half, s.z)) : h.z; let dx = s.x - h.x, dz = s.z - cz, r = Math.hypot(dx, dz) || 1e-5; dx /= r; dz /= r;
        const wall = h.r - s.a * 0.72; if (r > wall) { s.x -= dx * (r - wall); s.z -= dz * (r - wall); r = wall; }
        const u = r / h.r, slope = SHAPE.depth * SHAPE.power * u ** (SHAPE.power - 1) / h.r, l = Math.hypot(slope, 1), nx = -dx * slope / l, ny = 1 / l, nz = -dz * slope / l;
        const up = nx * s.ux + ny * s.uy + nz * s.uz, gap = (s.y + SHAPE.depth * (1 - u ** SHAPE.power)) / l - Math.sqrt(s.a * s.a * (1 - up * up) + s.c * s.c * up * up) * 1.02;
        if (gap < 0) { s.x -= nx * gap; s.y -= ny * gap; s.z -= nz * gap; s.touch++; s.nx += nx * 2; s.ny += ny * 2; s.nz += nz * 2; if (!s.landed) this.clink(s, true); }
      }
    }
    for (const s of list) {
      const f = (s.touch ? 0.9 * s.loose : 1) / dt; if (s.touch) s.age += dt; s.vx = (s.x - s.px) * f; s.vy = (s.y - s.py) * f; s.vz = (s.z - s.pz) * f;
      const v = Math.hypot(s.vx, s.vy, s.vz), cap = 9; if (v > cap) { s.vx *= cap / v; s.vy *= cap / v; s.vz *= cap / v; }
      if (s.touch) { const l = Math.hypot(s.nx, s.ny, s.nz); if (l > 0.1) { const k = 0.06; s.tx += (s.nx / l - s.tx) * k; s.ty += (s.ny / l - s.ty) * k; s.tz += (s.nz / l - s.tz) * k; } } // supports change from step to step, the lean must not
      this.turn(s, s.touch ? 9 * s.loose : 2, dt);
    }
  }
  /** Leans a stone slowly towards the surface it lies on */
  turn(s, speed, dt) { const k = 1 - Math.exp(-speed * dt); s.ux += (s.tx - s.ux) * k; s.uy += (s.ty - s.uy) * k; s.uz += (s.tz - s.uz) * k; const l = Math.hypot(s.ux, s.uy, s.uz) || 1; s.ux /= l; s.uy /= l; s.uz /= l; }
  clink(s, wood) { s.landed = true; this.onClink?.(s.hole, wood); }

  update(dt) {
    if (!this.moving && !this.dirty) return false;
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      for (const h of [...this.awake]) { this.solve(h, STEP); if (this.holes[h].every((p) => p.age > CALM_TO)) { this.awake.delete(h); for (const p of this.holes[h]) p.vx = p.vy = p.vz = 0; } }
      for (const s of this.hand) {
        const k = 190, c = 24; // soft spring
        s.vx += ((s.gx - s.x) * k - s.vx * c) * STEP; s.vy += ((s.gy - s.y) * k - s.vy * c) * STEP; s.vz += ((s.gz - s.z) * k - s.vz * c) * STEP;
        s.x += s.vx * STEP; s.y += s.vy * STEP; s.z += s.vz * STEP; s.tx = -s.vx * 0.05; s.tz = -s.vz * 0.05; s.ty = 1; this.turn(s, 8, STEP);
      }
    }
    for (const s of this.all) if (s.flight) {
      const f = s.flight; f.t += dt; if (f.t <= 0) continue;
      const t = Math.min(1, f.t / f.d), e = t * t * (3 - 2 * t), high = 2.1 + Math.hypot(f.ex - f.x, f.ez - f.z) * 0.1;
      s.x = f.x + (f.ex - f.x) * e; s.z = f.z + (f.ez - f.z) * e; s.y = f.y * (1 - e) + 0.35 * e + high * 4 * t * (1 - t) * (1 - 0.35 * t); s.yaw += dt * 3;
      if (t >= 1) { s.vx = s.vz = 0; this.release(s, f.to, -4); }
    }
    this.write(); this.dirty = false; return true;
  }
  write() {
    const e = this.matrix.elements;
    this.all.forEach((s, i) => {
      // Basis from the stone's upright and its turn around it
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw); let ax = c, ay = 0, az = n; const d = ax * s.ux + az * s.uz; ax -= d * s.ux; ay -= d * s.uy; az -= d * s.uz; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
      const bx = s.uy * az - s.uz * ay, by = s.uz * ax - s.ux * az, bz = s.ux * ay - s.uy * ax, p = s.a * s.oval, q = s.a / s.oval;
      e[0] = ax * p; e[1] = ay * p; e[2] = az * p; e[3] = 0; e[4] = s.ux * s.c; e[5] = s.uy * s.c; e[6] = s.uz * s.c; e[7] = 0; e[8] = -bx * q; e[9] = -by * q; e[10] = -bz * q; e[11] = 0; e[12] = s.x; e[13] = s.y; e[14] = s.z; e[15] = 1;
      this.mesh.setMatrixAt(i, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
