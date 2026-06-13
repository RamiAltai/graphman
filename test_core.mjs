// graphman core tests — zero dependencies, Node's built-in test runner.
//
//   node --test          (or)   node test_core.mjs
//
// graphman is intentionally one self-contained graph.html with no build step, so
// there is nothing to import. Instead these tests EXTRACT the pure, DOM-free core
// (palettes + normalize + computeLayout + neighbors) straight out of graph.html by
// its section-comment markers and evaluate it in isolation. That keeps the single
// file as the one source of truth while still regression-guarding the branchy
// logic where a silently-wrong layout would be the worst failure mode.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "graph.html"), "utf8");
const script = html.split("<script>")[1].split("</script>")[0];

// Slice out the DOM-free sections between their comment banners and eval them.
const between = (a, b) => {
  const i = script.indexOf(a), j = script.indexOf(b);
  if (i < 0 || j < 0 || j < i) throw new Error(`marker not found: ${a} .. ${b}`);
  return script.slice(i, j);
};
const pure =
  between("// ---------- palettes", "// ---------- normalization") +
  between("// ---------- normalization", "// ---------- layout") +
  between("// ---------- layout", "// ---------- selection neighbors") +
  between("// ---------- selection neighbors", "// ---------- render state");

const core = {};
new Function(
  "exports",
  pure + "\nexports.normalize=normalize;exports.computeLayout=computeLayout;exports.neighbors=neighbors;",
)(core);
const { normalize, computeLayout, neighbors } = core;

// ---- normalize -----------------------------------------------------------

test("normalize: accepts a full graph and derives blocked/ready", () => {
  const m = normalize({
    doneStatus: "done",
    nodes: [
      { id: "scope", status: "done" },
      { id: "recon", status: "done" },
      { id: "api", status: "doing" },
      { id: "enum", status: "todo" },
      { id: "authz", status: "blocked" },
      { id: "report", status: "todo" },
      { id: "lonely", status: "todo" },
    ],
    edges: [
      { from: "scope", to: "recon" },
      { from: "scope", to: "api" },
      { from: "recon", to: "enum" },
      { from: "api", to: "authz" },
      { from: "enum", to: "authz" },
      { from: "authz", to: "report" },
    ],
  });
  assert.equal(m.nodes.length, 7);
  assert.equal(m.edges.length, 6);
  assert.equal(m.hasStatus, true);
  // authz has two prereqs (api=doing, enum=todo), neither done -> 2 open.
  assert.equal(m.byId.get("authz").nopen, 2);
  // recon's only prereq (scope) is done -> ready.
  assert.equal(m.byId.get("recon").nopen, 0);
  assert.equal(m.byId.get("recon").nprereq, 1);
});

test("normalize: minimal data (ids + edges only) has no status", () => {
  const m = normalize({ nodes: [{ id: "a" }, { id: "b" }], edges: [{ from: "a", to: "b" }] });
  assert.equal(m.hasStatus, false);
  assert.equal(m.byId.get("a").title, "a"); // title falls back to id
});

test("normalize: drops edges referencing unknown nodes", () => {
  const m = normalize({ nodes: [{ id: "a" }], edges: [{ from: "a", to: "ghost" }] });
  assert.equal(m.edges.length, 0);
});

test("normalize: rejects malformed input", () => {
  assert.throws(() => normalize(null), /object/);
  assert.throws(() => normalize({ nodes: {}, edges: [] }), /array/);
  assert.throws(() => normalize({ nodes: [42], edges: [] }), /object/);
  assert.throws(() => normalize({ nodes: [{}], edges: [] }), /id/);
  assert.throws(() => normalize({ nodes: [{ id: "x" }, { id: "x" }], edges: [] }), /duplicate/);
  assert.throws(() => normalize({ nodes: [{ id: "a" }], edges: [{ from: "a" }] }), /from.*to|to/);
});

// ---- computeLayout (acyclic) --------------------------------------------

test("computeLayout: longest-path levels and isolated lane", () => {
  const m = normalize({
    nodes: ["scope", "recon", "api", "enum", "authz", "report", "lonely"].map((id) => ({ id })),
    edges: [
      { from: "scope", to: "recon" },
      { from: "scope", to: "api" },
      { from: "recon", to: "enum" },
      { from: "api", to: "authz" },
      { from: "enum", to: "authz" },
      { from: "authz", to: "report" },
    ],
  });
  const lay = computeLayout(m.nodes, m.edges);
  assert.equal(lay.positions.size, 7);
  const x = (id) => lay.positions.get(id).x;
  assert.equal(x("scope"), 72); // level 0 (margin)
  assert.equal(x("report"), 72 + 4 * 248); // longest path scope->...->report = level 4
  assert.ok(x("authz") > x("enum")); // authz strictly downstream of enum
  // 'lonely' has no edges -> parked in the isolated lane below the dag.
  assert.ok(lay.laneY > 0);
  assert.ok(lay.positions.get("lonely").y > lay.laneY);
});

// ---- computeLayout (cyclic — the regression the debate flagged) ----------

test("computeLayout: a cycle does NOT collapse onto column 0", () => {
  // r -> a -> b -> c -> a  (a,b,c form a cycle; r is an acyclic root)
  const m = normalize({
    nodes: [{ id: "r" }, { id: "a" }, { id: "b" }, { id: "c" }],
    edges: [
      { from: "r", to: "a" },
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "a" },
    ],
  });
  const lay = computeLayout(m.nodes, m.edges);
  assert.equal(lay.positions.size, 4); // every node placed, none lost
  const x = (id) => lay.positions.get(id).x;
  assert.equal(x("r"), 72); // the one acyclic root stays at level 0
  // the cyclic nodes are parked past the acyclic part, not stacked on column 0.
  for (const id of ["a", "b", "c"]) assert.ok(x(id) > x("r"), `${id} should be right of r`);
});

test("computeLayout: a 2-node mutual cycle still renders both", () => {
  const m = normalize({ nodes: [{ id: "x" }, { id: "y" }], edges: [{ from: "x", to: "y" }, { from: "y", to: "x" }] });
  const lay = computeLayout(m.nodes, m.edges);
  assert.equal(lay.positions.size, 2);
});

// ---- neighbors (selection BFS) ------------------------------------------

test("neighbors: walks upstream and downstream closures", () => {
  const edges = [
    { from: "scope", to: "api" },
    { from: "api", to: "authz" },
    { from: "authz", to: "report" },
  ];
  const up = neighbors("authz", edges).upstream;
  const down = neighbors("authz", edges).downstream;
  assert.ok(up.has("api") && up.has("scope"));
  assert.ok(down.has("report"));
  assert.equal(down.has("scope"), false);
});

test("neighbors: terminates on a cycle (no infinite loop)", () => {
  const edges = [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a" }];
  const n = neighbors("a", edges);
  assert.ok(n.upstream.has("b") && n.upstream.has("c"));
  assert.ok(n.downstream.has("b") && n.downstream.has("c"));
});
