import { test } from "node:test";
import assert from "node:assert/strict";
import { createTheme, cycle, DIRECTIONS, gradient, mix, PALETTES, ramp, slot } from "../kit/charts/theme.js";

test("vrforaging is the historical Dark2 palette", () => {
  assert.deepEqual(PALETTES.vrforaging, ["#1b9e77", "#d95f02", "#7570b3", "#e7298a", "#66a61e", "#e6ab02", "#a6761d"]);
  const t = createTheme("paper", { palette: "vrforaging" });
  assert.equal(slot(t, 0), "#1b9e77");
  assert.equal(t.surface, DIRECTIONS.paper.surface, "the palette changes colours only");
});

test("cycle wraps and gradient spans both ends", () => {
  assert.equal(cycle(PALETTES.vrforaging, 7), "#1b9e77");
  assert.equal(cycle(PALETTES.vrforaging, -1), "#a6761d");
  const g = gradient("#9ecae1", "#08306b", 3);
  assert.deepEqual([g[0], g[2]], ["#9ecae1", "#08306b"]);
  assert.equal(gradient("#000000", "#ffffff", 1)[0], "#000000");
});

test("paper is the default and overrides win", () => {
  assert.equal(createTheme().direction, "paper");
  const t = createTheme("paper", { signal: "#ff0000", palette: "okabeIto", gridlines: "" });
  assert.equal(t.signal, "#ff0000");
  assert.equal(t.colors[0], "#0072B2");
  assert.equal(t.gridlines, DIRECTIONS.paper.gridlines, "empty overrides fall back to the direction");
});

test("slots never cycle past the palette", () => {
  const t = createTheme();
  assert.equal(slot(t, 99), t.colors.at(-1));
});

test("ramp ends at the full colour", () => {
  const t = createTheme();
  const r = ramp(t, "#2f6db5", 5);
  assert.equal(r.length, 5);
  assert.equal(r[4], "#2f6db5");
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
});
