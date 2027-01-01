// Two phones play online in the browser with real taps: pw tools/net-play.cjs
// Entrance, room, reload, dead zone, lock screen, another game, leaving and coming back.
const assert = require("node:assert/strict"), withBrowser = require("./browser.cjs"), { startServer } = require("./server.cjs");
withBrowser(async (open, origin) => {
  const server = await startServer(origin), begun = Date.now();
  const swift = async (p) => { await p.waitForFunction(() => window.mancala); return p.evaluate(() => { const s = mancala.stage; s.fixed = true; s.speed = 8; s.lens.render = () => {}; s.stones.lightScene.visible = false; }); };
  const phone = async (o) => { const p = await open({ width: 360, height: 673, server: server.address, ...o }); p.setDefaultTimeout(12000); await swift(p); return p; };
  const until = (p, f, arg) => p.waitForFunction(f, arg), main = (p) => p.locator("#start .main"), calm = (p) => until(p, () => mancala.net.game?.idle && !mancala.net.game.queue.length || mancala.net.game?.ended);
  const facts = (p) => p.evaluate(() => { const g = mancala.net.game, { stones } = mancala.stage; return { nr: g.nr, board: String(g.state.board), seen: String(stones.holes.map((h) => h.length)), turn: g.state.turn, mine: g.state.turn === g.me && !!mancala.view.input, over: !!g.ended }; });
  try {
    const kim = await phone(); await kim.tap("label:has-text('Online')"); assert.ok(await main(kim).isDisabled()); await kim.fill("[aria-label='Dein Name']", "Kim"); assert.ok(await main(kim).isEnabled());
    await main(kim).tap(); await kim.waitForSelector(".invite"); const code = await kim.textContent(".invite b"); assert.ok(await main(kim).isDisabled());
    const alex = await phone({ hash: `#raum=${code}`, width: 844, height: 390 }); assert.match(await alex.textContent("#start"), new RegExp(`eingeladen in den Raum ${code}`)); await alex.fill("[aria-label='Dein Name']", "Alex"); await main(alex).tap();
    await until(kim, () => document.querySelector(".rival b")?.textContent === "Alex"); await kim.tap("label:has-text('3')"); await until(alex, () => mancala.net.room?.settings.stones === 3); assert.ok(await alex.isDisabled("label:has-text('5') input")); assert.ok(await main(alex).isDisabled());
    await kim.fill("[aria-label='Dein Name']", "Kimi"); await until(alex, () => document.querySelector(".rival b").textContent === "Kimi");
    await main(kim).tap(); const both = [kim, alex]; for (const p of both) await calm(p);
    const game = async (extras) => {
      for (let moves = 0; ; moves++) {
        for (const p of both) await calm(p); let [a, b] = await Promise.all(both.map(facts)); for (let i = 0; i < 200 && a.nr !== b.nr; i++) { await kim.waitForTimeout(25); [a, b] = await Promise.all(both.map(facts)); } for (const p of both) await calm(p); [a, b] = await Promise.all(both.map(facts));
        assert.equal(a.board, b.board); assert.equal(a.seen, a.board); assert.equal(b.seen, b.board); if (a.over) { assert.ok(b.over); return moves; } assert.equal(a.mine, !b.mine, "exactly one is on turn");
        const p = a.mine ? kim : alex, other = a.mine ? alex : kim;
        if (extras && moves === 2) { await other.reload(); await swift(other); await calm(other); assert.equal((await facts(other)).board, a.board); console.log("reloaded, back in the game"); }
        if (extras && moves === 3) { await p.evaluate(() => { const c = mancala.net.connection; c.attempt = 2; c.ws.close(); c.broken(); }); assert.ok(await p.evaluate(() => document.body.classList.contains("offline"))); }
        const [x, y] = await p.evaluate(() => { const g = mancala.net.game, l = [0, 1, 2, 3, 4, 5].map((i) => i + g.me * 7).filter((i) => g.state.board[i]), i = l[Math.floor(Math.random() * l.length)]; return mancala.stage.toPixel((i < 7 ? 1 : -1) * (i % 7 - 2.5) * 2.3, 0, (i < 7 ? 1 : -1) * 1.76); });
        assert.ok(y > (await p.evaluate(() => innerHeight)) / 2 || (await p.evaluate(() => innerHeight > innerWidth)), "own pits are near");
        if (extras && moves === 3) { await p.touchscreen.tap(x, y); assert.equal((await facts(p)).board, a.board, "no move without a connection"); await until(p, () => mancala.net.up && !document.body.classList.contains("offline")); console.log("dead zone survived"); }
        if (extras && moves === 4) {
          const hide = (v) => other.evaluate((v) => { Object.defineProperty(document, "hidden", { value: v, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, v);
          await hide(true); await until(p, () => /offline/.test([...document.querySelectorAll(".plate small")].map((e) => e.textContent).join()) || !mancala.net.game.rival.here); await p.touchscreen.tap(x, y); await calm(p); await hide(false); await calm(other); console.log("lock screen survived"); continue;
        }
        await p.touchscreen.tap(x, y); await until(p, (nr) => mancala.net.game.nr > nr, a.nr);
      }
    };
    console.log("first game:", await game(true), "moves"); for (const p of both) await p.waitForSelector("#result .main"); const first = await kim.evaluate(() => mancala.net.game.state.first), titles = await Promise.all(both.map((p) => p.textContent("#result h2"))); console.log(titles);
    await kim.click("#result .main"); await until(alex, () => /Kimi möchte noch eine Partie/.test(document.getElementById("result").textContent)); assert.match(await kim.textContent("#result"), /Warte auf Alex/); await alex.click("#result .main");
    for (const p of both) { await until(p, (f) => mancala.net.game.state.first === 1 - f && !mancala.net.game.ended, first); await calm(p); } console.log("second game:", await game(false), "moves");
    await kim.click("#result button:not(.main)"); await kim.waitForSelector(".seats"); await alex.click("#result .main"); await until(kim, () => /möchte noch eine Partie/.test(document.getElementById("start").textContent)); await main(kim).tap(); for (const p of both) await calm(p); console.log("third game from the room");
    await alex.click("#menu"); await alex.click("text=Partie verlassen"); await alex.waitForSelector(`text=Zurück in den Raum ${code}`); await until(kim, () => !mancala.net.game.rival.here); await alex.click(`text=Zurück in den Raum ${code}`); await calm(alex); await until(kim, () => mancala.net.game.rival.here); console.log("left and came back");
    await alex.evaluate(() => mancala.net.leave()); await kim.evaluate(() => mancala.net.leave()); await kim.tap("label:has-text('Computer')"); assert.ok(await main(kim).isVisible()); console.log(`all good, ${Math.round((Date.now() - begun) / 1000)} s`);
  } finally { await server.stop(); }
});
