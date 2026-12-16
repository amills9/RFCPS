// SPDX-License-Identifier: GPL-3.0-or-later
// RadioFoundry CPS: the main window. The codeplug is RadioFoundry's editing model (engine/codeplug/model.js); this file
// is the OpenGD77-style shell around it: tree, grids, dialogs, files, radio commands and backups.
import { h, t, modal, say, loadStrings } from "./dom.js";
import { Grid } from "./grid.js";
import { columns, dualListEditor } from "./views.js";
import { generalForm, signalingView } from "./settings.js";
import * as keys from "./keys.js";
import { channelEditor } from "./channel.js";
import { systemEditor } from "./systems.js";
import { newSystem } from "../engine/codeplug/channelmodes.js";
import { offeredTypes } from "../engine/codeplug/modes.js";
import { connect, readRadio, writeRadio, loadRadios, radioError, radioList } from "./radio.js";
import { decode, encode, empty, remove, validate, newChannel, newContact, numberAll } from "../engine/codeplug/model.js";
import { LIMITS } from "../engine/codeplug/records.js";
import { typeName } from "../engine/codeplug/modes.js";
import { openFile, saveBytes, datedName } from "../engine/editor/files.js";
import { exportTable, exportAll, importTable, importAll, TABLES as CSV_TABLES, CsvError } from "../engine/codeplug/csv.js";
import { importQdmr, exportQdmr, QdmrError } from "../engine/codeplug/qdmr.js";
import { zip } from "../engine/flasher/zip.js";

const shellApi = window.shell;	// the desktop shell's bridge (preload.js); absent in a plain browser
const S = {
	model: empty(), fileName: "codeplug", filePath: null, dirty: false, view: "channels", grid: null,
	conn: null, demo: location.hash === "#demo", fromRadio: null, keepIdentity: true,
	keySlots: new Array(keys.SLOTS).fill(0), keyBoard: "dm1701",
};

const TABLES = {
	channels: { label: "Channels", max: LIMITS.channels, add: (m) => newChannel({ name: `Channel ${m.channels.length + 1}` }) },
	zones: { label: "Zones", max: LIMITS.zones, add: (m) => ({ name: `Zone ${m.zones.length + 1}`, channels: [] }) },
	contacts: { label: "Contacts", max: LIMITS.contacts, add: (m) => newContact({ name: `Contact ${m.contacts.length + 1}`, id: 1 }) },
	rxLists: { label: "RX Group Lists", max: LIMITS.rxLists, add: (m) => ({ number: null, name: `List ${m.rxLists.length + 1}`, contacts: [] }) },
	dtmfContacts: { label: "DTMF Contacts", max: LIMITS.dtmfContacts, add: (m) => ({ number: null, name: `DTMF ${m.dtmfContacts.length + 1}`, code: "0" }) },
	aprs: { label: "APRS", max: LIMITS.aprs, add: null },
	systems: { label: "Trunked Systems", max: 255, add: null, pick: true },
};

// ── Tree ──
function tree() {
	const m = S.model;
	const node = (id, label, count, kids) => {
		const cur = S.view.startsWith("zone:") ? "zones" : S.view.startsWith("rxlist:") ? "rxLists" : S.view.startsWith("channel:") ? "channels" : S.view;
		const b = h("button", { type: "button", "aria-current": cur === id ? "true" : null, onclick: () => show(id) },
			label, count != null ? h("span", { class: "n" }, `(${count})`) : null);
		return h("li", {}, b, kids?.length ? h("ul", {}, kids) : null);
	};
	const systems = (m.systems || []).map((s, i) => node(`system:${i}`, `${s.name} · ${typeName(s.type)}`, null));
	document.getElementById("tree").replaceChildren(h("ul", {},
		node("general", "General Settings"),
		node("signaling", "Signaling Tones"),
		node("buttons", "Button Definitions"),
		node("vfo:0", "VFO A"),
		node("vfo:1", "VFO B"),
		node("channels", "Channels", m.channels.length),
		node("zones", "Zones", m.zones.length),
		node("contacts", "Contacts", m.contacts.length),
		node("rxLists", "RX Group Lists", m.rxLists.length),
		node("dtmfContacts", "DTMF Contacts", m.dtmfContacts.length),
		node("aprs", "APRS", m.aprs.length),
		node("systems", "Trunked Systems", (m.systems || []).length, systems),
		node("iddb", "DMR ID Database"),
		h("li", {}, h("button", { type: "button", "aria-current": S.view === "themes" ? "true" : null, onclick: () => show("themes") }, "Themes ", h("span", { class: "tag" }, "later")))));
}

