import test from "node:test";
import assert from "node:assert/strict";
import { Stones } from "../src/scene/stones.js";

const FRAME = 1 / 60;
/** Way there and back: length of the path minus the distance between start and end. Rolling into place is fine, trembling is not. */
function watch(stones) {
  const tracks = stones.map((s) => ({ s, place: [[s.x, s.y, s.z]], lean: [[s.ux, s.uy, s.uz]] })), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const shake = (list) => list.slice(1).reduce((sum, p, i) => sum + far(p, list[i]), 0) - far(list[0], list.at(-1));
  return { look() { for (const t of tracks) { t.place.push([t.s.x, t.s.y, t.s.z]); t.lean.push([t.s.ux, t.s.uy, t.s.uz]); } }, result: () => ({ place: Math.max(...tracks.map((t) => shake(t.place))), lean: Math.max(...tracks.map((t) => shake(t.lean))) }) };
}
/** Drops stones one by one as in a move and watches them come to rest */
function pile(hole, count, seed) {
  const s = new Stones({}), board = Array(14).fill(0), from = (hole + 1) % 14; board[from] = count; s.set(board, seed);
  s.lift(from); for (let i = 0; i < 20; i++) s.update(FRAME);
  while (s.hand.length > 1) { s.drop(hole); for (let i = 0; i < 12; i++) s.update(FRAME); }
  for (let i = 0; i < 90; i++) s.update(FRAME);
  const lying = watch(s.holes[hole]); s.drop(hole); for (let i = 0; i < 24; i++) { s.update(FRAME); lying.look(); } // the last one lands on a calm pile. It may tip and roll itself, so only the others are watched
  const end = watch(s.holes[hole].slice(0, -1)); let rest = 0; while (s.moving && rest < 3) { s.update(FRAME); end.look(); rest += FRAME; }
  let overlap = 0; const list = s.holes[hole]; // share of the distance at which two stones would touch
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const p = list[i], q = list[j], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dy, dz), reach = (o) => { const u = (dx * o.ux + dy * o.uy + dz * o.uz) / d; return Math.sqrt(o.a ** 2 * (1 - u * u) + o.c ** 2 * u * u); }; overlap = Math.max(overlap, 1 - d / (reach(p) + reach(q))); }
  const a = lying.result(), b = end.result(); return { rest, hitPlace: a.place, hitLean: a.lean, endPlace: b.place, endLean: b.lean, overlap };
}

test("piled stones come to rest quickly and without trembling", () => {
  const worst = {};
  for (const [hole, count] of [[2, 2], [2, 5], [2, 8], [2, 13], [6, 10], [6, 30], [6, 60]]) for (let seed = 1; seed <= 5; seed++) { const r = pile(hole, count, seed); for (const k in r) worst[k] = Math.max(worst[k] || 0, r[k]); if (process.env.SHOW) console.log(hole, count, seed, Object.values(r).map((v) => v.toFixed(3)).join(" ")); }
  console.log(JSON.stringify(worst));
  // A pit has radius 1, about 40 pixels on a phone
  assert.ok(worst.rest < 2, "takes too long"); assert.ok(worst.hitPlace < 0.1 && worst.endPlace < 0.05, "stones tremble"); assert.ok(worst.hitLean < 0.3 && worst.endLean < 0.12, "stones wobble"); assert.ok(worst.overlap < 0.05, "stones overlap");
});
