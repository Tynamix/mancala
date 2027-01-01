// Room for two, without network: every phone must always know what the server knows
import test from "node:test";
import assert from "node:assert/strict";
import { LIMIT } from "../server/room.js";
import { MancalaRoom } from "../server/mancala-room.js";
import { legalMoves, play } from "../src/rules/kalaha.js";

function table(seed = 1) {
  let clock = 1e6, n = seed; const random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, phones = {};
  const options = { now: () => clock, random, send: (id, m) => { const p = phones[id] ??= { states: [], errors: [] }; m = JSON.parse(JSON.stringify(m)); if (m.t === "room") { p.room = m; p.again = []; } if (m.t === "again") p.again = m.ids; if (m.t === "error") p.errors.push(m.kind); if (m.t === "state") {
    if (m.event && p.S) assert.deepEqual(play(p.S, m.event.pit).state, m.S, "a phone can replay every move"); p.states.push(m); p.S = m.S; p.nr = m.nr; p.me = m.me; } } };
  let room = new MancalaRoom(MancalaRoom.create("TESTE", clock), options);
  return {
    phones, random, get room() { return room; }, get d() { return room.d; },
    wait(ms) { clock += ms; room.wake(); }, restart() { room = new MancalaRoom(JSON.parse(JSON.stringify(room.d)), options); },
    join: (name) => room.join("key-of-" + name, name),
    move(id, pit) { const p = phones[id]; p.S = play(p.S, pit).state; room.receive(id, { t: "move", nr: ++p.nr, pit }); },
    playOn(until = () => false) { while (room.d.running && !until()) { const id = room.d.players[room.d.S.turn], l = legalMoves(room.d.S); this.move(id, l[Math.floor(random() * l.length)]); assert.deepEqual(phones[id].S, room.d.S); } },
  };
}
const begun = (seed) => { const t = table(seed); t.join("Kim"); t.join("Alex"); t.room.receive(1, { t: "start" }); return t; };

test("a room holds two, the host chooses the stones, nobody gets in later", () => {
  const t = table(); t.join("Kim"); t.room.receive(1, { t: "start" }); assert.equal(t.d.running, false); t.room.receive(1, { t: "computer" }); assert.equal(t.d.seats.length, 1);
  t.join("Alex"); assert.deepEqual(t.join("Toni"), { error: "full" });
  t.room.receive(2, { t: "settings", stones: 6 }); assert.equal(t.d.settings.stones, 4); for (const stones of [7, 2, "5", null]) t.room.receive(1, { t: "settings", stones }); assert.equal(t.d.settings.stones, 4); t.room.receive(1, { t: "settings", stones: 5 }); assert.equal(t.phones[2].room.settings.stones, 5);
  t.room.receive(2, { t: "start" }); assert.equal(t.d.running, false); t.room.receive(1, { t: "start" }); assert.equal(t.d.running, true); assert.equal(t.phones[2].S.board[0], 5); assert.deepEqual([t.phones[1].me, t.phones[2].me], [0, 1]); assert.deepEqual(t.join("Toni"), { error: "running" });
});
test("whole games, with restarts of the server, and another one with the other player beginning", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const t = begun(seed), first = t.d.S.first; t.playOn(() => t.random() < 0.1); t.restart(); t.playOn(); assert.ok(t.d.S.over); assert.deepEqual(t.phones[1].S, t.phones[2].S); assert.equal(t.phones[1].room.running, false);
    t.room.receive(2, { t: "again" }); assert.deepEqual(t.phones[1].again, [2]); assert.equal(t.d.running, false); t.room.receive(2, { t: "again" }); assert.equal(t.d.running, false);
    t.room.receive(1, { t: "again" }); assert.equal(t.d.running, true); assert.equal(t.d.S.first, 1 - first); assert.equal(t.phones[2].states.at(-1).fresh, true); t.playOn();
  }
});
test("forbidden, doubled and foreign moves change nothing and bring the real state", () => {
  const t = begun(), turn = t.d.S.turn, me = t.d.players[turn], other = 3 - me, before = JSON.stringify(t.d.S), { nr } = t.d;
  for (const [id, m] of [[other, { nr: nr + 1, pit: (1 - turn) * 7 }], [me, { nr: nr + 1, pit: (1 - turn) * 7 }], [me, { nr: nr + 1, pit: 6 }], [me, { nr, pit: turn * 7 }], [me, { nr: nr + 1, pit: "0" }], [me, { nr: nr + 1 }]]) { t.room.receive(id, { t: "move", ...m }); assert.equal(JSON.stringify(t.d.S), before); assert.equal(t.phones[id].states.at(-1).forced, true); }
});
test("the computer fills in after a while, and only until the person is back", () => {
  const t = begun(), turn = t.d.S.turn, gone = t.d.players[turn], here = 3 - gone; t.room.leave(gone); assert.equal(t.phones[here].room.seats[turn].here, false);
  t.wait(LIMIT.substitute - 1); assert.equal(t.d.S.turn, turn); t.wait(1); assert.equal(t.d.players[t.d.S.turn], here); assert.equal(t.phones[here].room.seats[turn].substituted, true); assert.deepEqual(t.phones[here].S, t.d.S);
  t.room.receive(gone, { t: "here" }); assert.deepEqual(t.phones[gone].S, t.d.S); assert.equal(t.d.seats[turn].substituted, false); t.playOn();
  t.room.receive(1, { t: "again" }); t.room.receive(2, { t: "again" }); t.room.receive(1, { t: "bye" }); while (t.d.running) { const l = legalMoves(t.d.S); assert.equal(t.d.players[t.d.S.turn], 2); t.move(2, l[0]); } assert.ok(t.phones[2].S.over, "after someone has left, the game can be finished");
});
test("nobody there: the game waits. Back after the end: the result is still shown", () => {
  const t = begun(); t.room.leave(1); t.room.leave(2); const before = JSON.stringify(t.d.S); t.wait(3600e3); assert.equal(JSON.stringify(t.d.S), before); t.join("Kim"); t.join("Alex"); t.playOn(() => legalMoves(t.d.S).some((p) => play(t.d.S, p).state.over));
  if (t.d.running) { const me = t.d.players[t.d.S.turn], other = 3 - me; t.room.leave(other); t.move(me, legalMoves(t.d.S).find((p) => play(t.d.S, p).state.over)); assert.equal(t.phones[other].S.over, false); t.room.receive(other, { t: "here" }); assert.equal(t.phones[other].S.over, true); assert.equal(t.phones[other].room.running, false); }
  t.room.receive(1, { t: "again" }); t.room.receive(1, { t: "bye" }); assert.equal(t.phones[2].room.seats.length, 1); assert.deepEqual(t.d.again, []); t.join("Toni"); assert.equal(t.phones[3].states.length, 0, "someone new does not get the old result"); t.room.receive(2, { t: "start" }); assert.equal(t.phones[3].me, 1); assert.equal(t.phones[2].me, 0); t.playOn();
  t.wait(LIMIT.remove); assert.equal(t.room.expired, true);
});