// ── Views ──
function show(id) {
	S.view = id;
	tree();
	const v = document.getElementById("view");
	S.grid = null;
	if (TABLES[id]) return v.replaceChildren(tableView(id));
	if (id === "general") return v.replaceChildren(head("General Settings"), generalForm(S.model, changed, features()));
	if (id === "signaling") return v.replaceChildren(head("Signaling Tones"), signalingView(S.model, changed));
	if (id === "buttons") return v.replaceChildren(buttonsView());
	if (id === "vfo:0" || id === "vfo:1") return v.replaceChildren(vfoPage(Number(id.slice(4))));
	if (id.startsWith("zone:") || id.startsWith("rxlist:")) return v.replaceChildren(memberEditor(id));
	if (id.startsWith("system:")) {
		const s = S.model.systems[Number(id.slice(7))];
		if (!s) return show("systems");
		return v.replaceChildren(head(`${s.name} — ${typeName(s.type)}`), systemEditor(S.model, s, {
			onChange: (rerender = true) => { S.dirty = true; refreshQuiet(); if (rerender) show(id); },
			onDelete: (x) => { remove(S.model, "systems", [x]); changed(); show("systems"); },
			onList: () => show("systems"),
		}));
	}
	if (id.startsWith("channel:")) return v.replaceChildren(channelPage(Number(id.slice(8))));
	if (id === "iddb") {
		const d = S.model.iddb;
		return v.replaceChildren(head("DMR ID Database"), h("p", {}, d ? `${d.count} IDs (format ${d.format}).` : "No ID database in this codeplug."),
			h("p", { class: "hint" }, "Building the database from RadioID.net needs internet; that part comes from RadioFoundry's contact sources in a later version."));
	}
	if (id === "themes") return v.replaceChildren(head("Themes"), h("p", { class: "note" }, "Placeholder for the theme editor: RadioFoundry's codeplug has no theme part yet, so this needs firmware support first."));
}

function head(title, tools = null) {
	return h("div", { class: "vh" }, h("h1", {}, title), tools);
}

function sorted(id) {
	const rows = S.model[id];
	return id === "zones" ? rows : [...rows].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9));
}

function tableView(id) {
	const T = TABLES[id];
	const g = new Grid({
		columns: columns(id, S.model), rows: sorted(id), empty: T.add ? "Nothing here yet: Add makes one." : "None in this codeplug.",
		onChange: () => changed(), onOpen: (r) => open(id, r),
	});
	S.grid = { id, g };
	const filter = h("input", { class: "filter", type: "search", placeholder: "Filter", "aria-label": "Filter",
		oninput: (e) => { g.filter = e.target.value; g.render(); } });
	const btn = (label, cmd, dis) => h("button", { type: "button", class: "btn", disabled: dis, onclick: () => command(cmd) }, label);
	const tools = h("div", { class: "tools" }, h("label", {}, filter), btn("Add", "add", !T.add && !T.pick), btn("Delete", "delete", !T.add && !T.pick && id !== "aprs"),
		btn("Move up", "up", id === "zones" || !T.add), btn("Move down", "down", id === "zones" || !T.add));
	return h("div", { style: "display:flex;flex-direction:column;gap:8px;flex:1;min-height:0" },
		head(`${T.label}`, tools), g.el,
		h("p", { class: "hint" }, id === "channels" ? "Double-click a cell to edit it; double-click the number (or press Shift+Enter) to open the channel page. Add opens a new channel there." :
			id === "zones" ? "Double-click a zone's channel list to open it: channels are added and removed in two lists, as in the stock CPS." :
			id === "rxLists" ? "Double-click a list's contacts to open it and choose its talkgroups." : "Double-click a cell to edit it."));
}

function open(id, r) {
	const m = S.model;
	if (id === "channels") {
		show(`channel:${sorted("channels").indexOf(r)}`);
	} else if (id === "zones") {
		show(`zone:${m.zones.indexOf(r)}`);
	} else if (id === "rxLists") {
		show(`rxlist:${sorted("rxLists").indexOf(r)}`);
	} else if (id === "systems") {
		show(`system:${m.systems.indexOf(r)}`);
	}
}

// ── State ──
function changed() {
	S.dirty = true;
	refresh();
}

function refresh() {
	tree();
	if (S.grid) S.grid.g.setRows(sorted(S.grid.id));
	document.getElementById("st-file").textContent = `${S.fileName}${S.dirty ? " (changed)" : ""}`;
	document.title = `RadioFoundry CPS — ${S.fileName}${S.dirty ? " *" : ""}`;
	const p = problems();
	const errs = p.filter((x) => x.level === "error").length;
	document.getElementById("st-check").textContent = errs ? `${errs} problem${errs > 1 ? "s" : ""} to fix` : p.length ? `${p.length} warning${p.length > 1 ? "s" : ""}` : "Codeplug OK";
}

