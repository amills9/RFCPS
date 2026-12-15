// SPDX-License-Identifier: GPL-3.0-or-later
// Runs the app under a virtual display (Linux CI: xvfb-run) with the UI driver; prints its results
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
const dir = process.env.CPS_SHOTS || "/tmp/cps-shots";
mkdirSync(dir, { recursive: true });
let code = 0;
try {
	execFileSync("xvfb-run", ["-a", "-s", "-screen 0 1400x900x24", "npx", "electron", "--no-sandbox", "--disable-gpu", "."], { env: { ...process.env, CPS_TEST: dir }, stdio: "inherit", timeout: 120000 });
} catch (e) { code = e.status || 1; }
console.log(readFileSync(`${dir}/results.txt`, "utf8"));
process.exit(code);
