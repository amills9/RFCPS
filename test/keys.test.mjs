// SPDX-License-Identifier: GPL-3.0-or-later
// Button definitions: the slot logic against RadioFoundry's keyassign.c rules, and the slots surviving encode/decode
import assert from "node:assert/strict";
import * as keys from "../app/ui/keys.js";
import { CodeplugImage } from "../app/engine/codeplug/image.js";
import { decode, encode } from "../app/engine/codeplug/model.js";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log("ok -", m); };
const s = new Array(keys.SLOTS).fill(0);
ok(keys.get(s, 0, false) === keys.FN.DEFAULT, "no marker: Default");
keys.set(s, 0, false, keys.FN.SCAN);
ok(s[0] === keys.MARKER && keys.get(s, 0, false) === keys.FN.SCAN, "set writes the marker and the press");
keys.set(s, 2, true, keys.FN.EMERGENCY);
ok(keys.get(s, 2, true) === keys.FN.EMERGENCY && s[3] === (keys.FN.EMERGENCY << 8), "SK3 long press: Emergency in the high byte");
keys.set(s, 1, false, keys.FN.EMERGENCY);
ok(keys.get(s, 1, false) === keys.FN.DEFAULT, "Emergency refused on a short press");
keys.set(s, 1, true, keys.FN.MONITOR);
ok(keys.get(s, 1, true) === keys.FN.DEFAULT, "Monitor refused on a long press");
const v1 = [keys.MARKER_V1, keys.FN.SCAN, keys.FN.POWER, 0, 0, 0, 0, 0, 0, 0];
ok(keys.get(v1, 0, false) === keys.FN.SCAN && keys.get(v1, 0, true) === keys.FN.POWER, "layout 1 read");
keys.set(v1, 1, false, keys.FN.KEY_LOCK);
ok(v1[0] === keys.MARKER && keys.get(v1, 0, false) === keys.FN.SCAN && keys.get(v1, 0, true) === keys.FN.POWER && keys.get(v1, 1, false) === keys.FN.KEY_LOCK, "layout 1 converted with its roles kept");
const foreign = [0x1234, 5, 6, 7, 0, 0, 0, 0, 0, 0];
keys.set(foreign, 0, false, keys.FN.SCAN);
ok(foreign[0] === keys.MARKER && foreign[2] === 0, "another firmware's slots cleared on the first change");

// through a codeplug image: written after encode, kept by decode → encode
const img = encode(decode(CodeplugImage.blank()));
keys.writeSlots(img.bytes, s);
const again = encode(decode(img));
ok(keys.readSlots(again.bytes).every((x, i) => x === s[i]), "slots survive decode/encode of the image");
ok(!keys.allowed(keys.FN.MONITOR, false, true) && keys.allowed(keys.FN.SCAN, false, true) && keys.isHome(keys.BOARDS.dm32, 2) && !keys.isHome(keys.BOARDS.dm32, 1), "DM-32UV P1/P2 are home keys: no Monitor there");
console.log(`\n${n} checks passed`);
