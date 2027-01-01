// Plays over the network against the real server, without a picture: node tools/net-test.cjs
// Against the server on the internet: ADDRESS=https://… NODE_USE_ENV_PROXY=1 node tools/net-test.cjs
const assert = require("node:assert/strict"), path = require("path"), { pathToFileURL } = require("url"), { startServer } = require("./server.cjs");
const ORIGIN = process.env.ADDRESS ? "https://mancala.gh.implement.software" : "https://allowed.test", wait = (ms) => new Promise((f) => setTimeout(f, ms));
(async () => {
  const { legalMoves, play } = await import(pathToFileURL(path.join(__dirname, "../src/rules/kalaha.js")).href);
  const s = process.env.ADDRESS ? { address: process.env.ADDRESS, stop() {} } : await startServer(), ws = s.address.replace("http", "ws");
  const dial = (p, headers = { Origin: ORIGIN }) => new Promise((f) => { const w = new WebSocket(ws + p, { headers }); w.onopen = () => f(w); w.onerror = () => f(null); });
  class Phone {
    constructor(name) { this.name = name; this.key = "secret-key-of-" + name; this.errors = []; this.moves = 0; this.limit = Infinity; }
    async connect(p) {
      const w = this.w = await dial(p); assert.ok(w, "connection"); this.closed = 0;
      w.onmessage = ({ data }) => { if (data === "pong") this.pong = true; else this.receive(JSON.parse(data)); }; w.onclose = (e) => { if (this.w === w) this.closed = e.code; };
      this.say({ t: "hello", key: this.key, name: this.name }); return this;
    }
    say(m) { this.w?.send(JSON.stringify(m)); }
    receive(m) {
      if (m.t === "room") this.room = m; if (m.t === "error") this.errors.push(m.kind); if (m.t !== "state") return;
      if (m.event && this.S && m.nr === this.nr + 1) assert.deepEqual(play(this.S, m.event.pit).state, m.S); if (m.forced) this.forced = true; this.S = m.S; this.nr = m.nr; this.me = m.me; this.go();
    }
    go() { while (this.S && !this.S.over && this.S.turn === this.me && this.moves < this.limit) { const l = legalMoves(this.S), pit = l[Math.floor(Math.random() * l.length)]; this.S = play(this.S, pit).state; this.moves++; this.say({ t: "move", nr: ++this.nr, pit }); } }
  }
  const until = async (f, what) => { for (let i = 0; i < 400; i++) { if (f()) return; await wait(25); } throw new Error("Takes too long: " + what); };
  try {
    assert.equal(await dial("/new", { Origin: "https://strange.test" }), null, "strange page turned away"); assert.equal(await dial("/new", {}), null); assert.equal(await (await fetch(s.address)).text(), "Mancala: Der Server läuft.");
    const wrong = await new Phone("Kim").connect("/room/ZZZZZ"); await until(() => wrong.closed, "unknown room"); assert.deepEqual([wrong.errors, wrong.closed], [["unknown"], 4004]);
    const kim = await new Phone("Kim").connect("/new"); await until(() => kim.room, "room"); const { code } = kim.room; assert.match(code, /^[A-Z]{5}$/);
    const alex = await new Phone("Alex").connect("/room/" + code.toLowerCase()); await until(() => kim.room.seats.length === 2, "both in");
    const toni = await new Phone("Toni").connect("/room/" + code); await until(() => toni.closed, "third one"); assert.deepEqual(toni.errors, ["full"]);
    kim.say({ t: "settings", stones: 6 }); await until(() => alex.room.settings.stones === 6, "settings"); kim.w.send("ping"); await until(() => kim.pong, "sign of life"); kim.w.send("no json"); kim.w.send("x".repeat(5000)); kim.say({ t: "computer" });
    alex.limit = 2; kim.say({ t: "start" }); await until(() => alex.moves === 2 && alex.S.turn === alex.me, "first moves"); alex.say({ t: "move", nr: alex.nr + 1, pit: 6 }); await until(() => alex.forced, "forbidden move");
    alex.w.close(); await until(() => !kim.room.seats[1].here, "absence"); alex.limit = Infinity; await alex.connect("/room/" + code); await until(() => kim.S.over && alex.S.over && !kim.room.running, "end"); assert.deepEqual(kim.S, alex.S);
    const first = kim.S.first; kim.say({ t: "again" }); alex.say({ t: "again" }); await until(() => kim.S.first === 1 - first && kim.S.over && alex.S.over && !alex.room.running, "another game"); assert.deepEqual(kim.S, alex.S);
    const old = alex.w, second = new Phone("Alex"); alex.w = null; await second.connect("/room/" + code); await until(() => old.readyState === 3, "old window closed"); assert.ok(alex.errors.includes("elsewhere"));
    for (const p of [kim, second]) p.say({ t: "bye" }); await until(() => kim.closed && second.closed, "goodbye"); const gone = await new Phone("Kim").connect("/room/" + code); await until(() => gone.closed, "room deleted"); assert.deepEqual(gone.errors, ["unknown"]);
    console.log(`All good, ${kim.moves + alex.moves} moves`);
  } finally { await s.stop(); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
