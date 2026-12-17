import test from "node:test";
import assert from "node:assert/strict";
import { LatencyTracker } from "../src/services/latencyTracker.js";
import { compareCsv, parseCsv } from "../scripts/acceptance/metrics.mjs";

const header = new LatencyTracker().toCsv();
const start = 1780000000000;
const channel = "webchat";

function rest(i, options = {}) {
  const { status = 200, outcome = "ok", latency = 12.5, operation = "POST /simulator/webhook/webchat" } = options;
  const time = start + i;
  const stats = outcome === "ok" ? [1, latency, latency] : [0, "", ""];
  return [start, "http", "REST", operation, outcome, status, time, time + 13, latency,
    operation.includes("webhook") ? time : "", "", "", ...stats].join(",");
}

function ws(i, alias = "M1", name = channel) {
  return [start, "http", "WS", "NEW_MESSAGE " + name, "ok", "", start + i, start + i + 16,
    16, start + i, alias, "C1", 1, 16, 16].join(",");
}
const csv = (...lines) => [header, ...lines].join("\r\n");

test("Đọc CSV gốc PR #11, tự tính nearest rank trên 20 mẫu, tách mọi kết quả ngoài ok", t => {
  const tracker = new LatencyTracker();
  let now = 0;
  t.mock.method(performance, "now", () => now);
  function invoke(data, elapsed = 1000) {
    const finish = tracker.beginRest("PATCH", "/conversations/private");
    now += elapsed;
    finish(data);
  }
  for (let i = 20; i > 0; i--) invoke({ status: 200 }, i + 0.5);
  invoke({ status: 409 });
  invoke({ status: 408 });
  invoke({ status: 504 });
  invoke({ error: new TypeError("timeout") });
  invoke({ error: new TypeError("network") });
  invoke({ status: 200, data: { ok: false } });
  invoke({ status: 200, invalidJson: true });
  tracker.beginRest("PATCH", "/conversations/private");
  const result = parseCsv("\uFEFF" + tracker.toCsv() + "\r\n", "http");
  assert.deepEqual(result.groups, [{
    kind: "REST", operation: "PATCH /conversations/:id", total: 28, ok: 20, errors: 4,
    conflicts: 1, business: 1, timeout: 3, pending: 1, p50: 10.5, p95: 19.5, matches: true,
  }]);
});

test("Tách B nền, không nối theo bí danh, không suy ra timeout khi thiếu WS", () => {
  const a = csv(ws(1, "M2"), ws(2, "M1", "zalo"));
  const b = csv(rest(1), rest(2, { operation: "POST /simulator/webhook/shopee" }), ws(1));
  const { groups, pairs, ignored, issues } = compareCsv(b, a, "http", 2);
  assert.equal(ignored, 1);
  assert.equal(groups.length, 4);
  assert.deepEqual(pairs.map(p => [p.channel, p.matched, p.missing, p.extra]),
    [["webchat", 1, 0, 0], ["shopee", 0, 1, 0], ["zalo", 0, 0, 1]]);
  assert.equal(issues.length, 1);
  assert.ok(groups.every(g => g.timeout === 0));
});

test("Trùng mili giây, lượt gửi thiếu mốc, số lần gửi thực khác webhook và phân vị sửa tay", () => {
  const sender = csv(rest(2), rest(2), rest(3).replace("," + (start + 3) + ",,,", ",,,,"));
  const { pairs, issues, groups } = compareCsv(sender, csv(ws(2)), "http", 4);
  assert.equal(pairs[0].ambiguous, 2);
  assert.equal(pairs[0].matched, 0);
  assert.equal(groups[0].matches, false);
  assert.equal(issues.length, 3);
  assert.equal(parseCsv(csv(rest(1)).replace(/12\.5$/, "99"), "http").groups[0].p95, 12.5);
});

test("Không có thành công thì phân vị trống, số 0 hợp lệ, cờ cảnh báo giới hạn phiên", () => {
  const failed = rest(1, { status: 409, outcome: "http_error" });
  const g = parseCsv(csv(failed), "http").groups[0];
  assert.equal(g.p95, null);
  assert.equal(g.matches, true);
  assert.equal(parseCsv(csv(rest(1, { latency: 0 })), "http").groups[0].p50, 0);
  const full = Array(1000).fill(failed);
  assert.ok(compareCsv(csv(...full), header, "http").issues.some(i => i.includes("1.000")));
  assert.throws(() => parseCsv(csv(...full, failed), "http"), /CSV_HEADER/);
});

test("Loại CSV sai chế độ, phiên, ID trùng, mốc WS sai, nội dung nhạy cảm hoặc công thức", () => {
  const other = ws(2, "M2").replace(String(start), String(start + 1));
  for (const input of [
    csv(rest(1)).replace("http", "mock"), csv(ws(1), other), csv(ws(1), ws(2)),
    csv(rest(1, { status: 409 })), csv(rest(1)).replace("12.5", "-1"),
    csv(ws(1)).replace(",16,", ",17,"), csv(ws(1, "=CMD()")), csv(ws(1, "name@example.invalid")),
    csv(rest(1, { operation: "GET /private?ticket=hidden" })), csv(ws(1)) + ",extra",
    csv(ws(1)).replace("latencyMs", "body"), csv(rest(1)).replace(",ok,", ",not_ok,"),
  ]) assert.throws(() => parseCsv(input, "http"), /^Error: CSV_/);
});

test("Mock cho phép mã HTTP trống, chỉ ghép trong cùng mode", () => {
  const mock = csv(rest(1, { status: "", operation: "POST /webhook/webchat" })).replace("http", "mock");
  const good = compareCsv(mock, csv(ws(1)).replace("http", "mock"), "mock", 1);
  assert.deepEqual(good.issues, []);
  assert.throws(() => compareCsv(mock, csv(ws(1)), "mock"), /CSV_ROW/);
});
