// Page-shell helpers shared by the viewers: header logo and boot status, HTML
// escaping, formatting, tabs and notices. Markup lives in each app's
// index.html; these functions only fill and wire it.

import { settings } from "./settings.js";

const LOGO = new URL("./assets/aind-logo.svg", import.meta.url);

/** Inline the AIND wordmark into `el`, so CSS can reverse it on the dark bar. */
export async function inlineLogo(el) {
  if (!el) return;
  const svg = await (await fetch(LOGO)).text();
  el.innerHTML = svg.replace(/<\?xml[^>]*>/, "");
}

export const escape = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const formats = new Map();
function dateFormat(withSeconds) {
  const key = `${settings.zone}|${withSeconds}`;
  if (!formats.has(key)) {
    formats.set(
      key,
      new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: withSeconds ? "medium" : "short",
        ...(settings.utc ? { timeZone: "UTC" } : {}),
      }),
    );
  }
  return formats.get(key);
}
/** A date in the reader's chosen zone ("Dec 17, 2026, 11:49 AM", "… UTC" when UTC is chosen). */
export const when = (value, { withSeconds = false } = {}) => {
  if (value == null || value === "") return "";
  const d = value instanceof Date ? value : new Date(typeof value === "bigint" ? Number(value) : value);
  return Number.isNaN(+d) ? String(value) : dateFormat(withSeconds).format(d) + (settings.utc ? " UTC" : "");
};
/** Seconds as h:mm:ss (or m:ss under an hour). */
export const clock = (s) => {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};
export const number = (v, digits = 2) =>
  typeof v === "number" && !Number.isInteger(v) ? v.toFixed(digits) : v == null ? "" : String(v);

/**
 * Wire the header's #loadstate and #bootbar to a Python client.
 * `labels` maps boot steps to the text shown while the *next* step runs.
 * Once Python is ready the status hides (the time it took is `status.readyMs`,
 * for a settings panel to show); a failure stays visible.
 */
export function bootStatus(python, { loadstate, bootbar, labels = {} } = {}) {
  const text = { runtime: "python: loading packages…", packages: "python: importing the analysis…", ...labels };
  const status = (step, at, data) => {
    if (!loadstate) return;
    if (step === "failed") {
      loadstate.hidden = false;
      loadstate.textContent = `python failed to start: ${data?.error ?? "unknown error"}`;
      if (bootbar) bootbar.hidden = true;
    } else if (step === "library") {
      status.readyMs = at;
      loadstate.textContent = "";
      loadstate.hidden = true;
      if (bootbar) bootbar.hidden = true;
    } else if (text[step]) {
      loadstate.textContent = text[step];
    }
  };
  status.readyMs = null;
  return status;
}

/**
 * Tabs: `defs` is [[key, label, {disabled, title}]]. Renders buttons into
 * `bar`, panels into `panels` (one div[data-panel] each), and calls
 * `onSelect(key, panel)` when a tab is shown (including the initial one).
 */
export function tabs(bar, panels, defs, { selected = defs[0][0], onSelect = () => {} } = {}) {
  bar.setAttribute("role", "tablist");
  bar.innerHTML = defs
    .map(
      ([key, label, o = {}]) =>
        `<button role="tab" data-tab="${key}" aria-controls="panel-${key}" ${o.disabled ? "disabled" : ""} ${o.title ? `title="${escape(o.title)}"` : ""}>${escape(label)}</button>`,
    )
    .join("");
  panels.innerHTML = defs.map(([key]) => `<div class="tabpanel" role="tabpanel" id="panel-${key}" data-panel="${key}" hidden></div>`).join("");
  const api = {
    current: null,
    panel: (key) => panels.querySelector(`[data-panel="${key}"]`),
    select(key) {
      api.current = key;
      bar.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === key)));
      panels.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== key));
      onSelect(key, api.panel(key));
    },
  };
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b && !b.disabled) api.select(b.dataset.tab);
  });
  bar.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const buttons = [...bar.querySelectorAll("[data-tab]:not([disabled])")];
    const i = buttons.findIndex((b) => b.dataset.tab === api.current);
    const next = buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    next.focus();
    api.select(next.dataset.tab);
  });
  api.select(selected);
  return api;
}

/** A message block: tone is "info", "error" or "warn". */
export const notice = (text, { tone = "info", detail = "" } = {}) =>
  `<div class="msg ${tone}">${escape(text)}${detail ? `<details><summary>details</summary><pre class="raw">${escape(detail)}</pre></details>` : ""}</div>`;

// --- building blocks: HTML strings, styled by shell.css -------------------------

/** A titled card: `title` and optional `note` above `body` (HTML). `actions` (HTML) sit at the right of the title. */
export const card = (title, body, { note = "", actions = "", cls = "" } = {}) =>
  `<section class="card ${cls}">${
    title || note || actions
      ? `<header class="card-head"><div>${title ? `<h3>${escape(title)}</h3>` : ""}${note ? `<p class="note">${escape(note)}</p>` : ""}</div>${actions}</header>`
      : ""
  }${body}</section>`;

/** Key figures as tiles: [[label, value]] or {label: value}. */
export const tiles = (entries) =>
  `<div class="tiles">${(Array.isArray(entries) ? entries : Object.entries(entries))
    .map(([k, v]) => `<div class="tile"><small>${escape(k)}</small><b>${escape(number(v))}</b></div>`)
    .join("")}</div>`;

