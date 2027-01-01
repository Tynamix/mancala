// Computer opponent: alpha-beta search with iterative deepening on flat boards.
import { HOLES, legalMoves } from "../rules/kalaha.js";

export const LEVELS = {
  easy: { depth: 1, blunder: 0.35, noise: 5 },
  medium: { depth: 4, blunder: 0.06, noise: 1.5 },
  hard: { depth: 30, time: 700, blunder: 0, noise: 0 },
};
const WIN = 1000;

/** Fast version of `play`: writes the result to `b`, returns true if the mover goes again. b[14] is 1 when the game is over. */
function sow(a, b, me, pit) {
  for (let i = 0; i < HOLES; i++) b[i] = a[i];
  const skip = me ? 6 : 13, home = me ? 13 : 6;
  let n = b[pit], i = pit; b[pit] = 0;
  while (n) { i = i === 13 ? 0 : i + 1; if (i === skip) continue; b[i]++; n--; }
  if (i !== home && b[i] === 1 && (i > 6) === !!me) { const o = 12 - i; if (b[o]) { b[home] += b[o] + 1; b[o] = b[i] = 0; } }
  const s0 = b[0] + b[1] + b[2] + b[3] + b[4] + b[5], s1 = b[7] + b[8] + b[9] + b[10] + b[11] + b[12];
  b[14] = 0;
  if (!s0 || !s1) { b[6] += s0; b[13] += s1; for (let k = 0; k < 6; k++) b[k] = b[k + 7] = 0; b[14] = 1; return false; }
  return i === home;
}

/** Score for player 0: store lead, plus a little for stones kept on the own side */
function evaluate(b, half) {
  const d = b[6] - b[13];
  if (b[14]) return d > 0 ? WIN + d : d < 0 ? -WIN + d : 0;
  if (b[6] > half) return WIN / 2 + d;
  if (b[13] > half) return -WIN / 2 + d;
  let side = 0;
  for (let k = 0; k < 6; k++) side += b[k] - b[k + 7];
  return d + side * 0.12;
}

class Timeout extends Error {}

function createSearch(total, deadline) {
  const half = total / 2, stack = Array.from({ length: 120 }, () => new Int8Array(15));
  let nodes = 0;
  /** `ply` only numbers the scratch boards; an extra move does not use up depth, but is limited by `ply` */
  function search(a, me, depth, alpha, beta, ply) {
    if (a[14] || depth <= 0 || ply > 110 || a[6] > half || a[13] > half) return evaluate(a, half);
    if (deadline && !(++nodes & 1023) && performance.now() > deadline) throw new Timeout();
    const b = stack[ply], base = me * 7;
    let best = me ? Infinity : -Infinity;
    // Moves that end in the own store first: they are often best and cut off a lot
    for (let pass = 0; pass < 2; pass++) for (let k = 5; k >= 0; k--) {
      const pit = base + k, n = a[pit];
      if (!n || (n % 13 === 6 - k) !== !pass) continue;
      const again = sow(a, b, me, pit);
      const v = search(b, again ? me : 1 - me, again ? depth - 0.25 : depth - 1, alpha, beta, ply + 1);
      if (me) { if (v < best) best = v; if (v < beta) beta = v; } else { if (v > best) best = v; if (v > alpha) alpha = v; }
      if (alpha >= beta) return best;
    }
    return best;
  }
  return { search, stack };
}

/** Rates every legal move from the view of the player to move: [{ pit, value }], best first */
export function rate(state, depth, deadline = 0) {
  const me = state.turn, sign = me ? -1 : 1, total = state.board.reduce((x, y) => x + y, 0);
  const root = new Int8Array(15); root.set(state.board);
  const { search } = createSearch(total, deadline);
  let moves = legalMoves(state).map((pit) => ({ pit, value: 0 }));
  const b = new Int8Array(15);
  for (let d = deadline ? 2 : depth; d <= depth; d++) {
    try {
      const next = []; let best = -Infinity;
      for (const { pit } of moves) {
        const again = sow(root, b, me, pit);
        // The exact value only matters near the best move, so the others get a narrow window when time is short
        const bound = deadline && best > -Infinity ? best * sign : null;
        const v = sign * search(b, again ? me : 1 - me, again ? d - 0.25 : d - 1, bound !== null && !me ? bound : -Infinity, bound !== null && me ? bound : Infinity, 0);
        if (v > best) best = v;
        next.push({ pit, value: v });
      }
      moves = next.sort((x, y) => y.value - x.value);
    } catch (e) { if (e instanceof Timeout) break; throw e; }
    if (Math.abs(moves[0].value) >= WIN / 2 && deadline && d > 12) break;
  }
  return moves;
}

/** The computer's choice for a level. `random` can be replaced in tests. */
export function choose(state, level = "medium", random = Math.random) {
  const L = LEVELS[level], moves = legalMoves(state);
  if (moves.length === 1) return moves[0];
  if (random() < L.blunder) return moves[Math.floor(random() * moves.length)];
  const rated = rate(state, L.depth, L.time ? performance.now() + L.time : 0);
  for (const m of rated) m.value += (random() - 0.5) * L.noise;
  return rated.reduce((a, m) => (m.value > a.value ? m : a)).pit;
}

export const _test = { sow };
