// Plotly.js, loaded once: the gl2d bundle (scatter + scattergl + bar/heatmap
// basics), so dense lines render through WebGL. High fetch priority: a chart is
// usually what the user is waiting for.

const SRC = "https://cdn.jsdelivr.net/npm/plotly.js-gl2d-dist-min@4.3.1/plotly-gl2d.min.js";
let loading = null;

export function loadPlotly() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.fetchPriority = "high";
    s.onload = () => resolve(window.Plotly);
    s.onerror = () => {
      loading = null;
      reject(new Error("Plotly.js could not be downloaded"));
    };
    document.head.append(s);
  });
  return loading;
}

export const CONFIG = {
  responsive: true,
  displaylogo: false,
  modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
  toImageButtonOptions: { format: "png", scale: 2 },
};

/** Plotly.react into `el`; resolves to the draw time in ms. */
export async function render(el, traces, layout, config = {}) {
  const Plotly = await loadPlotly();
  const t0 = performance.now();
  // Plotly's resize (a tab shown again, `responsive` on window resize) drops a
  // layout's fixed height and re-reads the container's. Give the container that
  // height so a re-fit keeps the chart's size instead of collapsing it.
  el.style.height = layout?.height ? `${layout.height}px` : "";
  await Plotly.react(el, traces, layout, { ...CONFIG, ...config });
  return performance.now() - t0;
}

/** Re-fit a chart whose container was hidden (e.g. a tab shown again). */
export function resize(el) {
  if (el && window.Plotly && el.data) window.Plotly.Plots.resize(el);
}

export function purge(el) {
  if (el && window.Plotly) window.Plotly.purge(el);
}
