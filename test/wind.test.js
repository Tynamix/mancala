import test from "node:test";
import assert from "node:assert/strict";
import { Wind } from "../src/scene/wind.js";

test("gusts come now and then, without jumps, with calm in between", () => {
  const w = new Wind(), dt = 1 / 30; let gusts = 0, windy = 0, jump = 0, last = w.strength, first = 0; w.onGust = () => { gusts++; };
  for (let t = 0; t < 1800; t += dt) { w.update(dt); if (gusts && !first) first = t; if (w.strength > 0.3) windy += dt; jump = Math.max(jump, Math.abs(w.strength - last)); last = w.strength; assert.ok(w.strength >= 0 && w.strength <= 1.001); }
  assert.ok(first < 10); assert.ok(gusts > 40 && gusts < 95, `${gusts} gusts in half an hour`); assert.ok(windy / 1800 < 0.3, `windy for ${windy} s`); assert.ok(jump < 0.06, `jumps by ${jump}`);
});
