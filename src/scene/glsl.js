// Shader code shared by wood, table and glass: light in the garden and the look of the wood.
import { SHAPE_GLSL } from "./layout.js";

/** Writes the blur radius into alpha, so the lens pass needs no depth texture. 0.5 is sharp, below is in front of the focus. */
export const LENS = `
uniform vec3 uFocus; // distance, strength, depth that stays sharp
float lens(float dist) {
  float d = dist - uFocus.x; d = sign(d) * max(0.0, abs(d) - uFocus.z);
  return clamp(0.5 + 0.5 * d / dist * uFocus.y, 0.0, 1.0);
}
`;

export const GARDEN = `
precision highp float;
${SHAPE_GLSL}
${LENS}
uniform sampler2D tEnv, tGobo, tWalnut, tCarving, tCaustic;
uniform vec2 uWind; // phase of the swaying, strength 0..1
uniform vec3 uPetal; // where the shadow of the flying petal falls (x, z on the ground), strength
uniform vec3 uGlow[14];
const float PI = 3.14159265;
const vec3 SUN_COLOR = vec3(1.0, 0.86, 0.66) * 3.5;

/** The garden around the table. \`lod\` blurs it. */
vec3 garden(vec3 d, float lod) {
  vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + 0.99, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI);
  vec3 c = textureLod(tEnv, uv, lod).rgb;
  return c * (1.0 + 2.6 * smoothstep(0.55, 1.0, dot(c, vec3(0.3, 0.5, 0.2)))); // the photo is clipped, give the sky its power back
}
vec3 skylight(vec3 n) { return mix(garden(n, 7.5), garden(vec3(0.0, 1.0, 0.0), 8.5), 0.5) * 1.15 + vec3(0.05, 0.055, 0.06); }

/** Sun through the apple tree: 0 in the shade of leaves, 1 in the sun. Two layers sway differently. */
float leaves(vec3 p) {
  vec2 q = (p.xz - SUN.xz / SUN.y * p.y);
  float petal = 1.0 - uPetal.z * smoothstep(0.85, 0.15, length(q - uPetal.xy));
  float t = uWind.x, gust = uWind.y, swing = 0.1 + 0.42 * gust, wind = sin(t * 0.9) + 0.5 * sin(t * 2.1 + 1.3);
  vec2 lean = vec2(0.85, 0.4) * gust * 0.55; // a gust pushes the whole branch and makes single leaves flutter
  q += gust * gust * 0.11 * vec2(sin(q.y * 1.7 + t * 5.3), sin(q.x * 1.5 - t * 4.7));
  vec2 a = (q + lean + swing * vec2(wind, sin(t * 1.3))) * 0.037 + vec2(0.31, 0.62);
  vec2 b = mat2(0.8, 0.6, -0.6, 0.8) * (q + 1.4 * lean + 1.6 * swing * vec2(sin(t * 0.8 + 2.0), wind)) * 0.026 + vec2(0.1, 0.35);
  float s = textureLod(tGobo, a, 1.3).r, far = textureLod(tGobo, b, 2.2).r;
  return petal * smoothstep(0.22, 0.95, s) * mix(0.62, 1.0, smoothstep(0.25, 0.9, far));
}

/** Nearest hole: centre line point (xy), radius, number */
vec4 holeAt(vec2 p) {
  if (abs(p.x) > 3.05 * PIT_GAP) { float s = sign(p.x); return vec4(s * STORE_X, clamp(p.y, -STORE_H, STORE_H), STORE_R, s > 0.0 ? 6.0 : 13.0); }
  float side = p.y > 0.0 ? 1.0 : -1.0, k = clamp(floor(p.x / PIT_GAP + 3.0), 0.0, 5.0);
  return vec4((k - 2.5) * PIT_GAP, side * ROW_Z, PIT_R, side > 0.0 ? k : 12.0 - k);
}
float bowl(float r) { return r >= 1.0 ? 0.0 : -DEPTH * (1.0 - pow(r, BOWL_P)); }
vec3 bowlNormal(vec2 d, float r, float size) { vec2 g = d * DEPTH * BOWL_P * pow(max(r, 0.01), BOWL_P - 2.0) / (size * size); return normalize(vec3(-g.x, 1.0, -g.y)); }
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

/** Height of whatever lies under a point: bowl, board or table */
float ground(vec2 p) {
  if (sdBox(p, BOARD, CORNER) > 0.0) return -THICK;
  vec4 h = holeAt(p); return bowl(length(p - h.xy) / h.z);
}

/** How much sun reaches a point in a bowl past the rim */
float rimShadow(vec3 p, vec4 h) {
  vec2 q = p.xz + SUN.xz / SUN.y * -p.y;
  vec2 c = h.w == 6.0 || h.w == 13.0 ? vec2(h.x, clamp(q.y, -STORE_H, STORE_H)) : h.xy;
  float soft = 0.03 - p.y * 0.14;
  return 1.0 - smoothstep(-soft, soft, length(q - c) - h.z);
}
/** Coloured light and shade that the glass stones throw on the wood */
vec3 caustic(vec3 p) {
  vec2 q = p.xz - SUN.xz / SUN.y * p.y, uv = q / vec2(23.0, 9.6) + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(1.0);
  vec2 e = vec2(0.0011, 0.0026);
  return 0.34 * textureLod(tCaustic, uv, 0.0).rgb + 0.165 * (textureLod(tCaustic, uv + e, 0.0).rgb + textureLod(tCaustic, uv - e, 0.0).rgb + textureLod(tCaustic, uv + vec2(e.x, -e.y), 0.0).rgb + textureLod(tCaustic, uv + vec2(-e.x, e.y), 0.0).rgb);
}
vec2 walnutUV(vec3 p) { return vec2(p.x / 20.6 + 0.5, (p.z + p.y * 0.55) / 9.4 + 0.5); }
vec3 glowAt(vec4 h, float r) {
  vec3 g = uGlow[int(h.w + 0.5)];
  float ring = smoothstep(0.99, 1.03, r) * (1.0 - smoothstep(1.07, 1.15, r)), halo = exp(-abs(r - 1.06) * 7.0);
  return g * (ring * 1.5 + halo * 0.38 + 0.1 * step(r, 1.0));
}
/** Wood in a bowl as seen through glass: cheaper than the real surface */
vec3 woodBehind(vec3 p, float lit, vec3 sky) {
  if (sdBox(p.xz, BOARD, CORNER) > 0.0) return vec3(0.33, 0.3, 0.26) * (sky + SUN_COLOR * SUN.y * lit) * 0.8;
  vec4 h = holeAt(p.xz); vec2 d = p.xz - h.xy; float r = length(d) / h.z;
  vec3 n = r < 1.0 ? bowlNormal(d, r, h.z) : vec3(0, 1, 0);
  float ao = 1.0 - 0.5 * clamp(-p.y / DEPTH, 0.0, 1.0);
  vec3 sun = SUN_COLOR * max(dot(n, SUN), 0.0) * lit * (r < 1.0 ? rimShadow(p, h) * caustic(p) : vec3(1.0));
  return textureLod(tWalnut, walnutUV(p), 0.0).rgb * (sky * ao + sun) + glowAt(h, r);
}
float ggx(vec3 n, vec3 v, vec3 l, float rough) {
  vec3 h = normalize(v + l); float a = rough * rough, a2 = a * a, nh = max(dot(n, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.05), k = (rough + 1.0) * (rough + 1.0) / 8.0;
  return a2 / (PI * d * d) * nl / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0) * (0.04 + 0.96 * pow(1.0 - max(dot(h, v), 0.0), 5.0));
}
`;

