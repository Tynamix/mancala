// Is the display kept on during a game, and only then? pw tools/awake-test.cjs
const withBrowser = require("./browser.cjs");
withBrowser(async (open) => {
  const page = await open({ settings: { mode: "two", seating: "flat" } }); let bad = 0;
  await page.evaluate(() => {
    const s = mancala.stage; s.fixed = true; s.speed = 6; s.lens.render = () => {}; s.stones.lightScene.visible = false; window.locks = new Set(); window.hurry = false; let hidden = false;
    navigator.wakeLock.request = async () => { await new Promise((r) => later(r, 20)); const l = { released: false, async release() { l.released = true; locks.delete(l); } }; locks.add(l); return l; };
    const later = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => later(f, hurry && ms >= 6e5 ? 100 : ms, ...a); // ten minutes pass quickly
    Object.defineProperty(document, "hidden", { get: () => hidden }); window.hide = (v) => { hidden = v; if (v) for (const l of [...locks]) l.release(); document.dispatchEvent(new Event("visibilitychange")); };
  });
  const check = async (what, on) => { await page.waitForTimeout(250); const n = await page.evaluate(() => locks.size), ok = n === (on ? 1 : 0); if (!ok) bad++; console.log(ok ? "ok " : "BAD", what, n); };
  const flip = () => page.locator(".toggle", { hasText: "Display anlassen" }).click(), close = () => page.click("#dialog .close");
  await check("start screen: off", false);
  await page.click("#start .main"); await check("game: on", true);
  await page.evaluate(() => hide(true)); await check("other app in front: off", false);
  await page.evaluate(() => hide(false)); await check("back again: on", true);
  await page.click("#menu"); await flip(); await check("option off: off", false); await close(); await page.touchscreen.tap(200, 450); await check("touch with option off: off", false);
  await page.click("#menu"); await flip(); await check("option on: on", true); await close();
  await page.evaluate(() => { hurry = true; }); await page.touchscreen.tap(200, 40); await page.waitForTimeout(150); await check("long without a touch: off", false);
  await page.evaluate(() => { hurry = false; }); await page.touchscreen.tap(200, 40); await check("next touch: on", true);
  await page.click("#menu"); await page.click("text=Zum Start"); await check("back on the start screen: off", false);
  if (bad) process.exitCode = 1;
});
