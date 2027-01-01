// Mancala in a room for two: who begins, which moves are allowed, another game. The rules are the ones from src/rules.
import { choose } from "../src/ai/search.js";
import { legalMoves, MAX_STONES, MIN_STONES, newGame, play } from "../src/rules/kalaha.js";
import { Room } from "./room.js";

export class MancalaRoom extends Room {
  static minSeats = 2;
  static maxSeats = 2;
  static settings = { stones: 4 };

  applySettings({ stones }) { if (Number.isInteger(stones) && stones >= MIN_STONES && stones <= MAX_STONES) this.d.settings.stones = stones; }
  receive(id, m) {
    const { d } = this;
    if (m.t === "computer") return; // against the computer nobody needs a server
    if (m.t !== "again") { super.receive(id, m); return; }
    // Both want another game: no need to go back to the waiting room
    if (d.running || !d.S?.over || d.seats.length < 2 || !this.seat(id) || d.again.includes(id)) return;
    d.again.push(id);
    if (d.seats.every((s) => d.again.includes(s.id))) this.start(); else this.tell();
  }

  /** The first game begins with either of the two, after that they take turns */
  newGame() {
    const { d } = this, last = d.seats.findIndex((s) => s.id === d.first), first = last < 0 ? Math.floor(this.random() * 2) : 1 - last;
    d.first = d.seats[first].id; d.players = d.seats.map((s) => s.id); d.again = [];
    d.S = newGame(d.settings.stones, first);
  }
  get turn() { return this.d.S.turn; }

  play(s, m) {
    const { d } = this;
    if (m.t !== "move") return;
    // Too late, twice or forbidden: the phone gets the real state and recovers
    if (d.players[this.turn] !== s.id || m.nr !== d.nr + 1 || !legalMoves(d.S).includes(m.pit)) { this.sendState(s, { forced: true }); return; }
    this.sow(m.pit, s);
    this.drive();
  }
  playSubstitute() { this.sow(choose(this.d.S, "medium", this.random)); }
  /** `actor` has already seen the move on their own phone */
  sow(pit, actor = null) {
    const { d } = this, event = { who: this.turn, pit };
    d.S = play(d.S, pit).state;
    this.progress();
    for (const s of this.present) if (s !== actor) this.sendState(s, { event });
    if (d.S.over) this.finish();
  }

  /** Whoever was away during the last move still gets to see how the game ended */
  arrive(id) {
    super.arrive(id);
    const { d } = this;
    if (!d.running && d.S?.over && d.players.includes(id) && this.seat(id)) this.sendState(this.seat(id));
  }
  tell() {
    super.tell();
    const { d } = this;
    if (d.running || !d.again) return;
    d.again = d.again.filter((id) => this.seat(id));
    if (d.again.length) for (const s of this.present) this.send(s.id, { t: "again", ids: d.again });
  }
  sendState(s, { event = null, fresh = false, forced = false } = {}) {
    const { d } = this;
    this.send(s.id, { t: "state", game: d.game, nr: d.nr, me: d.players.indexOf(s.id), fresh, forced, event, S: d.S });
  }
}