export const WORLD_VERTEX = `
varying vec3 vWorld; varying vec3 vNormal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const BOARD_FRAGMENT = `
${GARDEN}
varying vec3 vWorld; varying vec3 vNormal;
void main() {
  vec3 p = vWorld, v = normalize(cameraPosition - p), n = normalize(vNormal);
  vec4 h = holeAt(p.xz); vec2 d = p.xz - h.xy; float r = length(d) / h.z;
  bool top = n.y > 0.995 || p.y > -DEPTH * 1.02 && sdBox(p.xz, BOARD, CORNER) < -0.3;
  vec2 uv = walnutUV(p); if (!top) uv += vec2(0.0, (p.y) * 0.05);
  vec3 wood = texture2D(tWalnut, uv).rgb; float grain = dot(wood, vec3(0.4, 0.5, 0.1));
  float ao = 1.0, sunlit = 1.0, rough = 0.42; vec3 light = vec3(1.0);
  if (top) {
    if (r < 1.0) {
      n = bowlNormal(d, r, h.z);
      n = normalize(mix(n, vec3(0, 1, 0), 0.75 * smoothstep(0.93, 1.0, r))); // softened edge
      float deep = clamp(-p.y / DEPTH, 0.0, 1.0);
      ao = 1.0 - 0.58 * deep * deep - 0.12 * deep; sunlit = rimShadow(p, h); wood = mix(wood, wood * vec3(1.14, 1.08, 1.0), 0.8); rough = 0.46;
    } else {
      float dr = r - 1.0; vec2 o = d / max(length(d), 0.001); // turned ring around every hole
      float fw = fwidth(dr), groove = smoothstep(0.03 + fw, 0.0, abs(dr - 0.155)) * min(1.0, 0.03 / fw); n.xz += o * (0.5 * smoothstep(0.05, 0.0, dr) - 0.9 * sign(dr - 0.155) * groove); ao -= 0.45 * groove;
      vec2 cuv = p.xz / (2.0 * BOARD) + 0.5, e = vec2(1.0 / 2048.0, 1.0 / 786.0);
      float c0 = texture2D(tCarving, cuv).r;
      vec2 g = vec2(texture2D(tCarving, cuv + vec2(e.x, 0)).r - texture2D(tCarving, cuv - vec2(e.x, 0)).r, texture2D(tCarving, cuv + vec2(0, e.y)).r - texture2D(tCarving, cuv - vec2(0, e.y)).r);
      n.xz -= g * 3.2; ao *= mix(0.34, 1.0, smoothstep(0.0, 0.5, c0)) * (1.0 + 0.25 * smoothstep(0.5, 1.0, c0)); n = normalize(n);
    }
    light = caustic(p);
  } else {
    ao = mix(0.35, 1.0, smoothstep(-THICK, -THICK * 0.35, p.y)); if (n.y > 0.2) ao = 1.0;
  }
  vec2 gd = vec2(dFdx(grain), dFdy(grain)); n = normalize(n + (gd.x * normalize(dFdx(p) + 1e-5) + gd.y * normalize(dFdy(p) + 1e-5)) * -0.55);
  float leaf = leaves(p) * sunlit;
  vec3 sun = SUN_COLOR * leaf * light, albedo = pow(wood, vec3(1.08)) * 0.98;
  vec3 c = albedo * (sun * max(dot(n, SUN), 0.0) + skylight(n) * ao + vec3(0.16, 0.085, 0.035) * (1.0 - ao));
  float fres = 0.035 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  c += sun * ggx(n, v, SUN, rough + 0.2 * grain) + garden(reflect(-v, n), top ? 6.3 : 5.2) * fres * ao * (r < 1.0 ? 0.45 : 0.8);
  if (top) c += glowAt(h, r);
  gl_FragColor = vec4(c, lens(distance(cameraPosition, p)));
}`;

export const TABLE_FRAGMENT = `
${GARDEN}
uniform sampler2D tTable; uniform vec3 uJar;
varying vec3 vWorld; varying vec3 vNormal;
void main() {
  vec3 p = vWorld, v = normalize(cameraPosition - p), n = normalize(vNormal);
  bool top = n.y > 0.5;
  vec2 uv = (top ? p.xz : vec2(p.x + p.z, p.y * 0.8)) / 15.5 + vec2(0.1, 0.03); float e = 1.0 / 900.0;
  vec3 wood = texture2D(tTable, uv).rgb; float w0 = wood.g;
  vec2 g = vec2(texture2D(tTable, uv + vec2(e, 0)).g, texture2D(tTable, uv + vec2(0, e)).g) - w0;
  if (top) n = normalize(n - vec3(g.x, 0, g.y) * 2.2);
  float seam = smoothstep(0.015, 0.16, w0), sunlit = 1.0, ao = mix(0.25, 1.0, seam);
  if (top) {
    // Shadow of the board: walk from the table to the sun, as high as the board is
    vec2 off = SUN.xz / SUN.y * THICK; float s = 9.0;
    for (int i = 0; i < 6; i++) { float t = float(i) / 5.0; s = min(s, sdBox(p.xz + off * t, BOARD, CORNER) + 0.1 - t * 0.2); }
    sunlit = smoothstep(-0.12, 0.2, s);
    ao *= mix(0.3, 1.0, smoothstep(0.0, 1.9, sdBox(p.xz, BOARD, CORNER)));
    vec2 j = p.xz - uJar.xy, a = -SUN.xz / SUN.y, k = normalize(a); float l = clamp(dot(j, k), 0.0, 7.0);
    float jar = length(j - k * l) - mix(1.5, 2.6, smoothstep(2.0, 5.0, l)); sunlit *= mix(1.0, smoothstep(-0.9, 0.9, jar), 0.72 * uJar.z); ao *= mix(1.0, smoothstep(0.6, 2.4, length(j)), 0.6 * uJar.z);
  }
  vec3 sun = SUN_COLOR * leaves(p) * sunlit;
  vec3 c = wood * vec3(1.0, 0.95, 0.86) * 0.82 * (sun * max(dot(n, SUN), 0.0) + skylight(n) * ao);
  c += sun * ggx(n, v, SUN, 0.68) + garden(reflect(-v, n), 6.0) * 0.06 * ao * pow(1.0 - max(dot(n, v), 0.0), 3.0);
  gl_FragColor = vec4(c, lens(distance(cameraPosition, p)));
}`;

export const BACKDROP_VERTEX = `
varying vec3 vRay; uniform mat4 uInverse;
void main() { vec4 a = uInverse * vec4(position.xy, 1.0, 1.0); vRay = a.xyz / a.w - cameraPosition; gl_Position = vec4(position.xy, 0.99999, 1.0); }`;
export const BACKDROP_FRAGMENT = `
${GARDEN}
varying vec3 vRay;
void main() { gl_FragColor = vec4(garden(normalize(vRay), 1.6) * 1.05, lens(70.0)); }`;

// A stone is an ellipsoid. uInv takes world directions into the space where it is a unit sphere.
export const GLASS_VERTEX = `
attribute vec3 tint; attribute float seed;
varying vec3 vWorld; varying vec3 vUnit; flat varying mat3 vInv; flat varying vec3 vTint; flat varying float vSeed;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = w.xyz; vUnit = position; vec3 a = instanceMatrix[0].xyz, b = instanceMatrix[1].xyz, c = instanceMatrix[2].xyz; vInv = transpose(mat3(a / dot(a, a), b / dot(b, b), c / dot(c, c))); vTint = tint; vSeed = seed;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const GLASS_FRAGMENT = `
${GARDEN}
varying vec3 vWorld; varying vec3 vUnit; flat varying mat3 vInv; flat varying vec3 vTint; flat varying float vSeed;
vec3 behind(vec3 o, vec3 d, float lit, vec3 sky) {
  if (d.y > -0.03) return garden(d, 2.5);
  float t = max(0.0, (-0.6 - o.y) / d.y); vec3 p = o + d * t;
  for (int i = 0; i < 3; i++) { float h = ground(p.xz); t = max(0.0, t + (h - p.y) / d.y * 0.8); p = o + d * min(t, 30.0); }
  return woodBehind(p, lit, sky);
}
void main() {
  vec3 u = normalize(vUnit), v = normalize(cameraPosition - vWorld);
  // Pressed glass is never perfectly even
  vec3 wob = 0.035 * sin(u.yzx * 5.0 + vSeed * 40.0) + 0.02 * sin(u.zxy * 9.0 - vSeed * 90.0);
  vec3 n = normalize(normalize(u + wob) * vInv); if (dot(n, v) < 0.0) n = normalize(n - v * dot(n, v) * 1.02);
  float nv = max(dot(n, v), 0.0), lit = leaves(vWorld), fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  float deep = clamp(-vWorld.y / DEPTH, 0.0, 1.0), open = 1.0 - 0.45 * deep;
  vec3 through = vec3(0.0), sky = skylight(vec3(0, 1, 0)); float len = 0.0; vec3 q = u;
  for (int k = 0; k < 3; k++) {
    float ior = 1.5 + 0.022 * float(k - 1);
    vec3 d = refract(-v, n, 1.0 / ior), t = vInv * d; float s = -2.0 * dot(u, t) / dot(t, t);
    q = u + t * s; vec3 m = -normalize(normalize(q) * vInv), x = refract(d, m, ior), o = vWorld + d * s; len = s;
    if (dot(x, x) < 0.1) { // total reflection: once more across the stone
      d = reflect(d, m); t = vInv * d; s = -2.0 * dot(q, t) / dot(t, t); vec3 q2 = q + t * s; m = -normalize(normalize(q2) * vInv); o += d * s; len += s;
      x = refract(d, m, ior); if (dot(x, x) < 0.1) x = d;
    }
    vec3 c = behind(o, x, lit, sky); through[k] = c[k];
  }
  vec3 tint = exp(-vTint * len * 1.75);
  // Sunlight is focused on the far side and lights the stone up from within
  float focus = max(dot(normalize(q), normalize(vInv * -SUN)), 0.0);
  vec3 inner = exp(-vTint * 0.62) * (1.1 * pow(focus, 18.0) + 0.16 * pow(focus, 3.0)) * lit * SUN_COLOR * (1.0 - 0.4 * deep);
  vec3 col = through * tint * 1.35 + inner * 0.42 + exp(-vTint * 0.9) * sky * 0.05;
  vec3 r = reflect(-v, n);
  vec3 mirror = r.y > 0.0 ? garden(r, 1.2) * open : mix(vec3(0.22, 0.12, 0.06), garden(r, 4.0), 0.3) * open;
  col = mix(col, mirror * 1.25, fres);
  float h = max(dot(normalize(v + SUN), n), 0.0);
  col += SUN_COLOR * lit * (pow(h, 1800.0) * 22.0 + pow(h, 160.0) * 0.12);
  gl_FragColor = vec4(col, lens(distance(cameraPosition, vWorld)));
}`;

