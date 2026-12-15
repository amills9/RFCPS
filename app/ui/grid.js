// SPDX-License-Identifier: GPL-3.0-or-later
// The CPS grid: one row per record, cells edited in place (double-click or Enter), a row's details on Shift+Enter or
// double-clicking its number. Columns: {label, width, get(row) → text, dim(row), edit: {type, options(), set(row, v)}}
import { h } from "./dom.js";

export class Grid {
	constructor({ columns, rows, onChange, onOpen, empty = "Nothing here yet" }) {
		Object.assign(this, { columns, rows, onChange, onOpen, empty });
		this.selected = new Set();
		this.filter = "";
		this.el = h("div", { class: "gridbox", tabindex: "0", onkeydown: (e) => this.key(e) });
		this.render();
	}

	shown() {
		const f = this.filter.trim().toLowerCase();
		if (!f) return this.rows;
		return this.rows.filter((r) => this.columns.some((c) => String(c.get(r) ?? "").toLowerCase().includes(f)));
	}

	setRows(rows) {
		this.rows = rows;
		for (const r of [...this.selected]) if (!rows.includes(r)) this.selected.delete(r);
		this.render();
	}

	render() {
		const rows = this.shown();
		const head = h("tr", {}, this.columns.map((c) => h("th", { scope: "col", style: c.width ? `width:${c.width}` : null }, c.label)));
		const body = rows.length ? rows.map((r) => this.row(r)) :
			[h("tr", {}, h("td", { colspan: String(this.columns.length), class: "dim" }, this.empty))];
		this.el.replaceChildren(h("table", { class: "grid" }, h("thead", {}, head), h("tbody", {}, body)));
	}

	row(r) {
		const tr = h("tr", { class: this.selected.has(r) ? "sel" : "" });
		tr.addEventListener("click", (e) => this.select(r, e));
		this.columns.forEach((c, i) => {
			const td = h("td", { class: c.dim?.(r) ? "dim" : "" }, c.get(r) ?? "");
			td.addEventListener("dblclick", () => (c.edit ? this.editCell(r, c, td) : this.onOpen?.(r)));
			if (i === 0 && this.onOpen) td.title = "Double-click for details";
			tr.append(td);
		});
		return tr;
	}

	select(r, e) {
		if (e?.ctrlKey) this.selected.has(r) ? this.selected.delete(r) : this.selected.add(r);
		else if (e?.shiftKey && this.last) {
			const rows = this.shown();
			const [a, b] = [rows.indexOf(this.last), rows.indexOf(r)].sort((x, y) => x - y);
			rows.slice(a, b + 1).forEach((x) => this.selected.add(x));
		} else this.selected = new Set([r]);
		this.last = r;
		this.render();
	}

	focusRow(r) {
		this.selected = new Set([r]);
		this.last = r;
		this.render();
		this.el.querySelector("tr.sel")?.scrollIntoView({ block: "nearest" });
	}

	key(e) {
		const rows = this.shown();
		const i = rows.indexOf(this.last);
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			const n = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
			if (n) this.focusRow(n);
		} else if (e.key === "Enter" && this.last && e.target === this.el) {
			e.preventDefault();
			if (e.shiftKey || !this.columns.some((c) => c.edit)) return this.onOpen?.(this.last);
			const c = this.columns.find((x) => x.edit);
			const td = this.el.querySelector("tr.sel")?.children[this.columns.indexOf(c)];
			if (td) this.editCell(this.last, c, td);
		}
	}

	editCell(r, c, td) {
		const e = c.edit;
		let input, ended = false;
		const done = (save) => {
			if (ended) return;
			ended = true;
			if (save) {
				const v = e.type === "bool" ? input.checked : input.value;
				if (e.set(r, v) !== false) this.onChange?.(r, c);
			}
			this.render();
			this.el.focus();
		};
		if (e.type === "select") {
			input = h("select", {}, e.options(r).map(([v, label]) => h("option", { value: String(v) }, label)));
			input.value = String(e.value ? e.value(r) : c.get(r));
		} else if (e.type === "bool") {
			input = h("input", { type: "checkbox", checked: !!e.value(r) });
		} else {
			input = h("input", { type: "text", value: e.value ? e.value(r) : c.get(r) ?? "" });
		}
		input.addEventListener("keydown", (ev) => {
			ev.stopPropagation();
			if (ev.key === "Enter") done(true);
			if (ev.key === "Escape") done(false);
		});
		input.addEventListener("blur", () => done(true), { once: true });
		td.replaceChildren(input);
		input.focus();
		input.select?.();
	}
}
