// A virtual data grid for long, browsable lists (thousands of rows): sortable
// columns, a filter box under every header, an optional quick search across
// all columns. Only the visible rows are in the DOM.
//
// mountGrid(el, options) -> { setRows, select, mark, refresh, checked, setChecked, rows, shown }
//   columns: [{ key, label, width, value(row), text(row), html(row), type, cls }]
//     value(row): what sorting compares (default row[key])
//     text(row):  what is shown and filtered (default String(value))
//     html(row):  optional markup for the cell (escaped by the caller); the
//                 filter still matches text(row)
//     type:       "text" (default) or "date": a date column's filter also takes
//                 comparisons such as ">=2026-12-01" or "<2026-11"
//     cls:        extra class on the cells ("mono")
//   sort:    initial { key, desc }
//   search:  an <input> whose terms must all appear somewhere in the row
//   count:   an element that shows "n of N"
//   noun:    what a row is ("sessions"), for the count
//   onOpen(row): a row was clicked or chosen with Enter
//   multi:   { onChange(rows) } adds a tick box to every row; ticking (the box,
//            Space, or ctrl/shift-click) collects rows without opening them
//
// Dates filter in the zone chosen in kit/settings.js; call refresh() after it
// changes so the shown text follows.
//
// Column filters: whitespace-separated terms must all appear in that column
// (case-insensitive); a leading "!" excludes a term.

import { escape } from "../shell.js";
import { zonedTime } from "../settings.js";

const ROW = 34;

