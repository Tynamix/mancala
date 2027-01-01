// Asks the computer opponent in a worker, so that the picture keeps moving. Without workers it thinks right here.
let worker = null, broken = false, count = 0;
const waiting = new Map();

function start() {
  if (worker || broken) return;
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.resolve(data.pit); waiting.delete(data.id); };
    worker.onerror = () => { broken = true; worker = null; for (const w of waiting.values()) w.here(); waiting.clear(); };
  } catch { broken = true; }
}

export function think(state, level) {
  start();
  return new Promise((resolve, reject) => {
    const here = () => import("./search.js").then((m) => resolve(m.choose(state, level)), reject);
    if (!worker) { here(); return; }
    const id = ++count; waiting.set(id, { resolve, here }); worker.postMessage({ id, state, level });
  });
}
