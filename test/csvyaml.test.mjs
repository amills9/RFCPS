// SPDX-License-Identifier: GPL-3.0-or-later
// CSV and qdmr YAML through RadioFoundry's engine: a codeplug out and back in, as the CPS's Export and Import do
import assert from "node:assert/strict";
import { CodeplugImage } from "../app/engine/codeplug/image.js";
import { decode, encode, newChannel, newContact, numberAll } from "../app/engine/codeplug/model.js";
import { exportAll, importAll, exportTable, importTable } from "../app/engine/codeplug/csv.js";
import { exportQdmr, importQdmr } from "../app/engine/codeplug/qdmr.js";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log("ok -", m); };
const m = decode(CodeplugImage.blank());
const tg = newContact({ name: "Gosford Ops", id: 20303, type: "group" });
m.contacts.push(tg);
m.channels.push(newChannel({ name: "2m Calling", rxHz: 146500000, txHz: 146500000 }));
m.channels.push(newChannel({ name: "DMR Simplex", rxHz: 438012500, txHz: 438012500, mode: "dmr", contact: tg }));
m.zones.push({ name: "Ham", channels: [...m.channels] });
numberAll(m);

const files = exportAll(m).map((f) => ({ name: f.name, text: f.data }));
ok(files.some((f) => f.name === "channels.csv"), `CSV export: ${files.map((f) => f.name).join(", ")}`);
const m2 = decode(CodeplugImage.blank());
const { results } = importAll(m2, files);
ok(results.length >= 3, "CSV import reads the tables back");
ok(m2.channels.map((c) => c.name).join() === "2m Calling,DMR Simplex", "channels back from CSV");
ok(m2.channels[1].contact?.name === "Gosford Ops", "the channel's contact reference survives CSV");
ok(m2.zones[0]?.channels.length === 2, "zone members survive CSV");
ok(decode(encode(m2)).channels.length === 2, "the imported codeplug encodes");

const one = exportTable(m, "channels");
const m3 = decode(CodeplugImage.blank());
m3.contacts.push(newContact({ name: "Gosford Ops", id: 20303, type: "group" }));
const r = importTable(m3, one);
ok(r.table === "channels" && r.added === 2, `one table: ${r.added} added`);

const { text } = exportQdmr(m);
ok(/channels:/.test(text) && /Gosford Ops/.test(text), "qdmr YAML export");
const m4 = decode(CodeplugImage.blank());
const q = importQdmr(m4, text);
ok(q.counts.channels === 2 && m4.channels[1].contact?.name === "Gosford Ops", "qdmr YAML back in, with references");
console.log(`\n${n} checks passed`);
