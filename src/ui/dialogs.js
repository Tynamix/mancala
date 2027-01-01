// Menu, rules and result
import { change, settings } from "../storage.js";
import { canStayAwake, updateAwake } from "../awake.js";
import { refresh } from "../sound.js";
import { $, choice, h, toggle } from "./dom.js";
import { SEATINGS } from "./start.js";

function open(title, ...content) {
  const d = $("dialog"); d.replaceChildren(h("header", {}, h("h2", {}, title), h("button.close", { type: "button", ariaLabel: "Schließen", onclick: () => d.close() }, "×")), h("div.scroll", {}, ...content));
  d.onclick = (e) => { if (e.target === d) d.close(); }; if (!d.open) d.showModal(); d.querySelector(".scroll").scrollTop = 0; return d;
}

/** game: { two, online, leave(), restart(), apply() } */
export function showMenu(game) {
  const set = (values) => { change(values); game.apply(); }, d = $("dialog");
  open(game.online ? "Menü" : "Pause",
    game.two && choice("Ansicht", SEATINGS, settings.seating, (seating) => set({ seating })),
    choice("Tempo", [["calm", "Ruhig"], ["normal", "Normal"], ["brisk", "Flott"]], settings.tempo, (tempo) => set({ tempo })),
    h("div.toggles", {},
      toggle("Anzahl an den Mulden", settings.numbers, (numbers) => set({ numbers })),
      toggle("Vorschau des Zuges", settings.preview, (preview) => set({ preview })),
      toggle("Klänge", settings.sounds, (sounds) => set({ sounds })),
      toggle("Gartengeräusche", settings.garden, (garden) => { set({ garden }); refresh(); }),
      toggle("Windspiel", settings.chime, (chime) => set({ chime })),
      canStayAwake && toggle("Display anlassen", settings.awake, (awake) => { set({ awake }); updateAwake(); })),
    h("div.buttons", {}, h("button.main", { type: "button", onclick: () => d.close() }, "Weiterspielen"), !game.online && h("button", { type: "button", onclick: () => { d.close(); game.restart(); } }, "Neu beginnen"), h("button", { type: "button", onclick: () => { d.close(); game.leave(); } }, game.online ? "Partie verlassen" : "Zum Start")),
    game.online && h("p.hint", {}, "Wenn du gehst, spielt der Computer für dich weiter. Zurückkommen kannst du jederzeit."),
    h("button.link", { type: "button", onclick: showRules }, "So wird gespielt"));
}

const RULES = [
  ["Ziel", "Wer am Ende mehr Steine in der eigenen Sammelmulde hat, gewinnt. Dir gehören die sechs Mulden auf deiner Seite und die große Mulde, zu der sie führen."],
  ["Ein Zug", "Du nimmst alle Steine aus einer deiner Mulden und legst sie der Reihe nach gegen den Uhrzeigersinn in die nächsten Mulden, in jede einen. Die eigene Sammelmulde bekommt auch einen, die des Gegners wird übersprungen."],
  ["Noch ein Zug", "Landet dein letzter Stein in deiner Sammelmulde, bist du gleich noch einmal dran."],
  ["Schlagen", "Landet dein letzter Stein in einer leeren Mulde auf deiner Seite und liegen gegenüber Steine, wandern alle zusammen in deine Sammelmulde. Ist es gegenüber leer, passiert nichts."],
  ["Ende", "Sobald eine Seite leer ist, ist das Spiel vorbei. Die übrigen Steine bekommt, wem die Seite gehört."],
  ["Bedienung", "Tippe kurz auf eine Mulde, um sie zu spielen. Halte sie länger gedrückt, um nur zu sehen, wo der letzte Stein landet: Beim Loslassen wird dann nicht gespielt. Die Vorschau gibt es nur, wenn sie im Menü eingeschaltet ist."],
  ["Online", "Eröffne einen Raum und schicke den Link, oder lass den QR-Code scannen. Jeder spielt am eigenen Handy. Ist jemand länger als 45 Sekunden weg, spielt der Computer weiter, bis er oder sie zurück ist."],
];
export function showRules() { open("So wird gespielt", RULES.map(([t, text]) => h("section", {}, h("h3", {}, t), h("p", {}, text)))); }

/** result: { title, text, hint, again() or null, leave(), labels, stay: the panel stays after `again` } */
export function showResult({ title, text, hint, again, leave, stay, labels = ["Neue Partie", "Zum Start"] }) {
  const r = $("result"), fresh = r.hidden, hide = (next) => () => { r.hidden = true; next(); };
  r.replaceChildren(...[h("h2", {}, title), h("p", {}, text), hint && h("p.hint", { role: "status" }, hint), h("div.buttons", {}, h("button.main", { type: "button", disabled: !again, onclick: stay ? again : hide(again) }, labels[0]), h("button", { type: "button", onclick: hide(leave) }, labels[1]))].filter(Boolean)); r.hidden = false; if (fresh) r.querySelector("button").focus({ preventScroll: true });
}
export const hideResult = () => { $("result").hidden = true; };
