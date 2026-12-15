// SPDX-License-Identifier: GPL-3.0-or-later
// A trunked system (P25, DMR Tier III, NXDN, DMR AES), edited from its type's own declarations
// (engine/codeplug/mode_*.js): its fields by section, then one table per entry class (P25: sites, control channels,
// channel plan; Tier III: channels). The radio's rules stay the module's: noTx (e.g. WACN BEE00) makes it listen only.
import { h, t, modal } from "./dom.js";
import { fieldRows, fieldInput, label } from "./fields.js";
import { typeRow, typeName } from "../engine/codeplug/modes.js";
import { MODE_LIMITS } from "../engine/codeplug/channelmodes.js";

const SECTION = { identity: "System identity", radio: "This radio", calls: "Calls", fallback: "Fallback", roaming: "Roaming",
	sharing: "Sharing", plan: "Channel plan", commands: "Commands" };
const CLASS = { sites: "Sites", control: "Control channels", plan: "Channel plan (identifiers)", channels: "Channels" };

export function systemEditor(m, s, { onChange, onDelete, onList }) {
	const mod = typeRow(s.type)?.module;
	if (!mod) return h("p", { class: "note" }, "A system type this CPS doesn't know: it is kept as it is.");
	const write = (k, v) => { s.fields[k] = v; onChange(); };
	const read = (k) => s.fields[k];
	const fields = mod.fields(s.fields);
	const sections = [...new Set(fields.map((f) => f.section || "settings"))];
	const note = mod.noTxNote?.(s.fields);
	const name = h("input", { type: "text", value: s.name, maxlength: String(MODE_LIMITS.name) });
	name.addEventListener("change", () => { s.name = name.value.slice(0, MODE_LIMITS.name); onChange(); });
	const tx = h("input", { type: "checkbox", checked: s.tx, disabled: !!note });
	tx.addEventListener("change", () => { s.tx = tx.checked; onChange(); });
	const users = m.channels.filter((c) => c.system === s);

	const parts = [
		h("fieldset", {}, h("legend", {}, "System"), h("div", { class: "form" },
			h("label", {}, "Name"), name,
			h("label", {}, "Type"), h("span", {}, typeName(s.type)),
			h("label", {}, "Transmit"), h("label", { class: "ck" }, tx, note ? "Never (listen only)" : "Allowed on this system"),
			h("label", {}, "Used by"), h("span", {}, users.length ? users.map((c) => c.name).join(", ") : "no channels yet"))),
		note ? h("p", { class: "note" }, t(note.key, note.params)) : null,
		...sections.map((sec) => h("fieldset", {}, h("legend", {}, SECTION[sec] || sec),
			h("div", { class: "form" }, fieldRows(fields.filter((f) => (f.section || "settings") === sec), s.fields, read, write)))),
		...(mod.classes || []).map((cls) => entryTable(s, cls, onChange)),
		mod.secret || mod.traffic ? h("p", { class: "hint" }, "Keys for this system are kept as they are; set them in RadioFoundry's web editor for now.") : null,
		h("div", { class: "tools" },
			h("button", { type: "button", class: "btn", onclick: () => onDelete(s) }, "Delete system"),
			h("button", { type: "button", class: "btn", onclick: onList }, "Back to list")),
	];
	return h("div", {}, parts);
}

function entryTable(s, cls, onChange) {
	const list = s.entries.filter((e) => e.cls === cls.cls);
	const total = () => s.entries.length;
	const cols = [...(cls.group ? [{ key: "group", label: t(cls.groupLabel), type: "int", min: 0, max: cls.groupMax }] : []), ...cls.fields];
	const rows = list.map((e) => h("tr", {},
		cols.map((f) => h("td", {}, fieldInput(f, e, (k) => e[k], (k, v) => { e[k] = v; onChange(false); }))),
		h("td", {}, h("button", { type: "button", class: "btn", "aria-label": "Remove", onclick: () => { s.entries.splice(s.entries.indexOf(e), 1); onChange(); } }, "Remove"))));
	const add = () => {
		if (total() >= MODE_LIMITS.entries) return;
		s.entries.push({ cls: cls.cls, group: 0, flags: 0, control: false, chan: 0, rxHz: 0, txHz: 0, ...cls.newEntry(list), raw: null });
		onChange();
	};
	return h("fieldset", {}, h("legend", {}, CLASS[cls.name] || cls.name),
		h("div", { class: "gridbox", style: "flex:none;min-height:0" }, h("table", { class: "grid entries" },
			h("thead", {}, h("tr", {}, cols.map((f) => h("th", { scope: "col" }, label(f.label))), h("th", { scope: "col" }, ""))),
			h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", { colspan: String(cols.length + 1), class: "dim" }, "None yet"))))),
		h("div", { class: "tools", style: "margin-top:6px" }, h("button", { type: "button", class: "btn", onclick: add }, `Add ${(CLASS[cls.name] || cls.name).toLowerCase().replace(/s( \(.*\))?$/, "$1")}`)),
		cls.name === "control" ? h("p", { class: "hint" }, "RX MHz is enough: the identifier and channel number can stay 0 when the control channel announces them.") : null);
}