/** Light map of the stones, seen from the sun and drawn with multiplication: dark rim, bright coloured heart */
export const CAUSTIC_VERTEX = `
${SHAPE_GLSL}
attribute vec3 tint; varying vec3 vNormal; flat varying vec3 vTint;
void main() {
  vec3 w = (instanceMatrix * vec4(position, 1.0)).xyz; vTint = tint;
  vec3 a = instanceMatrix[0].xyz, b = instanceMatrix[1].xyz, c = instanceMatrix[2].xyz; vNormal = normalize(a / dot(a, a) * position.x + b / dot(b, b) * position.y + c / dot(c, c) * position.z);
  vec2 q = w.xz - SUN.xz / SUN.y * w.y; gl_Position = vec4(q / vec2(11.5, 4.8), 0.0, 1.0);
}`;
export const CAUSTIC_FRAGMENT = `
precision highp float;
${SHAPE_GLSL}
varying vec3 vNormal; flat varying vec3 vTint;
void main() {
  float k = dot(normalize(vNormal), SUN); if (k <= 0.0) discard;
  float edge = smoothstep(0.0, 0.35, k);
  vec3 c = exp(-vTint * 0.8) * (0.36 + 1.75 * pow(k, 7.0));
  gl_FragColor = vec4(mix(vec3(1.0), c, edge), 1.0);
}`;

