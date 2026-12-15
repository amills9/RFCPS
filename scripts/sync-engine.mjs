// SPDX-License-Identifier: GPL-3.0-or-later
// Copies RadioFoundry's codeplug engine into app/engine/ from a RadioFoundry checkout, unchanged:
//   node scripts/sync-engine.mjs ../radiofoundry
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
console.log(`engine and key lists synced from ${commit}. radios.json: build the RadioFoundry site (python3 site/build.py) and copy build/site/data/radios.json to app/engine/data/`);
