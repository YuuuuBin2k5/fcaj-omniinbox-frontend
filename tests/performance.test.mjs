import test from "node:test";
import assert from "node:assert/strict";
import { LatencyTracker, SAMPLE_LIMIT } from "../src/services/latencyTracker.js";

test("REST nearest rank trên 20 mẫu thành công, tách lỗi, timeout và pending", t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const tracker = new LatencyTracker();
  for (let i = 20; i >= 1; i--) {
    const finish = tracker.beginRest("GET", "/conversations?limit=" + i);
    now += i;
    finish({ status: 200 });
    finish({ status: 500 });
  }
  const start = () => tracker.beginRest("GET", "/conversations");
  start()({ status: 409 });
  start()({ status: 408 });
  start()({ status: 504 });
  start()({ error: new TypeError("Mock network timeout") });
  start()({ error: new DOMException("slow", "TimeoutError") });
  start()({ error: new TypeError("Failed to fetch") });
  start()({ status: 200, invalidJson: true });
  start()({ status: 200, data: { ok: false } });
  start()({ status: 200, data: { message: { status: "UNKNOWN" } } });
  start()({ status: 200, data: { message: { status: "SENDING" } } });
  start();
  tracker.beginRest("POST", "/messages/reply")({ status: 502 });
  const [list, reply] = tracker.getStats().groups;
  assert.deepEqual(list, {
    kind: "REST", operation: "GET /conversations", total: 31, count: 20,
    pending: 1, errors: 6, timeouts: 4, p50: 10, p95: 19,
  });
  assert.equal(reply.p50, null);
  assert.equal(reply.p95, null);
  assert.match(tracker.toCsv(), /http_error,409,/);
  assert.match(tracker.toCsv(), /business_error,200,/);
});

test("WS chỉ nhận tin mô phỏng có timestamp hợp lệ trong phiên, không ép độ trễ âm về 0", t => {
  t.mock.method(Date, "now", () => 100);
  const tracker = new LatencyTracker();
  const msg = { channel: "zalo", clientSentAtMs: 150, messageId: "private" };
  for (const clientSentAtMs of [null, "", false, 0, 99, 100.5, Infinity, NaN, 201]) {
    assert.equal(tracker.record({ ...msg, clientSentAtMs }, 200), null);
  }
  for (const channel of ["telegram", undefined, "=SUM(1)"]) {
    assert.equal(tracker.record({ ...msg, channel }, 200), null);
  }
  assert.equal(tracker.record({ ...msg, messageId: " " }, 200), null);
  assert.equal(tracker.record(msg, 150).latencyMs, 0);
  assert.equal(tracker.record(msg, 155), null);
  assert.equal(tracker.getStats().groups[0].p95, 0);
});

test("CSV và console chỉ chứa nhãn cố định và bí danh, không đưa dữ liệu người dùng vào ô", t => {
  const log = t.mock.method(console, "log", () => {});
  const tracker = new LatencyTracker();
  const unsafe = '=private,+"a"\r\n@private';
  tracker.beginRest("GET", "/conversations/private/messages?nextToken=private")({ data: { content: unsafe } });
  tracker.beginRest("PATCH", "/conversations/private")({ status: 409, error: new Error(unsafe) });
  tracker.beginRest("POST", "/webhook/" + unsafe)({ status: 403 });
  tracker.beginRest("POST", "/ws-ticket")({ data: { ticket: unsafe } });
  tracker.record({ messageId: unsafe, conversationId: unsafe, clientSentAtMs: Date.now(), channel: "webchat" });
  const csv = tracker.toCsv();
  assert.match(csv, /GET \/conversations\/:id\/messages/);
  assert.match(csv, /PATCH \/conversations\/:id/);
  assert.doesNotMatch(csv + JSON.stringify(log.mock.calls[0].arguments), /private|nextToken|@/);
  assert.equal(csv.split("\r\n").length, 6);
  for (const line of csv.split("\r\n")) assert.equal(line.split(",").length, 15);
});

test("Dừng đóng băng CSV, xóa phiên bỏ qua request cũ và WS gửi trước mốc mới", t => {
  let time = 100;
  t.mock.method(Date, "now", () => time);
  const tracker = new LatencyTracker();
  const onChange = t.mock.fn();
  const unsubscribe = tracker.subscribe(onChange);
  const finish = tracker.beginRest("GET", "/conversations");
  const finishLater = tracker.beginRest("POST", "/ws-ticket");
  tracker.stop();
  const csv = tracker.toCsv();
  finish({ status: 200 });
  assert.equal(tracker.beginRest("GET", "/conversations"), null);
  assert.equal(tracker.toCsv(), csv);
  assert.equal(onChange.mock.callCount(), 3);
  unsubscribe();
  time = 200;
  tracker.clear();
  finishLater({ status: 200 });
  assert.equal(tracker.record({ channel: "webchat", clientSentAtMs: 199, messageId: "old" }), null);
  assert.equal(tracker.getStats().total, 0);
  assert.equal(onChange.mock.callCount(), 3);
  assert.equal(tracker.getStats(), tracker.getStats());
});

test("Giới hạn dung lượng không bỏ kết quả REST đã nhận vào phiên", () => {
  const tracker = new LatencyTracker();
  for (let i = 0; i < SAMPLE_LIMIT; i++) tracker.beginRest("POST", "/ws-ticket")({ status: 200 });
  assert.equal(tracker.beginRest("POST", "/ws-ticket"), null);
  assert.equal(tracker.getStats().groups[0].count, SAMPLE_LIMIT);
  tracker.clear();
  assert.equal(tracker.getStats().total, 0);
});
