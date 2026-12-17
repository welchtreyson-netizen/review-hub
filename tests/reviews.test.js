import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initialize, dispatch } from "../server/domain.js";
function start() {
  const db = new DatabaseSync(":memory:");
  initialize(db);
  return (action, data = {}) => dispatch(db, { action, ...data });
}
test("normalizes each provider and keeps sync idempotent", () => {
  const call = start();
  assert.equal(call("state").reviews.length, 33);
  const rows = call("sync").reviews;
  assert.deepEqual(
    rows.slice(0, 3).map((r) => [r.source, r.rating]),
    [
      ["Market", 5],
      ["Storefront", 5],
      ["Survey", 3],
    ],
  );
  assert.deepEqual(call("sync").reviews, rows);
});
test("an unavailable feed retains its cache while the other two advance", () => {
  const call = start();
  const before = call("toggle", { source: "Market" });
  const result = call("sync");
  assert.equal(result.reviews.length, 35);
  assert.deepEqual(result.feeds[0], before.feeds[0]);
  call("toggle", { source: "Market" });
  assert.equal(call("sync").reviews.length, 36);
});
test("a single invalid row rejects the batch and source IDs do not collide", () => {
  const call = start();
  const row = call("state").sample;
  for (const bad of [
    { rating: 0 },
    { date: "2026-02-30" },
    { source: "Market" },
    { author: "" },
  ]) {
    assert.throws(
      () => call("import", { rows: [row, { ...row, ...bad }] }),
      /Row 2/,
    );
  }
  assert.equal(call("state").reviews.length, 33);
  const result = call("import", {
    rows: [row, row, { ...row, source: "Blog" }],
  });
  assert.equal(result.reviews.length, 35);
  assert.match(result.message, /1 duplicates/);
});
import { summarize } from "../server/digest.js";
test("digest drops author data and caps the number of reviews sent to loopback", async () => {
  const rows = start()("state").reviews;
  const text = await summarize(rows, "local", async (url, options) => {
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.equal(options.redirect, "error");
    const payload = JSON.parse(JSON.parse(options.body).messages[1].content);
    assert.equal(payload.length, 8);
    assert.deepEqual(Object.keys(payload[0]), ["rating", "text"]);
    return Response.json({
      choices: [{ message: { content: "Test summary" } }],
    });
  });
  assert.equal(text, "Test summary");
  await assert.rejects(
    summarize(rows, "local", async () => Response.error()),
    /unavailable/,
  );
});
