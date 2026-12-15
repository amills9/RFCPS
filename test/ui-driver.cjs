// SPDX-License-Identifier: GPL-3.0-or-later
// Drives the real window under test (CPS_TEST=dir): demo radio read, edits, the channel dialog, write, read back,
// check; screenshots into dir. Exits 0 when every step passed.
const fs = require("node:fs");
const path = require("node:path");
module.exports = async function drive(win, app, dir) {
	const js = (code) => win.webContents.executeJavaScript(code);
	const shot = async (name) => fs.writeFileSync(path.join(dir, `${name}.png`), (await win.webContents.capturePage()).toPNG());
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));
	const results = [];
	const check = (ok, what) => { results.push(`${ok ? "ok" : "FAIL"} - ${what}`); };
	try {
		await wait(1500);
		check(await js("!!window.__cps"), "page started");
		await js("window.__cps.command('demo', 'dm1701')");
		await js("window.__cps.command('read')");
		await wait(1500);
		check(await js("document.getElementById('st-radio').textContent.includes('DM-1701')"), "demo DM-1701 identified");
		// Build a small codeplug through the model, as the grid's Add and edits would
		await js(`(() => { const { S, command, show } = window.__cps;
			show('contacts'); command('add'); const ct = S.model.contacts.at(-1); Object.assign(ct, { name: 'Gosford Ops', id: 20303 });
			show('channels');
			const add = (name, rx, tx, extra = {}) => { command('add'); Object.assign(S.model.channels.at(-1), { name, rxHz: rx, txHz: tx, ...extra }); };
			add('2m Calling', 146500000, 146500000);
			add('70cm Simplex', 439000000, 439000000);
			add('UHF CB 40', 477400000, 477400000, { rxOnly: true });
			add('DMR Simplex', 438012500, 438012500, { mode: 'dmr', contact: ct });
			show('zones'); command('add'); S.model.zones.at(-1).name = 'Ham'; S.model.zones.at(-1).channels = S.model.channels.slice(0, 2);
			show('channels'); window.__cps.command('check'); })()`);
		await wait(500);
		check(await js("window.__cps.S.model.channels.length === 4"), "4 channels added");
		await shot("1-channels");
		// The channel dialog on the second channel
		await js(`(() => { const td = document.querySelectorAll('#view tbody tr')[1].children[0]; td.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); })()`);
		await wait(300);
		check(await js("!!document.querySelector('#view .chpage')"), "channel page opens (stock layout)");
		await shot("2-channel-page");
		// Write, then read back into a fresh model
		await js("window.__cps.S.model.general.radioName = 'VK2PPM'; window.__cps.S.model.general.dmrId = 5050000;");
		const w = js("window.__cps.command('write')");
		await wait(500);
		await js("document.querySelector('#modal .btn.primary').click()");
		await w;
		await wait(1000);
		const msg = await js("document.getElementById('st-msg').textContent");
		check(/Wrote|already has/.test(msg), `write: ${msg}`);
		await js("window.__cps.S.dirty = false; window.__cps.command('read')");
		await wait(1500);
		const names = await js("window.__cps.S.model.channels.map((c) => c.name).join(',')");
		check(names.includes("UHF CB 40") && names.includes("DMR Simplex"), `read back: ${names}`);
		check(await js("window.__cps.S.model.zones.some((z) => z.name === 'Ham' && z.channels.length === 2)"), "zone read back with 2 channels");
		await js("window.__cps.show('channels')");
		await wait(300);
		await shot("3-read-back");
		// A P25 trunked system made by RadioFoundry's own mode module, shown read-only
		await js(`import('./engine/codeplug/channelmodes.js').then((cm) => { const { S, show } = window.__cps;
			const sys = cm.newSystem(S.model, 3, 'PSN Budgewoi'); S.model.systems.push(sys); show('system:0'); })`);
		await wait(300);
		check(await js("document.querySelector('#view h1').textContent.includes('PSN Budgewoi')"), "P25 trunked system shows");
		// fill it in as on the radio: WACN BEE00, control NAC 2D2, skip encrypted, one control channel 420.300
		await js(`(() => { const set = (lab, v) => { const l = [...document.querySelectorAll('#view label')].find((x) => x.textContent.startsWith(lab));
				const i = l.nextElementSibling.querySelector('input'); if (i.type === 'checkbox') { i.checked = v; } else { i.value = v; } i.dispatchEvent(new Event('change')); };
			set('WACN', 'BEE00'); set('Control channel NAC', '2D2'); set('Skip encrypted', true); })()`);
		await wait(200);
		await js(`[...document.querySelectorAll('#view button')].find((b) => /control channel/i.test(b.textContent)).click()`);
		await wait(300);
		await js(`(() => { const fs = [...document.querySelectorAll('#view fieldset')].find((f) => /Control channels/.test(f.querySelector('legend').textContent));
			const i = fs.querySelectorAll('tbody input[type=text]')[1]; i.value = '420.3'; i.dispatchEvent(new Event('change')); })()`);
		await wait(300);
		await shot("5-system");
		check(await js("window.__cps.S.model.systems[0].fields.wacn === 0xBEE00 && window.__cps.S.model.systems[0].entries.some((e) => e.cls === 0 && e.rxHz === 420300000)"), "system fields and control channel set");
		check(await js("/public safety/.test(document.querySelector('#view').textContent)"), "BEE00 shows RadioFoundry's listen-only notice");
		// a P25 trunked channel on it, talkgroup Gosford Ops
		await js(`(() => { const { S, command, show } = window.__cps; show('channels'); command('add'); })()`);
		await wait(300);
		await js(`(() => { const m = document.querySelector('#view .chpage select'); m.value = 'k3'; m.dispatchEvent(new Event('change')); })()`);
		await wait(300);
		await js(`(() => { const l = [...document.querySelectorAll('#view label')].find((x) => x.textContent === 'System'); const s = l.nextElementSibling.querySelector('select'); s.value = '0'; s.dispatchEvent(new Event('change')); })()`);
		await wait(300);
		await js(`(() => { const l = [...document.querySelectorAll('#view label')].find((x) => x.textContent === 'Talkgroup'); const s = l.nextElementSibling; s.value = s.options[1].value; s.dispatchEvent(new Event('change')); })()`);
		await wait(300);
		await shot("9-p25t-channel");
		const ch = await js("(() => { const c = window.__cps.S.model.channels.at(-1); return { kind: c.kind, sys: c.system?.name, tg: c.contact?.name, rx: c.rxHz, rxOnly: c.rxOnly }; })()");
		check(ch.kind === 3 && ch.sys === "PSN Budgewoi" && ch.tg === "Gosford Ops" && ch.rx === 420300000, `P25 trunked channel: ${JSON.stringify(ch)}`);
		const w3 = js("window.__cps.command('write')");
		await wait(500);
		await js("document.querySelector('#modal .btn.primary').click()");
		await w3;
		await wait(1000);
		await js("window.__cps.S.dirty = false; window.__cps.command('read')");
		await wait(1500);
		const back = await js("(() => { const m = window.__cps.S.model; const c = m.channels.find((x) => x.kind === 3); const s = m.systems[0]; return c && s ? { sys: c.system?.name, tg: c.contact?.name, wacn: s.fields.wacn, nac: s.fields.ccNac, skip: s.fields.skipEnc, cc: s.entries.filter((e) => e.cls === 0).map((e) => e.rxHz) } : null; })()");
		check(back && back.sys === "PSN Budgewoi" && back.tg === "Gosford Ops" && back.wacn === 0xBEE00 && back.nac === 0x2D2 && back.skip && back.cc[0] === 420300000, `P25 trunked read back from the radio: ${JSON.stringify(back)}`);
		// Zone editor: two lists, Add >> moves the picked channels across
		await js("window.__cps.show('zone:0')");
		await wait(300);
		check(await js("document.querySelectorAll('.dual-list').length === 2"), "zone editor shows two lists");
		await js(`(() => { const [left] = document.querySelectorAll('.dual-list'); [...left.options].forEach((o) => { o.selected = true; });
			[...document.querySelectorAll('.dual-mid button')].find((b) => b.textContent.startsWith('Add')).click(); })()`);
		await wait(300);
		check(await js("window.__cps.S.model.zones[0].channels.length === window.__cps.S.model.channels.length"), "Add >> put the other channels in the zone");
		await js(`(() => { const right = document.querySelectorAll('.dual-list')[1]; right.options[3].selected = true;
			[...document.querySelectorAll('.dual-mid button')].find((b) => b.textContent.startsWith('<<')).click(); })()`);
		await wait(300);
		check(await js("window.__cps.S.model.zones[0].channels.length === window.__cps.S.model.channels.length - 1"), "<< Delete took one out");
		await shot("6-zone-editor");
		// Button definitions: SK1 press → Scan, SK3 long → Key lock; write, read back
		await js("window.__cps.show('buttons')");
		await wait(300);
		await js(`(() => { const s = document.querySelector('select[aria-label="SK1 press"]'); s.value = '7'; s.dispatchEvent(new Event('change')); })()`);
		await js(`(() => { const s = document.querySelector('select[aria-label="SK3 long press"]'); s.value = '11'; s.dispatchEvent(new Event('change')); })()`);
		await wait(300);
		await shot("7-buttons");
		const w2 = js("window.__cps.command('write')");
		await wait(500);
		await js("document.querySelector('#modal .btn.primary').click()");
		await w2;
		await wait(1000);
		await js("window.__cps.S.dirty = false; window.__cps.command('read')");
		await wait(1500);
		const slots = await js("JSON.stringify(window.__cps.S.keySlots)");
		check(/^\[19202,7,0,2816/.test(slots), `buttons read back from the radio: ${slots}`);
		check(await js("window.__cps.S.model.zones[0].channels.length === window.__cps.S.model.channels.length - 1"), "zone members read back");
		// Backups: one per write, holding what the radio had before it (the first: the demo radio's blank codeplug)
		const bk = await js(`window.shell.backups().then(async (list) => {
			const { openFile } = await import('./engine/editor/files.js');
			const { decode } = await import('./engine/codeplug/model.js');
			const oldest = list[list.length - 1], newest = list[0];
			const chans = async (b) => { const f = await window.shell.readBackup(b.name); const r = await openFile(f.name, f.bytes); return decode(r.image).channels.length; };
			return { n: list.length, names: list.map((b) => b.name), oldest: await chans(oldest), newest: await chans(newest) };
		})`);
		check(bk.n === 3 && bk.names.every((x) => /^dm1701-demo-before-write-\d{8}-\d{6}\.bin$/.test(x)), `a backup per write: ${bk.n} (${bk.names[0]})`);
		check(bk.oldest === 0 && bk.newest === 5, `backups hold the radio's codeplug before each write (first ${bk.oldest} channels, last ${bk.newest})`);
		await js("window.__cps.command('backups')");
		await wait(400);
		await shot("10-backups");
		await js("document.querySelector('#modal .btn.primary').click()");
		// CSV and YAML: export what's open, import into a new codeplug, undo
		const io = await js(`Promise.all([import('./engine/codeplug/csv.js'), import('./engine/codeplug/qdmr.js')]).then(async ([csv, q]) => {
			const { S, command, importFile } = window.__cps;
			const files = csv.exportAll(S.model).map((f) => ({ name: f.name, text: f.data }));
			const yaml = q.exportQdmr(S.model).text;
			const want = S.model.channels.map((c) => c.name).sort().join();
			S.dirty = false; await command('new');
			await importFile('test-csv.zip', { kind: 'csv-set', files });
			const fromCsv = S.model.channels.map((c) => c.name).sort().join();
			await command('undoImport');
			const undone = S.model.channels.length;
			await importFile('test.yaml', { kind: 'yaml', text: yaml });
			document.querySelector('#modal .btn.primary')?.click();
			const fromYaml = S.model.channels.map((c) => c.name).sort().join();
			return { want, fromCsv, undone, fromYaml };
		})`);
		check(io.fromCsv === io.want, `CSV round trip in the app: ${io.fromCsv}`);
		check(io.undone === 0, "Undo last import puts the empty codeplug back");
		check(io.fromYaml === io.want, `YAML round trip in the app: ${io.fromYaml}`);
		await js("window.__cps.show('channels')");
		await wait(300);
		await shot("8-after-yaml-import");
		await js("window.__cps.show('general')");
		await wait(200);
		await shot("4-general");
		// Another radio: a demo DM-32UV (codeplug at 0x700000 on a programming cable) reads, takes a write with its own
		// keys and reads them back; a DM-36 has no keys to reassign
		await js("window.__cps.command('demo', 'dm32')");
		await js("window.__cps.S.dirty = false; window.__cps.command('read')");
		await wait(2500);
		check(await js("document.getElementById('st-radio').textContent.includes('DM-32UV')"), "demo DM-32UV identified");
		await js("window.__cps.show('buttons')");
		await wait(200);
		const keys32 = await js("[...document.querySelectorAll('#view tbody th')].map((t) => t.textContent).join()");
		check(keys32 === "SK1,SK2,P1,P2", `DM-32UV keys from RadioFoundry's board: ${keys32}`);
		check(await js("![...document.querySelectorAll('#view tbody tr')[2].querySelectorAll('option')].some((o) => o.textContent === 'Monitor')"), "no Monitor on the P1 arrow key");
		await shot("11-dm32-buttons");
		await js(`(() => { const s = document.querySelectorAll('#view tbody tr')[0].querySelector('select'); s.value = '7'; s.dispatchEvent(new Event('change')); })()`);
		await js("window.__cps.S.model.channels.length || window.__cps.command('add')");
		const w32 = js("window.__cps.command('write')");
		await wait(800);
		await js("document.querySelector('#modal .btn.primary')?.click()");
		await w32; await wait(1500);
		await js("window.__cps.S.keySlots.fill(0)");
		await js("window.__cps.S.dirty = false; window.__cps.command('read')");
		await wait(2500);
		check(await js("(window.__cps.S.keySlots[1] & 0xFF) === 7"), "DM-32UV SK1 = Scan written and read back");
		await js("window.__cps.command('demo', 'dm36')");
		await js("window.__cps.S.dirty = false; window.__cps.command('read')");
		await wait(2500);
		await js("window.__cps.show('buttons')");
		await wait(200);
		await shot("12-dm36-buttons");
		const n36 = await js("document.getElementById('st-radio').textContent + ' | ' + document.getElementById('st-msg').textContent + ' | ' + (document.querySelector('#view .keys .note')?.textContent || '')");
		check(n36.includes("no keys you can reassign"), `DM-36: no keys to reassign, said so (${n36})`);
	} catch (e) {
		check(false, `driver error: ${e.message}`);
	}
	fs.writeFileSync(path.join(dir, "results.txt"), results.join("\n") + "\n");
	app.exit(results.every((r) => r.startsWith("ok")) ? 0 : 1);
};
