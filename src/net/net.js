// Online game on this phone: enters a room, remembers it and passes on what the server sends.
import { change, loadRoom, saveRoom, settings } from "../storage.js";
import { Connection } from "./connection.js";

const ERRORS = {
  unknown: "Diesen Raum gibt es nicht mehr.", running: "Dort wird gerade gespielt.", full: "In diesem Raum sind schon zwei.",
  name: "Bitte gib deinen Namen ein.", removed: "Du bist nicht mehr in diesem Raum.", elsewhere: "Du spielst in einem anderen Fenster weiter.",
};
const codeFromLink = () => location.hash.match(/^#raum=([a-z]{5})$/i)?.[1].toUpperCase() ?? null;
export const linkTo = (code) => `${location.origin}${location.pathname}#raum=${code}`;

export class Net {
  room = null; connection = null; game = null; up = false; error = ""; again = [];

  /** o: { createGame(net), home(), redraw() } */
  constructor(o) {
    Object.assign(this, o);
    this.name = settings.name || settings.names[0] || ""; this.key = settings.device;
    if (!this.key) { this.key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join(""); change({ device: this.key }); }
    this.invitation = codeFromLink();
    addEventListener("hashchange", () => { const c = codeFromLink(); if (!c || c === this.code) return; if (this.active) this.leave(); this.invitation = c; this.home(); });
  }
  get active() { return !!this.connection; }
  /** Does the start screen have to show the online part, whatever is chosen there? */
  get busy() { return this.active || !!this.invitation || !!this.error; }
  get remembered() { return loadRoom()?.code ?? null; }
  get hosting() { return !!this.room && this.room.host === this.room.me; }
  setName(name) { this.name = name.trim(); change({ name: this.name }); }

  open(stones) { this.initial = { stones }; this.connect(null); }
  join(code) { this.initial = null; this.connect(code); }
  connect(code) {
    this.connection?.end(); this.code = code; this.room = null; this.error = ""; this.up = false; this.again = []; change({ mode: "online" }); // the way back is on that page
    this.connection = new Connection({
      path: () => (this.code ? `/room/${this.code}` : "/new"),
      hello: () => ({ t: "hello", key: this.key, name: this.name }),
      onMessage: (m) => this.receive(m),
      onStatus: (up) => { this.up = up; document.body.classList.toggle("offline", !up && !!this.room); if (!this.game) this.redraw(); },
    });
    this.redraw();
  }
  send(m) { return !!this.connection?.send(m); }

  receive(m) {
    if (m.t === "room") {
      const before = this.room; this.room = m; this.code = m.code; this.invitation = null; this.again = [];
      if (before?.code !== m.code) { saveRoom({ code: m.code, time: Date.now() }); if (codeFromLink() !== m.code) history.replaceState(null, "", linkTo(m.code)); }
      if (this.initial) { this.send({ t: "settings", ...this.initial }); this.initial = null; }
      if (!this.game) this.redraw();
      else if (!m.running && before && before.me !== m.me) this.toRoom(); // came back as somebody new, the old game is gone
      else this.game.refresh();
    }
    if (m.t === "again") { this.again = m.ids; if (this.game) this.game.refresh(); else this.redraw(); }
    if (m.t === "state") { if (!this.game) { if (m.S.over) return; this.game = this.createGame(this); } this.game.receive(m); }
    if (m.t === "error") this.end(ERRORS[m.kind] || "Das hat nicht geklappt.", m.kind === "elsewhere" || m.kind === "running");
  }
  /** Game over, the room stays */
  toRoom() { const g = this.game; this.game = null; g?.leave(); this.home(); }
  /** Leave on purpose. In a running game the computer takes over, and coming back is always possible. */
  leave() { this.send({ t: "bye" }); this.end("", !!this.room?.running); }
  end(error = "", remember = false) {
    this.connection?.end(); this.connection = null; this.room = null; this.error = error; this.invitation = null; this.code = null; this.up = false;
    document.body.classList.remove("offline"); if (!remember) saveRoom(null); if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    if (this.game) this.toRoom(); else this.redraw();
  }
}
