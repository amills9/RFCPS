// SPDX-License-Identifier: GPL-3.0-or-later
// RadioFoundry CPS: the desktop shell. Serves app/ on app://cps/ (ES modules need an origin), gives the page the USB
// serial port (Web Serial) with our own port picker, native menus, file dialogs and the GitHub release check.
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, net, session, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const APP_DIR = path.join(__dirname, "app");
const RELEASES = "https://api.github.com/repos/radiofoundry/radiofoundry/releases";
const DEMO = process.argv.includes("--demo");

protocol.registerSchemesAsPrivileged([
	{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let win = null;
let pendingPort = null;	// the callback of the open port chooser

function send(cmd, arg) {
	if (win && !win.isDestroyed()) win.webContents.send("cmd", cmd, arg);
}

function buildMenu() {
	const item = (label, cmd, accelerator) => ({ label, accelerator, click: () => send(cmd) });
	const template = [
		{ label: "&File", submenu: [
			item("&New codeplug", "new", "CmdOrCtrl+N"),
			item("&Open…", "open", "CmdOrCtrl+O"),
			item("&Save", "save", "CmdOrCtrl+S"),
			item("Save &As…", "saveAs", "CmdOrCtrl+Shift+S"),
			{ type: "separator" },
			item("&Import CSV or YAML…", "import", "CmdOrCtrl+I"),
			{ label: "&Export", submenu: [
				item("This table as &CSV…", "exportTable"),
				item("&All tables as CSV (.zip)…", "exportCsvAll"),
				item("qdmr &YAML…", "exportYaml"),
			] },
			{ type: "separator" },
			{ role: "quit", label: "E&xit" },
		] },
		{ label: "&Edit", submenu: [
			item("&Undo last import", "undoImport", "CmdOrCtrl+Z"),
			{ type: "separator" },
			item("&Add row", "add", "Insert"),
			item("&Delete row", "delete", "CmdOrCtrl+Delete"),
			item("Move &up", "up", "Alt+Up"),
			item("Move do&wn", "down", "Alt+Down"),
		] },
		{ label: "&Radio", submenu: [
			item("&Read from radio", "read", "F5"),
			item("&Write to radio", "write", "F6"),
			{ type: "separator" },
			{ label: "Use &demo radio (no hardware)", type: "checkbox", checked: DEMO, click: (m) => send("demo", m.checked) },
		] },
		{ label: "&Codeplug", submenu: [item("&Check codeplug", "check", "F7")] },
		{ label: "F&irmware", submenu: [
			item("Check for &updates…", "updates"),
			{ label: "Open &downloaded builds folder", click: () => shell.openPath(firmwareDir()) },
		] },
		{ label: "&Help", submenu: [
			{ label: "RadioFoundry &documentation", click: () => shell.openExternal("https://github.com/radiofoundry/radiofoundry/tree/main/docs/user") },
			item("&About", "about"),
			{ type: "separator" },
			{ role: "toggleDevTools", label: "Developer tools" },
		] },
	];
	Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function firmwareDir() {
	const d = path.join(app.getPath("userData"), "firmware");
	fs.mkdirSync(d, { recursive: true });
	return d;
}

function createWindow() {
	win = new BrowserWindow({
		width: 1280, height: 820, minWidth: 900, minHeight: 600,
		title: "RadioFoundry CPS",
		backgroundColor: "#f0f0f0",
		webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: false },
	});
	win.loadURL(`app://cps/index.html${DEMO ? "#demo" : ""}`);
	// the UI test (npm test): drives this window, then exits
	if (process.env.CPS_TEST) win.webContents.once("did-finish-load", () => require("./test/ui-driver.cjs")(win, app, process.env.CPS_TEST));
}

app.whenReady().then(() => {
	// app://cps/<path> → app/<path>, never outside it
	protocol.handle("app", (req) => {
		const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, "");
		const file = path.normalize(path.join(APP_DIR, rel));
		if (!file.startsWith(APP_DIR + path.sep)) return new Response("not found", { status: 404 });
		return net.fetch(pathToFileURL(file).toString());
	});

	// Web Serial: our chooser in the page; the radio's own USB port (1FC9:0094) first
	const ses = session.defaultSession;
	ses.on("select-serial-port", (event, ports, _wc, callback) => {
		event.preventDefault();
		if (pendingPort) pendingPort("");
		pendingPort = callback;
		const list = ports.map((p) => ({ portId: p.portId, name: p.displayName || p.portName || "Serial port",
			portName: p.portName || "", vid: p.vendorId ? Number.parseInt(p.vendorId, 10) : null, pid: p.productId ? Number.parseInt(p.productId, 10) : null }));
		send("pickPort", list);
	});
	ses.setPermissionCheckHandler((_wc, perm) => perm === "serial" || perm === "clipboard-sanitized-write");
	ses.setDevicePermissionHandler((d) => d.deviceType === "serial");

	buildMenu();
	createWindow();
});

app.on("window-all-closed", () => app.quit());

ipcMain.on("port-picked", (_e, portId) => {
	if (pendingPort) pendingPort(portId || "");
	pendingPort = null;
});

ipcMain.handle("open-file", async (_e, kind) => {
	const r = await dialog.showOpenDialog(win, {
		title: kind === "import" ? "Import CSV or YAML" : "Open codeplug",
		filters: kind === "import" ? [
			{ name: "CSV tables or qdmr YAML", extensions: ["csv", "zip", "yaml", "yml", "txt"] },
			{ name: "All files", extensions: ["*"] },
		] : [
			{ name: "Codeplugs", extensions: ["bin", "img", "rdt", "dfu", "zip", "csv", "yaml", "yml"] },
			{ name: "All files", extensions: ["*"] },
		],
		properties: ["openFile"],
	});
	if (r.canceled || !r.filePaths[0]) return null;
	const p = r.filePaths[0];
	return { name: path.basename(p), path: p, bytes: new Uint8Array(fs.readFileSync(p)) };
});

ipcMain.handle("save-file", async (_e, { name, bytes, path: known }) => {
	let p = known;
	if (!p) {
		const ext = path.extname(name).slice(1).toLowerCase();
		const kinds = { bin: "Codeplug file (.bin), as RadioFoundry's web editor saves", csv: "CSV table", zip: "CSV tables (.zip)", yaml: "qdmr YAML" };
		const r = await dialog.showSaveDialog(win, { title: ext === "bin" ? "Save codeplug" : "Export", defaultPath: name, filters: [{ name: kinds[ext] || ext, extensions: [ext || "*"] }] });
		if (r.canceled || !r.filePath) return null;
		p = r.filePath;
	}
	fs.writeFileSync(p, Buffer.from(bytes));
	return { name: path.basename(p), path: p };
});

ipcMain.handle("confirm", async (_e, { title, message, detail, buttons }) => {
	const r = await dialog.showMessageBox(win, { type: "question", title, message, detail, buttons: buttons || ["OK", "Cancel"], defaultId: 0, cancelId: (buttons || [0, 1]).length - 1 });
	return r.response;
});

// GitHub releases: the newest few, with their files. Cached builds are kept under userData/firmware/<tag>/
ipcMain.handle("releases", async () => {
	const r = await net.fetch(`${RELEASES}?per_page=5`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "rfcps" } });
	if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
	const list = await r.json();
	return list.map((x) => ({ tag: x.tag_name, name: x.name, published: x.published_at, prerelease: x.prerelease,
		assets: (x.assets || []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })) }));
});

ipcMain.handle("download", async (_e, { tag, name, url }) => {
	if (!/^https:\/\/github\.com\//.test(url)) throw new Error("not a GitHub download");
	const dir = path.join(firmwareDir(), tag.replace(/[^\w.-]/g, "_"));
	fs.mkdirSync(dir, { recursive: true });
	const r = await net.fetch(url);
	if (!r.ok) throw new Error(`download failed: ${r.status}`);
	const file = path.join(dir, path.basename(name));
	fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
	return file;
});

ipcMain.handle("cached", async () => {
	const d = firmwareDir();
	return fs.readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => ({
		tag: x.name, files: fs.readdirSync(path.join(d, x.name)),
	}));
});
