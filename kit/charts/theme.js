// One theme object drives every figure. Charts never name a colour: they ask
// for a role (surface, ink, signal, categorical slot n, neutral site wash...).
// A direction is a complete set of roles; `createTheme(direction, overrides)`
// is how an app or a user customises one without forking it.
//
// Palettes were run through the dataviz validator against each direction's own
// surface (CVD and normal-vision separation, lightness band, contrast).

const MONO = '"DM Mono", ui-monospace, Menlo, Consolas, monospace';
const SANS = "Inter, system-ui, sans-serif";

export const PALETTES = {
  // Earth-toned, tuned for the cream card. All checks pass on #fbfaf6.
  paper: ["#2f6db5", "#d0662b", "#1f9e89", "#ad8200", "#b85c9e", "#4d8b31", "#7656c9", "#c84444"],
  // The dataviz reference set. Passes; 4 light hues need labels (relief rule).
  reference: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  // The same hues stepped for a dark surface. All checks pass on #141d28.
  referenceDark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
  // The olfactometer viewer's historical channel colours (CVD warn between slots 3 and 4).
  okabeIto: ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#D55E00", "#56B4E9", "#F0E442", "#000000"],
  // ColorBrewer Dark2: the VR foraging viewer's historical colours (viz/theme.py),
  // also the olfactometer viewer's per-session colours.
  vrforaging: ["#1b9e77", "#d95f02", "#7570b3", "#e7298a", "#66a61e", "#e6ab02", "#a6761d"],
};

/** Colour `i` of a palette, cycling: for open-ended sets (sessions), not fixed identities. */
export const cycle = (colors, i) => colors[((i % colors.length) + colors.length) % colors.length];

/** `n` steps between two colours, inclusive: an ordinal ramp across hues (e.g. light to dark blue). */
export function gradient(from, to, n) {
  return Array.from({ length: n }, (_, i) => mix(from, to, i / Math.max(n - 1, 1)));
}

export const DIRECTIONS = {
  paper: {
    label: "paper",
    blurb: "Charts sit on the page's own card. Warm hairlines, ink-dark signal, earthy categories, mono ticks.",
    surface: "#fbfaf6",
    ink: "#141d28",
    muted: "#5d625f",
    grid: "#e9e4d8",
    baseline: "#c9c2b0",
    frame: null,
    signal: "#141d28",
    signalWidth: 1,
    palette: "paper",
    gridlines: "y",
    tickFont: "mono",
    bandOpacity: 0.16,
    siteBandOpacity: 0.26,
    siteWash: [0.05, 0.11], // intersite, interpatch: ink at these alphas
    density: "comfortable",
    crosshair: false,
  },
  instrument: {
    label: "instrument",
    blurb: "Crisp white plotting area in a hairline frame, full grid and crosshair. Dense and exact.",
    surface: "#ffffff",
    ink: "#191919",
    muted: "#666666",
    grid: "#eceef1",
    baseline: "#c2c2c2",
    frame: "#dcdfe3",
    signal: "#191919",
    signalWidth: 1,
    palette: "reference",
    gridlines: "both",
    tickFont: "sans",
    bandOpacity: 0.14,
    siteBandOpacity: 0.22,
    siteWash: [0.04, 0.09],
    density: "compact",
    crosshair: true,
  },
  // paper, for the dark page theme: the same type and spacing on the dark card.
  paperDark: {
    label: "paper (dark)",
    blurb: "Paper on the dark page: hairlines and ticks stepped for the navy card, light ink signal.",
    surface: "#141c25",
    ink: "#e3e6e9",
    muted: "#95a0ab",
    grid: "#222d39",
    baseline: "#3a4756",
    frame: null,
    signal: "#dfe3e7",
    signalWidth: 1,
    palette: "referenceDark",
    gridlines: "y",
    tickFont: "mono",
    bandOpacity: 0.18,
    siteBandOpacity: 0.24,
    siteWash: [0.06, 0.13],
    density: "comfortable",
    crosshair: false,
  },
  scope: {
    label: "scope",
    blurb: "Dark plotting cards that echo the header. The signal glows in the brand lime; categories stepped for dark.",
    surface: "#141d28",
    ink: "#e9ecef",
    muted: "#8b96a3",
    grid: "#223042",
    baseline: "#34465c",
    frame: null,
    signal: "#cceb05",
    signalWidth: 1.1,
    palette: "referenceDark",
    gridlines: "y",
    tickFont: "mono",
    bandOpacity: 0.2,
    siteBandOpacity: 0.2,
    siteWash: [0.05, 0.12],
    density: "comfortable",
    crosshair: false,
  },
};

