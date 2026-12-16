// SPDX-License-Identifier: GPL-3.0-or-later
// The channel page, laid out as the stock DM-1701 CPS's Channel Information: Digital/Analog Data, Digital Data and
// Analog Data boxes (the boxes a mode doesn't use are greyed), plus a box for a RadioFoundry mode (P25, P25 trunked,
// NXDN, DMR Tier III, DMR AES, YSF) with its system and its own fields; |< << >> >| Add Delete at the bottom.
import { h, t, mhz, parseMhz } from "./dom.js";
import { fieldRows } from "./fields.js";
import { LIMITS, POWER_NAMES } from "../engine/codeplug/records.js";
import { kindRow, offeredKinds, typeName } from "../engine/codeplug/modes.js";
import { setKind, systemTx, newSystem, standIn } from "../engine/codeplug/channelmodes.js";

const CTCSS = ["67.0", "69.3", "71.9", "74.4", "77.0", "79.7", "82.5", "85.4", "88.5", "91.5", "94.8", "97.4", "100.0", "103.5", "107.2", "110.9",
	"114.8", "118.8", "123.0", "127.3", "131.8", "136.5", "141.3", "146.2", "151.4", "156.7", "159.8", "162.2", "165.5", "167.9", "171.3", "173.8",
	"177.3", "179.9", "183.5", "186.2", "189.9", "192.8", "196.6", "199.5", "203.5", "206.5", "210.7", "218.1", "225.7", "229.1", "233.6", "241.8", "250.3", "254.1"];
