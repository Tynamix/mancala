// Online part of the start screen: open a room, enter one, wait for the other.
import { linkTo } from "../net/net.js";
import { change, settings } from "../storage.js";
import { encode } from "../vendor/qr.js";
import { choice, h } from "./dom.js";

const STONES = [3, 4, 5, 6].map((n) => [n, String(n)]);
function qrCode(text) {
  const { size, data } = encode(text, { border: 2 }), box = h("div.qr", { role: "img", ariaLabel: "QR-Code zum Mitspielen" }); let d = "";
  data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  box.innerHTML = `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; return box; // only numbers, no text from others
}
const button = (label, onclick, main = false, disabled = false) => h(main ? "button.main" : "button", { type: "button", onclick, disabled }, label);
const field = (o) => h("input.name", { type: "text", autocomplete: "off", spellcheck: false, enterKeyHint: "done", onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); }, ...o });

export class Lobby {
  constructor(net) {
    this.net = net; this.check = () => {};
    // These two stay the same elements, so that nobody is interrupted while typing
    this.name = field({ maxLength: 12, autocapitalize: "words", placeholder: "Dein Name", ariaLabel: "Dein Name", value: net.name, oninput: () => { net.setName(this.name.value); this.check(); if (!net.room) return; clearTimeout(this.timer); this.timer = setTimeout(() => net.send({ t: "name", name: net.name }), 400); } });
    this.code = field({ maxLength: 5, autocapitalize: "characters", placeholder: "Raumcode", ariaLabel: "Raumcode", oninput: () => this.check() }); this.code.classList.add("code");
  }
  /** The contents of the start panel */
  parts() { const { net } = this; this.check = () => {}; return net.room ? this.room(net.room) : net.active ? this.connecting() : this.entry(); }

  connecting() {
    return [h("p", { role: "status" }, this.net.connection.attempt > 1 ? "Der Server antwortet nicht. Ich versuche es weiter." : "Verbinde …"), h("div.buttons", {}, button("Abbrechen", () => this.net.end("", true)))];
  }
  entry() {
    const { net } = this, { invitation, remembered } = net, back = remembered && remembered !== invitation;
    const enter = button("Beitreten", () => net.join(this.code.value.toUpperCase())), main = button(invitation ? "Mitspielen" : "Raum eröffnen", () => (invitation ? net.join(invitation) : net.open(settings.stones)), true);
    this.check = () => { main.disabled = !net.name; enter.disabled = !net.name || !/^[a-z]{5}$/i.test(this.code.value); }; this.check();
    return [
      net.error && h("p.problem", { role: "alert" }, net.error),
      back && button(`Zurück in den Raum ${remembered}`, () => net.join(remembered)),
      invitation && h("p", {}, "Du bist eingeladen in den Raum ", h("b", {}, invitation), "."),
      h("label.field", {}, "So heißt du", this.name),
      !invitation && h("div.field", {}, "Mit Code zu jemandem dazusetzen", h("div.enter", {}, this.code, enter)),
      !invitation && choice("Oder eigener Raum: Steine je Mulde", STONES, settings.stones, (stones) => change({ stones })),
      h("div.buttons", {}, main, invitation && button("Nicht mitspielen", () => net.end("", true))),
    ];
  }
  room(room) {
    const { net } = this, { hosting } = net, link = linkTo(room.code), rival = room.seats.find((s) => s.id !== room.me), wants = rival && net.again.includes(rival.id), waiting = net.again.includes(room.me);
    const share = button(navigator.share ? "Link teilen" : "Link kopieren", async () => {
      try { if (navigator.share) await navigator.share({ title: "Mancala", text: "Spiel mit mir Mancala!", url: link }); else { await navigator.clipboard.writeText(link); share.textContent = "Link kopiert"; } } catch { /* cancelled */ }
    });
    if (this.link !== link) { this.qr = qrCode(link); this.link = link; }
    const mine = room.seats.find((s) => s.id === room.me); if (document.activeElement !== this.name && mine) this.name.value = mine.name;
    const stones = choice("Steine je Mulde", STONES, room.settings.stones, (n) => { change({ stones: n }); net.send({ t: "settings", stones: n }); }); stones.disabled = !hosting;
    const note = rival && (!rival.here ? "ist gerade offline" : wants ? "möchte noch eine Partie" : "ist da"), host = room.seats.find((s) => s.id === room.host);
    const [label, action] = !rival ? ["Warte …"] : !rival.here ? [`Warte auf ${rival.name} …`] : hosting ? ["Spielen", () => net.send({ t: "start" })] : wants && !waiting ? ["Noch eine Partie", () => net.send({ t: "again" })] : [`Warte auf ${host?.name ?? rival.name} …`];
    return [
      !rival ? h("div.invite", {}, this.qr, h("div", {}, h("small", {}, "Raum"), h("b", {}, room.code), share)) : h("p.room", {}, "Raum ", h("b", {}, room.code)),
      h("div.seats", {}, h("label.field", {}, "Du", this.name), h("div.field", {}, "Gegenüber", h("div.rival", {}, rival ? [h("b", {}, rival.name), h("small", {}, note)] : h("small", {}, "noch niemand"), rival && hosting && h("button.close", { type: "button", ariaLabel: `${rival.name} entfernen`, onclick: () => net.send({ t: "remove", id: rival.id }) }, "×")))),
      stones,
      h("div.buttons", {}, button(label, action, true, !action), button("Raum verlassen", () => net.leave())),
    ];
  }
}
