import test from "node:test";
import assert from "node:assert/strict";
import worker from "./openwebninja-worker.mjs";

const env = { OPENWEBNINJA_API_KEY_NEW: "test-secret" };

test("health endpoint never reveals the API key", async () => {
  const response = await worker.fetch(new Request("https://api.example/health"), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.configured, true);
  assert.equal(JSON.stringify(body).includes("test-secret"), false);
});

test("search requires a configured key", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=headphones"), {});
  assert.equal(response.status, 503);
});

test("search rejects short queries", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=tv"), env);
  assert.equal(response.status, 400);
});

test("search rejects non-US origins", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=headphones", {
    headers: { Origin: "https://evil.example" }
  }), env);
  assert.equal(response.status, 403);
});

test("search rejects unsupported pages", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/search?query=headphones&page=4"), env);
  assert.equal(response.status, 400);
});

test("unknown paths are not exposed", async () => {
  const response = await worker.fetch(new Request("https://api.example/admin"), env);
  assert.equal(response.status, 404);
});
