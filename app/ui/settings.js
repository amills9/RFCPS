// SPDX-License-Identifier: GPL-3.0-or-later
// General Settings and Signaling Tones: the codeplug's general record (records.js) and RadioFoundry's settings area
// (engine/codeplug/kv.js, docs/spec/codeplug-settings.md). A setting of the settings area is "Not set" when its key is
// absent: the radio then keeps its own setting (what Settings on the radio holds).
import { h, t } from "./dom.js";
import { fieldRows } from "./fields.js";
import { LIMITS } from "../engine/codeplug/records.js";
import { KEYS, RECORD_KEYS, SIG_STEPS, SIG_HZ_MAX, SIG_HZ_UNIT, SIG_MS_MAX, keyValid } from "../engine/codeplug/kv.js";
import { offeredKinds } from "../engine/codeplug/modes.js";

const row = (label, input, help) => [h("label", { title: help || null }, label), h("div", {}, input, help ? h("div", { class: "fhelp" }, help) : null)];
const mark = (el, ok) => { el.style.borderColor = ok ? "" : "#c42b1c"; return ok; };

// A text box: parse(s) gives {value} or {error}; nothing changes until it is valid
function textBox(value, parse, put, attrs = {}) {
	const i = h("input", { type: "text", value: value ?? "", ...attrs });
	const err = h("div", { class: "fhelp err" });
	i.addEventListener("change", () => {
		const r = parse(i.value);
		err.textContent = r.error || "";
		if (mark(i, !r.error)) put(r.value);
	});
	return h("div", {}, i, err);
}

const text = (max) => (s) => (s.length > max ? { error: `Up to ${max} characters` } : { value: s });
const int = (lo, hi) => (s) => {
	const n = Number(s.trim() || 0);
	return Number.isInteger(n) && n >= lo && n <= hi ? { value: n } : { error: `A whole number from ${lo} to ${hi}` };
};
// Hang times are kept in 0.5 s steps (0 to 255); shown in seconds
const halfSeconds = (s) => {
	const n = Number(s.trim() || 0) * 2;
	return Number.isInteger(n) && n >= 0 && n <= 255 ? { value: n } : { error: "Seconds from 0 to 127.5, in steps of 0.5" };
};
// A number kept as a settings area key: empty is Not set
const areaNumber = (name) => {
	const k = KEYS.find((x) => x.name === name);
	return (s) => {
		if (!s.trim()) return { value: null };
		const n = Number(s.trim());
		return keyValid(k, n) ? { value: n } : { error: `A DMR ID from ${k.min} to ${k.max}, 0 for Off, or empty for Not set` };
	};
};

function onOff(g, key, onChange) {
	const s = h("select", {}, h("option", { value: "" }, "Not set"), h("option", { value: "1" }, "On"), h("option", { value: "0" }, "Off"));
	s.value = g[key] == null ? "" : g[key] ? "1" : "0";
	s.addEventListener("change", () => { g[key] = s.value === "" ? null : s.value === "1"; onChange(); });
	return s;
}