function load(model, name, path = null, image = null) {
	S.model = model;
	S.keySlots = keys.readSlots(image?.bytes);
	S.fileName = name;
	S.filePath = path;
	S.dirty = false;
	S.fromRadio = null;
	show(S.view.startsWith("system:") ? "systems" : S.view.startsWith("zone:") ? "zones" : S.view.startsWith("rxlist:") ? "rxLists" : S.view.startsWith("channel:") ? "channels" : S.view);
	refresh();
}

function features() {
	return S.conn ? S.conn.probe?.features ?? "" : null;
}

function problems() {
	return validate(S.model, { bands: S.conn?.radio?.bands_hz || null, features: features() });
}

// The codeplug image to save or write: the model, plus the button definitions when they are ours (marked)
function image() {
	const img = encode(S.model);
	if (S.keySlots[0] === keys.MARKER) keys.writeSlots(img.bytes, S.keySlots);
	return img;
}

// ── Channel page (stock CPS layout) ──
function channelPage(index) {
	const list = sorted("channels");
	if (!list.length) { show("channels"); return ""; }
	const i = Math.max(0, Math.min(index, list.length - 1));
	const c = list[i];
	const ed = channelEditor(S.model, c, {
		index: i, count: list.length, features: features(),
		onChange: (rerender) => { S.dirty = true; refreshQuiet(); if (rerender) show(`channel:${i}`); },
		onGo: (j) => show(`channel:${j}`),
		onAdd: () => rowCmd("add"),
		onDelete: (x) => { remove(S.model, "channels", [x]); changed(); sorted("channels").length ? show(`channel:${Math.min(i, sorted("channels").length - 1)}`) : show("channels"); },
		onList: () => show("channels"),
		onSystem: (s) => { changed(); show(`system:${S.model.systems.indexOf(s)}`); },
	});
	return h("div", {}, head(`Channel Information — ${c.number ?? "new"}: ${c.name || "unnamed"}`), ed);
}

// ── VFO A and VFO B: channel records of their own (records.js VFO) ──
function vfoPage(i) {
	const name = i ? "VFO B" : "VFO A";
	const c = S.model.vfo[i];
	const note = h("p", { class: "note" }, i ? "RadioFoundry reads only VFO A from the codeplug. VFO B is kept for other tools and isn't used by the radio." :
		"The radio takes VFO A from the codeplug when it next restarts. Until then it keeps the VFO you were using.");
	if (!c) return h("div", {}, head(name), note, h("p", {}, `This codeplug has no ${name}. `,
		h("button", { type: "button", class: "btn", onclick: () => { S.model.vfo[i] = newChannel({ name, rxHz: 146500000, txHz: 146500000 }); changed(); show(`vfo:${i}`); } }, `Create ${name}`)));
	const ed = channelEditor(S.model, c, {
		vfo: true, features: features(),
		onChange: (rerender) => { S.dirty = true; refreshQuiet(); if (rerender) show(`vfo:${i}`); },
		onSystem: () => {},
	});
	return h("div", {}, head(name), note, ed);
}

// Refresh the tree and status without redrawing the page being edited (keeps the focus in the form)
function refreshQuiet() {
	const view = S.view;
	tree();
	S.view = view;
	document.getElementById("st-file").textContent = `${S.fileName} (changed)`;
	document.title = `RadioFoundry CPS — ${S.fileName} *`;
}

function addSystem() {
	const types = offeredTypes(S.model, features());
	const sel = h("select", {}, types.map((x) => h("option", { value: String(x.id) }, { 1: "DMR Tier III", 3: "P25 trunked", 4: "NXDN", 5: "DMR AES (encryption keys)" }[x.id] || x.short)));
	const name = h("input", { type: "text", value: "", placeholder: "e.g. PSN Budgewoi", maxlength: "16" });
	modal("New trunked system", h("div", { class: "form" }, h("label", {}, "Type"), sel, h("label", {}, "Name"), name), [
		{ label: "Create", primary: true, onClick: (close) => {
			const type = Number(sel.value);
			const s = newSystem(S.model, type, name.value.trim() || `${typeName(type)} system`);
			S.model.systems.push(s);
			close();
			changed();
			show(`system:${S.model.systems.length - 1}`);
		} }, { label: "Cancel" }]);
}