export function mountGrid(
  el,
  { columns, sort = null, search = null, count = null, noun = "rows", onOpen = () => {}, empty = "No rows.", multi = null },
) {
  const cols = columns.map((c) => ({
    type: "text",
    width: 140,
    cls: "",
    value: (r) => r[c.key],
    ...c,
    text: c.text ?? ((r) => String((c.value ?? ((x) => x[c.key]))(r) ?? "")),
  }));
  const PICK = 36;
  const template =
    (multi ? `${PICK}px ` : "") + cols.map((c, i) => (i === cols.length - 1 ? `minmax(${c.width}px, 1fr)` : `${c.width}px`)).join(" ");
  const minWidth = cols.reduce((s, c) => s + c.width, multi ? PICK : 0);

  el.classList.add("grid");
  el.style.setProperty("--grid-cols", template);
  el.style.setProperty("--grid-min", `${minWidth}px`);
  el.innerHTML = `
    <div class="grid-scroll" tabindex="0" role="grid" aria-rowcount="0">
      <div class="grid-head" role="rowgroup">
        <div class="grid-row grid-labels" role="row">${multi ? `<span class="grid-pick" role="columnheader"><span class="sr-only">Ticked</span></span>` : ""}${cols
          .map((c) => `<button type="button" role="columnheader" class="grid-th" data-key="${escape(c.key)}" aria-sort="none">${escape(c.label ?? c.key)}<i aria-hidden="true"></i></button>`)
          .join("")}</div>
        <div class="grid-row grid-filters" role="row">${multi ? `<span class="grid-pick"></span>` : ""}${cols
          .map(
            (c) =>
              `<label class="grid-filter"><span class="sr-only">Filter ${escape(c.label ?? c.key)}</span><input type="search" data-key="${escape(c.key)}" spellcheck="false" autocomplete="off" placeholder="${
                c.type === "date" ? "e.g. >=2026-12-01" : "filter"
              }" /></label>`,
          )
          .join("")}</div>
      </div>
      <div class="grid-body" role="rowgroup"></div>
    </div>`;
  const scroller = el.querySelector(".grid-scroll");
  const head = el.querySelector(".grid-head");
  const body = el.querySelector(".grid-body");

  let rows = [];
  let shown = [];
  let selected = null;
  const ticked = new Set();
  let cursor = -1;
  let sortKey = sort?.key ?? null;
  let desc = sort?.desc ?? false;
  const filters = new Map(); // key -> predicate on the column text
  const texts = new Map(); // column key -> WeakMap(row -> lowercase text)
  const allText = new WeakMap();

  // --- filtering -----------------------------------------------------------------

  function textPredicate(query) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const want = terms.filter((t) => !t.startsWith("!"));
    const not = terms.filter((t) => t.startsWith("!") && t.length > 1).map((t) => t.slice(1));
    return (s) => want.every((t) => s.includes(t)) && !not.some((t) => s.includes(t));
  }

  /** ">=2026-12-01 <2026-12-15" style bounds; anything else matches the text. */
  function datePredicate(query, col) {
    const bounds = [];
    const rest = [];
    for (const term of query.trim().split(/\s+/).filter(Boolean)) {
      const m = /^(>=|<=|>|<|=)(\d{4}(?:-\d{2}(?:-\d{2})?)?)$/.exec(term);
      if (!m) {
        rest.push(term);
        continue;
      }
      const [y, mo = "01", d = "01"] = m[2].split("-");
      const at = zonedTime(+y, +mo, +d);
      // the end of the period named: a year, a month or a day
      const parts = m[2].split("-").length;
      const end = parts === 1 ? zonedTime(+y + 1, 1, 1) : parts === 2 ? zonedTime(+y, +mo + 1, 1) : zonedTime(+y, +mo, +d + 1);
      bounds.push({ op: m[1], at, end });
    }
    const textOk = textPredicate(rest.join(" "));
    return (s, row) => {
      if (!textOk(s)) return false;
      if (!bounds.length) return true;
      const v = col.value(row);
      const t = v instanceof Date ? v.getTime() : v == null ? NaN : new Date(v).getTime();
      if (!Number.isFinite(t)) return false;
      return bounds.every(({ op, at, end }) =>
        op === ">=" ? t >= at : op === ">" ? t >= end : op === "<=" ? t < end : op === "<" ? t < at : t >= at && t < end,
      );
    };
  }

  function refilter({ keepScroll = false } = {}) {
    const quick = textPredicate(search?.value ?? "");
    const active = cols.filter((c) => filters.has(c.key));
    shown = rows.filter((r) => quick(allText.get(r)) && active.every((c) => filters.get(c.key)(texts.get(c.key).get(r), r)));
    sortShown();
    if (count) {
      count.textContent =
        shown.length === rows.length ? `${rows.length.toLocaleString()} ${noun}` : `${shown.length.toLocaleString()} of ${rows.length.toLocaleString()} ${noun}`;
    }
    scroller.setAttribute("aria-rowcount", String(shown.length));
    body.style.height = `${Math.max(1, shown.length) * ROW}px`;
    if (!keepScroll) scroller.scrollTop = 0;
    cursor = selected ? shown.indexOf(selected) : -1;
    paint();
  }

  function sortShown() {
    head.querySelectorAll(".grid-th").forEach((b) => b.setAttribute("aria-sort", b.dataset.key === sortKey ? (desc ? "descending" : "ascending") : "none"));
    if (!sortKey) return;
    const col = cols.find((c) => c.key === sortKey);
    const sign = desc ? -1 : 1;
    const key = (r) => {
      const v = col.value(r);
      return v instanceof Date ? v.getTime() : v;
    };
    shown = shown
      .map((r, i) => [key(r), i, r])
      .sort(([a, ia], [b, ib]) => {
        const an = a == null || a === "" || Number.isNaN(a);
        const bn = b == null || b === "" || Number.isNaN(b);
        if (an || bn) return an === bn ? ia - ib : an ? 1 : -1; // blanks last, either way
        const c = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true });
        return c ? sign * c : ia - ib;
      })
      .map(([, , r]) => r);
  }

  // --- painting ------------------------------------------------------------------

  function paint() {
    if (!shown.length) {
      body.innerHTML = `<div class="grid-empty">${escape(rows.length ? "No rows match the filters." : empty)}</div>`;
      return;
    }
    const top = Math.max(0, scroller.scrollTop - head.offsetHeight);
    const first = Math.max(0, Math.floor(top / ROW) - 6);
    const last = Math.min(shown.length, first + Math.ceil(scroller.clientHeight / ROW) + 12);
    let html = "";
    for (let i = first; i < last; i++) {
      const r = shown[i];
      html +=
        `<div class="grid-row${ticked.has(r) ? " ticked" : ""}" role="row" data-i="${i}" aria-rowindex="${i + 1}" aria-selected="${r === selected}"${i === cursor ? ' data-cursor=""' : ""} style="top:${i * ROW}px">` +
        (multi
          ? `<span role="gridcell" class="grid-pick"><input type="checkbox" tabindex="-1" aria-label="Tick to compare"${ticked.has(r) ? " checked" : ""} /></span>`
          : "") +
        cols.map((c) => `<span role="gridcell" class="${c.cls}" title="${escape(c.text(r))}">${c.html ? c.html(r) : escape(c.text(r))}</span>`).join("") +
        `</div>`;
    }
    body.innerHTML = html;
  }

  const open = (i) => {
    if (!shown[i]) return;
    selected = shown[i];
    cursor = i;
    paint();
    onOpen(selected);
  };

  const tick = (i) => {
    const r = shown[i];
    if (!r || !multi) return;
    ticked.has(r) ? ticked.delete(r) : ticked.add(r);
    cursor = i;
    paint();
    multi.onChange?.([...ticked]);
  };

  const moveTo = (i) => {
    cursor = Math.max(0, Math.min(shown.length - 1, i));
    const top = head.offsetHeight + cursor * ROW;
    const view = scroller.clientHeight - head.offsetHeight;
    if (top - head.offsetHeight < scroller.scrollTop) scroller.scrollTop = top - head.offsetHeight;
    else if (top + ROW > scroller.scrollTop + head.offsetHeight + view) scroller.scrollTop = top + ROW - head.offsetHeight - view;
    paint();
  };

  // --- events --------------------------------------------------------------------

  scroller.addEventListener("scroll", () => requestAnimationFrame(paint), { passive: true });
  body.addEventListener("click", (e) => {
    const row = e.target.closest(".grid-row");
    if (!row || e.target.closest("a")) return;
    if (multi && (e.target.closest(".grid-pick") || e.ctrlKey || e.metaKey || e.shiftKey)) {
      if (e.target.matches("input")) e.preventDefault(); // tick() repaints the box
      tick(+row.dataset.i);
    } else open(+row.dataset.i);
  });
  head.addEventListener("click", (e) => {
    const th = e.target.closest(".grid-th");
    if (!th) return;
    const col = cols.find((c) => c.key === th.dataset.key);
    if (sortKey === col.key) desc = !desc;
    else {
      sortKey = col.key;
      desc = col.type === "date"; // newest first is the useful start for dates
    }
    refilter({ keepScroll: true });
  });
  let pending = 0;
  head.addEventListener("input", (e) => {
    const input = e.target.closest(".grid-filter input");
    if (!input) return;
    const col = cols.find((c) => c.key === input.dataset.key);
    const q = input.value.trim();
    if (q) filters.set(col.key, col.type === "date" ? datePredicate(q, col) : textPredicate(q));
    else filters.delete(col.key);
    input.parentElement.classList.toggle("on", !!q);
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => refilter());
  });
  search?.addEventListener("input", () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => refilter());
  });
  const keys = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveTo(cursor + (e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter" && cursor >= 0) {
      e.preventDefault();
      open(cursor);
    } else if (e.key === " " && multi && cursor >= 0 && e.target === scroller) {
      e.preventDefault();
      tick(cursor);
    }
  };
  scroller.addEventListener("keydown", keys);
  search?.addEventListener("keydown", keys);

  function index() {
    for (const c of cols) {
      const m = new WeakMap();
      for (const r of rows) m.set(r, c.text(r).toLowerCase());
      texts.set(c.key, m);
    }
    for (const r of rows) allText.set(r, cols.map((c) => texts.get(c.key).get(r)).join("\u001f"));
  }

  return {
    setRows(next) {
      rows = next;
      for (const r of [...ticked]) if (!rows.includes(r)) ticked.delete(r);
      index();
      if (search) search.disabled = false;
      refilter();
    },
    /** Recompute every cell's text (e.g. after the time zone changed) and re-apply the filters. */
    refresh() {
      index();
      for (const input of head.querySelectorAll(".grid-filter input")) {
        const col = cols.find((c) => c.key === input.dataset.key);
        const q = input.value.trim();
        if (q) filters.set(col.key, col.type === "date" ? datePredicate(q, col) : textPredicate(q));
      }
      refilter({ keepScroll: true });
    },
    /** The ticked rows (multi only), in the order they were ticked. */
    get checked() {
      return [...ticked];
    },
    /** Tick exactly the rows matching `predicate` (without calling onChange). */
    setChecked(predicate) {
      ticked.clear();
      for (const r of rows) if (predicate(r)) ticked.add(r);
      paint();
    },
    /** Select (and open) the first shown row matching `predicate`. */
    select(predicate) {
      const i = shown.findIndex(predicate);
      if (i >= 0) {
        scroller.scrollTop = Math.max(0, i * ROW - scroller.clientHeight / 2);
        open(i);
      }
      return i >= 0;
    },
    /** Mark a row as the open one without calling onOpen. */
    mark(predicate) {
      selected = rows.find(predicate) ?? null;
      cursor = selected ? shown.indexOf(selected) : -1;
      paint();
    },
    get rows() {
      return rows;
    },
    get shown() {
      return shown;
    },
    repaint: paint,
  };
}
