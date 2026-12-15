// SPDX-License-Identifier: GPL-3.0-or-later
// What each part of the codeplug shows: grid columns, the details dialogs and the forms. The data is RadioFoundry's
// editing model (engine/codeplug/model.js); nothing here touches codeplug bytes.
import { h, mhz, parseMhz, modal } from "./dom.js";
import { LIMITS, POWER_NAMES } from "../engine/codeplug/records.js";
import { kindName, typeName } from "../engine/codeplug/modes.js";

const POWERS = Object.entries(POWER_NAMES).map(([v, n]) => [Number(v), n]);
const name = (x) => (x == null ? "" : typeof x === "number" ? `#${x}` : x.name || `#${x.number}`);

function textEdit(key, max = LIMITS.name) {
	return { type: "text", value: (r) => r[key], set: (r, v) => { r[key] = String(v).slice(0, max); } };
}
function freqEdit(key) {
	return { type: "text", value: (r) => mhz(r[key]), set: (r, v) => { const hz = parseMhz(v); if (hz == null) return false; r[key] = hz; } };
}

export function columns(table, m) {
	if (table === "channels") return [
		{ label: "#", width: "48px", get: (c) => c.number ?? "new" },
		{ label: "Name", width: "16%", get: (c) => c.name, edit: textEdit("name") },
		{ label: "Mode", width: "11%", get: (c) => (c.kind ? ({ 1: "DMR Tier III", 2: "P25", 3: "P25 trunked", 4: "NXDN", 5: "DMR AES" }[c.kind] || kindName(c.kind)) : c.mode === "fm" ? "Analog" : "DMR") },
		{ label: "RX MHz", width: "10%", get: (c) => mhz(c.rxHz), edit: freqEdit("rxHz") },
		{ label: "TX MHz", width: "10%", get: (c) => (c.rxOnly ? "—" : mhz(c.txHz)), dim: (c) => c.rxOnly, edit: freqEdit("txHz") },
		{ label: "System / Contact", width: "15%", get: (c) => (c.kind ? name(c.system) : name(c.contact)), dim: (c) => !c.kind && !c.contact },
		{ label: "RX group list", width: "12%", get: (c) => name(c.rxList), dim: (c) => !c.rxList },
		{ label: "Power", width: "8%", get: (c) => POWER_NAMES[c.power] ?? c.power,
			edit: { type: "select", value: (c) => String(c.power), options: () => POWERS, set: (c, v) => { c.power = Number(v); } } },
		{ label: "RX only", width: "7%", get: (c) => (c.rxOnly ? "Yes" : "No"),
			edit: { type: "select", value: (c) => (c.rxOnly ? "1" : "0"), options: () => [["0", "No"], ["1", "Yes"]], set: (c, v) => { c.rxOnly = v === "1"; } } },
	];
	if (table === "contacts") return [
		{ label: "#", width: "48px", get: (c) => c.number ?? "new" },
		{ label: "Name", width: "30%", get: (c) => c.name, edit: textEdit("name") },
		{ label: "ID", width: "16%", get: (c) => c.id, edit: { type: "text", value: (c) => String(c.id), set: (c, v) => { const n = Number.parseInt(v, 10); if (!(n >= 0)) return false; c.id = n; } } },
		{ label: "Call type", width: "14%", get: (c) => c.type,
			edit: { type: "select", value: (c) => c.type, options: () => [["group", "group"], ["private", "private"], ["all", "all"]], set: (c, v) => { c.type = v; } } },
		{ label: "Timeslot", width: "14%", get: (c) => (c.timeslot ? `TS${c.timeslot}` : "Channel's"),
			edit: { type: "select", value: (c) => String(c.timeslot), options: () => [["0", "Channel's"], ["1", "TS1"], ["2", "TS2"]], set: (c, v) => { c.timeslot = Number(v); } } },
	];
	if (table === "zones") return [
		{ label: "Name", width: "30%", get: (z) => z.name, edit: textEdit("name") },
		{ label: "Channels", get: (z) => `${z.channels.length}: ${z.channels.slice(0, 6).map(name).join(", ")}${z.channels.length > 6 ? " …" : ""}` },
	];
	if (table === "rxLists") return [
		{ label: "#", width: "48px", get: (l) => l.number ?? "new" },
		{ label: "Name", width: "30%", get: (l) => l.name, edit: textEdit("name") },
		{ label: "Contacts", get: (l) => `${l.contacts.length}: ${l.contacts.slice(0, 6).map(name).join(", ")}${l.contacts.length > 6 ? " …" : ""}` },
	];
	if (table === "dtmfContacts") return [
		{ label: "#", width: "48px", get: (d) => d.number ?? "new" },
		{ label: "Name", width: "40%", get: (d) => d.name, edit: textEdit("name") },
		{ label: "Code", get: (d) => d.code, edit: { type: "text", value: (d) => d.code, set: (d, v) => { if (!/^[0-9A-D*#]{1,16}$/i.test(v)) return false; d.code = v.toUpperCase(); } } },
	];
	if (table === "aprs") return [
		{ label: "#", width: "48px", get: (a) => a.number },
		{ label: "Name", width: "20%", get: (a) => a.name },
		{ label: "SSID", width: "8%", get: (a) => a.ssid },
		{ label: "TX MHz", width: "12%", get: (a) => mhz(a.txHz) },
		{ label: "Path", width: "20%", get: (a) => [a.path1, a.path2].filter(Boolean).join(", ") },
		{ label: "Comment", get: (a) => a.comment },
	];
	if (table === "systems") return [
		{ label: "#", width: "48px", get: (s) => s.number ?? "new" },
		{ label: "Name", width: "30%", get: (s) => s.name },
		{ label: "Type", width: "14%", get: (s) => typeName(s.type) },
		{ label: "Control channels / entries", get: (s) => s.entries.length },
	];
	return [];
}

// ── The channel details dialog, OpenGD77 style ──
export function channelDialog(m, c, { onSave, onPrev, onNext }) {
	const f = (label, input) => [h("label", {}, label), input];
	const inp = (v, attrs = {}) => h("input", { type: "text", value: v ?? "", ...attrs });
	const sel = (v, opts) => { const s = h("select", {}, opts.map(([k, l]) => h("option", { value: String(k) }, l))); s.value = String(v); return s; };
	const chk = (v, label) => { const i = h("input", { type: "checkbox", checked: v }); return [h("span"), h("label", { class: "ck" }, i, label), i]; };

	const nameI = inp(c.name, { maxlength: String(LIMITS.name) });
	const modeI = sel(c.mode, [["fm", "FM (analogue)"], ["dmr", "DMR"]]);
	const rxI = inp(mhz(c.rxHz)), txI = inp(mhz(c.txHz));
	const bwI = sel(c.bw, [[12.5, "12.5 kHz"], [25, "25 kHz"]]);
	const powI = sel(c.power, POWERS);
	const sqI = inp(String(c.squelch)), totI = inp(String(c.tot));
	const rxT = inp(c.rxTone), txT = inp(c.txTone);
	const ccI = inp(String(c.colorCode)), tsI = sel(c.timeslot, [[1, "1"], [2, "2"]]);
	const contactI = sel(c.contact?.number ?? 0, [[0, "None"], ...m.contacts.map((x) => [x.number ?? 0, `${x.name} (${x.id})`])]);
	const listI = sel(c.rxList?.number ?? 0, [[0, "None"], ...m.rxLists.map((x) => [x.number ?? 0, x.name])]);
	const [s1, l1, rxOnlyI] = chk(c.rxOnly, "RX only");
	const [s2, l2, allSkipI] = chk(c.allSkip, "Skip in all-channel scan");
	const [s3, l3, zoneSkipI] = chk(c.zoneSkip, "Skip in zone scan");

	const trunk = c.kind ? h("fieldset", {}, h("legend", {}, `${kindName(c.kind)} — RadioFoundry`),
		h("p", { class: "note" }, "This channel uses a RadioFoundry channel mode. Its system's settings are under Trunked Systems; editing them here comes in a later version."),
		h("div", { class: "form" }, f("System", h("span", {}, name(c.system))))) : null;

	const body = h("div", {},
		h("fieldset", {}, h("legend", {}, "Channel"), h("div", { class: "form" }, f("Name", nameI), f("Mode", c.kind ? h("span", {}, kindName(c.kind)) : modeI))),
		trunk,
		h("fieldset", {}, h("legend", {}, "Frequencies"), h("div", { class: "form" }, f("RX frequency (MHz)", rxI), f("TX frequency (MHz)", txI), f("Bandwidth", bwI), s1, l1)),
		h("fieldset", {}, h("legend", {}, "Analogue"), h("div", { class: "form" }, f("RX tone (CTCSS/DCS)", rxT), f("TX tone (CTCSS/DCS)", txT), f("Squelch", sqI))),
		h("fieldset", {}, h("legend", {}, "Digital (DMR)"), h("div", { class: "form" }, f("Colour code", ccI), f("Timeslot", tsI), f("TX contact", contactI), f("RX group list", listI))),
		h("fieldset", {}, h("legend", {}, "Other"), h("div", { class: "form" }, f("Power", powI), f("TOT (s)", totI), s2, l2, s3, l3)));

	const save = () => {
		const rx = parseMhz(rxI.value), tx = parseMhz(txI.value);
		if (rx == null || tx == null) { rxI.focus(); return false; }
		Object.assign(c, {
			name: nameI.value.slice(0, LIMITS.name), rxHz: rx, txHz: tx, bw: Number(bwI.value), power: Number(powI.value),
			squelch: Number(sqI.value) || 0, tot: Number(totI.value) || 0, rxTone: rxT.value.trim(), txTone: txT.value.trim(),
			colorCode: Math.max(0, Math.min(15, Number(ccI.value) || 0)), timeslot: Number(tsI.value),
			contact: m.contacts.find((x) => String(x.number) === contactI.value) ?? null,
			rxList: m.rxLists.find((x) => String(x.number) === listI.value) ?? null,
			rxOnly: rxOnlyI.checked, allSkip: allSkipI.checked, zoneSkip: zoneSkipI.checked,
		});
		if (!c.kind) c.mode = modeI.value;
		onSave();
		return true;
	};
	modal(`Channel ${c.number ?? "(new)"} — ${c.name || "unnamed"}`, body,
		[{ label: "OK", primary: true, onClick: (close) => { if (save()) close(); } }, { label: "Cancel" }],
		[{ label: "◀ Previous", disabled: !onPrev, onClick: (close) => { if (save()) { close(); onPrev(); } } },
			{ label: "Next ▶", disabled: !onNext, onClick: (close) => { if (save()) { close(); onNext(); } } }]);
}

// ── Members of a zone (channels) or an RX group list (contacts) ──
export function membersDialog(title, items, chosen, max, onSave) {
	const boxes = items.map((x) => h("input", { type: "checkbox", checked: chosen.includes(x) }));
	const count = h("p", { class: "hint" });
	const upd = () => { count.textContent = `${boxes.filter((b) => b.checked).length} of at most ${max} chosen`; };
	boxes.forEach((b) => b.addEventListener("change", upd));
	upd();
	const body = h("div", {}, count, h("div", { class: "members" }, items.map((x, i) => h("label", { class: "ck" }, boxes[i], `${x.number ?? ""} ${x.name}`))));
	modal(title, body, [{ label: "OK", primary: true, onClick: (close) => {
		const picked = items.filter((_, i) => boxes[i].checked);
		if (picked.length > max) return;
		// keep the order they had, then add new ones
		onSave([...chosen.filter((x) => picked.includes(x)), ...picked.filter((x) => !chosen.includes(x))]);
		close();
	} }, { label: "Cancel" }]);
}

// ── General settings ──
export function generalForm(m, onChange) {
	const g = m.general;
	const row = (label, key, max, num = false) => {
		const i = h("input", { type: "text", value: g[key] ?? "", maxlength: max ? String(max) : null });
		i.addEventListener("change", () => { g[key] = num ? Number.parseInt(i.value, 10) || 0 : i.value.slice(0, max || 99); onChange(); });
		return [h("label", {}, label), i];
	};
	return h("div", {},
		h("fieldset", {}, h("legend", {}, "Radio"), h("div", { class: "form" },
			row("Radio name (callsign)", "radioName", LIMITS.radioName), row("DMR ID", "dmrId", 8, true))),
		h("fieldset", {}, h("legend", {}, "Boot text"), h("div", { class: "form" },
			row("Line 1", "bootLine1", LIMITS.bootText), row("Line 2", "bootLine2", LIMITS.bootText))),
		h("fieldset", {}, h("legend", {}, "DMR hang times"), h("div", { class: "form" },
			row("Group call hang (ms)", "groupHang", 6, true), row("Private call hang (ms)", "privateHang", 6, true))),
		h("p", { class: "hint" }, "Tones, signalling and the rest of RadioFoundry's settings area come in a later version."));
}

// ── A trunked system, read-only for now ──
export function systemView(s) {
	const rows = Object.entries(s.fields || {}).map(([k, v]) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, typeof v === "object" ? JSON.stringify(v) : String(v))));
	const entries = (s.entries || []).map((e, i) => h("tr", {}, h("th", { scope: "row" }, `Entry ${i + 1}`), h("td", {}, JSON.stringify(e.fields ?? e))));
	return h("div", {},
		h("p", { class: "note" }, "Read-only in this first version: trunked systems are edited with RadioFoundry's own mode modules (mode_p25.js and others), which the next version will turn into forms."),
		h("table", { class: "kv" }, h("tbody", {},
			h("tr", {}, h("th", { scope: "row" }, "Type"), h("td", {}, typeName(s.type))),
			h("tr", {}, h("th", { scope: "row" }, "Transmit"), h("td", {}, s.tx ? "allowed" : "listen only")),
			rows, entries)));
}

// ── Two-list member editor, as the stock CPS's Zone Information: Available | Add>> <<Delete | Members, with the
// record's name above and |< << >> >| Add Delete below. opts: {title, nameLabel, records, index, available(r),
// members(r), setMembers(r, list), max, label(x), onName(r, v), onGo(i), onAdd(), onDelete(r)}
export function dualListEditor(o) {
	const r = o.records[o.index];
	const box = (items, sel) => {
		const s = h("select", { multiple: true, size: "18", class: "dual-list" }, items.map((x, i) => h("option", { value: String(i) }, o.label(x))));
		if (sel) sel.forEach((i) => { if (s.options[i]) s.options[i].selected = true; });
		return s;
	};
	const avail = o.available(r).filter((x) => !o.members(r).includes(x));
	const mem = o.members(r);
	const left = box(avail), right = box(mem);
	const picked = (s, list) => [...s.selectedOptions].map((op) => list[Number(op.value)]);
	const add = () => {
		const add = picked(left, avail);
		if (!add.length) return;
		const next = [...mem, ...add].slice(0, o.max);
		o.setMembers(r, next);
	};
	const del = () => {
		const gone = picked(right, mem);
		if (gone.length) o.setMembers(r, mem.filter((x) => !gone.includes(x)));
	};
	const move = (d) => {
		const sel = [...right.selectedOptions].map((op) => Number(op.value));
		if (sel.length !== 1) return;
		const i = sel[0], j = i + d;
		if (j < 0 || j >= mem.length) return;
		const next = [...mem];
		[next[i], next[j]] = [next[j], next[i]];
		o.setMembers(r, next, [j]);
	};
	left.addEventListener("dblclick", add);
	right.addEventListener("dblclick", del);
	const nameI = h("input", { type: "text", value: r.name, maxlength: String(LIMITS.name), class: "dual-name" });
	nameI.addEventListener("change", () => o.onName(r, nameI.value));
	const b = (label, fn, dis) => h("button", { type: "button", class: "btn", disabled: dis, onclick: fn }, label);
	const n = o.records.length, i = o.index;
	if (o.selectAfter) o.selectAfter.forEach((k) => { if (right.options[k]) right.options[k].selected = true; });
	return h("div", { class: "dual" },
		h("div", { class: "dual-head" }, h("label", {}, o.nameLabel, " ", nameI)),
		h("div", { class: "dual-cols" },
			h("div", { class: "dual-col" }, h("span", { class: "dual-cap" }, `Available ${o.what}`), left),
			h("div", { class: "dual-mid" }, b("Add >>", add), b("<< Delete", del)),
			h("div", { class: "dual-col" }, h("span", { class: "dual-cap" }, `${o.what} members (${mem.length} of ${o.max})`), right),
			h("div", { class: "dual-mid" }, b("Move up", () => move(-1)), b("Move down", () => move(1)))),
		h("div", { class: "dual-nav" }, h("span", {}, `${i + 1} of ${n}`),
			b("|<", () => o.onGo(0), i === 0), b("<<", () => o.onGo(i - 1), i === 0), b(">>", () => o.onGo(i + 1), i >= n - 1), b(">|", () => o.onGo(n - 1), i >= n - 1),
			b("Add", o.onAdd), b("Delete", () => o.onDelete(r)), b("Back to list", o.onList)),
		h("p", { class: "hint" }, "Double-click a name to move it across. Ctrl-click or Shift-click to pick several."));
}
