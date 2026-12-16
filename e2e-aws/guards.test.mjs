import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { settings, target } from "./preflight.js";
import { permitsWrite, staticFile } from "./network.js";
import SafeReporter from "./reporter.js";

const bytes = Buffer.from("offline");
const digest = { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
const manifest = {
  public_build_inputs: {
    VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod",
    VITE_WS_URL: "wss://example.execute-api.ap-southeast-2.amazonaws.com/prod/",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_Example",
    VITE_COGNITO_CLIENT_ID: "example",
    VITE_ENABLE_AI: "false", VITE_ENABLE_FAULT_UI: "false",
    VITE_SIMULATOR_WEBHOOK_AUTH: "true", VITE_USE_MOCK: "false",
  },
  files: { "index.html": digest, "assets/app.js": digest },
};
const selected = {
  OMNI_AWS_CONFIRM: "SYDNEY_PROD_HN19", OMNI_AWS_CASE: "MF-03",
  OMNI_A_USER: "qa.a", OMNI_B_USER: "qa.b",
  OMNI_A_PASSWORD: "unused", OMNI_B_PASSWORD: "unused", OMNI_MANIFEST: "unused",
};

test("Không chọn ngầm AWS, tất cả MF hay cùng một agent", () => {
  assert.throws(() => settings({}), /OMNI_AWS_CONFIRM/);
  assert.throws(() => settings({ ...selected, OMNI_AWS_CASE: "*" }), /OMNI_AWS_CASE/);
  assert.throws(() => settings({ ...selected, OMNI_B_USER: "QA.A" }), /OMNI_B_USER/);
  assert.throws(() => settings({ ...selected, OMNI_B_PASSWORD: "" }), /OMNI_B_PASSWORD/);
});

test("Telegram và retry đòi hỏi phạm vi riêng", () => {
  const telegram = { ...selected, OMNI_AWS_CASE: "MF-02" };
  assert.throws(() => settings(telegram), /OMNI_CHAT_ID/);
  assert.throws(() => settings({ ...telegram, OMNI_CHAT_ID: "123456", OMNI_MARKER: "qa-inbound01" }),
    /OMNI_SEND_TELEGRAM/);
  const retry = { ...selected, OMNI_AWS_CASE: "MF-06" };
  assert.throws(() => settings(retry), /OMNI_CUSTOMER/);
  assert.throws(() => settings({ ...retry, OMNI_CUSTOMER: "qa-fixture" }), /OMNI_RETRY_FAILED/);
});

test("Đúng Sydney, CloudFront, stage, mock tắt, Simulator có xác thực", () => {
  assert.ok(target(manifest).ws.endsWith("/prod"));
  for (const wrong of [
    { VITE_USE_MOCK: "true" }, { VITE_SIMULATOR_WEBHOOK_AUTH: "false" },
    { VITE_COGNITO_CLIENT_ID: "" }, { VITE_COGNITO_USER_POOL_ID: "ap-southeast-1_Example" },
    { VITE_REST_API_URL: "http://localhost:5174/prod" },
    { VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod/prod" },
    { VITE_WS_URL: "wss://example.execute-api.ap-southeast-1.amazonaws.com/prod" },
    { VITE_ENABLE_FAULT_UI: "true" },
  ]) {
    assert.throws(() => target({ ...manifest, public_build_inputs: { ...manifest.public_build_inputs, ...wrong } }));
  }
  assert.throws(() => target({ ...manifest, files: {} }));
});

test("HTML cũ, asset sai và redirect không được chuyển cho trình duyệt", async () => {
  for (const pathname of ["/", "/index.html", "/assets/app.js"]) {
    let served = 0;
    const route = {
      fetch: async opts => {
        assert.deepEqual(opts, { maxRedirects: 0, maxRetries: 0 });
        return { status: () => 200, body: async () => bytes };
      },
      fulfill: () => served++,
    };
    await staticFile(route, target(manifest), { pathname });
    for (const status of [302, 200]) {
      route.fetch = async () => ({ status: () => status, body: async () => Buffer.from("changed") });
      await assert.rejects(staticFile(route, target(manifest), { pathname }), /OMNI_BUILD_MISMATCH/);
    }
    assert.equal(served, 1);
  }
});

test("Chỉ cho PATCH đúng phiên, một lần, đúng hội thoại, trường và version", () => {
  const id = "CONV#webchat#qa-test";
  const scope = { patch: { id, version: 0, change: { unreadCount: 0 }, lastMessageAt: "t1" } };
  const path = "/conversations/" + encodeURIComponent(id);
  const patch = { expectedVersion: 0, unreadCount: 0, expectedLastMessageAt: "t1" };
  assert.equal(permitsWrite({}, "PATCH", path, patch), false);
  assert.equal(permitsWrite(scope, "PATCH", path + "2", patch), false);
  for (const expectedVersion of [undefined, "0", -1, 0.5, 1, Number.MAX_SAFE_INTEGER]) {
    assert.equal(permitsWrite(scope, "PATCH", path, { expectedVersion }), false);
  }
  for (const extra of [{ status: "OPEN" }, { assignedAgent: "other" }, { unreadCount: 1 }, { expectedLastMessageAt: "t2" }]) {
    assert.equal(permitsWrite(scope, "PATCH", path, { ...patch, ...extra }), false);
  }
  assert.ok(permitsWrite(scope, "PATCH", path, patch));
  assert.equal(permitsWrite(scope, "PATCH", path, patch), false);
});

test("Chạy rỗng không được báo thành công", t => {
  t.mock.method(console, "log", () => {});
  assert.deepEqual(new SafeReporter().onEnd({ status: "passed" }), { status: "failed" });
});

test("Không fallback webhook công khai, không Telegram giả hay tạo lỗi, chỉ gửi đúng số lần", () => {
  const send = { remaining: 2, customer: "qa-test", external: "qa-ext", channel: "webchat", text: "qa" };
  const body = { customerId: send.customer, externalMessageId: send.external, text: send.text };
  const path = "/simulator/webhook/webchat";
  const post = (url, payload = body) => permitsWrite({ send }, "POST", url, payload);
  assert.equal(post("/webhook/webchat"), false);
  assert.equal(post("/simulator/webhook/telegram"), false);
  assert.equal(post(path, { ...body, forceError: true }), false);
  assert.equal(post(path, { ...body, customerId: "other" }), false);
  assert.deepEqual([post(path), post(path), post(path)], [true, true, false]);
});

test("Gửi hoặc retry chỉ một lần, đúng thread, nội dung và ID", () => {
  for (const retry of [undefined, "failed-id"]) {
    const scope = { reply: { id: "qa", content: "sample", retry } };
    const body = { conversationId: "qa", content: "sample", retryOfMessageId: retry };
    const post = data => permitsWrite(scope, "POST", "/messages/reply", data);
    assert.equal(post({ ...body, conversationId: "other" }), false);
    assert.equal(post({ ...body, content: "other" }), false);
    assert.equal(post({ ...body, retryOfMessageId: "other" }), false);
    assert.equal(post(body), true);
    assert.equal(post(body), false);
  }
});

test("Reporter không in lỗi gốc hay nội dung trang", t => {
  const log = t.mock.method(console, "error", () => {});
  new SafeReporter().onError(new Error("sensitive details"));
  assert.deepEqual(log.mock.calls[0].arguments, ["AWS_SETUP_ERROR"]);
});
