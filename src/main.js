// Connects stage, screens and game. Started by loader.js.
import { Stage } from "./scene/stage.js";
import { watchAwake } from "./awake.js";
import { Game } from "./game.js";
import { loadGame } from "./storage.js";
import { blow, wake } from "./sound.js";
import { showMenu } from "./ui/dialogs.js";
import { $ } from "./ui/dom.js";
import { showStart } from "./ui/start.js";
import { View } from "./ui/view.js";

/** Stones on the board behind the start screen */
const SHOWCASE = [4, 6, 3, 5, 7, 4, 9, 5, 4, 6, 3, 5, 4, 7];

export async function run({ images, report, breathe }) {
  const stage = new Stage($("stage")), view = new View(stage); await stage.build(images, report, breathe);
  const game = new Game(stage, view); view.measure();
  function home(duration = 1.8) { game.leave(); stage.clearPetals(); stage.stones.set(SHOWCASE, 11); stage.lit = false; showStart({ begin: () => game.begin(), resume: () => { const g = loadGame(); g ? game.resume(g) : game.begin(); } }); view.show("start", {}, duration); }
  game.onLeave = home;
  stage.wind.onGust = ({ power }) => { blow(power); if (power > 0.6 && Math.random() < 0.6) stage.wait(1.2).then(() => stage.blow()); };
  Object.assign(window, { mancala: { stage, view, game } }); // for the tools in tools/
  $("menu").onclick = () => showMenu({ two: game.two, leave: () => home(), restart: () => game.begin(), apply: () => game.apply() });
  new MutationObserver(() => { stage.paused = $("dialog").open && view.kind === "game"; }).observe($("dialog"), { attributes: true, attributeFilter: ["open"] });
  addEventListener("pointerdown", wake, { capture: true }); addEventListener("keydown", wake, { capture: true });
  watchAwake(); home(0); stage.frame(performance.now()); report(1); await breathe(); stage.start();
}
