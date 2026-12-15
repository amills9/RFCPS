// SPDX-License-Identifier: GPL-3.0-or-later
// Engine smoke test: RadioFoundry's own codeplug code, run under Node, against its simulated DM-1701.
// node test/engine.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CodeplugImage } from "../app/engine/codeplug/image.js";
import { decode, encode, empty, newChannel, newContact, validate } from "../app/engine/codeplug/model.js";
import { CpsSerial } from "../app/engine/codeplug/transport.js";
import { FakeCpsRadio } from "../app/engine/codeplug/fakecps.js";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log("ok -", m); };
const radios = JSON.parse(readFileSync(new URL("../app/engine/data/radios.json", import.meta.url))).radios;

// 1. A blank codeplug: decode, add a channel and a contact, encode, decode again
const m = decode(CodeplugImage.blank());
ok(Array.isArray(m.channels), "blank codeplug decodes");
const before = m.channels.length;
const c = newChannel({ name: "2m Calling", rxHz: 146500000, txHz: 146500000 });
m.channels.push(c);
m.contacts.push(newContact({ name: "Gosford Ops", id: 20303, type: "group" }));
const img = encode(m);
const back = decode(img);
ok(back.channels.length === before + 1, `channel round-trips (${back.channels.length})`);
const ch = back.channels.find((x) => x.name === "2m Calling");
ok(ch && ch.rxHz === 146500000, "channel name and RX frequency survive encode/decode");
ok(back.contacts.some((x) => x.name === "Gosford Ops"), "contact survives");
const probs = validate(back, {});
ok(Array.isArray(probs), `validate runs (${probs.length} problems)`);

// 2. Read and write a simulated DM-1701 through the real transport
const radio = new FakeCpsRadio({ board: "DM-1701", image: CodeplugImage.blank().bytes, features: "FM,DMR,DMR_TRUNK,P25,P25_TRUNK,NXDN" });
const tr = new CpsSerial(radio.stream());
const { radio: r } = await tr.identify(radios);
ok(r && /1701/i.test(r.name || r.id), `identify finds ${r && r.name}`);
const read = await tr.read({ iddb: false });
ok(read instanceof CodeplugImage, "read from the radio gives an image");
const rm = decode(read);
rm.channels.push(newChannel({ name: "Written", rxHz: 439000000, txHz: 439000000 }));
const want = encode(rm);
const res = await tr.write(want, read, { iddb: false });
await tr.verify(want, res.plan, {});
await tr.finish();
ok(res.bytes > 0, `write sent ${res.bytes} bytes`);
const again = decode(await tr.read({ iddb: false }));
ok(again.channels.some((x) => x.name === "Written"), "the written channel reads back");
await tr.close();
console.log(`\n${n} checks passed`);