// ── Button Definitions ──
function buttonsView() {
	const board = S.conn?.radio?.id || S.keyBoard;
	const B = keys.BOARDS[board] || { keys: [] };
	const ids = radiosShown().map((r) => r.id);
	if (!ids.includes(board)) ids.push(board);
	const radioSel = h("select", { disabled: !!S.conn }, ids.map((id) => h("option", { value: id }, radioName(id))));
	radioSel.value = board;
	radioSel.addEventListener("change", () => { S.keyBoard = radioSel.value; show("buttons"); });
	const foreign = B.keys.length && S.keySlots[0] !== keys.MARKER && S.keySlots[0] !== keys.MARKER_V1 && S.keySlots.some((x) => x && x !== 0xFFFF);	// erased (0xFFFF) is nobody's
	const pick = (role, hold) => {
		const dflt = B.defaults?.[role]?.[hold ? 1 : 0];
		const sel = h("select", { "aria-label": `${B.keys[role]} ${hold ? "long press" : "press"}` },
			keys.FUNCTIONS.filter(([fn]) => keys.allowed(fn, hold, keys.isHome(B, role))).map(([fn, label]) =>
				h("option", { value: String(fn) }, fn === keys.FN.DEFAULT && dflt ? `Default (${dflt})` : label)));
		sel.value = String(keys.get(S.keySlots, role, hold));
		sel.addEventListener("change", () => { keys.set(S.keySlots, role, hold, Number(sel.value)); changed(); show("buttons"); });
		return sel;
	};
	const rows = B.keys.slice(0, keys.ROLES).map((k, role) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, pick(role, false)), h("td", {}, pick(role, true))));
	return h("div", { class: "keys" },
		head("Button Definitions", h("div", { class: "tools" }, h("label", {}, "Radio ", radioSel),
			B.keys.length ? h("button", { type: "button", class: "btn", onclick: () => { keys.resetAll(S.keySlots); changed(); show("buttons"); } }, "All to Default") : null)),
		foreign ? h("p", { class: "note" }, "These key slots hold another firmware's settings, so the radio uses its own key jobs. Changing any key here starts RadioFoundry's own set.") : null,
		!B.keys.length ? h("p", { class: "note" }, `RadioFoundry has no keys you can reassign on the ${radioName(board)}, so there is nothing to set here.`) :
		h("div", { class: "gridbox", style: "flex:none" }, h("table", { class: "grid" },
			h("thead", {}, h("tr", {}, h("th", { scope: "col", style: "width:20%" }, "Key"), h("th", { scope: "col", style: "width:40%" }, "Short press"), h("th", { scope: "col", style: "width:40%" }, "Long press"))),
			h("tbody", {}, rows))),
		B.home ? h("p", { class: "hint" }, `${B.keys.slice(-B.home).join(" and ")} are the arrow keys: what you set here works on the home screen, and they stay arrows in the menus. Monitor, Tone burst and Emergency can't go on them.`) : null,
		h("p", { class: "hint" }, "The radio takes these after every write, and Settings > Keys on the radio changes the same settings, so a Read brings back what was set there. Monitor and Tone burst work only on a short press (they act while you hold the key); Emergency only on a long press. Long press time is set on the radio (Settings > Keys)."));
}

// Radios RadioFoundry supports or is testing, in its own order (radios.json)
const radiosShown = () => radioList().filter((r) => r.status === "supported" || r.status === "testing");
const radioName = (id) => { const r = radioList().find((x) => x.id === id); return r ? `${r.name}${r.status === "testing" ? " (testing)" : ""}` : id; };

// Radio > Use demo radio: arg false turns it off; true asks which radio; a radio id picks that one
async function demoCmd(arg) {
	if (S.conn) { await S.conn.transport.close().catch(() => {}); S.conn = null; }
	const on = (id) => { S.demo = id; status(); say(`Demo radio on: Read and Write use a simulated ${radioName(id)}.`); };
	if (!arg) { S.demo = false; status(); say("Demo radio off."); return; }
	if (typeof arg === "string") return on(arg);
	const sel = h("select", {}, radiosShown().map((r) => h("option", { value: r.id }, radioName(r.id))));
	sel.value = typeof S.demo === "string" ? S.demo : S.keyBoard || "dm1701";
	modal("Demo radio", h("div", {}, h("p", {}, "Which radio should the demo pretend to be? It starts with an empty codeplug and keeps what you write to it until the CPS closes."),
		h("label", {}, "Radio ", sel)), [{ label: "Use", primary: true, onClick: (close) => { close(); on(sel.value); } }]);
}

