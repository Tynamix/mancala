// Small screens, pause and sounds: pw tools/layout-test.cjs
const withBrowser = require("./browser.cjs");
const saved = { mode: "two", level: "easy", names: ["Maximilian", "Anna"], state: { version: 1, stones: 4, first: 0, turn: 0, over: false, board: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0] } };
withBrowser(async (open) => {
  const page = await open({ settings: { mode: "two", names: ["Maximilian", "Anna"] }, game: saved }); let bad = 0;
  // Untouched page: the picture must appear and move on its own
  const grows = (from) => page.waitForFunction((t) => mancala.stage.time > t && mancala.stage.time, from, { timeout: 12000 }).then((h) => h.jsonValue(), () => null);
  const t0 = await grows(0), t1 = t0 && await grows(t0), t2 = t1 && await grows(t1); console.log("idle picture", t2 ? "ok" : "BAD", t0, t1, t2); if (!t2) bad++;
  await page.evaluate(() => { const s = mancala.stage; s.fixed = true; s.speed = 6; s.lens.render = () => {}; s.stones.lightScene.visible = false; });
  for (const kind of ["local", "entry", "alone", "both"]) {
  await page.evaluate((kind) => { // the online panels without a server
    const { net } = mancala, me = { id: 1, type: "human", name: "Maximilian", here: true }; if (kind === "entry") document.querySelectorAll("#start .choice input")[2].click(); if (kind === "alone") { net.connection = { end() {}, send() {} }; }
    if (kind === "alone" || kind === "both") net.receive({ t: "room", code: "WWWWW", me: 1, host: 1, running: false, nr: 0, settings: { stones: 4 }, seats: kind === "both" ? [me, { ...me, id: 2, name: "Maximiliane" }] : [me] });
  }, kind);
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [568, 320], [667, 375], [844, 390], [820, 1180], [1280, 720]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const s = document.getElementById("start"), b = s.querySelector(".main").getBoundingClientRect(), box = s.getBoundingClientRect(), h1 = document.querySelector("h1").getBoundingClientRect(); return { scrolls: s.scrollHeight - s.clientHeight, wide: s.scrollWidth - s.clientWidth, button: b.bottom <= Math.min(innerHeight, box.bottom), cut: [...s.querySelectorAll("span,button")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), title: h1.bottom < box.top || h1.right < box.left }; });
    const ok = r.button && r.wide <= 0 && !r.cut.length; if (!ok) bad++; console.log(ok ? "ok " : "BAD", kind, `${width}x${height}`, JSON.stringify(r));
  } }
  await page.evaluate(() => { mancala.net.end(); document.querySelectorAll("#start .choice input")[1].click(); });
  await page.setViewportSize({ width: 412, height: 915 }); await page.click("#start .main"); await page.waitForFunction(() => mancala.view.input); await page.evaluate(() => { mancala.view.input.play(5); document.getElementById("menu").click(); }); await page.waitForTimeout(80);
  const look = () => page.evaluate(() => String(mancala.stage.stones.holes.map((h) => h.length))), a = await look(); await page.waitForTimeout(500); const b = await look(); await page.evaluate(() => document.getElementById("dialog").close()); await page.waitForTimeout(900); const c = await look();
  console.log("pause", a === b && b !== c ? "ok" : "BAD", a, b, c); if (a !== b || b === c) bad++;
  // A gust: the petal crosses the picture from left to right and is gone afterwards
  const wind = await page.evaluate(async () => { const s = mancala.stage, path = []; s.clearPetals(); s.blow(); const p = s.petals[0].m, count = s.petals.length; while (s.petals.some((q) => q.blown)) { path.push(p.position.clone().project(s.camera).x); await new Promise(requestAnimationFrame); } return { count, left: path[1], right: path.at(-1), gone: !s.petals.length && !p.parent }; });
  const blown = wind.count === 1 && wind.left < -1 && wind.right > 1 && wind.gone; console.log("petal", blown ? "ok" : "BAD", JSON.stringify(wind)); if (!blown) bad++;
  const sounds = await page.evaluate(async () => { const ctx = new OfflineAudioContext(1, 1, 44100), out = []; for (const n of ["drop1", "drop2", "drop3", "drop4", "scoop1", "scoop2", "pour1", "pour2", "again", "win", "garden", "chime1", "chime2", "chime3", "breeze1", "breeze2"]) { const d = await ctx.decodeAudioData(await (await fetch(`/assets/sounds/${n}.mp3`)).arrayBuffer()), x = d.getChannelData(0); let p = 0, i = 0; for (const v of x) p = Math.max(p, Math.abs(v)); while (Math.abs(x[i]) < p * 0.08) i++; out.push(`${n} ${d.duration.toFixed(2)}s peak ${p.toFixed(2)} begins ${(i / 44100).toFixed(3)}`); } return out; });
  console.log(sounds.join("\n")); if (bad) process.exitCode = 1;
});