// features: the connected radio's modes (null with no radio: every mode)
export function generalForm(m, onChange, features) {
	const g = m.general;
	const set = (key) => (v) => { g[key] = v; onChange(); };
	const box = (legend, rows, note) => h("fieldset", {}, h("legend", {}, legend), note ? h("p", { class: "hint", style: "margin-bottom:8px" }, note) : null, h("div", { class: "form" }, rows.flat()));
	// The modes' radio-wide settings (P25 and NXDN unit IDs, the YSF callsign), as their modules declare them
	const modes = offeredKinds(m, features).filter((k) => k.module.settings).map((k) => {
		const st = k.module.settings;
		const now = () => m.modeSettings?.[k.id] ?? st.decode(null);
		return box(KIND_NAMES[k.id] || k.short, fieldRows(st.fields, now(), (key) => now()[key], (key, v) => {
			m.modeSettings = { ...m.modeSettings, [k.id]: { ...now(), [key]: v } };
			onChange();
		}));
	});
	return h("div", {},
		box("Radio", [
			row("Radio name", textBox(g.radioName, text(LIMITS.radioName), set("radioName"), { maxlength: LIMITS.radioName }), "Usually your callsign. Sent as talker alias."),
			row("DMR ID", textBox(g.dmrId || "", int(0, 0xFFFFFF), set("dmrId"), { maxlength: 8 }), "Your own DMR ID from RadioID.net."),
		]),
		box("Boot text", [
			row("Line 1", textBox(g.bootLine1, text(LIMITS.bootText), set("bootLine1"), { maxlength: LIMITS.bootText })),
			row("Line 2", textBox(g.bootLine2, text(LIMITS.bootText), set("bootLine2"), { maxlength: LIMITS.bootText })),
		]),
		box("DMR hang times", [
			row("Group call (s)", textBox(String((g.groupHang || 0) / 2), halfSeconds, set("groupHang"))),
			row("Private call (s)", textBox(String((g.privateHang || 0) / 2), halfSeconds, set("privateHang"))),
		], "How long PTT answers the last call, in seconds (steps of 0.5)."),
		box("Data services", [
			row("ARS server", textBox(g.arsServer ?? "", areaNumber("arsServer"), set("arsServer"), { maxlength: 8, placeholder: "Not set" }),
				"The DMR ID of the presence server the radio registers with. Empty leaves the radio's own setting; 0 turns ARS off."),
			row("IP gateway", textBox(g.ipGateway ?? "", areaNumber("ipGateway"), set("ipGateway"), { maxlength: 8, placeholder: "Not set" }),
				"The DMR ID of the radio that carries the computer's packets to other networks over the USB network. Empty leaves the radio's own setting; 0 turns it off."),
		]),
		box("Sound", [
			row("Call end tone", onOff(g, "callEndTone", onChange)),
			row("TOT warning tone", onOff(g, "totWarnTone", onChange)),
			row("Battery tone", onOff(g, "batteryTone", onChange)),
			row("TX denied tone", onOff(g, "txDenyTone", onChange)),
		], "Settings > Sound on the radio. Not set leaves the radio's own setting."),
		...modes);
}
const KIND_NAMES = { 2: "P25", 3: "P25 trunked", 4: "NXDN", 103: "YSF" };

// ── Signaling tones (Settings > Signaling tones on the radio): Start, End and Idle tones ──
const OUTPUTS = ["The radio's own sound", "Off", "Speaker", "On air", "Speaker + on air"];
const SIG_NAMES = { sigBegin: "Start tone", sigEnd: "End tone", sigIdle: "Idle tone" };

export function signalingView(m, onChange) {
	return h("div", {},
		h("p", { class: "hint", style: "margin-bottom:10px" }, "Settings > Signaling tones on the radio. Not set leaves the radio's own setting. " +
			"A step of 0 ms ends the chain, and a chain with no steps plays the standard sound."),
		...RECORD_KEYS.map((k) => sigCard(m, k, onChange)));
}

function sigCard(m, k, onChange) {
	const g = m.general, card = h("fieldset", { class: "sig" });
	const put = (rec) => { g[k.name] = rec; onChange(); draw(); };
	const draw = () => {
		const rec = g[k.name];
		const legend = h("legend", {}, SIG_NAMES[k.name]);
		if (rec == null) {
			card.className = "sig off";
			card.replaceChildren(legend, h("div", { class: "tools" }, h("span", { class: "hint" }, "Not set: the radio keeps its own setting. "),
				h("button", { type: "button", class: "btn", onclick: () => put({ dmr: 0, fm: 0, hz: Array(SIG_STEPS).fill(0), ms: Array(SIG_STEPS).fill(0) }) }, "Customize")));
			return;
		}
		card.className = "sig";
		const out = (key, air) => {
			const s = h("select", {}, OUTPUTS.map((l, v) => (air || v < 3 ? h("option", { value: String(v) }, l) : null)));
			s.value = String(rec[key]);
			s.addEventListener("change", () => put({ ...rec, [key]: Number(s.value) }));
			return s;
		};
		let total = 0, ended = false;
		const rows = Array.from({ length: SIG_STEPS }, (_, i) => {
			const dim = ended;
			if (rec.ms[i] === 0) ended = true; else if (!dim) total += rec.ms[i];
			const cell = (key, max, step) => {
				const inp = h("input", { type: "number", min: "0", max: String(max), step: String(step), value: String(rec[key][i]) });
				mark(inp, rec[key][i] <= max && rec[key][i] % step === 0);
				inp.addEventListener("change", () => {
					const n = Math.trunc(Number(inp.value));
					put({ ...rec, [key]: rec[key].map((x, j) => (j === i ? (Number.isFinite(n) && n >= 0 ? n : 0) : x)) });
				});
				return h("td", {}, inp);
			};
			return h("tr", { class: dim ? "dim" : null }, h("th", { scope: "row" }, String(i + 1)), cell("hz", SIG_HZ_MAX, SIG_HZ_UNIT), cell("ms", SIG_MS_MAX, 10));
		});
		const table = (part) => h("table", { class: "grid sigsteps" }, h("thead", {}, h("tr", {}, h("th", {}, "Step"), h("th", {}, "Hz"), h("th", {}, "ms"))), h("tbody", {}, part));
		const roll = h("div", { class: "sigroll" });
		roll.innerHTML = rollSvg(rec);
		const play = h("button", { type: "button", class: "btn", onclick: () => playChain(rec, play) }, "Play");
		card.replaceChildren(legend,
			h("div", { class: "sigbody" },
				h("div", { class: "form sigside" },
					h("label", {}, "DMR output"), out("dmr", k.air),
					h("label", {}, "FM output"), out("fm", k.fmAir),
					h("label", {}, "Chain"), h("div", {}, roll, h("div", { class: "fhelp" + (total > SIG_MS_MAX ? " err" : "") },
						total === 0 ? "No steps: the standard sound" : total > SIG_MS_MAX ? `Total ${total} ms: the radio cuts it at ${SIG_MS_MAX} ms` : `Total ${total} ms of ${SIG_MS_MAX} ms`)),
					h("span"), h("div", { class: "tools" }, play, h("button", { type: "button", class: "btn", onclick: () => put(null) }, "Not set"))),
				table(rows.slice(0, SIG_STEPS / 2)), table(rows.slice(SIG_STEPS / 2))));
	};
	draw();
	return card;
}

