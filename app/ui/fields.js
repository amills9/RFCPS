// SPDX-License-Identifier: GPL-3.0-or-later
// Forms from RadioFoundry's field declarations (engine/codeplug/mode_*.js: a kind's channel fields, a system's fields
// and its entry classes): {key, label (a wording key), type: bool | int | hex | select | freq | list | hexbytes | text,
// min, max (a number or fn(obj)), blank, any (empty = null), zero, digits, options(), help, txOnly}.
// read(key) and write(key, value) reach the object; write returns false when the value is refused.
import { h, t, mhz, parseMhz } from "./dom.js";

const lim = (v, obj) => (typeof v === "function" ? v(obj) : v);
const label = (k) => (k && k.startsWith("editor.") ? t(k) : k);

export function fieldInput(f, obj, read, write, { disabled = false } = {}) {
	const v = read(f.key);
	let el;
	const bad = () => { el.style.borderColor = "#c42b1c"; };
	const good = () => { el.style.borderColor = ""; };
	if (f.type === "bool") {
		el = h("input", { type: "checkbox", checked: !!v, disabled });
		el.addEventListener("change", () => write(f.key, el.checked));
		return el;
	}
	if (f.type === "select") {
		const opts = f.options(obj);
		el = h("select", { disabled }, opts.map(([k, l], i) => h("option", { value: String(i) }, label(l))));
		const i = opts.findIndex(([k]) => k === v);
		el.value = String(i < 0 ? 0 : i);
		el.addEventListener("change", () => write(f.key, opts[Number(el.value)][0]));
		return el;
	}
	if (f.type === "list" || f.type === "hexbytes") {
		return h("span", { class: "hint" }, f.secret || f.type === "hexbytes" ? "Kept as it is (keys are set in RadioFoundry's web editor for now)" :
			Array.isArray(v) ? (v.join(", ") || "none") : String(v ?? ""));
	}
	if (f.type === "text") {
		el = h("input", { type: "text", value: v ?? "", disabled });
		el.addEventListener("change", () => { if (write(f.key, el.value.trim()) === false) bad(); else good(); });
		return el;
	}
	const blank = typeof f.blank === "function" ? f.blank(obj) : f.blank;
	const show = v == null || (blank != null && v === blank && f.type !== "freq") ? "" :
		f.type === "freq" ? (v ? mhz(v) : "") : f.type === "hex" ? (f.format ? f.format(v) : v.toString(16).toUpperCase()) : String(v);
	el = h("input", { type: "text", value: show, disabled, placeholder: f.any ? "any" : blank != null && f.type === "hex" ? (f.format ? f.format(blank) : blank.toString(16).toUpperCase()) : blank != null ? String(blank) : "" });
	el.addEventListener("change", () => {
		const s = el.value.trim();
		let out;
		if (s === "") out = f.any ? null : blank != null ? blank : f.type === "freq" && f.zero ? 0 : undefined;
		else if (f.type === "freq") out = parseMhz(s) ?? undefined;
		else if (f.type === "hex") out = /^[0-9a-f]+$/i.test(s) ? Number.parseInt(s, 16) : undefined;
		else out = /^-?\d+$/.test(s) ? Number.parseInt(s, 10) : undefined;
		if (out === undefined) return bad();
		if (out != null && f.type !== "freq") {
			const min = lim(f.min, obj), max = lim(f.max, obj);
			if ((min != null && out < min) || (max != null && out > max)) return bad();
		}
		if (write(f.key, out) === false) return bad();
		good();
	});
	return el;
}

// label + input rows for a form grid (.form), with help as a tooltip and a line under it
export function fieldRows(fields, obj, read, write, opts = {}) {
	return fields.map((f) => {
		const input = fieldInput(f, obj, read, write, opts);
		const lab = h("label", { title: f.help ? t(f.help) : null }, label(f.label));
		return [lab, h("div", {}, input, f.help && opts.help !== false ? h("div", { class: "fhelp" }, t(f.help)) : null)];
	});
}

export { label };
