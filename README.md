# Mancala

Mancala (Kalaha) in a summer garden: glass stones on a carved walnut board, 3D in the browser. One player against the computer or two players on one device. Plain HTML, CSS and JavaScript (ES modules, WebGL2), no build step, no runtime dependencies, no requests to other servers. The player-facing texts are in German.

## Rules in this game

- Six pits per side with 3 to 6 stones each, one store per player. Sowing is counter-clockwise and skips the opponent's store.
- Last stone in the own store: another move.
- Last stone in an empty own pit: that stone and everything opposite go to the own store, but only if there is something opposite.
- The game ends when one side is empty. The remaining stones belong to the owner of the side they are on.
- After a game the other player begins the next one.

## Run

Serve the folder with any static web server, for example `python3 -m http.server`.

## Structure

| Path | Content | Knows |
| --- | --- | --- |
| `src/rules/kalaha.js` | Rules, state is plain JSON | nothing |
| `src/ai/` | Alpha-beta search in a web worker, three levels | `rules` |
| `src/scene/layout.js` | Shape of the board, shared by geometry, physics and shaders | `rules` |
| `src/scene/wind.js` | Gusts: when they come, how strong they are; moves leaf shadows, branch and petals | nothing |
| `src/scene/glsl.js` | Shaders: garden light, wood, glass, light map of the stones | `layout` |
| `src/scene/stones.js` | Physics and flight of the stones | `layout` |
| `src/scene/lens.js` | Depth of field, glow, tones | nothing |
| `src/scene/stage.js` | Renderer, camera, animation clock | `scene` |
| `src/ui/` | Start screen, name plates, touch, dialogs | `scene` |
| `src/awake.js` | Keeps the display on during a game | `storage` |
| `src/game.js` | Course of a game, saving | all |

How the picture works:

- Every stone is an ellipsoid. Its shader follows the view ray through the glass (once per colour, hence the coloured edges), then on to the wood behind it, and colours it by the distance travelled in the glass.
- Seen from the sun, the stones are drawn into a light map. The wood uses it for coloured shadows and bright spots.
- All materials write their blur into the alpha channel. `lens.js` turns that into depth of field.
- On slow devices `stage.js` lowers the resolution step by step.

`src/vendor/three.js` is a small bundle of three.js. If a part is missing, add it to `tools/three-parts.js` and run `sh tools/bundle-three.sh`.

## Test

- `npm test`: rules, strength of the computer opponent, piled stones come to rest
- `node tools/play-test.cjs <computer|flat|turn> [level] [landscape]`: whole games with real taps in the browser (needs Playwright)
- `node tools/layout-test.cjs`: small screens, pause, petal in the wind, sound files
- `node tools/screens.cjs <folder> [start|game|flat|turn|menu|end]... [landscape]`: pictures
- `node tools/awake-test.cjs`: when the display is kept on
- `sh tools/preview.sh`: copies the game to the preview folder on the development server

When CSS or JavaScript changes, raise `?v=N` in `index.html`.

## Sources

- Textures, cut-outs and sounds were generated with ElevenLabs (Nano Banana 3, Sound Effects v3). `tools/convert-images.cjs` shrinks the images.
- Fonts Young Serif and Figtree: SIL Open Font License, texts in `assets/fonts/`. three.js: MIT, text in `src/vendor/`.
