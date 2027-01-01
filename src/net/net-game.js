// An online game on this phone. The server decides; own moves show at once and are checked there.
import { Game } from "../game.js";
import { showResult } from "../ui/dialogs.js";

const TARGET = "#35c4e6";

export class NetGame extends Game {
  queue = []; // moves from the server that have not been shown yet
  idle = false; // waiting for somebody, nothing moves
  nr = 0; game = null; me = 0;

  /** net: { send(m), up, room, again, toRoom() } */
  constructor(stage, view, net) { super(stage, view); this.net = net; this.onLeave = () => net.toRoom(); }
  get online() { return true; }
  get front() { return this.me; }
  get pace() { return super.pace * (this.queue.length > 1 ? 0.5 : 1); } // catch up
  get seats() { return this.net.room.seats; }
  get rival() { return this.seats.find((s) => s.id !== this.net.room.me); }
  isMine(player) { return player === this.me; }
  label() { return [0, 1].map((i) => (i === this.me ? "Du" : this.rival?.name ?? "Mitspieler")); }
  turnNote(player) { if (this.isMine(player)) return "bist dran"; const r = this.rival; return !r || r.here ? "ist dran" : r.substituted ? "offline, Computer spielt" : "ist gerade offline"; }
  title(w) { return w === this.me ? "Du gewinnst" : `${this.labels[w]} gewinnt`; }
  cheers(w) { return w === this.me; }
  save() {} // the server keeps it

  /** Does the state here match what the server played last? */
  isAt(nr) { return nr === this.nr + this.queue.length; }
  receive(m) {
    if (!this.state || m.fresh || m.forced || m.game !== this.game) return this.jump(m);
    if (!m.event) { if (!this.isAt(m.nr) || this.queue.length > 3) this.jump(m); return; } // after reconnecting
    if (m.nr <= this.nr) return;
    if (!this.isAt(m.nr - 1)) return this.jump(m); // missed something, but every state is complete
    this.queue.push(m); this.next();
  }
  /** Straight to a state, without showing the steps in between */
  jump(m) {
    const soft = m.game === this.game; this.queue = []; this.idle = false; this.nr = m.nr; this.game = m.game; this.me = m.me; this.ended = null;
    this.setup({ mode: "online", names: [], state: m.S }, soft);
  }
  async turn(first) {
    const { round } = this, waited = !first && !this.isMine(this.mover); this.idle = false; await super.turn(first); if (round !== this.round) return;
    if (waited && this.isMine(this.state.turn)) navigator.vibrate?.(40);
    this.idle = true; this.next();
  }
  async other() {} // `next` shows the moves as they arrive
  async next() {
    if (!this.idle || !this.queue.length) return;
    const m = this.queue.shift(), { round } = this; this.idle = false; this.nr = m.nr; this.view.input = null;
    this.stage.clearLight(); this.stage.setLight(m.event.pit, TARGET); await this.stage.wait(0.35 * this.pace); if (round !== this.round) return;
    this.mover = m.event.who; super.move(m.event.pit);
  }
  move(pit) {
    if (!this.net.up || !this.net.send({ t: "move", nr: this.nr + 1, pit })) { this.preview(-1); this.view.refuse("Keine Verbindung"); return; }
    this.nr++; this.idle = false; this.mover = this.me; return super.move(pit);
  }

  /** Somebody came, went or wants another game */
  refresh() {
    if (this.ended) return this.drawResult();
    if (!this.state || this.state.over || this.isMine(this.state.turn) || !this.idle) return; this.view.setTurn(this.state.turn, this.turnNote(this.state.turn));
  }
  result(r) { this.ended = r; this.drawResult(); }
  drawResult() {
    const { rival, net } = this, name = rival?.name, mine = net.again.includes(net.room.me), theirs = rival && net.again.includes(rival.id);
    const hint = !rival ? "Du bist allein im Raum." : mine ? `Warte auf ${name} …` : theirs ? `${name} möchte noch eine Partie.` : rival.here ? "" : `${name} ist gerade offline.`;
    showResult({ ...this.ended, hint, again: !rival || mine ? null : () => net.send({ t: "again" }), stay: true, leave: () => net.toRoom(), labels: ["Noch eine Partie", "Zurück in den Raum"] });
  }
}
