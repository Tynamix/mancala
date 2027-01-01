import test from "node:test";
import assert from "node:assert/strict";
import { duel } from "./duel.js";

test("medium beats easy", () => assert.ok(duel("medium", "easy", 40) > 0.75));
