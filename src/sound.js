// Recorded glass, wood and garden. Nothing plays before the first tap, browsers insist on that.
import { settings } from "./storage.js";

const FILES = { drop: ["drop1", "drop2", "drop3", "drop4"], scoop: ["scoop1", "scoop2"], pour: ["pour1", "pour2"], again: ["again"], win: ["win"], chime: ["chime1", "chime2", "chime3"], breeze: ["breeze1", "breeze2"] };
const VOLUME = { drop: 0.5, scoop: 0.32, pour: 0.55, again: 0.4, win: 0.6, chime: 0.16, breeze: 0.3 };
const SWITCH = { chime: "chime", breeze: "garden" }; // setting that turns a sound off, otherwise "sounds"
let ctx = null, out = null, ambience = null, latest = 0;
const clips = {};

async function load(name) {
  const data = await (await fetch(new URL(`../assets/sounds/${name}.mp3`, import.meta.url))).arrayBuffer(), buffer = await ctx.decodeAudioData(data), x = buffer.getChannelData(0);
  let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  let start = 0; while (start < x.length && Math.abs(x[start]) < peak * 0.08) start++;
  return { buffer, gain: 1 / Math.max(peak, 0.05), start: Math.max(0, start / buffer.sampleRate - 0.004) }; // recordings begin at different times and levels
}
export function wake() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
      for (const [kind, names] of Object.entries(FILES)) { clips[kind] = []; for (const n of names) load(n).then((c) => clips[kind].push(c), () => {}); }
      load("garden").then((c) => {
        const s = ctx.createBufferSource(); ambience = ctx.createGain(); ambience.gain.value = 0; s.buffer = c.buffer; s.loop = true; s.loopStart = 0.06; s.loopEnd = c.buffer.duration - 0.06; ambience.level = 0.16 * c.gain;
        s.connect(ambience).connect(ctx.destination); s.start(0, 0.06); refresh();
      }, () => {});
    }
    if (ctx.state !== "running") ctx.resume();
  } catch { /* sound is a bonus */ }
}
/** Applies the settings to the birds in the background */
export function refresh() { if (ambience) ambience.gain.setTargetAtTime(settings.garden && !document.hidden ? ambience.level : 0, ctx.currentTime, 0.6); }
document.addEventListener("visibilitychange", () => { refresh(); if (ctx) document.hidden ? setTimeout(() => document.hidden && ctx.suspend(), 900) : ctx.resume(); });

export function play(kind, volume = 1, { skip = 0, fade = 0 } = {}) {
  const list = clips[kind]; if (!settings[SWITCH[kind] || "sounds"] || document.hidden || !list?.length || ctx.state !== "running") return;
  if (kind === "drop") { if (ctx.currentTime - latest < 0.03) return; latest = ctx.currentTime; }
  const c = list[Math.floor(Math.random() * list.length)], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = c.buffer; g.gain.value = VOLUME[kind] * volume * c.gain;
  if (kind === "drop" || kind === "scoop") s.playbackRate.value = 0.92 + Math.random() * 0.22;
  if (fade) { const level = g.gain.value, t = ctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + fade); }
  s.connect(g).connect(out); s.start(0, c.start + skip);
}

/** Leaves rustle with a gust; a stronger one also touches the wind chime, a moment later */
export function blow(power) { play("breeze", 0.4 + power * 0.6, { skip: 1.8, fade: 1.2 }); if (power > 0.55) setTimeout(() => play("chime", power), 900 + Math.random() * 900); }
