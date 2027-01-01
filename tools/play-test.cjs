// Plays a whole game with real taps and compares board and picture after every move.
// pw tools/play-test.cjs <computer|flat|turn> [easy|medium|hard] [landscape]
const withBrowser = require("./browser.cjs");
const [kind = "computer", level = "easy", shape] = process.argv.slice(2), two = kind !== "computer";
withBrowser(async (open) => {
  const begun = Date.now(), size = shape === "landscape" ? { width: 915, height: 412 } : {};
  const page = await open({ ...size, settings: { mode: two ? "two" : "computer", seating: two ? kind : "flat", level, tempo: "brisk", stones: 3, names: ["Anna", ""] } });
  await page.evaluate(() => { const s = mancala.stage; s.fixed = true; s.speed = 6; s.lens.render = () => {}; s.stones.lightScene.visible = false; }); // the course counts here, tools/screens.cjs looks at the picture
  await page.click("#start .main"); let moves = 0, reloaded = false, held = 0;
  const ready = () => page.waitForFunction(() => mancala.view.input || !document.getElementById("result").hidden, null, { timeout: 30000 });
  for (;;) {
    await ready();
    const s = await page.evaluate(() => {
      const { game, stage, view } = mancala, b = game.state.board, seen = stage.stones.holes.map((h) => h.length), bad = stage.stones.all.filter((x) => !Number.isFinite(x.x + x.y + x.z) || x.y < -1.1 || x.y > 1.2).length;
      if (view.input === null) return { over: true, same: String(b) === String(seen), bad, title: document.querySelector("#result h2").textContent, text: document.querySelector("#result p").textContent, board: b };
      const pits = [0, 1, 2, 3, 4, 5].map((i) => i + game.state.turn * 7).filter((i) => b[i]), pit = pits[Math.floor(Math.random() * pits.length)];
      const spot = (i) => { const k = i % 7 - 2.5, side = i < 7 ? 1 : -1; return stage.toPixel(side * k * 2.3, 0, side * 1.76); };
      return { same: String(b) === String(seen), bad, board: b, pit, turn: game.state.turn, at: spot(pit), labels: stage.labels.map((l) => l.value).filter((_, i) => i % 7 !== 6).join() === b.filter((_, i) => i % 7 !== 6).join() };
    });
    if (!s.same || s.bad || s.labels === false) throw new Error(`Board and picture differ: ${JSON.stringify(s)}`);
    if (s.over) { console.log(`${kind}: ${moves} moves, ${held} held, "${s.title}", ${s.text}, ${Math.round((Date.now() - begun) / 1000)} s`); break; }
    if (moves === 6 && !reloaded) { // closing the page must not lose the game
      reloaded = true; await page.reload(); await page.waitForFunction(() => window.mancala && document.body.dataset.screen === "start", null, { timeout: 30000 }); await page.evaluate(() => { const t = mancala.stage; t.fixed = true; t.speed = 6; t.lens.render = () => {}; t.stones.lightScene.visible = false; });
      await page.click("#start .main"); await ready(); const after = await page.evaluate(() => mancala.game.state.board); if (String(after) !== String(s.board)) throw new Error("The game was lost after a reload"); continue;
    }
    const before = String(s.board), [x, y] = s.at;
    if (moves % 5 === 2) { // holding a finger down only shows the move, the tap afterwards plays it
      const cdp = await page.context().newCDPSession(page), finger = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints }), lights = () => page.evaluate(() => mancala.stage.glow.filter((g) => !g.pulse && g.goal.r + g.goal.g + g.goal.b > 0).length);
      await finger("touchStart", [{ x, y }]); await page.waitForTimeout(450); held++; if (await lights() < 2) throw new Error("No preview while holding");
      await finger("touchEnd", []); await page.waitForTimeout(250); if (await page.evaluate(() => String(mancala.game.state.board)) !== before) throw new Error("Releasing after the preview played the move"); if (await lights()) throw new Error("The preview stays after releasing");
      if (held % 2) { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(400); await page.mouse.up(); } else await page.touchscreen.tap(x, y); // a mouse click plays, however long it takes
    } else await page.touchscreen.tap(x, y);
    await page.waitForFunction((b) => String(mancala.game.state.board) !== b, before, { timeout: 5000 }).catch(async () => { throw new Error(`Tap on pit ${s.pit} at ${x},${y} after ${moves} moves did nothing: ${JSON.stringify(await page.evaluate(([x, y]) => ({ hit: mancala.stage.holeAt(x, y), element: document.elementFromPoint(x, y)?.outerHTML.slice(0, 80), input: !!mancala.view.input, turn: mancala.game.state.turn, board: mancala.game.state.board, screen: document.body.dataset.screen }), [x, y]))}`); }); moves++;
  }
});
