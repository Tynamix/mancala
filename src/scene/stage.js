// Renderer, camera, light and everything in the picture. Knows holes and seats, but no rules.
import { Color, CustomBlending, AddEquation, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MirroredRepeatWrapping, NoToneMapping, OneMinusSrcAlphaFactor, OneFactor, OrthographicCamera, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, SrcAlphaFactor, Texture, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer, ZeroFactor } from "../vendor/three.js";
import { boardGeometry, carvingTexture, digitTexture, tableGeometry } from "./board.js";
import { BACKDROP_FRAGMENT, BACKDROP_VERTEX, BOARD_FRAGMENT, CUTOUT_FRAGMENT, CUTOUT_VERTEX, NUMBER_FRAGMENT, NUMBER_VERTEX, TABLE_FRAGMENT, WORLD_VERTEX } from "./glsl.js";
import { HOLE, SHAPE as S, SUN } from "./layout.js";
import { Lens } from "./lens.js";
import { Stones } from "./stones.js";
import { Wind } from "./wind.js";

const V = (x, y, z) => new Vector3(x, y, z), RAD = Math.PI / 180;
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a, b, t) => a + (b - a) * t;
const val = (value) => ({ value });
const JAR = { x: -14.6, z: -7.4 };
const LITTER = [[-12.3, 5.6, 1.5, 0, 0.4], [-15.5, 7.5, 1.3, 1, 2.1], [12.9, -6.2, 1.5, 0, 3.6], [13.6, 4.9, 0.9, 3, 1], [-4.5, -6.3, 0.7, 2, 2], [3.2, 6.4, 0.65, 2, 5], [7.2, -8.4, 1.3, 1, 0.8], [-9.5, -6.1, 0.85, 3, 0.3], [0.5, 9.5, 1.4, 0, 5.2], [16.5, 1.5, 0.6, 2, 3]];

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    r.toneMapping = NoToneMapping; r.autoClear = false; r.setClearColor(0x000000, 1);
    this.lens = new Lens(r); this.scene = new Scene(); this.camera = new PerspectiveCamera(30, 1, 1, 160);
    this.time = 0; this.maxStep = 0.05; this.speed = 1; this.quality = 1; this.slow = 0; this.samples = 0; this.jobs = new Set(); this.petals = []; this.wind = new Wind();
    this.view = { azimuth: 0, tilt: 70, fov: 34, rect: null, blur: 1 }; this.pose = null; this.last = 0; this.glow = HOLE.map(() => ({ now: new Color(0), goal: new Color(0), pulse: 0 }));
    addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => { this.last = 0; });
  }

  /** `images`: loaded bitmaps by name. `breathe` lets the page draw between heavy steps. */
  async build(images, report, breathe) {
    const texture = (name, srgb = true, wrap = null) => {
      const t = new Texture(images[name]); if (srgb) t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 8; t.flipY = false; if (wrap) t.wrapS = t.wrapT = wrap; t.needsUpdate = true; return t;
    };
    const float = this.lens.type === HalfFloatType;
    this.caustics = new WebGLRenderTarget(1536, 640, { type: float ? HalfFloatType : UnsignedByteType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    const env = texture("garden"); env.wrapS = RepeatWrapping; env.anisotropy = 1;
    this.u = { tEnv: val(env), tGobo: val(texture("gobo", false, MirroredRepeatWrapping)), tWalnut: val(texture("walnut", true, MirroredRepeatWrapping)), tCarving: val(carvingTexture()), tCaustic: val(this.caustics.texture), uWind: val(new Vector2()), uPetal: val(V(0, 0, 0)), uGlow: val(this.glow.map((g) => g.now)), uFocus: val(V(20, 1, 1)) };
    await breathe(); report(0.3);
    const material = (vertexShader, fragmentShader, extra = {}, more = {}) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.u, ...extra }, ...more });

    this.back = new Mesh(new PlaneGeometry(2, 2), material(BACKDROP_VERTEX, BACKDROP_FRAGMENT, { uInverse: val(new Matrix4()) }, { depthWrite: false })); this.back.frustumCulled = false; this.back.renderOrder = 5;
    this.board = new Mesh(boardGeometry(), material(WORLD_VERTEX, BOARD_FRAGMENT, {}, { side: DoubleSide })); this.board.renderOrder = 1;
    this.jar = val(V(JAR.x, JAR.z, 1));
    this.table = new Mesh(tableGeometry(), material(WORLD_VERTEX, TABLE_FRAGMENT, { tTable: val(texture("table", true, MirroredRepeatWrapping)), uJar: this.jar }, { side: DoubleSide })); this.table.renderOrder = 3;
    this.stones = new Stones(this.u); this.stones.mesh.renderOrder = 0;
    this.scene.add(this.stones.mesh, this.board, this.table, this.back);

    const unit = new PlaneGeometry(1, 1), cutout = (image, lit, cell = [0, 1, 1, -1]) => material(CUTOUT_VERTEX, CUTOUT_FRAGMENT, { tImage: val(image), uLit: val(lit), uFade: val(1), uCell: val({ x: cell[0], y: cell[1], z: cell[2], w: cell[3], isVector4: true }) }, { side: DoubleSide });
    this.bouquet = new Mesh(unit, cutout(texture("bouquet"), 0.45)); this.bouquet.scale.set(7.6, 10.1, 1); this.bouquet.position.set(JAR.x, -S.thickness + 4.2, JAR.z); this.bouquet.renderOrder = 2;
    this.branch = new Mesh(unit, cutout(texture("branch"), 0)); this.branch.renderOrder = 2;
    const litter = texture("litter"), cells = [[0, 0.5], [0.5, 0.5], [0, 1], [0.5, 1]].map(([x, y]) => cutout(litter, 1, [x, y, 0.5, -0.5]));
    this.petalStuff = { unit, material: cells[2], blossom: cells[3], blown: cutout(litter, 0.3, [0, 1, 0.5, -0.5]) };
    for (const [x, z, size, kind, turn] of LITTER) { const m = new Mesh(unit, cells[kind]); m.rotation.set(-Math.PI / 2, 0, turn); m.position.set(x, -S.thickness + 0.05, z); m.scale.setScalar(size * 2); m.renderOrder = 2; this.scene.add(m); }
    this.scene.add(this.bouquet, this.branch);
    await breathe(); report(0.5);

    const plate = new PlaneGeometry(1, 1); this.cells = new InstancedBufferAttribute(new Float32Array(14 * 4), 4); plate.setAttribute("cell", this.cells);
    this.numbers = new InstancedMesh(plate, material(NUMBER_VERTEX, NUMBER_FRAGMENT, { tDigits: val(digitTexture()) }, { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }), 14);
    this.numbers.frustumCulled = false; this.numbers.renderOrder = 9; this.scene.add(this.numbers);
    this.labels = HOLE.map((h) => ({ value: 0, pop: 0, turn: 0, goal: 0, bright: 1, shown: !!h.label })); this.numbersOn = 1; this.numbersGoal = 1;
    this.lightCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.resize(); await breathe(); report(0.7);
    this.renderer.compile(this.scene, this.camera); await breathe();
  }

  /* ---------- camera ---------- */
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(1);
    const ratio = Math.min(devicePixelRatio || 1, 2) * this.quality; this.renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false); this.lens.setSize(Math.round(w * ratio), Math.round(h * ratio));
    this.camera.aspect = w / h; this.onLayout?.(); if (this.pose) { this.pose = this.solve(this.view); this.from = null; }
  }
  /** Places the camera so that the board fills the free rectangle of the screen */
  solve(view) {
    const { azimuth, tilt, fov, blur } = view, W = innerWidth, H = innerHeight, R = view.rect || { left: 0, top: 0, right: W, bottom: H };
    const a = azimuth * RAD, t = tilt * RAD, side = V(Math.sin(a), 0, Math.cos(a)), dir = side.clone().multiplyScalar(Math.sin(t)).add(V(0, Math.cos(t), 0)), up = side.clone().multiplyScalar(-Math.cos(t)).add(V(0, Math.sin(t), 0)), right = new Vector3().crossVectors(up, dir);
    const f = H / 2 / Math.tan(fov * RAD / 2), box = []; // pixels per unit at distance 1
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, -S.thickness]) for (const c of [[1, 0.72], [0.9, 1]]) box.push(V(x * S.halfX * c[0], y, z * S.halfZ * c[1]));
    const bounds = (D) => { let l = 1e9, r = -1e9, o = 1e9, u = -1e9; for (const p of box) { const k = f / (D - p.dot(dir)), x = p.dot(right) * k, y = -p.dot(up) * k; l = Math.min(l, x); r = Math.max(r, x); o = Math.min(o, y); u = Math.max(u, y); } return { l, r, o, u }; };
    let lo = 12, hi = 400; for (let i = 0; i < 40; i++) { const D = (lo + hi) / 2, b = bounds(D); if (b.r - b.l > R.right - R.left || b.u - b.o > R.bottom - R.top) lo = D; else hi = D; }
    const b = bounds(hi);
    return { azimuth, tilt, fov, blur, dist: hi, ox: (b.l + b.r) / 2 - ((R.left + R.right) / 2 - W / 2), oy: (b.o + b.u) / 2 - ((R.top + R.bottom) / 2 - H / 2) };
  }
  /** view: { azimuth, tilt, fov, rect, blur }. Angles in degrees, duration in seconds. */
  look(view, duration = 1.6) {
    this.view = { ...this.view, ...view }; const goal = this.solve(this.view);
    if (!duration || this.calm || !this.pose) { this.pose = goal; this.from = null; return Promise.resolve(); }
    let d = (goal.azimuth - this.pose.azimuth) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; const from = { ...this.pose, azimuth: goal.azimuth - d };
    this.from = from; return this.run(duration, (t) => { if (this.from !== from) return; const g = this.solve(this.view), e = ease(t); for (const k in g) this.pose[k] = mix(from[k], g[k], e); });
  }
  place() {
    const p = this.pose, c = this.camera, a = p.azimuth * RAD, sway = this.calm ? 0 : 1, t = (p.tilt + sway * p.tilt / 60 * Math.sin(this.time * 0.21) * 0.5) * RAD, b = a + sway * Math.sin(this.time * 0.17) * 0.006 * Math.min(1, p.tilt / 20);
    const side = V(Math.sin(b), 0, Math.cos(b)); c.fov = p.fov; c.position.copy(side).multiplyScalar(Math.sin(t) * p.dist).add(V(0, Math.cos(t) * p.dist, 0));
    c.up.copy(side).multiplyScalar(-Math.cos(t)).add(V(0, Math.sin(t), 0)); c.near = Math.max(1, p.dist * 0.12); c.far = p.dist + 90; c.setViewOffset(innerWidth, innerHeight, p.ox, p.oy, innerWidth, innerHeight); c.lookAt(0, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.u.uFocus.value.set(p.dist, mix(3.2, 5.2, p.blur), mix(5.2, 4.2, p.blur));
    this.back.material.uniforms.uInverse.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    this.bouquet.rotation.y = b; const flat = Math.min(1, Math.max(0, (p.tilt - 30) / 25)); this.bouquet.visible = flat > 0.02; this.bouquet.scale.y = 10.1 * mix(0.5, 1, flat); this.bouquet.position.y = -S.thickness + this.bouquet.scale.y * 0.415; this.jar.value.z = flat;
    // The branch hangs between lens and table, in the upper left corner
    const deep = p.dist * 0.45, h = 2 * deep * Math.tan(p.fov * RAD / 2), w = h * c.aspect, size = mix(0.5, 0.8, p.blur) * Math.min(w, h), gust = this.wind.strength, phase = this.wind.phase, wind = sway * ((Math.sin(phase * 1.1) * 0.014 + Math.sin(phase * 2.6) * 0.006) * (0.7 + 2.6 * gust) + Math.sin(phase * 7.1) * 0.01 * gust * gust - 0.05 * gust);
    this.branch.position.set(-w / 2 + size * (0.5 - mix(0.34, 0.08, p.blur)) + p.ox / innerHeight * h, h / 2 - size * (0.5 - mix(0.34, 0.08, p.blur)) - p.oy / innerHeight * h, -deep).applyMatrix4(c.matrixWorld);
    this.branch.quaternion.copy(c.quaternion); this.branch.rotateZ(wind); this.branch.scale.set(size, size, 1);
  }
  toPixel(x, y, z) { const v = V(x, y, z).project(this.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
  /** Hole under a screen point, or -1 */
  holeAt(px, py) {
    const ray = new Raycaster(); ray.setFromCamera(new Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera); const p = ray.ray.intersectPlane(new Plane(V(0, 1, 0), 0), V(0, 0, 0)); if (!p) return -1;
    let best = -1, near = 1.2; HOLE.forEach((h, i) => { const d = Math.hypot(p.x - h.x, p.z - Math.min(h.z + h.half, Math.max(h.z - h.half, p.z))) / h.r; if (d < near) { near = d; best = i; } });
    if (best < 0) HOLE.forEach((h, i) => { if (h.label && Math.abs(p.x - h.x) < 1 && Math.abs(p.z - h.label.z) < 0.6) best = i; }); // the number belongs to its pit
    return best;
  }

  /* ---------- things on the board ---------- */
  setLight(hole, color, pulse = 0) { const g = this.glow[hole]; g.goal.set(color || 0); g.pulse = pulse; }
  clearLight() { this.glow.forEach((_, i) => this.setLight(i, null)); }
  setNumber(hole, value) { const l = this.labels[hole]; if (l.value !== value) { l.value = value; l.pop = 1; } }
  /** Degrees the numbers are turned for each player's row */
  turnNumbers(a, b, instantly) { this.labels.forEach((l, i) => { l.goal = (i < 7 ? a : b) * RAD; if (instantly) l.turn = l.goal; }); }
  shower() {
    if (this.calm) return;
    for (let i = 0; i < 34; i++) { const m = new Mesh(this.petalStuff.unit, i % 5 ? this.petalStuff.material : this.petalStuff.blossom); m.scale.setScalar(i % 5 ? 0.9 + Math.random() * 0.5 : 1.5); m.renderOrder = 2; this.scene.add(m); this.petals.push({ m, x: (Math.random() - 0.5) * 24, z: (Math.random() - 0.5) * 12, y: 7 + Math.random() * 11, a: Math.random() * 6, s: 0.6 + Math.random() * 0.8 }); }
  }
  /** A single petal that the wind carries across the table and away */
  blow() {
    if (this.calm || this.petals.some((p) => p.blown)) return; const p = this.pose, a = p.azimuth * RAD, reach = p.dist * Math.tan(p.fov * RAD / 2) * this.camera.aspect + 3.5, m = new Mesh(this.petalStuff.unit, this.petalStuff.blown); m.scale.setScalar(2.4); m.renderOrder = 2; this.scene.add(m);
    // Always from left to right as seen by the camera
    this.petals.push({ m, blown: true, t: 0, d: 4 + reach * 0.16 + Math.random() * 1.5, dx: Math.cos(a), dz: -Math.sin(a), off: (Math.random() - 0.5) * 9, a: Math.random() * 6, reach });
  }
  clearPetals() { this.u.uPetal.value.z = 0; for (const p of this.petals) this.scene.remove(p.m); this.petals = []; }

  /* ---------- time ---------- */
  /** Calls `step` with 0..1 in every frame; resolves at the end. Stands still while the page is hidden. */
  run(duration, step) { return new Promise((resolve) => this.jobs.add({ t: 0, duration: Math.max(duration, 0.001), step, resolve })); }
  wait(duration) { return this.run(duration, () => {}); }
  start() { const loop = (now) => { requestAnimationFrame(loop); this.frame(now); }; requestAnimationFrame(loop); }
  get busy() { return this.jobs.size > 0 || this.stones.moving || this.petals.some((p) => !p.still) || this.glow.some((g) => g.pulse && g.goal.r + g.goal.g > 0); }
  frame(now) {
    if (!this.pose) return;
    const busy = this.busy, gone = this.last ? now - this.last : 34; if (!busy && gone < 30) return; // leaves in the wind need no 60 frames
    this.last = now; const dt = Math.min(gone / 1000, this.maxStep) * this.speed; this.time += dt; if (busy) this.measure(gone);
    const step = this.paused ? 0 : dt;
    for (const j of [...this.jobs]) { j.t += step; const t = Math.min(1, j.t / j.duration); j.step(t); if (t >= 1) { this.jobs.delete(j); j.resolve(); } }
    if (this.stones.update(step) || !this.lit) { const r = this.renderer; r.setRenderTarget(this.caustics); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.stones.lightScene, this.lightCamera); r.setClearColor(0x000000, 1); this.lit = true; }
    const k = 1 - Math.exp(-dt * 9);
    for (const g of this.glow) { const beat = g.pulse ? 0.72 + 0.28 * Math.sin(this.time * 3.4) : 1; g.now.r += (g.goal.r * beat - g.now.r) * k; g.now.g += (g.goal.g * beat - g.now.g) * k; g.now.b += (g.goal.b * beat - g.now.b) * k; }
    this.numbersOn += (this.numbersGoal - this.numbersOn) * k; const m = new Matrix4();
    this.labels.forEach((l, i) => {
      const h = HOLE[i].label || { x: 0, z: 0 }; l.pop = Math.max(0, l.pop - dt * 4); l.turn += (l.goal - l.turn) * (this.numbersOn < 0.05 ? 1 : k); const s = l.shown ? 0.98 * (1 + 0.38 * Math.sin(l.pop * Math.PI)) : 0, c = Math.cos(l.turn) * s, n = Math.sin(l.turn) * s;
      m.set(c, n, 0, h.x, 0, 0, 1, 0.02, n, -c, 0, h.z, 0, 0, 0, 1); this.numbers.setMatrixAt(i, m); this.cells.setXYZW(i, l.value % 10, Math.floor(l.value / 10), l.bright, this.numbersOn);
    });
    this.numbers.instanceMatrix.needsUpdate = this.cells.needsUpdate = true; this.numbers.visible = this.numbersOn > 0.02;
    for (const p of this.petals.filter((p) => p.blown)) {
      p.t += dt; const u = p.t / p.d, along = (u * 2 - 1) * p.reach, aside = p.off + Math.sin(p.t * 1.1 + p.a) * 1.3; p.m.position.set(p.dx * along - p.dz * aside, 3.2 + Math.sin(p.t * 1.7 + p.a) * 0.8 + u * 1.5, p.dz * along + p.dx * aside);
      p.m.rotation.set(-1.2 + Math.sin(p.t * 3.1 + p.a) * 0.9, Math.sin(p.t * 2.3 + p.a * 2) * 0.9, p.a + p.t * 2.2); 
      const at = p.m.position, shine = Math.abs(V(0, 0, 1).applyEuler(p.m.rotation).dot(V(...SUN))); this.petalStuff.blown.uniforms.uLit.value = 0.22 + 0.33 * shine;
      this.u.uPetal.value.set(at.x - SUN[0] / SUN[1] * at.y, at.z - SUN[2] / SUN[1] * at.y, u < 1 ? 0.3 + 0.3 * shine : 0); if (u >= 1) { this.scene.remove(p.m); this.petals.splice(this.petals.indexOf(p), 1); }
    }
    for (const p of this.petals) { if (p.still || p.blown) continue; p.y -= dt * 2.1 * p.s; p.x += Math.sin(this.time * 1.3 + p.a) * dt * 1.4; const floor = Math.abs(p.x) < S.halfX && Math.abs(p.z) < S.halfZ ? 0.05 : -S.thickness + 0.06; if (p.y < floor) { p.y = floor; p.still = true; p.m.rotation.set(-Math.PI / 2, 0, p.a); } else p.m.rotation.set(-1.2 + Math.sin(this.time * 2 + p.a) * 0.8, Math.sin(this.time * 1.7 + p.a * 2) * 0.8, p.a + this.time); p.m.position.set(p.x, p.y, p.z); }
    this.wind.update(dt); if (!this.calm) this.u.uWind.value.set(this.wind.phase, this.wind.strength); this.place(); this.lens.render(this.scene, this.camera, this.time); this.onFrame?.();
  }
  /** Lowers the resolution step by step on devices that cannot keep up */
  measure(ms) {
    if (ms > 200 || this.fixed) return; this.slow += ms; if (++this.samples < 45) return; const mean = this.slow / this.samples; this.slow = this.samples = 0;
    if (mean > 24 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality * 0.84); this.lens.blur.uniforms.uTaps.value = this.quality < 0.8 ? 30 : 44; this.resize(); }
  }
}
