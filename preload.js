// SPDX-License-Identifier: GPL-3.0-or-later
// The page's narrow bridge to the shell: menu commands in, file dialogs, the port choice and release checks out.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shell", {
	onCommand: (fn) => ipcRenderer.on("cmd", (_e, cmd, arg) => fn(cmd, arg)),
	openFile: (kind) => ipcRenderer.invoke("open-file", kind),
	saveFile: (name, bytes, path) => ipcRenderer.invoke("save-file", { name, bytes, path }),
	confirm: (opts) => ipcRenderer.invoke("confirm", opts),
	pickPort: (portId) => ipcRenderer.send("port-picked", portId),
	releases: () => ipcRenderer.invoke("releases"),
	download: (tag, name, url) => ipcRenderer.invoke("download", { tag, name, url }),
	cached: () => ipcRenderer.invoke("cached"),
});