/** Pass/fail checks: [{name, passed, message}]. */
export const checks = (list) =>
  list.length
    ? `<ul class="checks">${list
        .map(
          (c) =>
            `<li class="${c.passed ? "pass" : "fail"}"><span class="badge">${c.passed ? "pass" : "fail"}</span><div><b>${escape(c.name)}</b>${c.message ? `<small>${escape(c.message)}</small>` : ""}</div></li>`,
        )
        .join("")}</ul>`
    : `<p class="hint">No checks.</p>`;

/**
 * A chart key in HTML, for encodings a Plotly legend cannot show compactly.
 * items: [{label, color, mark}] where mark is "dot" (default), "line", "band", or
 * any short text (a symbol such as "▶") drawn in `color`.
 */
export const legendKey = (items, note = "") =>
  `<div class="legend-key">${items
    .map(({ label, color = "currentColor", mark = "dot" }) => {
      const sw =
        mark === "dot" || mark === "line" || mark === "band"
          ? `<i class="${mark}" style="--c:${escape(color)}"></i>`
          : `<b style="color:${escape(color)}">${escape(mark)}</b>`;
      return `<span>${sw}${escape(label)}</span>`;
    })
    .join("")}${note ? `<small>${escape(note)}</small>` : ""}</div>`;

/**
 * A calm empty state: a short title and one line of guidance. `action` adds a
 * button that opens the session drawer (see drawer()).
 */
export const emptyState = (title, detail = "", { action = "" } = {}) =>
  `<div class="empty-state"><b>${escape(title)}</b>${detail ? `<span>${escape(detail)}</span>` : ""}${
    action ? `<button class="btn" type="button" data-open-drawer>${escape(action)}</button>` : ""
  }</div>`;

/**
 * Placeholder blocks shown while data loads, shaped like what will replace them:
 * "chart", "tiles" or "rows". `label` says what is happening.
 */
export const skeleton = (kind = "chart", label = "") => {
  const body =
    kind === "tiles"
      ? `<div class="sk-tiles">${"<i></i>".repeat(4)}</div><div class="sk-rows">${"<i></i>".repeat(3)}</div>`
      : kind === "rows"
        ? `<div class="sk-rows">${"<i></i>".repeat(6)}</div>`
        : `<div class="sk-chart"><i></i></div>`;
  return `<div class="skeleton" aria-hidden="${label ? "false" : "true"}">${label ? `<p class="sk-label" role="status">${escape(label)}</p>` : ""}${body}</div>`;
};

/**
 * Turn the session picker into a drawer that slides over the page, so the
 * session gets the full width. `toggle` (a button) opens and closes it; so does
 * any [data-open-drawer] button, Escape, and a click on the dimmed page.
 * Returns { open(), close(), isOpen }.
 */
export function drawer(panel, { toggle = null, open = false } = {}) {
  const body = document.body;
  body.classList.add("has-drawer");
  panel.id ||= "drawer";
  const scrim = document.createElement("div");
  scrim.className = "drawer-scrim";
  panel.after(scrim);
  toggle?.setAttribute("aria-controls", panel.id);

  const set = (on, { focus = false } = {}) => {
    body.classList.toggle("drawer-open", on);
    toggle?.setAttribute("aria-expanded", String(on));
    panel.inert = !on;
    if (on && focus) panel.querySelector("input:not([type=checkbox]), button")?.focus({ preventScroll: true });
  };
  const api = {
    get isOpen() {
      return body.classList.contains("drawer-open");
    },
    open: () => set(true, { focus: true }),
    close: () => set(false),
  };
  toggle?.addEventListener("click", () => (api.isOpen ? api.close() : api.open()));
  scrim.addEventListener("click", api.close);
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-drawer]")) api.open();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && api.isOpen) {
      api.close();
      toggle?.focus();
    }
  });
  set(open);
  return api;
}

// Controls for a .toolbar. `name` becomes data-control, so one delegated
// listener on the toolbar can read every control.
/** <select>: options are [value, label] pairs or plain values. */
export const selectField = (name, label, options, value) =>
  `<label class="field">${escape(label)}<select data-control="${escape(name)}">${options
    .map((o) => {
      const [v, text] = Array.isArray(o) ? o : [o, o];
      return `<option value="${escape(v)}"${String(v) === String(value) ? " selected" : ""}>${escape(text)}</option>`;
    })
    .join("")}</select></label>`;

export const numberField = (name, label, value, { step = 1 } = {}) =>
  `<label class="field">${escape(label)}<input type="number" data-control="${escape(name)}" value="${escape(value)}" step="${step}" /></label>`;

/** An on/off switch (a styled checkbox). */
export const toggle = (name, label, checked = false) =>
  `<label class="switch"><input type="checkbox" role="switch" data-control="${escape(name)}"${checked ? " checked" : ""} /><span class="track" aria-hidden="true"></span>${escape(label)}</label>`;

/** Query-string state: read once, write without adding history entries. */
export const urlState = {
  get: (key) => new URLSearchParams(location.search).get(key),
  /** A comma-separated value as a list ([] when absent). */
  list: (key) => (new URLSearchParams(location.search).get(key) ?? "").split(",").filter(Boolean),
  set(values) {
    const q = new URLSearchParams(location.search);
    for (const [k, value] of Object.entries(values)) {
      const v = Array.isArray(value) ? value.join(",") : value;
      v == null || v === "" ? q.delete(k) : q.set(k, v);
    }
    history.replaceState(null, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
  },
};
