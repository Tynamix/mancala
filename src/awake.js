// Keeps the display on during a game, so that there is time to think. Needs https and a browser with the Screen Wake Lock API.
import { settings } from "./storage.js";

const IDLE = 10 * 60e3; // a phone left lying on the table may go dark after this time without a touch
export const canStayAwake = "wakeLock" in navigator;
let lock = null, asking = false, timer = 0, idle = false;

const wanted = () => canStayAwake && settings.awake && !idle && !document.hidden && document.body.dataset.screen === "game";
/** Asks for the lock or gives it back, whatever fits setting, screen and idle time */
export async function updateAwake() {
  if (!wanted()) { lock?.release().catch(() => {}); lock = null; return; }
  if (asking || (lock && !lock.released)) return;
  asking = true; try { lock = await navigator.wakeLock.request("screen"); } catch { lock = null; /* refused, for example when the battery is low */ } asking = false;
  if (lock && !wanted()) updateAwake(); // things changed while asking
}
function touched() { idle = false; clearTimeout(timer); timer = setTimeout(() => { idle = true; updateAwake(); }, IDLE); updateAwake(); }

export function watchAwake() {
  if (!canStayAwake) return;
  new MutationObserver(updateAwake).observe(document.body, { attributes: true, attributeFilter: ["data-screen"] });
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, touched, { capture: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? updateAwake() : touched())); // the browser takes the lock away when the page is hidden
}
