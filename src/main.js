// Connects stage, screens and game. Started by loader.js.
import { Stage } from "./scene/stage.js";
import { watchAwake } from "./awake.js";
import { Game } from "./game.js";
import { server } from "./net/address.js";
import { Net } from "./net/net.js";
import { NetGame } from "./net/net-game.js";
import { loadGame } from "./storage.js";
import { blow, wake } from "./sound.js";
import { showMenu } from "./ui/dialogs.js";
import { $ } from "./ui/dom.js";
import { Lobby } from "./ui/lobby.js";
import { showStart } from "./ui/start.js";
import { View } from "./ui/view.js";

/** Stones on the board behind the start screen */
const SHOWCASE = [4, 6, 3, 5, 7, 4, 9, 5, 4, 6, 3, 5, 4, 7];

export async function run({ images, report, breathe }) {
  const stage = new Stage($("stage")), view = new View(stage); await stage.build(images, report, breathe);
  const game = new Game(stage, view); view.measure(); let redraw = () => {};
  const net = new Net({ createGame: (n) => new NetGame(stage, view, n), home: () => home(), redraw: () => { if (view.kind !== "start") return; redraw(); view.measure(); } }), lobby = new Lobby(net), playing = () => net.game || game;
  function home(duration = 1.8) { game.leave(); stage.clearPetals(); stage.stones.set(SHOWCASE, 11); stage.lit = false; redraw = showStart({ net, lobby, begin: () => game.begin(), resume: () => { const g = loadGame(); g ? game.resume(g) : game.begin(); } }); view.show("start", {}, duration); }
  game.onLeave = home;
  stage.wind.onGust = ({ power }) => { blow(power); if (power > 0.6 && Math.random() < 0.6) stage.wait(1.2).then(() => stage.blow()); };
  Object.assign(window, { mancala: { stage, view, game, net } }); // for the tools in tools/
  $("menu").onclick = () => showMenu({ two: playing().two, online: !!net.game, leave: () => (net.game ? net.leave() : home()), restart: () => game.begin(), apply: () => playing().apply() });
  new MutationObserver(() => { stage.paused = $("dialog").open && view.kind === "game" && !net.game; }).observe($("dialog"), { attributes: true, attributeFilter: ["open"] });
  addEventListener("pointerdown", wake, { capture: true }); addEventListener("keydown", wake, { capture: true });
  watchAwake(); home(0); if (server() && net.invitation && net.invitation === net.remembered) net.join(net.invitation); // reloaded in the middle of a game
  stage.frame(performance.now()); report(1); await breathe(); stage.start();
}
