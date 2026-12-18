// Building blocks shared by every figure. Each takes the theme first and only
// reads roles from it, so a figure never names a colour.

import { alpha } from "./theme.js";

/** A dense line (WebGL). */
export const line = (t, x, y, name, color, width = 1.5, extra = {}) => ({
  type: "scattergl",
  mode: "lines",
  x,
  y,
  name,
  line: { color, width },
  hovertemplate: `${name} %{y:.2f}<extra></extra>`,
  ...extra,
});

/** The main signal of a figure (PID, velocity...): the theme's signal ink. */
export const signal = (t, x, y, name, extra = {}) => line(t, x, y, name, t.signal, t.signalWidth, extra);

/**
 * One row of an event strip: markers at `xs` on the categorical y axis `yaxis`.
 * Identity is the row label, so the default ink is neutral.
 */
export const eventRow = (t, xs, row, kind = "dot", extra = {}) => {
  const markers = {
    dot: { symbol: "circle", size: 8, color: t.ink },
    square: { symbol: "square-open", size: 9, color: t.ink, line: { width: 1.5 } },
    tick: { symbol: "line-ns-open", size: 10, color: t.muted, line: { width: 1.2, color: t.muted } },
    diamond: { symbol: "diamond", size: 8, color: t.ink },
  };
  return {
    type: "scattergl",
    mode: "markers",
    x: xs,
    y: xs.map(() => row),
    name: row,
    marker: markers[kind] ?? markers.dot,
    hovertemplate: `${row} %{x:.2f} s<extra></extra>`,
    showlegend: false,
    ...extra,
  };
};

/** A legend-only entry (no data), e.g. to explain an encoding shared by traces. */
export const legendKey = (name, marker, extra = {}) => ({
  type: "scatter",
  mode: "markers",
  x: [null],
  y: [null],
  name,
  marker: { symbol: "square", size: 10, ...marker },
  hoverinfo: "skip",
  ...extra,
});

/** Washes for intervals that are not data identities (e.g. inter-site gaps). */
export const neutralWash = (t, level = 0) => alpha(t.ink, t.siteWash[Math.min(level, t.siteWash.length - 1)]);
