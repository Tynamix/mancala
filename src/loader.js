// First file of the page: fetches everything else and shows how far it is.
const $ = (id) => document.getElementById(id);
const IMAGES = { walnut: 399, table: 587, garden: 908, gobo: 21, branch: 149, bouquet: 143, litter: 21 }; // KB, in case the server does not tell
const SHARE = { images: 62, code: 13, stage: 25 }, progress = {};
function report(part, value = 1) {
  progress[part] = Math.max(progress[part] || 0, Math.min(1, value)); const p = Math.round(Object.keys(SHARE).reduce((a, k) => a + SHARE[k] * (progress[k] || 0), 0));
  document.body.style.setProperty("--loaded", p / 100); $("bar").setAttribute("aria-valuenow", p); $("bar").querySelectorAll("i").forEach((e, i) => e.classList.toggle("on", p >= (i + 1) * 100 / 6 - 8));
}
/** Lets the browser paint before the next heavy step */
const breathe = () => (document.hidden ? null : new Promise((done) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); })));

async function loadImages() {
  const total = Object.values(IMAGES).reduce((a, b) => a + b) * 1024, images = {}; let got = 0;
  await Promise.all(Object.keys(IMAGES).map(async (name) => {
    const r = await fetch(new URL(`../assets/${name}.webp`, import.meta.url)); if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const parts = []; for (const reader = r.body.getReader(); ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; report("images", got / total); }
    images[name] = await createImageBitmap(new Blob(parts, { type: "image/webp" }), { premultiplyAlpha: "none" });
  }));
  report("images"); return images;
}

$("retry").onclick = () => location.reload();
try {
  const test = document.createElement("canvas").getContext("webgl2"); if (!test) { document.body.dataset.screen = "unsupported"; throw new Error("WebGL2 is missing"); } test.getExtension("WEBGL_lose_context")?.loseContext();
  const [images, { run }] = await Promise.all([loadImages(), import("./main.js"), document.fonts.load("800 60px Figtree").catch(() => {})]);
  report("code"); await breathe(); await run({ images, report: (v) => report("stage", v), breathe });
} catch (e) { console.error(e); if (document.body.dataset.screen !== "unsupported") document.body.dataset.screen = "failed"; }
