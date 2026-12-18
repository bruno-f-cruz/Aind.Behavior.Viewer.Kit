// A sortable, filterable data table for analysis results (up to a few thousand
// rows: everything is rendered, the box scrolls).
//
// dataTable(el, options) -> { setRows, setSelected, clear, selected }
//   columns:   [{ key, label, format(v, row) -> HTML, numeric }]  (label defaults to key)
//   rows:      array of objects keyed by column key
//   filter:    show the filter box (default true)
//   hay(row):  text the filter matches (default: the shown columns' values)
//   digits:    decimals for non-integer numbers (default 2)
//   sort:      initial { key, ascending }
//   maxHeight: px for the scroll box, or null to let CSS size it
//   empty:     text shown when there are no rows
//   select:    "multi" adds a checkbox per row: the checkbox (or a ctrl/cmd/shift
//              click) toggles a row, a plain row click selects that row alone
//   key(row):  a row's identity for selection (default: the row object)
//   onSelect(keys, rows, { via }): called when the user changes the selection;
//              via is "row" (a plain click) or "toggle"

import { escape, number } from "../shell.js";

export function dataTable(
  el,
  {
    columns,
    rows,
    filter = true,
    hay = null,
    digits = 2,
    sort = null,
    maxHeight = 420,
    empty = "No rows.",
    select = null,
    key = (row) => row,
    onSelect = () => {},
  },
) {
  let sortKey = sort?.key ?? null;
  let ascending = sort?.ascending ?? true;
  let query = "";
  let shown = [];
  const selected = new Set();
  let cols = [];
  const haystack = new WeakMap();

  function setColumns() {
    cols = columns.map((c) => ({
      label: c.key.replaceAll("_", " "),
      numeric: rows.length > 0 && rows.every((r) => r[c.key] == null || typeof r[c.key] === "number"),
      format: (v) => escape(number(v, digits)),
      ...c,
    }));
    for (const r of rows) haystack.set(r, (hay ? hay(r) : cols.map((c) => String(r[c.key] ?? "")).join(" ")).toLowerCase());
  }

  el.innerHTML = `
    ${filter ? `<div class="table-tools"><input type="search" placeholder="filter rows" aria-label="Filter rows" /><span class="n"></span></div>` : ""}
    <div class="tablewrap"${maxHeight ? ` style="max-height:${maxHeight}px"` : ""}><table class="data${select ? " selectable" : ""}">
      <thead><tr></tr></thead><tbody></tbody></table></div>`;
  const head = el.querySelector("thead tr");
  const body = el.querySelector("tbody");
  const counter = el.querySelector(".n");

  function paintHead() {
    head.innerHTML =
      (select ? `<th class="pick"><span class="sr-only">selected</span></th>` : "") +
      cols.map((c) => `<th data-sort="${escape(c.key)}" class="${c.numeric ? "num" : ""}">${escape(c.label)}</th>`).join("");
  }

  function paint() {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    shown = terms.length ? rows.filter((r) => terms.every((t) => haystack.get(r).includes(t))) : rows.slice();
    if (sortKey) {
      shown.sort((a, b) => {
        const x = a[sortKey];
        const y = b[sortKey];
        const cmp = x == null ? 1 : y == null ? -1 : typeof x === "number" ? x - y : String(x).localeCompare(String(y));
        return ascending ? cmp : -cmp;
      });
    }
    body.innerHTML = shown.length
      ? shown
          .map((r, i) => {
            const on = select && selected.has(key(r));
            return (
              `<tr data-i="${i}"${select ? ` aria-selected="${on}"` : ""}>` +
              (select ? `<td class="pick"><input type="checkbox" tabindex="-1" aria-label="select row" ${on ? "checked" : ""} /></td>` : "") +
              cols.map((c) => `<td class="${c.numeric ? "num" : ""}">${c.format(r[c.key], r)}</td>`).join("") +
              `</tr>`
            );
          })
          .join("")
      : `<tr class="none"><td colspan="${cols.length + (select ? 1 : 0)}">${escape(rows.length ? "No rows match the filter." : empty)}</td></tr>`;
    if (counter) counter.textContent = shown.length === rows.length ? `${rows.length} rows` : `${shown.length} of ${rows.length} rows`;
    el.querySelectorAll("th[data-sort]").forEach((th) =>
      th.dataset.sort === sortKey ? th.setAttribute("aria-sort", ascending ? "ascending" : "descending") : th.removeAttribute("aria-sort"),
    );
  }

  el.querySelector("thead").addEventListener("click", (e) => {
    const th = e.target.closest("th[data-sort]");
    if (!th) return;
    if (sortKey === th.dataset.sort) ascending = !ascending;
    else {
      sortKey = th.dataset.sort;
      ascending = true;
    }
    paint();
  });
  if (select) {
    body.addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-i]");
      if (!tr || e.target.closest("a")) return;
      const k = key(shown[+tr.dataset.i]);
      // The checkbox (or a modifier-click) adds to the selection; a plain row
      // click opens that row alone. `via` tells the app which one happened.
      const toggling = select === "multi" && (e.target.closest("td.pick") || e.ctrlKey || e.metaKey || e.shiftKey);
      if (toggling) selected.has(k) ? selected.delete(k) : selected.add(k);
      else {
        selected.clear();
        selected.add(k);
      }
      paint();
      onSelect(api.selected, rows.filter((r) => selected.has(key(r))), { via: toggling ? "toggle" : "row" });
    });
  }
  el.querySelector(".table-tools input")?.addEventListener("input", (e) => {
    query = e.target.value;
    paint();
  });

  const api = {
    /** Selected keys, in row order. */
    get selected() {
      return rows.map(key).filter((k) => selected.has(k));
    },
    setRows(next) {
      rows = next;
      setColumns();
      paintHead();
      paint();
    },
    /** Replace the selection without calling onSelect. */
    setSelected(keys) {
      selected.clear();
      for (const k of keys) selected.add(k);
      paint();
    },
    clear() {
      api.setSelected([]);
    },
  };
  setColumns();
  paintHead();
  paint();
  return api;
}

/** Split-orient records ({columns, data}) to row objects. */
export const fromSplit = ({ columns, data }) => data.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
