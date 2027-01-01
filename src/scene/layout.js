// Shape of the board: the single source for geometry, physics and shaders.
// Units: a pit has radius 1. The board's top is y = 0, x runs along the board, player 0 sits at +z.
import { ownerOf, isStore } from "../rules/kalaha.js";

export const SHAPE = {
  pitRadius: 1, pitGap: 2.3, rowZ: 1.76,
  storeX: 8.38, storeRadius: 1.16, storeHalf: 1.62, // a store is a rounded slot along z
  depth: 0.98, power: 2.6,                          // bowl: y = -depth * (1 - r^power)
  halfX: 10.05, halfZ: 3.86, corner: 1.5, thickness: 1.55,
  numberZ: 3.24, tableHalfX: 25, tableHalfZ: 15,
};
/** Direction towards the sun */
export const SUN = (() => { const v = [-0.36, 1, -0.23], l = Math.hypot(...v); return v.map((c) => c / l); })();

/** Centre line, radius and place of the number of every hole */
export const HOLE = Array.from({ length: 14 }, (_, i) => {
  const S = SHAPE, side = ownerOf(i) ? -1 : 1;
  if (isStore(i)) return { x: side * S.storeX, z: 0, r: S.storeRadius, half: S.storeHalf };
  const k = i % 7;
  return { x: side * (k - 2.5) * S.pitGap, z: side * S.rowZ, r: S.pitRadius, half: 0, label: { x: side * (k - 2.5) * S.pitGap, z: side * S.numberZ } };
});

/** Height of the bowl at distance r (0..1) from the centre line */
export const bowlHeight = (r) => (r >= 1 ? 0 : -SHAPE.depth * (1 - r ** SHAPE.power));

const f = (n) => { const s = String(n); return /[.e]/.test(s) ? s : `${s}.0`; };
export const SHAPE_GLSL = `
#define PIT_R ${f(SHAPE.pitRadius)}
#define PIT_GAP ${f(SHAPE.pitGap)}
#define ROW_Z ${f(SHAPE.rowZ)}
#define STORE_X ${f(SHAPE.storeX)}
#define STORE_R ${f(SHAPE.storeRadius)}
#define STORE_H ${f(SHAPE.storeHalf)}
#define DEPTH ${f(SHAPE.depth)}
#define BOWL_P ${f(SHAPE.power)}
#define BOARD vec2(${f(SHAPE.halfX)}, ${f(SHAPE.halfZ)})
#define CORNER ${f(SHAPE.corner)}
#define THICK ${f(SHAPE.thickness)}
#define TABLE vec2(${f(SHAPE.tableHalfX)}, ${f(SHAPE.tableHalfZ)})
const vec3 SUN = vec3(${SUN.map(f).join(", ")});
`;
