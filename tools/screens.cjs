// Pictures of the start screen and a running game: pw tools/screens.cjs <folder> [start|game|flat|turn|menu|end]... [landscape]
const withBrowser = require("./browser.cjs"), path = require("path");
const [folder = ".", ...wanted] = process.argv.slice(2), wide = wanted.includes("landscape");
const board = [2, 0, 7, 1, 8, 3, 6, 0, 5, 3, 2, 1, 4, 6], saved = (mode, turn = 0) => ({ mode, level: "easy", names: ["Anna", "Ben"], state: { version: 1, stones: 4, first: 0, turn, over: false, board } });
withBrowser(async (open) => {
  for (const kind of wanted.filter((k) => k !== "landscape")) {
    const size = wide ? { width: 915, height: 412 } : { width: 412, height: 915 }, two = kind === "flat" || kind === "turn";
    const page = await open({ ...size, scale: 1.5, settings: { mode: two ? "two" : "computer", seating: two ? kind : "flat", names: ["Anna", "Ben"] }, game: kind === "start" ? null : kind === "end" ? { ...saved("computer"), state: { ...saved("computer").state, board: [0, 0, 0, 0, 0, 1, 26, 3, 0, 0, 2, 0, 0, 16] } } : saved(two ? "two" : "computer", kind === "turn" ? 1 : 0) });
    await page.evaluate(() => { const s = mancala.stage; s.fixed = s.calm = true; s.speed = 3; s.quality = 0.12; s.maxStep = 0.3; s.resize(); }); // small while waiting, this browser has no graphics card
    if (kind !== "start") { await page.click("#start .main"); await page.waitForFunction(() => mancala.view.input, null, { timeout: 20000 }); }
    if (kind === "menu") await page.click("#menu");
    if (kind === "game") await page.evaluate(() => mancala.view.input.preview(2));
    if (kind === "end") { await page.evaluate(() => mancala.view.input.play(5)); await page.waitForSelector("#result:not([hidden])", { timeout: 40000 }); }
    await page.waitForTimeout(kind === "end" ? 1500 : 900); await page.evaluate(() => { const s = mancala.stage; s.quality = 1; s.resize(); s.last = performance.now() - 50; s.frame(performance.now()); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(folder, `${kind}${wide ? "-wide" : ""}.png`) }); await page.context().close(); console.log(kind);
  }
});
