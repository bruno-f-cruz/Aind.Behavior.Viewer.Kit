import { test } from "node:test";
import assert from "node:assert/strict";
import { card, checks, emptyState, legendKey, numberField, selectField, tiles, toggle } from "../kit/shell.js";

test("card escapes its title and keeps the body", () => {
  const html = card("a <b>", "<p>x</p>", { note: "n" });
  assert.match(html, /<h3>a &lt;b&gt;<\/h3>/);
  assert.match(html, /<p class="note">n<\/p>/);
  assert.ok(html.includes("<p>x</p>"));
  assert.ok(!card("", "body").includes("card-head"));
});

test("tiles, checks and the empty state", () => {
  assert.equal((tiles({ a: 1, b: 2.5 }).match(/class="tile"/g) ?? []).length, 2);
  assert.match(checks([{ name: "n", passed: false, message: "m" }]), /class="fail".*fail/);
  assert.match(checks([]), /No checks/);
  assert.match(emptyState("Nothing", "more"), /<b>Nothing<\/b><span>more<\/span>/);
});

test("legend key marks", () => {
  const html = legendKey([{ label: "a", color: "#000000" }, { label: "b", color: "#111111", mark: "▶" }], "note");
  assert.match(html, /<i class="dot" style="--c:#000000"><\/i>a/);
  assert.match(html, /<b style="color:#111111">▶<\/b>b/);
  assert.match(html, /<small>note<\/small>/);
});

test("controls carry data-control and their value", () => {
  assert.match(selectField("m", "Metric", [["x", "X"], "y"], "y"), /data-control="m".*<option value="y" selected>y/);
  assert.match(numberField("lo", "Low", 5, { step: 50 }), /data-control="lo" value="5" step="50"/);
  assert.match(toggle("t", "On", true), /role="switch" data-control="t" checked/);
});
