// A loading timeline on one axis from navigation: Python's boot steps, plus
// lanes the app adds (session fetch, first draw, analysis...). Meant for
// `?timeline` -- seeing where the seconds go.
//
// renderTimeline(el, { boot, lanes, readout })
//   boot:    {runtime, packages, library, prefetched} in page ms (client.steps)
//   lanes:   [{label, segments: [[cls, from, to, text]], pins: [[cls, at, text]]}]
//   readout: [[label, at, sinceMs?]]

import { escape, seconds } from "../shell.js";

export function renderTimeline(el, { boot = {}, lanes = [], readout = [] }) {
  const now = performance.now();
  const ends = [boot.library, boot.prefetched, ...lanes.flatMap((l) => [...l.segments.map((s) => s[2]), ...(l.pins ?? []).map((p) => p[1])])];
  const span = Math.max(now, ...ends.filter(Number.isFinite)) * 1.04;
  const pct = (t) => `${((t / span) * 100).toFixed(2)}%`;
  const seg = (cls, from, to, label) =>
    from == null || to == null
      ? ""
      : `<div class="seg ${cls}" style="left:${pct(from)};width:${pct(Math.max(to - from, 0))}" title="${escape(label)} ${seconds(to - from)}">${escape(label)}</div>`;
  const pin = (cls, at, label) => (at == null ? "" : `<div class="pin ${cls}" style="left:${pct(at)}" title="${escape(label)} at ${seconds(at)}"></div>`);
  const b = boot;
  const python =
    seg("runtime", 0, b.runtime ?? now, "runtime") +
    seg("packages", b.runtime, b.packages ?? (b.runtime != null ? now : null), "packages") +
    seg("imports", b.packages, b.library ?? (b.packages != null ? now : null), "imports");
  const downloads = seg("prefetch", 0, b.prefetched ?? (b.library == null ? now : b.library), "package download");
  const lane = (label, inner) => `<div class="lane"><span>${escape(label)}</span><div class="track">${inner}</div></div>`;
  el.innerHTML = `
    <h3>this page load, from navigation</h3>
    ${lane("python", python)}${lane("downloads", downloads)}
    ${lanes.map((l) => lane(l.label, l.segments.map((s) => seg(...s)).join("") + (l.pins ?? []).map((p) => pin(...p)).join(""))).join("")}
    <div class="axis"><span></span><div>${Array.from({ length: 6 }, (_, i) => `<span>${((span / 5) * i / 1000).toFixed(0)} s</span>`).join("")}</div></div>
    <p class="readout">${readout
      .filter(([, at]) => at != null)
      .map(([k, at, since]) => `<span>${escape(k)} <b>${seconds(at)}</b>${since != null ? ` (+${seconds(since)})` : ""}</span>`)
      .join("")}</p>`;
}
