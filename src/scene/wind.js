// Wind in the garden: a faint breeze all the time, now and then a gust that swells, holds and dies away.
const between = (a, b, random) => a + (b - a) * random();
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const BREEZE = 0.1;

export class Wind {
  constructor(random = Math.random) {
    this.random = random; this.phase = random() * 50; this.strength = BREEZE; this.gust = null; this.pause = between(5, 9, random); // the first one comes soon, so that it gets noticed
    this.onGust = null;
  }
  update(dt) {
    if (!this.gust) {
      this.pause -= dt;
      if (this.pause <= 0) { this.gust = { t: 0, power: between(0.4, 1, this.random), length: between(5.5, 9, this.random) }; this.onGust?.(this.gust); }
    } else {
      const g = this.gust; g.t += dt; if (g.t >= g.length) { this.gust = null; this.pause = between(14, 34, this.random); }
    }
    const g = this.gust, shape = g ? smooth(g.t / 1.8) * smooth((g.length - g.t) / (g.length * 0.6)) : 0;
    this.strength = BREEZE + (1 - BREEZE) * (g ? g.power * shape * (0.86 + 0.14 * Math.sin(g.t * 2.7)) : 0);
    this.phase += dt * (0.75 + 1.5 * this.strength); // summed up, so that leaves get faster without jumping
  }
}