// ── Zone / RX group list members, two lists ──
function memberEditor(id) {
	const zone = id.startsWith("zone:");
	const records = zone ? S.model.zones : sorted("rxLists");
	const index = Math.min(Number(id.split(":")[1]), records.length - 1);
	if (index < 0) { show(zone ? "zones" : "rxLists"); return ""; }
	const go = (i) => show(`${zone ? "zone" : "rxlist"}:${i}`);
	const ed = dualListEditor({
		what: zone ? "Channel" : "Contact", nameLabel: zone ? "Zone name" : "List name", records, index,
		label: (x) => (zone ? x.name : `${x.name} (${x.id})`),
		available: () => (zone ? sorted("channels") : sorted("contacts").filter((c) => c.type === "group")),
		members: (r) => (zone ? r.channels : r.contacts),
		setMembers: (r, list, sel) => { if (zone) r.channels = list; else r.contacts = list; changed(); S.selAfter = sel; go(index); },
		max: zone ? LIMITS.zoneChannels : LIMITS.rxListContacts,
		onName: (r, v) => { r.name = v.slice(0, LIMITS.name); changed(); },
		onGo: go,
		onAdd: () => { const T = TABLES[zone ? "zones" : "rxLists"]; const tbl = zone ? "zones" : "rxLists";
			if (S.model[tbl].length >= T.max) return say(`${T.label}: at most ${T.max}.`, "bad");
			const r = T.add(S.model); S.model[tbl].push(r); if (!zone) numberAll(S.model); changed();
			go((zone ? S.model.zones : sorted("rxLists")).indexOf(r)); },
		onDelete: (r) => { remove(S.model, zone ? "zones" : "rxLists", [r]); changed(); const n = (zone ? S.model.zones : S.model.rxLists).length;
			n ? go(Math.min(index, n - 1)) : show(zone ? "zones" : "rxLists"); },
		onList: () => show(zone ? "zones" : "rxLists"),
		selectAfter: S.selAfter,
	});
	S.selAfter = null;
	return h("div", {}, head(zone ? "Zone Information" : "RX Group List"), ed);
}

// ── Commands (menu, toolbar, keys) ──
async function command(cmd, arg) {
	try {
		switch (cmd) {
		case "new": if (await discardOk()) load(empty(), "codeplug"); break;
		case "open": return openCmd();
		case "import": return importCmd();
		case "exportTable": return exportTableCmd();
		case "exportCsvAll": return exportCsvAllCmd();
		case "exportYaml": return exportYamlCmd();
		case "undoImport": return undoImportCmd();
		case "save": return saveCmd(false);
		case "saveAs": return saveCmd(true);
		case "read": return readCmd();
		case "write": return writeCmd();
		case "check": return checkCmd();
		case "backups": return backupsCmd();
		case "demo": return demoCmd(arg);
		case "pickPort": return pickPort(arg);
		case "about": return modal("About RadioFoundry CPS", h("div", {}, h("p", {}, "Version 0.6.0 — GPL-3.0-or-later."),
			h("p", {}, "The codeplug engine is RadioFoundry's own (MIT licence, The RadioFoundry Authors), unchanged in app/engine/."),
			h("p", { class: "hint" }, "Not affiliated with RadioFoundry.")), [{ label: "OK", primary: true }]);
		case "add": case "delete": case "up": case "down": return rowCmd(cmd);
		default: break;
		}
	} catch (e) {
		const msg = radioError(e);
		if (msg) say(msg, "bad");
		console.error(e);
	}
}

async function discardOk() {
	if (!S.dirty) return true;
	if (!shellApi) return confirm("Discard changes?");
	return (await shellApi.confirm({ title: "Unsaved changes", message: "Discard the changes to this codeplug?", buttons: ["Discard", "Cancel"] })) === 0;
}

function rowCmd(cmd) {
	// On a channel, zone or list page, Add makes another of the same
	const page = S.view.startsWith("channel:") ? "channels" : S.view.startsWith("zone:") ? "zones" : S.view.startsWith("rxlist:") ? "rxLists" : null;
	if (!S.grid && !(page && cmd === "add")) return;
	const { id, g } = S.grid || { id: page, g: null };
	const T = TABLES[id], m = S.model;
	if (cmd === "add" && id === "systems") return addSystem();
	if (cmd === "add") {
		if (!T.add || m[id].length >= T.max) return say(`${T.label}: at most ${T.max}.`, "bad");
		const r = T.add(m);
		m[id].push(r);
		if (id !== "zones") numberAll(m);
		changed();
		if (id === "channels") return show(`channel:${sorted("channels").indexOf(r)}`);
		if (!g) return show(id === "zones" ? `zone:${m.zones.indexOf(r)}` : `rxlist:${sorted("rxLists").indexOf(r)}`);
		g.focusRow(r);
	} else if (cmd === "delete") {
		const gone = [...g.selected];
		if (!gone.length) return;
		remove(m, id, gone);
		changed();
	} else if ((cmd === "up" || cmd === "down") && id !== "zones") {
		const list = sorted(id), r = g.last;
		const i = list.indexOf(r), j = i + (cmd === "up" ? -1 : 1);
		if (i < 0 || j < 0 || j >= list.length) return;
		[r.number, list[j].number] = [list[j].number, r.number];
		changed();
		g.focusRow(r);
	}
}

