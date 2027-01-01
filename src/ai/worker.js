import { choose } from "./search.js";
onmessage = ({ data: { id, state, level } }) => postMessage({ id, pit: choose(state, level) });
