import test from "node:test";
import assert from "node:assert/strict";
import worker from "./openwebninja-worker.mjs";

test("health endpoint reports that visitor search is disabled", async () => {
  const response = await worker.fetch(new Request("https://api.example/health"));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.enabled, false);
  assert.equal(body.mode, "manual-price-listing");
});

test("search endpoint is disabled and cannot spend provider quota", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=headphones"));
  const body = await response.json();
  assert.equal(response.status, 410);
  assert.match(body.error, /disabled/i);
});

test("search endpoint remains blocked regardless of whether a key is present", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=headphones"), {
    OPENWEBNINJA_API_KEY_NEW: "test-secret"
  });
  assert.equal(response.status, 410);
});

test("search rejects non-US origins", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=headphones", {
    headers: { Origin: "https://evil.example" }
  }));
  assert.equal(response.status, 403);
});

test("unknown paths are not exposed", async () => {
  const response = await worker.fetch(new Request("https://api.example/admin"));
  assert.equal(response.status, 404);
});
