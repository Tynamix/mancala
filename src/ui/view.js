// Camera positions, name plates and touch. Connects the stage with the screen.
import { $, h } from "./dom.js";

const HOLD = 260; // ms until a press becomes a preview. A finger that has seen the preview does not play on release.

export class View {
  constructor(stage) {
    this.stage = stage; this.kind = "start"; this.front = 0; this.plates = [0, 1].map((i) => { const name = h("b"), note = h("small"), count = h("strong", {}, "0"), e = h(`div.plate.p${i}`, {}, h("span", {}, name, note), count); $("plates").append(e); return { e, name, note, count }; });
    stage.onLayout = () => this.measure(); this.touch();
  }
  get portrait() { return innerHeight > innerWidth; }

  /** kind: start, game or end. flat: the phone lies between the players. front: whose side is near. */
  show(kind, { flat = false, front = 0 } = {}, duration) {
    this.kind = kind; this.flat = flat; this.front = front; document.body.dataset.screen = kind; document.body.classList.toggle("flat", flat); document.body.classList.toggle("turned", front === 1);
    this.stage.numbersGoal = kind === "game" && this.numbers !== false ? 1 : 0; return this.stage.look(this.target(), duration);
  }
  measure() { this.stage.view = { ...this.stage.view, ...this.target() }; }
  target() {
    const W = innerWidth, H = innerHeight, tall = this.portrait, safe = getComputedStyle($("safe")), top = parseFloat(safe.paddingTop) || 0, bottom = parseFloat(safe.paddingBottom) || 0, side = Math.max(parseFloat(safe.paddingLeft) || 0, parseFloat(safe.paddingRight) || 0);
    if (this.kind === "game") {
      const azimuth = (tall ? 90 : 0) + (this.front ? 180 : 0), bar = tall ? 62 : H < 520 ? 38 : 70;
      const turnA = -azimuth, turnB = this.flat ? 180 - azimuth : -azimuth; this.stage.turnNumbers(turnA, turnB);
      return { azimuth, tilt: this.flat ? 0 : tall ? 21 : 18, fov: 30, blur: 0.15, rect: { left: side + 8, right: W - side - 8, top: top + bar, bottom: H - bottom - bar } };
    }
    return tall ? { azimuth: 64, tilt: 62, fov: 36, blur: 1, rect: { left: W * 0.02, right: W * 1.02, top: H * 0.19, bottom: this.kind === "start" ? Math.max(H * 0.34, H - bottom - $("start").offsetHeight - 24) : H * 0.55 } }
      : { azimuth: 24, tilt: 62, fov: 34, blur: 1, rect: { left: W * 0.03, right: W - Math.min(W * 0.46, 480), top: H * 0.3, bottom: H * 0.94 } };
  }

  setNames(names) { this.plates.forEach((p, i) => (p.name.textContent = names[i])); }
  setCount(player, n) { const c = this.plates[player].count; if (c.textContent !== String(n)) { c.textContent = n; c.classList.toggle("marked", n === 6 || n === 9); if (n) c.animate([{ transform: "scale(1.35)" }, { transform: "scale(1)" }], 260); } }
  /** Who is on turn (or null) and a short note below the name */
  setTurn(player, note = "") { this.plates.forEach((p, i) => { p.e.classList.toggle("active", i === player); p.note.textContent = this.base = i === player ? note : ""; }); this.turnNote = note; this.active = player; }
  note(text, player = this.active) { const p = this.plates[player]; if (p) p.note.textContent = text || (player === this.active ? this.turnNote : ""); }
  refuse(text) { const p = this.plates[this.active]; if (!p) return; this.note(text); p.e.animate([0, -7, 6, -4, 0].map((x) => ({ translate: `${x}px 0` })), 300); clearTimeout(this.later); this.later = setTimeout(() => this.note(""), 1800); }

  touch() {
    const c = this.stage.canvas; let pressed = -1, timer = 0, hover = -1, looking = false;
    const clear = () => { clearTimeout(timer); pressed = -1; looking = false; };
    c.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button) return; const hole = this.stage.holeAt(e.clientX, e.clientY); clear(); if (hole < 0 || !this.input) return;
      if (!this.input.allowed(hole)) return; pressed = hole; try { c.setPointerCapture(e.pointerId); } catch { /* not needed */ }
      if (hover !== hole) timer = setTimeout(() => { looking = !!this.input?.preview(hole) && e.pointerType !== "mouse"; }, HOLD); // a mouse previews by hovering, its click always plays
    });
    c.addEventListener("pointermove", (e) => {
      const hole = this.stage.holeAt(e.clientX, e.clientY);
      if (pressed >= 0) { if (hole !== pressed) { clear(); this.input?.preview(-1); } return; }
      if (e.pointerType !== "mouse" || e.buttons) return; const next = this.input?.canPlay(hole) ? hole : -1; c.style.cursor = next >= 0 ? "pointer" : ""; if (next !== hover) { hover = next; this.input?.preview(next); }
    });
    c.addEventListener("pointerup", () => { const hole = pressed, looked = looking; clear(); if (looked) this.input?.preview(-1); else if (hole >= 0) { hover = -1; this.input?.play(hole); } });
    c.addEventListener("pointercancel", () => { clear(); this.input?.preview(-1); });
    c.addEventListener("pointerleave", () => { if (hover >= 0) { hover = -1; this.input?.preview(-1); } });
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("keydown", (e) => { const n = +e.key; if (n >= 1 && n <= 6 && this.input && !$("dialog").open && e.target.tagName !== "INPUT") { const hole = this.input.base + n - 1; if (this.input.allowed(hole)) this.input.play(hole); } });
  }
}
