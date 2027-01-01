// Rules of Kalaha. Plain data, no graphics.
//
// Holes are numbered in sowing direction (counter-clockwise):
//   0..5   pits of player 0      6   store of player 0
//   7..12  pits of player 1      13  store of player 1
// The sower skips the opponent's store.

export const PITS = 6;
export const HOLES = 14;
export const STORES = [6, 13];
export const MIN_STONES = 3;
export const MAX_STONES = 6;

export const isStore = (hole) => hole === 6 || hole === 13;
export const ownerOf = (hole) => (hole < 7 ? 0 : 1);
/** The pit on the other side of the board */
export const oppositeOf = (pit) => 12 - pit;
export const pitsOf = (player) => Array.from({ length: PITS }, (_, i) => player * 7 + i);

/** A new game. `first` is the player who begins. */
export function newGame(stones = 4, first = 0) {
  const board = Array.from({ length: HOLES }, (_, i) => (isStore(i) ? 0 : stones));
  return { version: 1, stones, first, turn: first, board, over: false };
}

export function legalMoves(state) {
  if (state.over) return [];
  return pitsOf(state.turn).filter((pit) => state.board[pit] > 0);
}

/**
 * Plays a pit and returns everything that happens, without changing `state`:
 * - path:     holes that receive one stone each, in order
 * - capture:  { from: [landing pit, opposite pit], count, to } or null
 * - again:    the same player moves again
 * - sweep:    [{ from, count, to }] stones that go home when the game ends
 * - state:    the position afterwards
 */
export function play(state, pit) {
  const me = state.turn;
  if (state.over || ownerOf(pit) !== me || isStore(pit) || !state.board[pit]) throw new Error(`Illegal move: ${pit}`);
  const board = state.board.slice(), skip = STORES[1 - me], home = STORES[me], path = [];
  let hand = board[pit], hole = pit;
  board[pit] = 0;
  while (hand > 0) {
    hole = (hole + 1) % HOLES;
    if (hole === skip) continue;
    board[hole]++; hand--; path.push(hole);
  }

  let capture = null;
  const other = isStore(hole) ? -1 : oppositeOf(hole);
  if (!isStore(hole) && ownerOf(hole) === me && board[hole] === 1 && board[other] > 0) {
    capture = { from: [hole, other], count: board[other] + 1, to: home };
    board[home] += capture.count; board[hole] = board[other] = 0;
  }

  const again = hole === home, sweep = [];
  const empty = [0, 1].some((p) => pitsOf(p).every((i) => !board[i]));
  if (empty) {
    for (const p of [0, 1]) for (const i of pitsOf(p)) if (board[i]) { sweep.push({ from: i, count: board[i], to: STORES[p] }); board[STORES[p]] += board[i]; board[i] = 0; }
  }
  return { pit, path, last: hole, capture, again: again && !empty, sweep, state: { ...state, board, over: empty, turn: again && !empty ? me : 1 - me } };
}

/** 0 or 1 for the winner, null for a draw. Only meaningful when the game is over. */
export function winner(state) {
  const d = state.board[6] - state.board[13];
  return d > 0 ? 0 : d < 0 ? 1 : null;
}
