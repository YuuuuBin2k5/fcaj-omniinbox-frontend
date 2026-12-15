import test from "node:test";
import assert from "node:assert/strict";
import config from "../vite.config.js";

test("Only AWS dev mode proxies REST, preserving /prod and direct WebSocket", (t) => {
  const previous = process.env.VITE_REST_API_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.VITE_REST_API_URL;
    else process.env.VITE_REST_API_URL = previous;
  });
  process.env.VITE_REST_API_URL = "https://test.cloudfront.net/prod/";
  const aws = config({ command: "serve", mode: "aws" });
  assert.equal(aws.define["import.meta.env.VITE_USE_MOCK"], '"false"');
  assert.equal(aws.define["import.meta.env.VITE_SIMULATOR_WEBHOOK_AUTH"], '"true"');
  assert.equal(aws.define["import.meta.env.VITE_REST_API_URL"], '"/prod"');
  assert.equal(aws.define["import.meta.env.VITE_WS_URL"], undefined);
  assert.equal(aws.server.host, "127.0.0.1");
  assert.deepEqual(aws.server.proxy, {
    "^/prod/": { target: "https://test.cloudfront.net", changeOrigin: true, secure: true },
  });
  process.env.VITE_REST_API_URL = "https://example.org/prod";
  assert.throws(() => config({ command: "serve", mode: "aws" }), /CloudFront/);
});

test("Default dev, preview and build keep the original environment", () => {
  for (const env of [
    { command: "serve", mode: "development" },
    { command: "serve", mode: "aws", isPreview: true },
    { command: "build", mode: "production" },
    { command: "build", mode: "aws" },
  ]) {
    const result = config(env);
    assert.equal(result.server?.proxy, undefined);
    assert.equal(result.define["import.meta.env.VITE_USE_MOCK"], undefined);
    assert.equal(result.define["import.meta.env.VITE_SIMULATOR_WEBHOOK_AUTH"], undefined);
    assert.equal(result.define["import.meta.env.VITE_REST_API_URL"], undefined);
  }
});