export const NUMBER_VERTEX = `
attribute vec4 cell; varying vec2 vUv; varying vec3 vWorld; varying vec4 vCell;
void main() { vUv = uv; vCell = cell; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const NUMBER_FRAGMENT = `
${GARDEN}
uniform sampler2D tDigits; varying vec2 vUv; varying vec3 vWorld; varying vec4 vCell;
void main() {
  vec2 uv = (vCell.xy + vec2(vUv.x, 1.0 - vUv.y)) / vec2(10.0, 8.0);
  vec2 s = texture2D(tDigits, uv).rg; float lit = leaves(vWorld);
  vec3 ivory = vec3(1.0, 0.93, 0.78) * (0.62 + 0.95 * lit) * vCell.z;
  gl_FragColor = vec4(mix(vec3(0.05, 0.02, 0.01), ivory, s.r), max(s.r, s.g * 0.75) * vCell.w);
}`;

export const CUTOUT_VERTEX = `
varying vec2 vUv; varying vec3 vWorld; uniform vec4 uCell;
void main() { vUv = uCell.xy + uv * uCell.zw; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const CUTOUT_FRAGMENT = `
${GARDEN}
uniform sampler2D tImage; uniform float uLit, uFade; varying vec2 vUv; varying vec3 vWorld;
void main() {
  vec4 c = texture2D(tImage, vUv); if (c.a * uFade < 0.5) discard;
  gl_FragColor = vec4(c.rgb / max(c.a, 0.001) * mix(1.0, 0.5 + 1.9 * leaves(vWorld), uLit), lens(distance(cameraPosition, vWorld)));
}`;
