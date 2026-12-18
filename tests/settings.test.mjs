import { test } from "node:test";
import assert from "node:assert/strict";
import { settings, stamp, zonedTime } from "../kit/settings.js";

test("stamp and zonedTime follow the chosen zone", () => {
  const at = Date.UTC(2026, 11, 16, 21, 6, 57);
  settings.set({ zone: "utc" });
  assert.equal(stamp(at), "2026-12-16 21:06");
  assert.equal(stamp(at, { seconds: true }), "2026-12-16 21:06:57");
  assert.equal(zonedTime(2026, 12, 16), Date.UTC(2026, 11, 16));
  assert.equal(settings.zoneLabel, "UTC");
  settings.set({ zone: "local" });
  assert.equal(zonedTime(2026, 12, 16), new Date(2026, 11, 16).getTime());
  assert.equal(stamp(null), "");
});

test("set notifies with what changed, and only when it changed", () => {
  const seen = [];
  const off = settings.on((_, changed) => seen.push(changed));
  settings.set({ theme: "dark" });
  settings.set({ theme: "dark" });
  settings.set({ theme: "light" });
  off();
  assert.deepEqual(seen, [["theme"], ["theme"]]);
  assert.equal(settings.dark, false);
});
