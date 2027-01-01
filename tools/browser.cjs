// Serves the game locally and opens it in the headless browser. Needs Playwright.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".mp3": "audio/mpeg" };

/** work(open, origin): open({ width, height, scale, settings, game, touch, hash, server }) returns a page on the start screen */
module.exports = async function withBrowser(work) {
  const server = http.createServer((q, s) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(root, p === "/" ? "index.html" : p); fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(b || ""); }); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] }); let errors = 0;
  try {
    await work(async ({ width = 412, height = 915, scale = 1, settings = {}, game = null, touch = true, hash = "", server: online = "" } = {}) => {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch }), page = await context.newPage();
      const bad = (t) => { errors++; console.log("ERROR:", t.slice(0, 1200)); }; page.on("pageerror", (e) => bad(e.stack || e.message)); page.on("console", (m) => m.type() === "error" && bad(m.text()));
      await page.addInitScript(([s, g, online]) => { window.MANCALA_SERVER = online || undefined; if (localStorage.length) return; localStorage.setItem("mancala-settings", JSON.stringify(s)); if (g) localStorage.setItem("mancala-game", JSON.stringify(g)); }, [settings, game, online]);
      await page.goto(`http://127.0.0.1:${server.address().port}/${hash}`); await page.waitForFunction(() => document.body.dataset.screen === "start" || document.body.dataset.screen === "failed", null, { timeout: 40000 }); return page;
    }, `http://127.0.0.1:${server.address().port}`);
  } finally { await browser.close(); server.close(); }
  if (errors) { console.log(`${errors} errors`); process.exitCode = 1; }
};
