import test from "node:test";
import assert from "node:assert/strict";
import { duel } from "./duel.js";

test("hard beats medium", () => assert.ok(duel("hard", "medium", 4) >= 0.5));
