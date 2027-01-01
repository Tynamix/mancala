// Remembers settings and the running game on this device. Works without storage (private mode), too.
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)); } catch { /* then not */ } };

const DEFAULTS = { mode: "computer", level: "medium", stones: 4, names: ["", ""], name: "", device: "", seating: "flat", tempo: "normal", numbers: true, preview: true, sounds: true, garden: true, chime: true, awake: true };
export const settings = { ...DEFAULTS, ...read("mancala-settings") };
export function change(values) { Object.assign(settings, values); write("mancala-settings", settings); }

/** { state, players, seating, mode } or null */
export function loadGame() {
  const g = read("mancala-game"), b = g?.state?.board;
  return g?.state?.version === 1 && Array.isArray(b) && b.length === 14 && b.every((n) => Number.isInteger(n) && n >= 0) && !g.state.over && b.reduce((x, y) => x + y, 0) === g.state.stones * 12 ? g : null;
}
/** The room of the last online game. After a day the server no longer has it. */
export function loadRoom() { const r = read("mancala-room"); return /^[A-Z]{5}$/.test(r?.code) && Date.now() - r.time < 864e5 ? r : null; }
export const saveRoom = (room) => write("mancala-room", room);
export const saveGame = (game) => write("mancala-game", game);
