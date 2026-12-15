// SPDX-License-Identifier: GPL-3.0-or-later
// Small DOM helpers, wording and the modal dialog.

export function h(tag, attrs = {}, ...kids) {
	const el = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs || {})) {
		if (v == null || v === false) continue;
		if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
		else if (k === "class") el.className = v;
		else if (k === "value") el.value = v;
		else if (k === "checked") el.checked = !!v;
		else el.setAttribute(k, v === true ? "" : v);
	}
	for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
	return el;
}

let STRINGS = {};
export async function loadStrings() {
	try { STRINGS = await (await fetch("strings.json")).json(); } catch { STRINGS = {}; }
}
export function t(key, params = {}) {
	const s = STRINGS[key];
	if (s == null) return key.split(".").pop().replace(/_/g, " ");
	return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? `{${k}}`));
}

export const mhz = (hz) => (hz ? (hz / 1e6).toFixed(5) : "");
export function parseMhz(s) {
	const v = Number.parseFloat(String(s).replace(",", "."));
	return Number.isFinite(v) && v > 0 ? Math.round(v * 1e6) : null;
}

// One modal at a time. body: nodes; buttons: [{label, primary, onClick(close)}]; left: buttons on the left
export function modal(title, body, buttons = [], left = []) {
	const root = document.getElementById("modal");
	const close = () => { root.hidden = true; root.replaceChildren(); };
	const btn = (b) => h("button", { type: "button", class: `btn${b.primary ? " primary" : ""}`, disabled: b.disabled,
		onclick: () => (b.onClick ? b.onClick(close) : close()) }, b.label);
	root.replaceChildren(h("div", { class: "dlg", role: "dialog", "aria-modal": "true", "aria-label": title },
		h("header", {}, title), h("div", { class: "content" }, body),
		h("footer", {}, h("div", {}, left.map(btn)), h("div", {}, buttons.map(btn)))));
	root.hidden = false;
	root.querySelector("input,select,button.primary")?.focus();
	return close;
}

export function say(msg, kind = "") {
	const el = document.getElementById("st-msg");
	el.textContent = msg;
	el.className = kind;
}
