// A searchable virtual list for long pickers (thousands of rows): only the
// visible rows are in the DOM. Markup expected:
//   <input type=search>  <div class=list><div class=list-spacer></div></div>
//
// mountVirtualList({ list, spacer, search, count, rowHeight, render, hay, onOpen })
//   render(row, selected) -> HTML for one row's *contents*
//   hay(row)              -> lowercase text the search matches (all terms must appear)
//   onOpen(row)           -> called on click / Enter

export function mountVirtualList({ list, spacer, search, count, rowHeight = 52, render, hay, onOpen }) {
  let rows = [];
  let shown = [];
  let selected = null;
  let cursor = -1;
  const haystack = new WeakMap();

  function paint() {
    const first = Math.max(0, Math.floor(list.scrollTop / rowHeight) - 5);
    const last = Math.min(shown.length, first + Math.ceil(list.clientHeight / rowHeight) + 10);
    let html = "";
    for (let i = first; i < last; i++) {
      const r = shown[i];
      html +=
        `<div class="row${i === cursor ? " cursor" : ""}" role="option" data-i="${i}" aria-selected="${r === selected}" ` +
        `style="top:${i * rowHeight}px;height:${rowHeight}px">${render(r, r === selected)}</div>`;
    }
    spacer.innerHTML = html;
  }

  function filter(query) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    shown = terms.length ? rows.filter((r) => terms.every((t) => haystack.get(r).includes(t))) : rows;
    if (count) count.textContent = shown.length === rows.length ? rows.length.toLocaleString() : `${shown.length.toLocaleString()} of ${rows.length.toLocaleString()}`;
    spacer.style.height = `${shown.length * rowHeight}px`;
    list.scrollTop = 0;
    cursor = -1;
    paint();
  }

  const open = (i) => {
    if (!shown[i]) return;
    selected = shown[i];
    cursor = i;
    paint();
    onOpen(selected);
  };

  list.addEventListener("scroll", () => requestAnimationFrame(paint), { passive: true });
  search?.addEventListener("input", () => filter(search.value));
  list.addEventListener("click", (e) => {
    const row = e.target.closest(".row");
    if (row) open(+row.dataset.i);
  });
  const keys = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      cursor = Math.max(0, Math.min(shown.length - 1, cursor + (e.key === "ArrowDown" ? 1 : -1)));
      const top = cursor * rowHeight;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + rowHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + rowHeight - list.clientHeight;
      paint();
    } else if (e.key === "Enter" && cursor >= 0) open(cursor);
  };
  list.addEventListener("keydown", keys);
  search?.addEventListener("keydown", keys);

  return {
    setRows(next) {
      rows = next;
      for (const r of rows) haystack.set(r, hay(r));
      if (search) search.disabled = false;
      filter(search?.value ?? "");
    },
    select(predicate) {
      const i = shown.findIndex(predicate);
      if (i >= 0) {
        list.scrollTop = Math.max(0, i * rowHeight - list.clientHeight / 2);
        open(i);
      }
      return i >= 0;
    },
    get rows() {
      return rows;
    },
    repaint: paint,
  };
}
