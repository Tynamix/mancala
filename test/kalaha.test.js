import test from "node:test";
import assert from "node:assert/strict";
import { legalMoves, newGame, play, winner } from "../src/rules/kalaha.js";
import { _test } from "../src/ai/search.js";

const at = (board, turn = 0) => ({ version: 1, stones: 4, first: 0, turn, board, over: false });
const sum = (b) => b.reduce((x, y) => x + y, 0);

test("sowing goes counter-clockwise and into the own store", () => {
  const r = play(newGame(4), 3);
  assert.deepEqual(r.path, [4, 5, 6, 7]);
  assert.equal(r.state.turn, 1);
});
test("the last stone in the own store gives another move", () => {
  const r = play(newGame(4), 2);
  assert.equal(r.last, 6); assert.ok(r.again); assert.equal(r.state.turn, 0);
  const s = play(newGame(4, 1), 9);
  assert.equal(s.last, 13); assert.equal(s.state.turn, 1);
});
test("the opponent's store is skipped", () => {
  const r = play(at([0, 0, 0, 0, 0, 9, 0, 1, 1, 1, 1, 1, 1, 0]), 5);
  assert.deepEqual(r.path, [6, 7, 8, 9, 10, 11, 12, 0, 1]);
  const s = play(at([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 9, 0], 1), 12);
  assert.deepEqual(s.path, [13, 0, 1, 2, 3, 4, 5, 7, 8]);
});
test("capture: last stone in an empty own pit takes it and the opposite pit", () => {
  const r = play(at([1, 0, 3, 0, 0, 0, 5, 2, 2, 2, 2, 4, 2, 5]), 0);
  assert.deepEqual(r.capture, { from: [1, 11], count: 5, to: 6 });
  assert.equal(r.state.board[6], 10); assert.equal(r.state.board[1], 0); assert.equal(r.state.board[11], 0);
});
test("no capture when the opposite pit is empty, and none on the other side", () => {
  const r = play(at([1, 0, 3, 0, 0, 0, 5, 2, 2, 2, 2, 0, 2, 5]), 0);
  assert.equal(r.capture, null); assert.equal(r.state.board[1], 1);
  const s = play(at([0, 0, 0, 0, 1, 2, 5, 0, 2, 2, 2, 2, 2, 5]), 5);
  assert.equal(s.last, 7); assert.equal(s.capture, null);
});
test("a full lap of 13 stones ends in the starting pit and captures", () => {
  const r = play(at([13, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0]), 0);
  assert.equal(r.last, 0); assert.equal(r.capture.count, 3);
});
test("the game ends when a side is empty, the rest belongs to the side's owner", () => {
  const r = play(at([0, 0, 0, 0, 0, 1, 20, 3, 0, 0, 0, 2, 0, 22]), 5);
  assert.ok(r.state.over); assert.equal(r.again, false);
  assert.equal(r.state.board[6], 21); assert.equal(r.state.board[13], 27);
  assert.equal(winner(r.state), 1); assert.deepEqual(legalMoves(r.state), []);
});
test("illegal moves are refused", () => {
  assert.throws(() => play(newGame(4), 7)); assert.throws(() => play(newGame(4), 6));
  assert.throws(() => play(at([0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), 0));
});
test("random games: no stone gets lost and the fast search plays by the same rules", () => {
  for (let g = 0; g < 400; g++) {
    let s = newGame(3 + (g % 4), g % 2), n = 0;
    while (!s.over) {
      const m = legalMoves(s), pit = m[Math.floor(Math.random() * m.length)], r = play(s, pit);
      const a = new Int8Array(15), b = new Int8Array(15); a.set(s.board);
      assert.equal(_test.sow(a, b, s.turn, pit), r.again);
      assert.deepEqual([...b.slice(0, 14)], r.state.board); assert.equal(!!b[14], r.state.over);
      s = r.state; assert.equal(sum(s.board), s.stones * 12); assert.ok(++n < 500);
    }
  }
});
