// Apache Arrow (IPC) in the page, loaded once on first use.

const SRC = "https://cdn.jsdelivr.net/npm/apache-arrow@21.2.0/+esm";
let loading = null;
export const loadArrow = () => (loading ??= import(SRC));

/** An Arrow IPC buffer (stream or file) as {column: typed array or list}. */
export async function columns(bytes, names) {
  const { tableFromIPC } = await loadArrow();
  const table = tableFromIPC(bytes);
  const pick = names ?? table.schema.fields.map((f) => f.name);
  return { rows: table.numRows, ...Object.fromEntries(pick.map((n) => [n, table.getChild(n)?.toArray() ?? []])) };
}
