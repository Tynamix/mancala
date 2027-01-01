// Course of a game: whose turn, moves on the board, computer opponent, saving, result.
import { legalMoves, newGame, ownerOf, play, STORES, winner } from "./rules/kalaha.js";
import { think } from "./ai/thinker.js";
import * as sound from "./sound.js";
import { saveGame, settings } from "./storage.js";
import { HOLE } from "./scene/layout.js";
import { hideResult, showResult } from "./ui/dialogs.js";
import { $ } from "./ui/dom.js";

const GOLD = "#8a5410", PATH = "#0a3d48", TARGET = "#35c4e6", HIT = "#d8321c", BONUS = "#ffae22";
const PACE = { calm: 1.45, normal: 1, brisk: 0.62 };
const stones = (n) => (n === 1 ? "1 Stein" : `${n} Steine`);

export class Game {
  constructor(stage, view) { this.stage = stage; this.view = view; this.round = 0; stage.stones.onClink = (_, wood) => sound.play("drop", wood ? 0.85 : 1); }
  get two() { return this.mode === "two"; }
  get pace() { return PACE[settings.tempo] || 1; }
  get flat() { return this.two && settings.seating === "flat"; }
  /** Does somebody at this device play for `player`? */
  isMine(player) { return this.two || player === 0; }
  /** Whose side is near */
  get front() { return this.two && !this.flat ? this.state.turn : 0; }
  label() { return this.two ? [0, 1].map((i) => this.names[i] || `Spieler ${i + 1}`) : ["Du", "Computer"]; }
  turnNote(player) { return this.two ? "ist dran" : player ? "denkt nach" : "bist dran"; }
  title(w) { return this.two ? `${this.labels[w]} gewinnt` : w === 0 ? "Du gewinnst" : "Der Computer gewinnt"; }
  /** Is it a reason to celebrate here? */
  cheers(w) { return this.two || w === 0; }

  begin() { this.setup({ mode: settings.mode, level: settings.level, names: settings.names, state: newGame(settings.stones, 0) }); }
  resume(saved) { this.setup(saved); }
  /** The next game: the other player begins */
  again() { this.setup({ mode: this.mode, level: this.level, names: this.names, state: newGame(this.state.stones, 1 - this.state.first) }); }
  /** soft: the game goes on, only the board is set anew */
  setup({ mode, level, names, state }, soft = false) {
    this.round++; this.stage.clearPetals(); hideResult(); this.mode = mode; this.level = level; this.names = names; this.state = state;
    this.labels = this.label();
    const total = state.stones, fresh = state.board[6] + state.board[13] === 0; this.seed = fresh ? Math.floor(Math.random() * 1e9) : total * 7 + 1;
    this.view.setNames(this.labels); this.stage.stones.set(state.board, this.seed); this.stage.stones.lit = false; this.counts(); this.save();
    if (state.over) { this.look(); this.finish({ sweep: [] }, this.round); } else this.turn(!soft);
  }
  save() { saveGame(this.state.over ? null : { mode: this.mode, level: this.level, names: this.names, state: this.state }); }
  leave() { this.round++; this.view.input = null; this.stage.clearLight(); hideResult(); this.view.setTurn(null); }
  /** Settings changed in the menu */
  apply() { this.view.numbers = settings.numbers; if (this.view.kind !== "game") return; this.look(); if (!settings.preview) this.preview(-1); }
  look(duration) { return this.view.show("game", { flat: this.flat, front: this.front }, duration); }
  counts() { this.stage.stones.holes.forEach((list, i) => this.stage.setNumber(i, list.length)); STORES.forEach((s, p) => this.view.setCount(p, this.stage.stones.holes[s].length)); }
  say(text) { $("status").textContent = text; }

  async turn(first = false) {
    const round = this.round, me = this.state.turn; this.view.input = null; this.view.numbers = settings.numbers;
    const move = this.look(first ? 1.9 : 1.25); this.view.setTurn(me, this.turnNote(me));
    if (first || (this.two && !this.flat)) await move; if (round !== this.round) return;
    if (!this.isMine(me)) return this.other(round);
    this.markOwn(); const moves = legalMoves(this.state); this.say(`${this.labels[me]}: ${moves.length} Mulden zur Wahl`);
    this.view.input = {
      base: me * 7, canPlay: (hole) => moves.includes(hole),
      allowed: (hole) => { if (moves.includes(hole)) return true; if (STORES.includes(hole)) return false; this.view.refuse(ownerOf(hole) !== me ? "Diese Mulde gehört dir nicht" : "Diese Mulde ist leer"); return false; },
      preview: (hole) => this.preview(hole), play: (hole) => this.move(hole),
    };
  }
  /** The computer's turn */
  async other(round) {
    const [pit] = await Promise.all([think(this.state, this.level), this.stage.wait(0.75 * this.pace)]); if (round !== this.round) return;
    this.stage.setLight(pit, TARGET); await this.stage.wait(0.35 * this.pace); if (round === this.round) this.move(pit);
  }
  markOwn() { this.stage.clearLight(); for (const pit of legalMoves(this.state)) this.stage.setLight(pit, GOLD, 1); }
  /** Shows where a move leads and returns true if it did. -1 takes the preview away. */
  preview(pit) {
    if (!this.view.input) return; this.markOwn(); this.view.note(""); if (pit < 0 || !settings.preview) return;
    const r = play(this.state, pit); this.stage.clearLight(); for (const h of r.path) this.stage.setLight(h, PATH); this.stage.setLight(pit, GOLD); this.stage.setLight(r.last, r.last === STORES[this.state.turn] ? BONUS : TARGET);
    if (r.capture) { this.stage.setLight(r.capture.from[1], HIT); this.view.note(`schlägt ${stones(r.capture.count - 1)}`); } else if (r.again) this.view.note("dann noch ein Zug");
    return true;
  }

