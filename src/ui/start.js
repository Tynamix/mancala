// Start screen: who plays, how strong, how many stones
import { change, loadGame, settings } from "../storage.js";
import { server } from "../net/address.js";
import { $, choice, h } from "./dom.js";
import { showRules } from "./dialogs.js";

export const LEVEL_NAMES = [["easy", "Leicht"], ["medium", "Mittel"], ["hard", "Schwer"]];
export const SEATINGS = [["flat", "Handy liegt dazwischen"], ["turn", "Kamera dreht sich"]];

/** actions: { begin(), resume(), net, lobby }. Returns a function that draws the panel again. */
export function showStart(actions) {
  const { net, lobby } = actions, set = (values) => { change(values); net.error = ""; draw(); };
  function draw() {
    const online = server() && (net.busy || settings.mode === "online"), two = settings.mode === "two", saved = loadGame(), mode = online ? "online" : two ? "two" : "computer";
    const at = document.activeElement, typing = at?.tagName === "INPUT" && at.type === "text", caret = typing && at.selectionStart;
    const name = (i) => h("input.name", { type: "text", maxLength: 12, value: settings.names[i], placeholder: `Spieler ${i + 1}`, ariaLabel: `Name von Spieler ${i + 1}`, autocomplete: "off", enterKeyHint: "done", onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); }, onchange: (e) => { const names = [...settings.names]; names[i] = e.target.value.trim(); change({ names }); } });
    $("start").replaceChildren(...[
      !net.active && !net.invitation && choice("Gegner", [["computer", "Computer"], ["two", "Zu zweit"], ...(server() ? [["online", "Online"]] : [])], mode, (mode) => set({ mode })),
      ...(online ? lobby.parts() : [
      two ? h("div.names", {}, name(0), name(1)) : choice("Stärke", LEVEL_NAMES, settings.level, (level) => change({ level })),
      two && choice("Ansicht", SEATINGS, settings.seating, (seating) => change({ seating })),
      choice("Steine je Mulde", [3, 4, 5, 6].map((n) => [n, String(n)]), settings.stones, (stones) => change({ stones })),
      h("div.buttons", {}, saved && h("button.main", { type: "button", onclick: actions.resume }, "Weiterspielen"), h(saved ? "button" : "button.main", { type: "button", onclick: actions.begin }, saved ? "Neues Spiel" : "Spielen")),
      ]),
      h("button.link", { type: "button", onclick: showRules }, "So wird gespielt"),
    ].filter(Boolean));
    if (typing && at.isConnected) { at.focus({ preventScroll: true }); at.setSelectionRange(caret, caret); } // somebody came in while I was typing
  }
  draw(); return draw;
}