// as RadioFoundry's web editor offers them (editor/views.js totOptions, powerOptions)
const TOT = [[0, "Radio Default"], ...[...Array(255).keys()].map((i) => (i + 1) * 15).map((s) => [s, s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} (${s} s)`])];
const PW = { Min: "Minimum", Low: "Low", Mid: "Medium", High: "High", Max: "Maximum" };
const POWERS = [[0, "Radio Default"], ...[...Array(10).keys()].map((i) => i + 1).map((n) => [n, POWER_NAMES[n] ? PW[POWER_NAMES[n]] : `Level ${n - 1}`])];
const KIND_LABEL = { 1: "DMR Tier III", 2: "P25", 3: "P25 trunked", 4: "NXDN", 5: "DMR AES", 103: "YSF" };

// o: {index, count, features, onChange(rerender), onGo(i), onAdd(), onDelete(c), onList(), onSystem(s)}; o.vfo: a VFO record
// (FM or DMR only, since the record has no room for a RadioFoundry mode; no scan flags and no paging)
export function channelEditor(m, c, o) {
	const kind = c.kind ? kindRow(c.kind)?.module : null;
	const rec = kind ? kind.recordFields || [] : null;	// the record's fields a kind uses (null: a plain FM/DMR channel)
	const dmr = !c.kind && c.mode === "dmr";
	const fm = !c.kind && c.mode === "fm";
	const uses = (f) => (rec ? rec.includes(f) : dmr);
	const own = !kind || kind.ownFreqs !== false;	// the kind has frequencies of its own (P25 trunked: the system's)
	const changed = (rerender = false) => o.onChange(rerender);

	const f2 = (label, input) => [h("label", {}, label), input];
	const text = (v, set, attrs = {}) => { const i = h("input", { type: "text", value: v ?? "", ...attrs }); i.addEventListener("change", () => { if (set(i.value) === false) i.style.borderColor = "#c42b1c"; else { i.style.borderColor = ""; changed(); } }); return i; };
	const sel = (v, opts, set, attrs = {}) => { const s = h("select", attrs, opts.map(([k, l]) => h("option", { value: String(k) }, l))); s.value = String(v); s.addEventListener("change", () => { set(s.value); changed(true); }); return s; };
	const chk = (v, label, set, attrs = {}) => { const i = h("input", { type: "checkbox", checked: !!v, ...attrs }); i.addEventListener("change", () => { set(i.checked); changed(true); }); return [h("span"), h("label", { class: "ck" }, i, label)]; };
	const freq = (key) => text(mhz(c[key]), (v) => { const hz = parseMhz(v); if (hz == null) return false; c[key] = hz; }, { disabled: !own });

	// Channel mode: FM, DMR and the RadioFoundry modes this radio runs (all of them with no radio connected)
	const modes = [["fm", "Analog (FM)"], ["dmr", "Digital (DMR)"], ...(o.vfo ? [] : offeredKinds(m, o.features)).map((k) => [`k${k.id}`, KIND_LABEL[k.id] || k.short])];
	const modeSel = sel(c.kind ? `k${c.kind}` : c.mode, modes, (v) => {
		if (v.startsWith("k")) setKind(m, c, Number(v.slice(1)));
		else setKind(m, c, 0, v);
	});
	const tx = c.kind ? (c.system && !systemTx(c.system) ? null : c.tagTx) : !c.rxOnly;

	const left = h("div", { class: "form" },
		f2("Channel Mode", modeSel),
		f2("Band Width", sel(c.bw, [[12.5, "12.5 kHz"], [25, "25 kHz"]], (v) => { c.bw = Number(v); }, { disabled: !!c.kind })),
		f2("Squelch", sel(c.squelch, [[0, "Radio Default"], ...[...Array(21).keys()].map((n) => [n + 1, String(n + 1)])], (v) => { c.squelch = Number(v); }, { disabled: !fm })),
		f2("TOT", sel(c.tot, TOT, (v) => { c.tot = Number(v); })),
		f2("Power", sel(c.power, POWERS, (v) => { c.power = Number(v); })));
	const right = h("div", { class: "form" },
		f2("Channel Name", text(c.name, (v) => { c.name = v.slice(0, LIMITS.name); }, { maxlength: String(LIMITS.name) })),
		f2("RX Frequency (MHz)", freq("rxHz")),
		f2("TX Frequency (MHz)", freq("txHz")),
		...(c.kind ? chk(tx, tx === null ? "Transmit (never on this system)" : "Transmit allowed", (v) => { c.tagTx = v; }, { disabled: tx === null }) :
			chk(c.rxOnly, "Rx Only", (v) => { c.rxOnly = v; })),
		...(o.vfo ? [] : [...chk(c.zoneSkip, "Skip in zone scan", (v) => { c.zoneSkip = v; }),
			...chk(c.allSkip, "Skip in all-channel scan", (v) => { c.allSkip = v; })]));

	const digital = h("fieldset", { class: uses("contact") || dmr ? "" : "off" }, h("legend", {}, "Digital Data"), h("div", { class: "form" },
		f2(c.kind === 2 || c.kind === 3 ? "Talkgroup" : "Contact Name", sel(c.contact?.number ?? 0, [[0, "None"], ...m.contacts.map((x) => [x.number ?? 0, `${x.name} (${x.id})`])],
			(v) => { c.contact = m.contacts.find((x) => String(x.number) === v) ?? null; }, { disabled: !uses("contact") })),
		f2("Group List", sel(c.rxList?.number ?? 0, [[0, "None"], ...m.rxLists.map((x) => [x.number ?? 0, x.name])],
			(v) => { c.rxList = m.rxLists.find((x) => String(x.number) === v) ?? null; }, { disabled: !uses("rxList") })),
		f2("Color Code", sel(c.colorCode, [...Array(16).keys()].map((n) => [n, String(n)]), (v) => { c.colorCode = Number(v); }, { disabled: !uses("colorCode") })),
		f2("Repeater Slot", sel(c.timeslot, [[1, "1"], [2, "2"]], (v) => { c.timeslot = Number(v); }, { disabled: !uses("timeslot") }))));

	const tone = (key) => {
		const i = h("input", { type: "text", value: c[key] || "", list: "ctcss", placeholder: "None", disabled: !fm });
		i.addEventListener("change", () => { c[key] = i.value.trim(); changed(); });
		return i;
	};
	const analog = h("fieldset", { class: fm ? "" : "off" }, h("legend", {}, "Analog Data"),
		h("datalist", { id: "ctcss" }, CTCSS.map((x) => h("option", { value: x })), ["D023N", "D025N", "D026N", "D031N", "D032N", "D043N", "D047N", "D051N", "D054N", "D065N", "D071N", "D072N", "D073N", "D074N", "D114N", "D115N", "D116N", "D125N", "D131N", "D132N", "D134N", "D143N", "D152N", "D155N", "D156N", "D162N", "D165N", "D172N", "D174N", "D205N", "D223N", "D226N", "D243N", "D244N", "D245N", "D251N", "D261N", "D263N", "D265N", "D271N", "D306N", "D311N", "D315N", "D331N", "D343N", "D346N", "D351N", "D364N", "D365N", "D371N", "D411N", "D412N", "D413N", "D423N", "D431N", "D432N", "D445N", "D464N", "D465N", "D466N", "D503N", "D506N", "D516N", "D532N", "D546N", "D565N", "D606N", "D612N", "D624N", "D627N", "D631N", "D632N", "D654N", "D662N", "D664N", "D703N", "D712N", "D723N", "D731N", "D732N", "D734N", "D743N", "D754N"].map((x) => h("option", { value: x }))),
		h("div", { class: "form" }, f2("CTCSS/DCS Dec", tone("rxTone")), f2("CTCSS/DCS Enc", tone("txTone"))));

	let modeBox = null;
	if (kind) {
		const sysType = kind.systemType;
		const systems = (m.systems || []).filter((s) => s.type === sysType);
		const sysRow = sysType ? [
			h("label", {}, "System"),
			h("div", { class: "tools" },
				sel(c.system ? systems.indexOf(c.system) : -1, [[-1, kind.optionalSystem ? "None" : "Choose a system…"], ...systems.map((s, i) => [i, s.name])],
					(v) => { c.system = systems[Number(v)] ?? null; Object.assign(c, standIn(m, c)); }),
				h("button", { type: "button", class: "btn", onclick: () => { const s = newSystem(m, sysType, `${typeName(sysType)} system`); m.systems.push(s); c.system = s; o.onSystem(s); } }, "New system…"),
				c.system ? h("button", { type: "button", class: "btn", onclick: () => o.onSystem(c.system) }, "Edit system") : null),
		] : [];
		const p = c.params || {};
		modeBox = h("fieldset", {}, h("legend", {}, `${KIND_LABEL[c.kind] || kindRow(c.kind).short} Data — RadioFoundry`),
			!own ? h("p", { class: "hint" }, "The frequencies come from the system's control channels.") : null,
			h("div", { class: "form" }, sysRow, fieldRows(kind.fields(p), p, (k) => p[k], (k, v) => { p[k] = v; changed(); })));
	}

	const nav = o.vfo ? null : h("div", { class: "dual-nav" }, h("span", {}, `${o.index + 1} of ${o.count}`),
		btn("|<", () => o.onGo(0), o.index === 0), btn("<<", () => o.onGo(o.index - 1), o.index === 0),
		btn(">>", () => o.onGo(o.index + 1), o.index >= o.count - 1), btn(">|", () => o.onGo(o.count - 1), o.index >= o.count - 1),
		btn("Add", o.onAdd), btn("Delete", () => o.onDelete(c)), btn("Back to list", o.onList));

	return h("div", { class: "chpage" },
		h("div", { class: "chtop" },
			h("fieldset", { style: "flex: 3 1 640px" }, h("legend", {}, "Digital/Analog Data"), h("div", { class: "cols2" }, left, right)),
			h("div", { style: "flex: 1 1 300px; display:flex; flex-direction:column; gap:12px" }, digital)),
		modeBox, analog, nav);
}

function btn(label, fn, dis = false) {
	return h("button", { type: "button", class: "btn", disabled: dis, onclick: fn }, label);
}
