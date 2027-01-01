import { newGame, play, winner } from "../src/rules/kalaha.js";
import { choose } from "../src/ai/search.js";

// Each pairing has its own file and plays a few games only, so that they run side by side.
export function duel(x, y, games) {
  let points = 0;
  for (let g = 0; g < games; g++) {
    const side = g % 2; let s = newGame(4, (g >> 1) % 2);
    while (!s.over) s = play(s, choose(s, s.turn === side ? x : y)).state;
    const w = winner(s); points += w === null ? 0.5 : w === side ? 1 : 0;
  }
  return points / games;
}
