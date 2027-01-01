export const $ = (id) => document.getElementById(id);
/** Small element builder: h("button.main", { type: "button", onclick }, "Text", child) */
export function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split("."), e = document.createElement(tag); if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(props)) k in e && k !== "list" ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false)); return e;
}
let count = 0;
/** One choice out of a few, as a row of buttons. options: [[value, label], ...] */
export function choice(label, options, value, onchange) {
  const name = `choice${++count}`;
  return h("fieldset.choice", {}, h("legend", {}, label), h("div", {}, options.map(([v, text]) => h("label", {}, h("input", { type: "radio", name, checked: v === value, onchange: () => onchange(v) }), h("span", {}, text)))));
}
export const toggle = (label, value, onchange) => h("label.toggle", {}, h("span", {}, label), h("input", { type: "checkbox", role: "switch", checked: value, onchange: (e) => onchange(e.target.checked) }), h("i"));
