// Viewer settings the reader chooses once and keeps: light or dark, and whether
// dates read in their own time zone or in UTC. Stored in localStorage, shared by
// every viewer on the same origin, applied as <html data-theme>.
//
//   settings.theme / settings.zone      current values
//   settings.set({ theme: "dark" })     change, persist, notify
//   settings.on((state, changed) => …)  subscribe; returns an unsubscribe
//   stamp(date)                         "2026-12-16 13:06" in the chosen zone
//   mountSettings(button, { about })    the header's settings popover
//
// Apps should also set data-theme before first paint (see index.html), so a
// dark reader never sees a light flash; this module re-applies it either way.

const KEY = "aind-viewer:settings";
const DEFAULTS = { theme: "light", zone: "local" };
const THEMES = ["light", "dark"];
const ZONES = ["local", "utc"];

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      theme: THEMES.includes(saved.theme) ? saved.theme : DEFAULTS.theme,
      zone: ZONES.includes(saved.zone) ? saved.zone : DEFAULTS.zone,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let state = read();
const listeners = new Set();
const browser = typeof document !== "undefined";
const apply = () => browser && (document.documentElement.dataset.theme = state.theme);
apply();

export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export const settings = {
  get theme() {
    return state.theme;
  },
  get zone() {
    return state.zone;
  },
  get dark() {
    return state.theme === "dark";
  },
  get utc() {
    return state.zone === "utc";
  },
  /** The zone dates are shown in, as a reader would name it. */
  get zoneLabel() {
    return state.zone === "utc" ? "UTC" : localZone;
  },
  set(patch) {
    const next = { ...state, ...patch };
    const changed = Object.keys(patch).filter((k) => next[k] !== state[k]);
    if (!changed.length) return;
    state = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* private mode: the choice lasts for this page */
    }
    apply();
    for (const f of [...listeners]) f(state, changed);
  },
  on(f) {
    listeners.add(f);
    return () => listeners.delete(f);
  },
};

// Another tab changed them: follow.
globalThis.addEventListener?.("storage", (e) => {
  if (e.key !== KEY) return;
  const next = read();
  const changed = Object.keys(next).filter((k) => next[k] !== state[k]);
  if (!changed.length) return;
  state = next;
  apply();
  for (const f of [...listeners]) f(state, changed);
});

const pad2 = (n) => String(n).padStart(2, "0");

/** A date's calendar parts in the chosen zone. */
export function parts(d) {
  return settings.utc
    ? { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() }
    : { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
}

/** The instant a calendar date starts in the chosen zone (month 1-based). */
export const zonedTime = (y, mo = 1, d = 1) => (settings.utc ? Date.UTC(y, mo - 1, d) : new Date(y, mo - 1, d).getTime());

/** "2026-12-16 13:06" (or with seconds) in the chosen zone: sorts and filters as it reads. */
export function stamp(value, { seconds = false } = {}) {
  if (value == null || value === "") return "";
  const d = value instanceof Date ? value : new Date(typeof value === "bigint" ? Number(value) : value);
  if (Number.isNaN(+d)) return String(value);
  const p = parts(d);
  return `${p.y}-${pad2(p.mo)}-${pad2(p.d)} ${pad2(p.h)}:${pad2(p.mi)}${seconds ? `:${pad2(p.s)}` : ""}`;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * The settings popover, opened by `button` (a header button). `about()` returns
 * [label, value] rows shown under "about this page" -- load timings and the
 * like, which a reader rarely needs and a maintainer sometimes does.
 */
export function mountSettings(button, { about = () => [] } = {}) {
  const pop = document.createElement("div");
  pop.id = "settings-pop";
  pop.className = "settings-pop";
  pop.setAttribute("popover", "");
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Settings");
  document.body.append(pop);
  button.setAttribute("popovertarget", pop.id);
  button.setAttribute("aria-haspopup", "dialog");

  const choice = (name, label, options) =>
    `<fieldset class="seg-choice"><legend>${esc(label)}</legend>${options
      .map(
        ([value, text, hint]) =>
          `<label><input type="radio" name="${name}" value="${value}"${state[name] === value ? " checked" : ""} /><span>${esc(text)}${
            hint ? `<small>${esc(hint)}</small>` : ""
          }</span></label>`,
      )
      .join("")}</fieldset>`;

  function paint() {
    const rows = about().filter(([, v]) => v != null && v !== "");
    pop.innerHTML = `
      <h3>settings</h3>
      ${choice("theme", "appearance", [
        ["light", "light"],
        ["dark", "dark"],
      ])}
      ${choice("zone", "dates and times", [
        ["local", "your time zone", localZone],
        ["utc", "UTC"],
      ])}
      ${rows.length ? `<h4>about this page</h4><dl class="about">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}`;
  }
  pop.addEventListener("change", (e) => {
    const input = e.target.closest("input[type=radio]");
    if (input) settings.set({ [input.name]: input.value });
  });
  pop.addEventListener("toggle", (e) => {
    button.setAttribute("aria-expanded", String(e.newState === "open"));
    if (e.newState === "open") {
      paint();
      // Anchor under the button, right-aligned to it.
      const r = button.getBoundingClientRect();
      pop.style.top = `${r.bottom + 8}px`;
      pop.style.right = `${Math.max(8, innerWidth - r.right)}px`;
    }
  });
  paint();
  return { refresh: paint, element: pop };
}
