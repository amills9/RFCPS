// SPDX-License-Identifier: GPL-3.0-or-later
// Reading and writing the radio, the way RadioFoundry's web editor does it (site/static/js/editor/app.js): identify,
// prepare the settings storage, read, then plan, write, verify and finish. Demo mode uses RadioFoundry's simulated
// DM-1701 (engine/codeplug/fakecps.js), so the whole path runs with no hardware.
import { SerialStream, RFOUNDRY_USB } from "../engine/flasher/link.js";
import { CpsSerial, TransportError, keepIdentity, IDENTITY } from "../engine/codeplug/transport.js";
import { CodeplugImage } from "../engine/codeplug/image.js";
import { FakeCpsRadio } from "../engine/codeplug/fakecps.js";
import { areaForWrite } from "../engine/codeplug/kv.js";
import { t } from "./dom.js";

let radios = [];

export async function loadRadios() {
	try { radios = (await (await fetch("engine/data/radios.json")).json()).radios || []; } catch { radios = []; }
}

export const radioList = () => radios;

// A connection: {transport, radio, probe, cable, image (the radio's codeplug as last read), demo}
// demo: the id of the radio to simulate (radios.json), or true for the DM-1701. One simulated radio per model, so a
// write is still there on the next read
const fakes = new Map();
// The modes the simulated radio reports: the ones RadioFoundry builds for that radio (radios.json config.full)
const DEMO_MODES = ["DMR_TRUNK", "P25", "P25_TRUNK", "NXDN", "DMR_AES", "YSF"];
const demoFeatures = (r) => ["FM", "DMR", ...DEMO_MODES.filter((f) => (r?.config?.full ?? DEMO_MODES).includes(f))].join(",");
export async function connect(demo) {
	let stream, cable = false;
	if (demo) {
		const r = radios.find((x) => x.id === (demo === true ? "dm1701" : demo)) || radios.find((x) => x.id === "dm1701");
		const cp = r?.codeplug || { base: 0, end: 0xE00000, names: ["DM-1701"] };
		cable = r?.flash?.link === "serial-cable";
		if (!fakes.has(cp.names[0])) fakes.set(cp.names[0], new FakeCpsRadio({ board: cp.names[0], base: cp.base, end: cp.end,
			size: Math.max(0x1000000, cp.end), cable, image: CodeplugImage.blank().bytes, features: demoFeatures(r) }));
		stream = fakes.get(cp.names[0]).stream();
	} else {
		if (!navigator.serial) throw new Error("This build has no serial port access.");
		const port = await navigator.serial.requestPort();
		const info = port.getInfo?.() || {};
		cable = !(info.usbVendorId === RFOUNDRY_USB.usbVendorId && info.usbProductId === RFOUNDRY_USB.usbProductId);
		stream = await SerialStream.open(port);
	}
	const transport = new CpsSerial(stream, { cable });
	try {
		const { radio, probe } = await transport.identify(radios);
		return { transport, radio, probe, cable, image: null, demo };
	} catch (e) {
		await transport.close();
		throw e;
	}
}

export async function readRadio(c, progress) {
	c.image = await c.transport.read({ iddb: false, progress });
	return c.image;
}

// The settings storage another firmware left: RadioFoundry claims it once, after asking
async function ensureStorage(c, ask) {
	const s = await c.transport.storage();
	if (s?.region === "foreign") {
		if (!await ask(t("editor.storage.title"), `${t("editor.storage.text", { radio: c.radio.name })} ${t("editor.storage.text2")}`)) return false;
		if (!await c.transport.claimStorage()) throw new TransportError("storage_claim_failed");
	} else if (s?.region === "ours" && s.rangeForeign) {
		await c.transport.claimStorage().catch(() => false);
	}
	return true;
}

// model's image → the radio. fromThisRadio: the model was read from this radio (its settings area is an edit of it).
// keep: keep the radio's own name, DMR ID and boot text. backup(image): saves what the radio holds, before anything is
// written; when it fails the write doesn't happen
export async function writeRadio(c, file, { fromThisRadio, keep, ask, progress, backup }) {
	if (!await ensureStorage(c, ask)) return null;
	// what the radio holds now, read fresh: the backup must be the radio's codeplug, not an older read of it
	c.image = await c.transport.read({ iddb: false, progress });
	const saved = backup ? await backup(c.image) : null;
	areaForWrite(file.bytes, c.image.bytes, fromThisRadio ? fromThisRadio.bytes : null);
	const kept = keepIdentity(file, c.image);
	const differs = IDENTITY.some(([a, b]) => kept.bytes.subarray(a, b).some((x, i) => x !== file.bytes[a + i]));
	const want = keep && differs ? kept : file;
	const plan = await c.transport.plan(want, c.image, { iddb: false });
	if (!plan.plan.length) return { bytes: 0, want, saved };
	const r = await c.transport.write(want, c.image, { iddb: false, progress });
	await c.transport.verify(want, r.plan, { progress });
	await c.transport.finish();
	c.image = want.clone();
	return { bytes: r.bytes, want, saved };
}

export function radioError(e) {
	if (e instanceof TransportError) return t(`editor.radio_err.${e.code}`, e.params || {});
	if (e?.name === "NotFoundError") return null;	// the port chooser was closed
	return e?.message || String(e);
}
