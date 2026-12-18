# Aind.Behavior.Viewer.Kit

Shared front-end pieces for the AIND read-only data viewers
(`Aind.Behavior.VrForaging.Viewer`, `Aind.Behavior.Device.Olfactometer.Viewer`):
a JS page over Python (Pyodide) running in a Web Worker, with Plotly.js charts.

Plain ES modules and one stylesheet. No build step, no npm: apps load a tagged
release from jsDelivr's GitHub endpoint, or `/kit/` from the dev server.

## The loading strategy it encodes

1. **Python starts first and never blocks the page.** The worker boots Pyodide,
   loads the built-in packages, unpacks the app's wheels (no micropip) and
   imports the analysis. Package files start downloading while the runtime
   starts, at *low* fetch priority.
2. **Picking never needs Python.** Lists come from a pre-published file or an
   API, read in JS.
3. **Session files are fetched in JS**, at high priority, while Python boots,
   then handed to the worker (transferred, not copied).
4. **The first chart is drawn from JS** where the raw data allows it (e.g.
   `data/harp.js`); Python's analysis fills in the rest when it is ready.

## Modules

| module | what it gives |
|---|---|
| `python/client.js` | `startPython({config, onBoot})` → `{ready, steps, call(fn, args, transfer)}`; `here(path)` for absolute URLs |
| `python/worker.js` | the worker (see the config fields at its top) |
| `shell.js` | `inlineLogo`, `bootStatus`, `tabs`, `notice`, `escape`, `when`, `clock`, `seconds`, `number`, `urlState` (`get`, `list`, `set`); building blocks as HTML strings: `card`, `tiles`, `checks`, `legendKey`, `emptyState`, `selectField`, `numberField`, `toggle` |
| `shell.css` | catalog-browser tokens and components: header, panels, picker rows, tabs, tables, tiles, checks, cards, toolbar, fields, switches, legend keys, empty states, notices, timeline; spacing tokens `--space-1..5`, `--control-h` |
| `charts/theme.js` | `createTheme(direction, overrides)`; directions `paper` (default), `instrument`, `scope`; `axis`, `layout`, `band`, `refLine`, `slot`, `cycle`, `ramp`, `gradient`, `mix`, `alpha`, `applyCssVars`, `PALETTES` (`paper`, `reference`, `referenceDark`, `okabeIto`, `vrforaging`) |
| `charts/plotly.js` | `loadPlotly`, `render(el, traces, layout)` → ms, `resize`, `purge`, `CONFIG` |
| `charts/marks.js` | `line`, `signal`, `eventRow`, `legendKey`, `neutralWash` |
| `data/s3.js` | `parseS3`, `listKeys`, `fetchFolder(location, {wanted, known})`, `buffersOf` |
| `data/harp.js` | `decode(bytes)`, `column(decoded, k, messageType)` |
| `data/arrow.js` | `loadArrow`, `columns(ipcBytes, names)` |
| `ui/virtual-list.js` | `mountVirtualList` for long, searchable pickers |
| `ui/table.js` | `dataTable(el, {columns, rows, select, onSelect, hay, digits, sort})` sortable + filterable, optional multi-select → `{setRows, setSelected, clear, selected}`; `fromSplit` |
| `ui/folder.js` | `folderPicker(el, {wanted, onFiles})` button or drag-and-drop; shows the folder and file count |
| `ui/timeline.js` | `renderTimeline` for `?timeline` debugging |

## Chart style

Figures ask the theme for *roles* (surface, ink, muted, grid, signal, slot n,
band strength), never colours. `paper` is the house style: charts sit on the
page's card colour, horizontal hairline grid only, ink-dark signal, DM Mono
ticks, an earth-toned categorical palette validated for colour-vision
deficiency and contrast on its surface. Customise without forking:

```js
const theme = createTheme("paper", { palette: "okabeIto", gridlines: "both", density: "compact" });
```

Data identities keep the colours each viewer has always used: the palette is
an override, the direction still sets surface, ink, grid, type and layout.
`createTheme("paper", { palette: "vrforaging" })` (Dark2) for VR foraging,
`palette: "okabeIto"` for the olfactometer's channels.

Rules every figure follows: one y scale per axis (no dual axes; use stacked
subplots that share x), washes and reference lines below the data, dashed
reference lines in the muted ink, identity by position or label before colour,
categorical colours in fixed slot order.

## Using it from an app

Put this before any module script in `index.html`. It maps `kit/` to the dev
server's `/kit/` on localhost and to a pinned release everywhere else (`?kit=`
overrides both):

```html
<script>
  (() => {
    const TAG = "v0.1.0";
    const cdn = `https://cdn.jsdelivr.net/gh/bruno-f-cruz/Aind.Behavior.Viewer.Kit@${TAG}/kit/`;
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    const base = new URLSearchParams(location.search).get("kit") ?? (local ? "/kit/" : cdn);
    const map = document.createElement("script");
    map.type = "importmap";
    map.textContent = JSON.stringify({ imports: { "kit/": base } });
    document.currentScript.after(map);
    // optional: fetch the kit modules the app imports in parallel, not as a waterfall
    for (const m of ["python/client.js", "shell.js", "charts/theme.js", "charts/plotly.js"]) {
      const pre = document.createElement("link");
      pre.rel = "modulepreload";
      pre.href = base + m;
      document.head.append(pre);
    }
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = base + "shell.css";
    document.head.prepend(css);
  })();
</script>
<script type="module" src="./app.js"></script>
```

Load web fonts with `media="print" onload="this.media='all'"`: a blocking
stylesheet holds back every module script, and with it the Python boot.

```js
import { startPython, here } from "kit/python/client.js";
const python = startPython({
  config: {
    packages: ["numpy", "pandas"],
    wheels: here("./wheels/wheels.json"),
    imports: ["numpy", "pandas", "my_app.web_api"],
    api: "my_app.web_api",
  },
  onBoot: bootStatus(null, { loadstate, bootbar }),
});
```

## Develop

```
python tools/serve.py ../Aind.Behavior.Device.Olfactometer.Viewer/web --port 8771
node --test tests/*.test.mjs
```

Release: tag `vX.Y.Z` and bump `TAG` in each app. jsDelivr serves tags
immutably, so a tag is never moved.