async function openCmd() {
	if (!shellApi || !await discardOk()) return;
	const f = await shellApi.openFile();
	if (!f) return;
	const r = await openFile(f.name, f.bytes);
	const base = f.name.replace(/\.[^.]+$/, "");
	if (["yaml", "csv", "csv-set"].includes(r.kind)) return importFile(f.name, r);
	if (r.kind === "image") { load(decode(r.image), base, f.path, r.image); say(`Opened ${f.name}`, "ok"); }
	else if (r.kind === "converted") { load(r.model, `${base}-converted`); S.dirty = true; refresh(); say(`Converted ${f.name} from a ${r.from} codeplug: check it before writing.`, "ok"); }
	else say(`${f.name}: not a codeplug this CPS can read (${r.format || r.kind}).`, "bad");
}

// ── CSV and qdmr YAML (RadioFoundry's engine/codeplug/csv.js and qdmr.js, as its web editor) ──
async function importCmd() {
	if (!shellApi) return;
	const f = await shellApi.openFile("import");
	if (!f) return;
	const r = await openFile(f.name, f.bytes);
	if (!["yaml", "csv", "csv-set"].includes(r.kind)) return say(`${f.name}: not a CSV table, a .zip of CSV tables or a qdmr YAML file.`, "bad");
	return importFile(f.name, r);
}

// An import changes the open codeplug (CSV: adds, updates and removes rows of its tables; YAML: replaces channels, zones,
// contacts, lists and APRS). Edit > Undo last import puts it back
async function importFile(name, r) {
	const before = { image: image(), slots: [...S.keySlots], dirty: S.dirty };
	let lines = [], problems = [], notes = [], unknown = [], skipped = [];
	try {
		if (r.kind === "yaml") {
			const res = importQdmr(S.model, r.text);
			const c = res.counts;
			lines = [t("editor.qdmr.imported", { name, channels: c.channels, zones: c.zones, contacts: c.contacts + c.dtmfContacts, lists: c.rxLists, aprs: c.aprs })];
			notes = res.notes.map((x) => t(`editor.qdmr.note.${x.code}`, { n: x.n }));
		} else {
			const results = r.kind === "csv" ? [{ name, ...importTable(S.model, r.text) }] : (() => {
				const { results: rs, skipped: sk } = importAll(S.model, r.files);
				if (!rs.length) throw new CsvError("not_a_table");
				skipped = sk;
				return rs;
			})();
			lines = [t("editor.csv.imported", { name, summary: results.map((x) => t("editor.csv.result", { table: t(`editor.tab.${x.table}`), added: x.added, updated: x.updated, removed: x.removed })).join(" ") })];
			problems = results.flatMap((x) => x.problems.map((p) => ({ ...p, file: x.name })));
			unknown = [...new Set(results.flatMap((x) => x.unknown))];
		}
	} catch (e) {
		restore(before);
		if (e instanceof CsvError) return say(t(`editor.csv.err.${e.code}`, { name }), "bad");
		if (e instanceof QdmrError) return say(t(`editor.qdmr.err.${e.code}`, { name, ...e.params }), "bad");
		throw e;
	}
	S.undo = before;
	numberAll(S.model);
	changed();
	show(S.view.includes(":") ? "channels" : S.view);
	say(lines.join(" ") + (problems.length ? ` ${problems.length} row problem${problems.length > 1 ? "s" : ""}.` : ""), problems.length || notes.length ? "" : "ok");
	if (!problems.length && !notes.length && !unknown.length && !skipped.length) return;
	const body = h("div", {}, h("p", {}, lines.join(" ")),
		notes.length ? h("ul", {}, notes.map((n) => h("li", {}, n))) : null,
		problems.length ? h("div", { class: "gridbox", style: "max-height:40vh" }, h("table", { class: "grid" },
			h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "File"), h("th", { scope: "col" }, "Row"), h("th", { scope: "col" }, "Column"), h("th", { scope: "col" }, "Problem"))),
			h("tbody", {}, problems.slice(0, 200).map((p) => h("tr", {}, h("td", {}, p.file), h("td", {}, p.row ? String(p.row) : ""), h("td", {}, p.column || ""),
				h("td", {}, t(`editor.csv.err.${p.code}`, p.params || {}) + (p.skipped ? " (row skipped)" : ""))))))) : null,
		unknown.length ? h("p", { class: "hint" }, `Columns not used: ${unknown.join(", ")}`) : null,
		skipped.length ? h("p", { class: "hint" }, `Files that match no table: ${skipped.join(", ")}`) : null,
		h("p", { class: "hint" }, "Edit > Undo last import puts the codeplug back as it was."));
	modal(`Imported ${name}`, body, [{ label: "Close", primary: true }]);
}

function restore(b) {
	S.model = decode(b.image);
	S.keySlots = b.slots;
	S.dirty = b.dirty;
}

function undoImportCmd() {
	if (!S.undo) return say("No import to undo.");
	restore(S.undo);
	S.undo = null;
	show(S.view.includes(":") ? "channels" : S.view);
	refresh();
	say("Import undone.", "ok");
}

const enc = (text) => new TextEncoder().encode(text);