export const DEFAULT_DIRECTION = "paper";

/** The direction to use for a light-or-dark page: `paper` pairs with `paperDark`. */
export const forPage = (direction, dark) => (dark ? (DIRECTIONS[`${direction}Dark`] ? `${direction}Dark` : "scope") : direction);

export function createTheme(direction = DEFAULT_DIRECTION, overrides = {}) {
  const base = DIRECTIONS[direction] ?? DIRECTIONS.paper;
  const t = { ...base, ...Object.fromEntries(Object.entries(overrides).filter(([, v]) => v != null && v !== "")) };
  t.direction = direction;
  t.colors = PALETTES[t.palette] ?? PALETTES.paper;
  t.tickFamily = t.tickFont === "mono" ? MONO : SANS;
  t.dark = luminance(t.surface) < 0.4;
  return t;
}

// --- colour helpers ----------------------------------------------------------

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
export const alpha = (color, a) => `rgba(${rgb(color).join(",")},${a})`;
function luminance(color) {
  const [r, g, b] = rgb(color).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Categorical slot n, in fixed order (never cycled past the palette). */
export const slot = (t, n) => t.colors[Math.min(n, t.colors.length - 1)];

/** An ordinal ramp of `n` steps of one hue, from a readable tint to full strength. */
export function ramp(t, color, n) {
  const start = t.dark ? 0.55 : 0.6; // how far toward the surface the lightest step goes
  return Array.from({ length: n }, (_, i) => mix(color, t.surface, start * (1 - i / Math.max(n - 1, 1))));
}

// --- Plotly layout from a theme --------------------------------------------------

export function axis(t, which, extra = {}) {
  const grid = t.gridlines === "both" || t.gridlines === which;
  return {
    showgrid: grid,
    gridcolor: t.grid,
    gridwidth: 1,
    zeroline: false,
    showline: which === "x" || !!t.frame,
    linecolor: t.frame ?? t.baseline,
    linewidth: 1,
    mirror: t.frame ? true : false,
    ticks: "outside",
    ticklen: 4,
    tickcolor: t.baseline,
    tickfont: { family: t.tickFamily, size: 11, color: t.muted },
    title: { font: { family: SANS, size: 12, color: t.muted }, standoff: 10 },
    automargin: true,
    showspikes: t.crosshair,
    spikemode: "across",
    spikethickness: 1,
    spikecolor: t.muted,
    spikedash: "solid",
    ...extra,
    ...(extra.title ? { title: { font: { family: SANS, size: 12, color: t.muted }, standoff: 10, ...extra.title } } : {}),
  };
}

export function layout(t, extra = {}) {
  const pad = t.density === "compact" ? 6 : 14;
  return {
    paper_bgcolor: t.surface,
    plot_bgcolor: t.surface,
    font: { family: SANS, size: 12, color: t.ink },
    margin: { l: 56 + pad, r: 16 + pad, t: 28 + pad, b: 40 + pad },
    hovermode: "x",
    hoverlabel: {
      bgcolor: t.dark ? "#0d141d" : "#ffffff",
      bordercolor: t.dark ? t.baseline : t.grid,
      font: { family: t.tickFamily, size: 12, color: t.ink },
      align: "left",
    },
    legend: {
      orientation: "h",
      x: 0,
      xanchor: "left",
      y: 1.02,
      yanchor: "bottom",
      font: { size: 12, color: t.muted },
      itemwidth: 30,
      bgcolor: "rgba(0,0,0,0)",
    },
    showlegend: true,
    ...extra,
  };
}


/** A dashed reference line (valve off, block start...) in the secondary ink. */
export const refLine = (t, x, yref = "paper") => ({
  type: "line",
  xref: "x",
  yref,
  x0: x,
  x1: x,
  y0: 0,
  y1: 1,
  line: { color: t.muted, width: 1.2, dash: "4px,3px" },
  layer: "above",
});

/** A full-height wash between two times: calibration bands, site bands. */
export const band = (x0, x1, color, opacity, yref = "paper", y0 = 0, y1 = 1) => ({
  type: "rect",
  xref: "x",
  yref,
  x0,
  x1,
  y0,
  y1,
  fillcolor: color,
  opacity,
  line: { width: 0 },
  layer: "below",
});

/** Chart roles as CSS custom properties, so HTML around a chart matches it. */
export function applyCssVars(t, el = document.documentElement) {
  const set = (k, v) => el.style.setProperty(k, v);
  set("--chart-surface", t.surface);
  set("--chart-ink", t.ink);
  set("--chart-muted", t.muted);
  set("--chart-grid", t.grid);
  t.colors.forEach((c, i) => set(`--series-${i + 1}`, c));
}
