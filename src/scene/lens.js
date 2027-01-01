// The camera's lens: depth of field with round highlights, a little glow, film-like tones.
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget } from "../vendor/three.js";

const VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Half size. Alpha keeps the blur, the nearest (most negative) of the four wins so that foreground edges stay whole.
const SHRINK = `precision highp float; varying vec2 vUv; uniform sampler2D tImage; uniform vec2 uTexel;
void main() {
  vec4 s = vec4(0.0); float w = 0.0, near = 1.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) - 0.5; vec4 c = texture2D(tImage, vUv + o * uTexel); c.rgb = min(c.rgb, 9.0); float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); s += c * k; w += k; near = min(near, c.a); }
  s /= w; gl_FragColor = vec4(s.rgb, near < 0.5 ? near : s.a);
}`;
// Golden-angle disc. A neighbour counts if its own blur reaches this far; what lies behind may not spill over sharp things.
const BLUR = `precision highp float; varying vec2 vUv; uniform sampler2D tImage; uniform vec2 uTexel; uniform float uRadius; uniform int uTaps;
void main() {
  vec4 c0 = texture2D(tImage, vUv); float own = (c0.a * 2.0 - 1.0) * uRadius, size = abs(own), total = 1.0, front = 0.0;
  vec3 sum = c0.rgb; float n = float(uTaps), lod = log2(max(1.0, uRadius * 0.34)), jitter = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) * 6.283;
  for (int i = 1; i < uTaps; i++) {
    float r = sqrt(float(i) / n) * uRadius, a = float(i) * 2.39996 + jitter; vec4 c = textureLod(tImage, vUv + vec2(cos(a), sin(a)) * r * uTexel, lod);
    float blur = (c.a * 2.0 - 1.0) * uRadius, s = abs(blur); if (blur > own) s = min(s, size * 2.0);
    float m = smoothstep(r - 0.75, r + 0.75, s), lum = max(c.r, max(c.g, c.b)); float k = 1.0 + min(lum, 6.0) * 0.5 * m;
    sum += mix(sum / total, c.rgb, m) * k; total += k; if (blur < -1.0) front += m;
  }
  gl_FragColor = vec4(sum / total, max(smoothstep(0.5, 1.6, size), clamp(front / n * 2.2, 0.0, 1.0)));
}`;
const BLOOM = `precision highp float; varying vec2 vUv; uniform sampler2D tImage; uniform vec2 uStep; uniform float uThreshold;
void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = -5; i <= 5; i++) { float k = exp(-float(i * i) / 11.0); vec3 c = texture2D(tImage, vUv + uStep * float(i) * 1.6).rgb; s += max(c - uThreshold, 0.0) * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }`;
const FINISH = `precision highp float; varying vec2 vUv; uniform sampler2D tSharp, tBlur, tBloom; uniform float uTime, uVignette; uniform vec2 uSize;
vec3 tone(vec3 x) { x *= 0.82; return clamp((x * (2.35 * x + 0.05)) / (x * (2.25 * x + 0.62) + 0.13), 0.0, 1.0); }
void main() {
  vec4 a = texture2D(tSharp, vUv); vec2 e = 1.5 / uSize;
  vec4 b = 0.25 * (texture2D(tBlur, vUv + e) + texture2D(tBlur, vUv - e) + texture2D(tBlur, vUv + vec2(e.x, -e.y)) + texture2D(tBlur, vUv + vec2(-e.x, e.y)));
  vec3 c = mix(a.rgb, b.rgb, b.a) + texture2D(tBloom, vUv).rgb * 0.22;
  vec2 q = (vUv - 0.5) * vec2(min(1.0, uSize.x / uSize.y) * 0.5 + 0.5, min(1.0, uSize.y / uSize.x) * 0.5 + 0.5);
  c *= 1.0 - uVignette * smoothstep(0.1, 0.55, dot(q, q) * 1.6);
  c = tone(c); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.08); c = c * vec3(1.015, 1.0, 0.97) + vec3(0.004, 0.003, 0.008);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.99, 78.23))) * 43758.5) - 0.5) * 0.014;
  gl_FragColor = vec4(c, 1.0);
}`;

const pass = (fragmentShader, uniforms) => new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false });
const val = (value) => ({ value });

export class Lens {
  constructor(renderer) {
    this.r = renderer;
    const gl = renderer.getContext(), float = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    this.type = float ? HalfFloatType : UnsignedByteType;
    const target = (depthBuffer, samples = 0) => new WebGLRenderTarget(4, 4, { type: this.type, depthBuffer, samples, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.full = target(true, 4); this.half = target(false); this.half.texture.generateMipmaps = true; this.half.texture.minFilter = LinearMipmapLinearFilter; this.soft = target(false); this.glowA = target(false); this.glowB = target(false);
    this.scene = new Scene(); this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new Mesh(new PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.shrink = pass(SHRINK, { tImage: val(this.full.texture), uTexel: val(new Vector2()) });
    this.blur = pass(BLUR, { tImage: val(this.half.texture), uTexel: val(new Vector2()), uRadius: val(8), uTaps: val(44) });
    this.bloom = pass(BLOOM, { tImage: val(null), uStep: val(new Vector2()), uThreshold: val(1.3) });
    this.finish = pass(FINISH, { tSharp: val(this.full.texture), tBlur: val(this.soft.texture), tBloom: val(this.glowB.texture), uTime: val(0), uVignette: val(0.4), uSize: val(new Vector2()) });
  }
  setSize(w, h) {
    this.w = w; this.h = h; const s = (t, d) => t.setSize(Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)));
    s(this.full, 1); s(this.half, 2); s(this.soft, 2); s(this.glowA, 6); s(this.glowB, 6);
    this.shrink.uniforms.uTexel.value.set(1 / w, 1 / h); this.blur.uniforms.uTexel.value.set(2 / w, 2 / h); this.finish.uniforms.uSize.value.set(w, h);
    this.blur.uniforms.uRadius.value = Math.max(6, Math.sqrt(w * h) / 2 * 0.021);
  }
  draw(material, target) { this.quad.material = material; this.r.setRenderTarget(target); this.r.render(this.scene, this.camera); }
  render(scene, camera, time) {
    const r = this.r;
    r.setRenderTarget(this.full); r.clear(); r.render(scene, camera);
    this.draw(this.shrink, this.half); this.draw(this.blur, this.soft);
    const b = this.bloom.uniforms;
    b.tImage.value = this.half.texture; b.uThreshold.value = 1.5; b.uStep.value.set(6 / this.w, 0); this.draw(this.bloom, this.glowA);
    b.tImage.value = this.glowA.texture; b.uThreshold.value = 0; b.uStep.value.set(0, 6 / this.h); this.draw(this.bloom, this.glowB);
    this.finish.uniforms.uTime.value = time % 10; this.draw(this.finish, null);
  }
}
