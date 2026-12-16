// SPDX-License-Identifier: GPL-3.0-or-later
// Copies RadioFoundry's codeplug engine into app/engine/ from a RadioFoundry checkout, unchanged:
//   node scripts/sync-engine.mjs ../radiofoundry [built site directory, for radios.json]
// Then run npm test. The engine is MIT licensed (The RadioFoundry Authors); its LICENSE goes with it.
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { writeBoards } from "./sync-keys.mjs";

const rf = process.argv[2];
if (!rf || !existsSync(join(rf, "site/static/js/codeplug/model.js"))) {
	console.error("usage: node scripts/sync-engine.mjs <path to a radiofoundry checkout>");
	process.exit(2);
}
const js = join(rf, "site/static/js"), out = new URL("../app/engine/", import.meta.url).pathname;
const FLASHER = ["bytes", "link", "usbserial", "adapter", "lz4", "backup", "zip", "readers", "f4stub", "stub", "protect"];
rmSync(join(out, "codeplug"), { recursive: true, force: true });
cpSync(join(js, "codeplug"), join(out, "codeplug"), { recursive: true });
mkdirSync(join(out, "flasher"), { recursive: true });
for (const f of FLASHER) cpSync(join(js, "flasher", `${f}.js`), join(out, "flasher", `${f}.js`));
mkdirSync(join(out, "editor"), { recursive: true });
cpSync(join(js, "editor/files.js"), join(out, "editor/files.js"));
cpSync(join(js, "diag.js"), join(out, "diag.js"));
cpSync(join(rf, "LICENSE"), join(out, "LICENSE-RadioFoundry.txt"));
let commit = "unknown";
try { commit = execFileSync("git", ["-C", rf, "rev-parse", "--short", "HEAD"]).toString().trim(); } catch { /* not a git checkout */ }
writeFileSync(join(out, "VERSION.txt"), `RadioFoundry engine from commit ${commit}, copied ${new Date().toISOString()}\n`);
writeBoards(rf, commit);
// The site's English for what the engine and the CPS show (app/strings.json): every key under these prefixes
const STRINGS = ["aes", "col", "csv", "field", "general", "modes", "nxdn", "p25", "problem", "qdmr", "radio_err", "sig",
	"storage", "t3", "tab", "ysf"].map((p) => `editor.${p}.`);
const en = JSON.parse(readFileSync(join(rf, "site/i18n/en.json"), "utf8"));
const strings = Object.fromEntries(Object.entries(en).filter(([k]) => STRINGS.some((p) => k.startsWith(p))));
writeFileSync(new URL("../app/strings.json", import.meta.url).pathname,
	`{\n${Object.entries(strings).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
// radios.json is made by the site build: pip install -r site/requirements.txt, then python3 site/build.py --out <dir>
const built = process.argv[3] && join(process.argv[3], "data/radios.json");
if (built && existsSync(built)) cpSync(built, join(out, "data/radios.json"));
console.log(`engine, key lists and strings synced from ${commit}.` + (built ? "" : " For radios.json, build the RadioFoundry site" +
	" (python3 site/build.py --out <dir>) and run this again with that directory last."));
