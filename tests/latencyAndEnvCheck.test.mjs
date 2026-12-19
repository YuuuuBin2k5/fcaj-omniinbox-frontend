import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LatencyTracker } from "../src/services/latencyTracker.js";
import { parseEnvFile, validateProductionEnv } from "../scripts/check-env.mjs";

test("Cấu hình mẫu giữ mock local và dùng route Simulator có Cognito khi chuyển sang Sydney", () => {
  const env = parseEnvFile(new URL("../.env.example", import.meta.url));
  assert.equal(env.VITE_USE_MOCK, "true");
  assert.equal(env.VITE_SIMULATOR_WEBHOOK_AUTH, "true");
  assert.equal(env.VITE_AUTH_HEADER_PREFIX, "");
  assert.equal(env.VITE_ENABLE_AI, "false");
  assert.equal(env.VITE_ENABLE_FAULT_UI, "false");
});

test("LatencyTracker khử trùng theo messageId, tính đúng p50/p95 theo kênh và CSV", (t) => {
  t.mock.method(Date, "now", () => 500);
  const tracker = new LatencyTracker();
  const m1 = { conversationId: "C1", messageId: "MSG#1", channel: "shopee", clientSentAtMs: 1000 };
  const m2 = { conversationId: "C1", messageId: "MSG#2", channel: "shopee", clientSentAtMs: 2000 };
  const m3 = { conversationId: "C1", messageId: "MSG#3", channel: "zalo", clientSentAtMs: 3000 };

  assert.equal(tracker.record(m1, 1120).latencyMs, 120);
  // Gói trùng messageId phải bị bỏ qua
  assert.equal(tracker.record(m1, 1999), null);
  assert.equal(tracker.record(m2, 2250).latencyMs, 250);
  assert.equal(tracker.record(m3, 3900).latencyMs, 900);

  const stats = tracker.getStats();
  assert.equal(stats.total, 3);
  assert.deepEqual(stats.groups.map(({ operation, count, p50, p95 }) => [operation, count, p50, p95]), [
    ["NEW_MESSAGE shopee", 2, 120, 250],
    ["NEW_MESSAGE zalo", 1, 900, 900],
  ]);

  const csv = tracker.toCsv();
  assert.ok(csv.includes("WS,NEW_MESSAGE shopee,ok,,1000,1120,120,1000,M1,C1,2,120,250"));
  assert.ok(csv.includes("M2,C1,2,120,250"));
  assert.ok(!csv.includes("MSG#"));
});

test("check-env.mjs chặn cấu hình Mock/placeholder và cho qua cấu hình Cloud hợp lệ", () => {
  const bad = validateProductionEnv({
    VITE_USE_MOCK: "true",
    VITE_REST_API_URL: "https://xxxxxx.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_WS_URL: "wss://yyyyyy.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_xxxxxxxx",
    VITE_COGNITO_CLIENT_ID: "xxxxxxxxxxxxxxxxxxxxxxxxxx",
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 4);

  const good = validateProductionEnv({
    VITE_USE_MOCK: "false",
    VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod",
    VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
    VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
  });
  assert.equal(good.ok, true);
  assert.equal(good.errors.length, 0);

  // ID thật vô tình chứa 4 chữ 'x' (ví dụ prefix/token ngẫu nhiên) KHÔNG được báo nhầm placeholder 6 chữ xxxxxx
  const withFourX = validateProductionEnv({
    VITE_USE_MOCK: "false",
    VITE_REST_API_URL: "https://d1xxxx1abcdef8.cloudfront.net/prod",
    VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
    VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
  });
  assert.equal(withFourX.ok, true);

  // Trỏ thẳng execute-api hoặc thiếu /prod phải bị chặn theo kiến trúc CloudFront v3
  const directExecuteApi = validateProductionEnv({
    VITE_USE_MOCK: "false",
    VITE_REST_API_URL: "https://abc123def4.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
    VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
  });
  assert.equal(directExecuteApi.ok, false);
  assert.ok(directExecuteApi.errors.some((e) => e.includes("CloudFront")));

  const missingProdPath = validateProductionEnv({
    VITE_USE_MOCK: "false",
    VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net",
    VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
    VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
  });
  assert.equal(missingProdPath.ok, false);

  const trailingSlashCloudFront = validateProductionEnv({
    VITE_USE_MOCK: "false",
    VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod/",
    VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
    VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
  });
  assert.equal(trailingSlashCloudFront.ok, true);

  // Chặn rò rỉ secret/token vào biến VITE_* và cảnh báo nếu bật VITE_SIMULATOR_WEBHOOK_AUTH
  const leakedSecret = validateProductionEnv({
    VITE_USE_MOCK: "false",
    VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod",
    VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
    VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
    VITE_ORIGIN_VERIFY_SECRET: "leak",
    VITE_SIMULATOR_WEBHOOK_AUTH: "true",
  });
  assert.equal(leakedSecret.ok, false);
  assert.ok(leakedSecret.errors.some((e) => e.includes("VITE_ORIGIN_VERIFY_SECRET")));
  assert.ok(leakedSecret.warnings.some((w) => w.includes("VITE_SIMULATOR_WEBHOOK_AUTH")));

  // Đặt rõ mock để phép thử không phụ thuộc .env.local hay biến build của tiến trình cha.
  const failRun = spawnSync(process.execPath, ["scripts/check-env.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, VITE_USE_MOCK: "true" },
    encoding: "utf8",
  });
  assert.equal(failRun.status, 1);
  assert.match(failRun.stderr, /VITE_USE_MOCK/);

  // Chạy CLI với biến production hợp lệ qua env -> phải exit code 0
  const passRun = spawnSync(process.execPath, ["scripts/check-env.mjs"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      VITE_USE_MOCK: "false",
      VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod",
      VITE_WS_URL: "wss://ghi567jkl8.execute-api.ap-southeast-2.amazonaws.com/prod",
      VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_TestPool1",
      VITE_COGNITO_CLIENT_ID: "1a2b3c4d5e6f7g8h9i0j",
    },
  });
  assert.equal(passRun.status, 0);
});

test("production guard rejects mock mode when its path contains spaces", () => {
  const directory = mkdtempSync(join(tmpdir(), "Omni Inbox "));
  const script = join(directory, "check-env.mjs");
  try {
    copyFileSync(new URL("../scripts/check-env.mjs", import.meta.url), script);
    const result = spawnSync(process.execPath, [script], {
      cwd: directory,
      env: { ...process.env, VITE_USE_MOCK: "true" },
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /VITE_USE_MOCK/);
  } finally {
    rmSync(script, { force: true });
    rmdirSync(directory);
  }
});