async function exportTableCmd() {
	const table = S.grid?.id;
	if (!CSV_TABLES[table]) return say("Open Channels, Zones, Contacts, RX Group Lists, DTMF Contacts or APRS first: this exports the table on screen.", "bad");
	// a byte order mark, so spreadsheet programs read names as UTF-8
	const r = await shellApi.saveFile(`${datedName(S.fileName)}-${CSV_TABLES[table].file}`, enc("\ufeff" + exportTable(S.model, table)), null);
	if (r) say(`Exported ${r.name}`, "ok");
}

async function exportCsvAllCmd() {
	const r = await shellApi.saveFile(`${datedName(S.fileName)}-csv.zip`, await zip(exportAll(S.model)), null);
	if (r) say(`Exported every table to ${r.name}`, "ok");
}

async function exportYamlCmd() {
	const { text, notes } = exportQdmr(S.model);
	const r = await shellApi.saveFile(`${datedName(S.fileName)}.yaml`, enc(text), null);
	if (!r) return;
	say(`Exported ${r.name}`, "ok");
	if (notes.length) modal("Exported as qdmr YAML", h("div", {}, h("p", {}, t("editor.qdmr.saved_notes")),
		h("ul", {}, notes.map((x) => h("li", {}, t(`editor.qdmr.note.${x.code}`, { n: x.n }))))), [{ label: "Close", primary: true }]);
}

async function saveCmd(asNew) {
	if (!shellApi) return;
	const bytes = saveBytes(image());
	const r = await shellApi.saveFile(`${datedName(S.fileName)}.bin`, bytes, asNew ? null : S.filePath);
	if (!r) return;
	S.filePath = r.path;
	S.fileName = r.name.replace(/\.bin$/, "");
	S.dirty = false;
	refresh();
	say(`Saved ${r.name}`, "ok");
}

function status() {
	const c = S.conn;
	document.getElementById("st-radio").textContent = c ? `${c.radio.name}${c.demo ? " (demo)" : c.cable ? " on a programming cable" : " on USB"} · firmware ${c.probe?.git || "?"}` :
		S.demo ? "Demo radio (not connected yet)" : "No radio connected";
}

async function ensureConn() {
	if (S.conn) return S.conn;
	say("Connecting…");
	S.conn = await connect(S.demo);
	status();
	return S.conn;
}

function progressDialog(title) {
	const bar = h("progress", { max: "1", value: "0" });
	const close = modal(title, h("div", {}, bar), []);
	return { set: (n, total) => { bar.max = total || 1; bar.value = n; }, close };
}

async function readCmd() {
	if (!await discardOk()) return;
	const c = await ensureConn();
	const p = progressDialog(`Reading ${c.radio.name}…`);
	try {
		const img = await readRadio(c, (n, total) => p.set(n, total));
		load(decode(img), `${c.radio.id}-codeplug`, null, img);
		S.keyBoard = c.radio.id;
		S.fromRadio = img.clone();
		say(`Read the codeplug from ${c.radio.name}.`, "ok");
	} finally { p.close(); }
}

async function writeCmd() {
	const errs = problems().filter((x) => x.level === "error");
	if (errs.length) { checkCmd(); return say(`Fix ${errs.length} problem${errs.length > 1 ? "s" : ""} before writing.`, "bad"); }
	const c = await ensureConn();
	const keep = h("input", { type: "checkbox", checked: S.keepIdentity });
	const go = await new Promise((resolve) => {
		modal(`Write to ${c.radio.name}`, h("div", {},
			h("p", {}, `Write this codeplug to the ${c.radio.name}${c.demo ? " (demo radio)" : ""}? Only the parts that differ are sent, then checked.`),
			h("p", { class: "hint" }, "What the radio holds now is saved first (File > Backups), so this write can be undone."),
			h("label", { class: "ck" }, keep, "Keep this radio's own name, DMR ID and boot text")),
		[{ label: "Write", primary: true, onClick: (close) => { close(); resolve(true); } }, { label: "Cancel", onClick: (close) => { close(); resolve(false); } }]);
	});
	if (!go) return;
	S.keepIdentity = keep.checked;
	const ask = async (title, message) => (shellApi ? (await shellApi.confirm({ title, message, buttons: ["Prepare", "Cancel"] })) === 0 : confirm(message));
	const p = progressDialog(`Writing ${c.radio.name}…`);
	try {
		const r = await writeRadio(c, image(), { fromThisRadio: S.fromRadio, keep: keep.checked, ask, progress: (n, total) => p.set(n, total),
			backup: async (img) => {
				try { return await backupImage(c, img); } catch (e) { throw new Error(`Couldn't save the backup (${e.message}), so nothing was written.`); }
			} });
		if (!r) return say("Write cancelled.");
		S.model.base = r.want;
		S.fromRadio = r.want.clone();
		const kept = r.saved ? ` The radio's previous codeplug is saved as ${r.saved.split(/[\\/]/).pop()} (File > Backups).` : "";
		say((r.bytes ? `Wrote ${r.bytes.toLocaleString()} bytes to ${c.radio.name} and checked them.` : `${c.radio.name} already has this codeplug: nothing to write.`) + kept, "ok");
	} finally { p.close(); }
}

