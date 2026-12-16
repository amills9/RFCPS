// SPDX-License-Identifier: GPL-3.0-or-later
// Button definitions: the open-firmware codeplug's ten quick-key slots (RadioFoundry core/input/keyassign.c,
// docs/spec/ui.md 3.1, open-firmware-cps.md 7.2), EEPROM 0x7524, 2 bytes little endian each. Slot 0 is the marker
// 0x4B02 (layout 2); slot 1 + k is role k (the board's reassignable keys in order): press in the low byte, long press
// in the high byte. Layout 1 (0x4B01) is read and converted on the first change; without a marker the slots are
// another firmware's and every key keeps the radio's own job. The radio reads them again after every codeplug write,
// and Settings > Keys on the radio edits the same slots.
import { EE } from "../engine/codeplug/image.js";
import { KEY_BOARDS } from "./boards.js";

export const SLOTS_ADDR = EE + 0x7524;
export const SLOTS = 10;
export const ROLES = 9;
export const MARKER = 0x4B02, MARKER_V1 = 0x4B01;
const V1_ROLES = 3;

// keyfn_t values: stored, append-only. label as on the radio (Settings > Keys)
export const FN = {
	DEFAULT: 0, NONE: 1, MONITOR: 2, TALK_TARGET: 3, POWER: 4, ZONE_UP: 5, ZONE_DOWN: 6, SCAN: 7, EMERGENCY: 8,
	HEAR_ALL: 9, MONITOR_LATCH: 10, KEY_LOCK: 11, CALL_BACK: 12, HOME_ZONE: 13, COPY_VFO: 14, DUAL_WATCH: 15, AB: 16,
	VFO_TOGGLE: 17, TONE_BURST: 18, TALK_LABEL: 19, SCAN_SKIP: 20, MONITOR_TOGGLE: 21, SPLIT: 22, YSF_ROOMS: 23,
};
export const FN_COUNT = 24;
export const FUNCTIONS = [
	[FN.DEFAULT, "Default"], [FN.NONE, "Nothing"], [FN.MONITOR, "Monitor"], [FN.TALK_TARGET, "Talk target"],
	[FN.POWER, "Power level"], [FN.ZONE_UP, "Next zone"], [FN.ZONE_DOWN, "Prev zone"], [FN.SCAN, "Scan"],
	[FN.SCAN_SKIP, "Scan skip"], [FN.MONITOR_TOGGLE, "Monitor toggle"], [FN.SPLIT, "Talkaround/Rev"],
	[FN.KEY_LOCK, "Key lock"], [FN.HOME_ZONE, "Home zone"], [FN.TONE_BURST, "Tone burst"], [FN.COPY_VFO, "Copy to VFO"],
	[FN.VFO_TOGGLE, "VFO/Channel"], [FN.CALL_BACK, "Call back"], [FN.TALK_LABEL, "TG name / number"],
	[FN.DUAL_WATCH, "Dual watch"], [FN.AB, "A/B"], [FN.YSF_ROOMS, "Rooms"], [FN.EMERGENCY, "Emergency"],
];

// What Default does on each key, where it is written down (docs/user/23-radios.md, key roles): [press, long press]
const DEFAULTS = {
	dm1701: [["Monitor", "nothing"], ["A/B", "Dual watch on/off"], ["Power level", "Emergency"], ["Prev zone", "Prev zone"], ["Next zone", "Next zone"]],
	md380: [["Monitor", "nothing"], ["A/B", "Dual watch on/off"]],
	mduv380: [["Monitor", "nothing"], ["A/B", "Dual watch on/off"]],
};

// The keys each radio lets you reassign, in role order, read from RadioFoundry's boards (boards.js, generated).
// Radios with none are left out
export const BOARDS = Object.fromEntries(Object.entries(KEY_BOARDS).filter(([, b]) => b.keys.length)
	.map(([id, b]) => [id, { keys: b.keys.slice(0, ROLES), home: b.home, defaults: DEFAULTS[id] }]));

// keyassign_allowed: Monitor and Tone burst need the key held, so press only; Emergency is hold only.
// keyassign_home_allowed: none of the three on a home key (docs/spec/ui.md 3.1, Home keys)
export function allowed(fn, hold, home = false) {
	if (fn < 0 || fn >= FN_COUNT || fn === FN.HEAR_ALL || fn === FN.MONITOR_LATCH) return false;
	if (home && (fn === FN.MONITOR || fn === FN.TONE_BURST || fn === FN.EMERGENCY)) return false;
	return hold ? fn !== FN.MONITOR && fn !== FN.TONE_BURST : fn !== FN.EMERGENCY;
}

// The role is one of the board's home keys (the last `home` of its keys)
export const isHome = (board, role) => !!board.home && role >= board.keys.length - board.home;

export function readSlots(bytes) {
	const s = new Array(SLOTS).fill(0);
	if (!bytes || bytes.length < SLOTS_ADDR + 2 * SLOTS) return s;
	for (let i = 0; i < SLOTS; i++) s[i] = bytes[SLOTS_ADDR + 2 * i] | (bytes[SLOTS_ADDR + 2 * i + 1] << 8);
	return s;
}

export function writeSlots(bytes, slots) {
	for (let i = 0; i < SLOTS; i++) {
		bytes[SLOTS_ADDR + 2 * i] = slots[i] & 0xFF;
		bytes[SLOTS_ADDR + 2 * i + 1] = (slots[i] >> 8) & 0xFF;
	}
}

// keyassign_get
export function get(slots, role, hold) {
	let v;
	if (slots[0] === MARKER && role < ROLES) v = hold ? slots[1 + role] >> 8 : slots[1 + role] & 0xFF;
	else if (slots[0] === MARKER_V1 && role < V1_ROLES) v = slots[1 + 2 * role + (hold ? 1 : 0)];
	else return FN.DEFAULT;
	return v < FN_COUNT && allowed(v, hold) ? v : FN.DEFAULT;
}

// keyassign_set: slots without our marker are another firmware's (cleared) or layout 1 (carried over) first
export function set(slots, role, hold, fn) {
	if (role >= ROLES) return;
	if (slots[0] !== MARKER) {
		const v2 = new Array(SLOTS).fill(0);
		v2[0] = MARKER;
		for (let r = 0; r < V1_ROLES; r++) v2[1 + r] = get(slots, r, false) | (get(slots, r, true) << 8);
		slots.splice(0, SLOTS, ...v2);
	}
	const v = allowed(fn, hold) ? fn : FN.DEFAULT;
	slots[1 + role] = hold ? (slots[1 + role] & 0xFF) | (v << 8) : (slots[1 + role] & 0xFF00) | v;
}

// Every key back to Default, keeping the marker (so the radio stops reading another firmware's slots)
export function resetAll(slots) {
	slots.splice(0, SLOTS, MARKER, ...new Array(SLOTS - 1).fill(0));
}