  async move(pit) {
    const round = this.round, stage = this.stage, S = stage.stones, me = this.state.turn, r = play(this.state, pit), pace = this.pace, gone = () => round !== this.round;
    this.view.input = null; this.view.note(" "); stage.clearLight(); stage.setLight(pit, GOLD); this.state = r.state; this.save();
    sound.play("scoop"); S.lift(pit); this.counts(); await stage.wait(0.34 * pace); if (gone()) return; stage.setLight(pit, null);
    let from = HOLE[pit]; const step = Math.max(0.16, 0.31 - r.path.length * 0.006) * pace;
    for (const hole of r.path) {
      const to = HOLE[hole], a = from, z = to.half ? 0.9 * Math.sign(a.z || 1) : to.z;
      await stage.run(step * 0.72, (t) => { const e = t * t * (3 - 2 * t); S.carry(a.x + (to.x - a.x) * e, 1.35 + Math.sin(t * Math.PI) * 0.35, a.z + (z - a.z) * e); }); if (gone()) return;
      S.drop(hole); this.counts(); from = { x: to.x, z }; await stage.wait(step * 0.28); if (gone()) return;
    }
    await stage.wait(0.3 * pace); if (gone()) return;
    if (r.capture) {
      const [own, other] = r.capture.from; this.view.note(`schlägt ${stones(r.capture.count - 1)}`, me); this.say(`${this.labels[me]} schlägt ${stones(r.capture.count - 1)}`); stage.setLight(own, TARGET); stage.setLight(other, HIT); await stage.wait(0.45 * pace); if (gone()) return;
      const time = Math.max(S.fly(other, r.capture.to, 0.75 * pace, 0.06), S.fly(own, r.capture.to, 0.75 * pace, 0.06)); this.counts(); await stage.wait(0.6 * pace); sound.play("pour", 0.8); await stage.wait(Math.max(0, time - 0.6 * pace) + 0.25); if (gone()) return; this.counts(); stage.clearLight(); await stage.wait(0.3 * pace);
    }
    if (gone()) return;
    if (r.state.over) return this.finish(r, round);
    if (r.again) { sound.play("again"); stage.setLight(STORES[me], BONUS); this.view.note("noch ein Zug!", me); this.say(`${this.labels[me]}: noch ein Zug`); await stage.wait(0.7 * pace); if (gone()) return; stage.setLight(STORES[me], null); }
    this.turn();
  }

  async finish(r, round) {
    const stage = this.stage, S = stage.stones, gone = () => round !== this.round; this.view.setTurn(null); stage.clearLight();
    if (r.sweep.length) {
      const owner = ownerOf(r.sweep[0].from); this.view.note("bekommt den Rest", owner); await stage.wait(0.5); if (gone()) return;
      let time = 0; r.sweep.forEach((s, i) => { time = Math.max(time, S.fly(s.from, s.to, 0.8 + i * 0.08, 0.05)); }); this.counts(); await stage.wait(0.65); sound.play("pour"); await stage.wait(time - 0.4); if (gone()) return; this.counts(); await stage.wait(0.5); this.view.note("", owner);
    }
    if (gone()) return;
    const w = winner(this.state), [a, b] = [this.state.board[6], this.state.board[13]], score = `${Math.max(a, b)} zu ${Math.min(a, b)} Steine`;
    const title = w === null ? "Unentschieden" : this.title(w), cheer = w !== null && this.cheers(w);
    if (cheer) { sound.play("win"); stage.shower(); } this.say(`${title}, ${score}`);
    await stage.wait(0.5); if (gone()) return; this.view.show("end", {}, 2.4);
    this.result({ title, text: score });
  }
  result(r) { showResult({ ...r, again: () => this.again(), leave: () => this.onLeave() }); }
}