function checkCmd() {
	const p = problems();
	const box = document.getElementById("problems");
	const where = (x) => (x.item ? `${x.table} ${x.item.number ?? ""} ${x.item.name ?? ""}` : x.table);
	box.replaceChildren(h("h2", {}, p.length ? `Codeplug check: ${p.length} item${p.length > 1 ? "s" : ""}` : "Codeplug check: no problems"),
		h("ul", {}, p.map((x) => h("li", { class: x.level }, `${x.level === "error" ? "Error" : "Warning"} — ${where(x)}: ${t(`editor.problem.${x.code}`, { ...x.params, field: x.field ? t(`editor.field.${x.field}`) : "" })}`))),
		h("button", { type: "button", class: "btn", onclick: () => { box.hidden = true; } }, "Close"));
	box.hidden = false;
	refresh();
}

function pickPort(ports) {
	const list = ports || [];
	const rf = (p) => p.vid === 0x1FC9 && p.pid === 0x0094;
	if (list.length === 1 && rf(list[0])) return shellApi.pickPort(list[0].portId);
	const sel = h("select", { size: "6", style: "width:100%" }, list.map((p) => h("option", { value: p.portId }, `${p.name}${p.portName ? ` (${p.portName})` : ""}${rf(p) ? " — RadioFoundry radio" : ""}`)));
	if (list.length) sel.value = (list.find(rf) || list[0]).portId;
	modal("Choose the radio's port", list.length ? sel : h("p", {}, "No serial ports found. Plug the radio in (turned on), or the programming cable, and try again."),
		[{ label: "Connect", primary: true, disabled: !list.length, onClick: (close) => { shellApi.pickPort(sel.value); close(); } },
			{ label: "Cancel", onClick: (close) => { shellApi.pickPort(""); close(); } }]);
}

// ── Backups: what each radio held before every write ──
function stamp(d = new Date()) {
	const p = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function backupImage(c, img) {
	if (!shellApi) return null;
	const name = `${c.radio.id}${c.demo ? "-demo" : ""}-before-write-${stamp()}.bin`;
	return shellApi.backup(name, saveBytes(img));
}

async function backupsCmd() {
	if (!shellApi) return;
	const list = await shellApi.backups();
	const when = (t) => new Date(t).toLocaleString();
	const body = list.length ? h("div", { class: "gridbox", style: "max-height:55vh" }, h("table", { class: "grid" },
		h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Saved"), h("th", { scope: "col" }, "File"), h("th", { scope: "col" }, ""))),
		h("tbody", {}, list.slice(0, 200).map((b) => h("tr", {}, h("td", {}, when(b.time)), h("td", {}, b.name),
			h("td", {}, h("button", { type: "button", class: "btn", onclick: async () => {
				if (!await discardOk()) return;
				const f = await shellApi.readBackup(b.name);
				const r = await openFile(f.name, f.bytes);
				if (r.kind !== "image") return say(`${f.name}: not a codeplug image.`, "bad");
				document.getElementById("modal").hidden = true;
				load(decode(r.image), f.name.replace(/\.bin$/, ""), null, r.image);
				S.dirty = true;	// a restore is written on purpose, never by accident
				refresh();
				say(`Opened backup ${f.name}. Write to radio puts it back on the radio.`, "ok");
			} }, "Open"))))))) : h("p", {}, "No backups yet. One is saved automatically every time you write to a radio.");
	modal("Codeplug backups", h("div", {}, h("p", { class: "hint" }, "Before every write the CPS saves what the radio held, so any write can be undone: open the backup and write it back."), body),
		[{ label: "Open folder", onClick: () => shellApi.openBackups() }, { label: "Close", primary: true }]);
}

// ── Start ──
async function start() {
	await Promise.all([loadStrings(), loadRadios()]);
	document.querySelectorAll("#toolbar [data-cmd]").forEach((b) => b.addEventListener("click", () => command(b.dataset.cmd)));
	shellApi?.onCommand((cmd, arg) => command(cmd, arg));
	document.addEventListener("keydown", (e) => {
		if (e.target.closest("input,select,#modal")) return;
		if (e.key === "Insert") command("add");
		else if (e.key === "Delete") command("delete");
	});
	window.addEventListener("beforeunload", (e) => { if (S.dirty) e.returnValue = ""; });
	status();
	show("channels");
	refresh();
	window.__cps = { S, command, show, importFile };	// for the UI test
}

start();