// The chain as pitch against time: a bar per step, as wide as it lasts on a SIG_MS_MAX axis and as high as its
// frequency. A pause is a tick on the baseline; what runs past the limit is red. Numbers only, safe as markup
function rollSvg(rec) {
	const W = 900, H = 60;
	let x = 0, out = "";
	for (let i = 0; i < SIG_STEPS && rec.ms[i] > 0; i++) {
		const w = rec.ms[i], hz = Math.min(rec.hz[i], SIG_HZ_MAX);
		const fill = x + w > SIG_MS_MAX ? "#c42b1c" : "#0f6cbd";
		if (hz === 0) out += `<rect x="${x}" y="${H - 3}" width="${Math.max(w - 2, 1)}" height="3" fill="#8a8a8a"/>`;
		else {
			const bh = Math.max(4, Math.round((hz / SIG_HZ_MAX) * (H - 4)));
			out += `<rect x="${x}" y="${H - bh}" width="${Math.max(w - 2, 1)}" height="${bh}" rx="2" fill="${fill}"/>`;
		}
		x += w;
	}
	const grid = [300, 600].map((v) => `<line x1="${v}" x2="${v}" y1="0" y2="${H}" stroke="#d6d6d6"/>`).join("");
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="60"><rect width="${W}" height="${H}" fill="#fff" stroke="#cfcfcf"/>${grid}${out}</svg>`;
}

// Plays the chain on the computer's speaker: a sine per step with 2 ms fades, as the radio makes it
let audio = null;
function playChain(rec, btn) {
	try {
		audio ??= new AudioContext();
		const now = audio.currentTime + 0.05;
		let at = now;
		for (let i = 0; i < SIG_STEPS && rec.ms[i] > 0; i++) {
			const d = Math.min(rec.ms[i], SIG_MS_MAX) / 1000;
			if (rec.hz[i] > 0) {
				const o = audio.createOscillator(), gain = audio.createGain();
				o.frequency.value = Math.min(rec.hz[i], SIG_HZ_MAX);
				gain.gain.setValueAtTime(0, at);
				gain.gain.linearRampToValueAtTime(0.25, at + 0.002);
				gain.gain.setValueAtTime(0.25, Math.max(at + 0.002, at + d - 0.002));
				gain.gain.linearRampToValueAtTime(0, at + d);
				o.connect(gain).connect(audio.destination);
				o.start(at);
				o.stop(at + d + 0.01);
			}
			at += d;
		}
		btn.disabled = true;
		setTimeout(() => { btn.disabled = false; }, Math.max(100, (at - now) * 1000 + 100));
	} catch {
		btn.textContent = "No audio here";
	}
}
