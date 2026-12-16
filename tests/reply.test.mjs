import test from "node:test";
import assert from "node:assert/strict";
import { formatReply, recordedReply, reconcileReplies, visiblePendingReply, REPLY_LIMIT } from "../src/services/reply.js";
import { reducer } from "../src/services/inboxReducer.js";
import { isAwaitingReply, resolveWaitingSince } from "../src/services/uiFormat.js";

const id = "CONV#telegram#1";
const conv = {
  conversationId: id, status: "IN_PROGRESS", unreadCount: 0,
  lastMessageAt: "2026-12-15T07:00:00Z", lastMessageDirection: "INBOUND",
};
const msg = {
  conversationId: id, direction: "OUTBOUND", messageId: "MSG#1#OUT-1",
  content: "Còn size M", status: "SENT", createdAt: "2026-12-15T07:01:00Z",
  retriedAt: "2026-12-15T07:05:00Z",
};

const requestId = "1700000001000-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const pending = { conversationId: id, requestId, content: msg.content };
const outbound = { ...msg, messageId: "MSG#1700000001000#OUT-" + requestId };

test("MF-10 ẩn tin tạm ngay khi đã có bản ghi đúng ID qua WS hoặc lịch sử", () => {
  assert.equal(visiblePendingReply(null, [outbound]), null);
  assert.equal(visiblePendingReply(pending, []), pending);
  for (const status of ["SENDING", "SENT", "FAILED", "UNKNOWN"]) {
    assert.equal(visiblePendingReply(pending, [{ ...outbound, status }]), null);
  }
});

test("MF-10 không ghép theo nội dung, thời điểm, tin inbound hay hội thoại khác", () => {
  const unrelated = [
    { ...outbound, messageId: outbound.messageId.slice(0, -1) + "f" },
    { ...outbound, direction: "INBOUND" },
    { ...outbound, conversationId: "CONV#telegram#2" },
  ];
  assert.equal(visiblePendingReply(pending, unrelated), pending);
  assert.equal(visiblePendingReply(pending, [...unrelated, outbound]), null);
});

test("409 do đổi người phụ trách không xác nhận bản nháp đã lưu", () => {
  const body = {
    error: "CONVERSATION_ASSIGNED_TO_OTHER",
    conversation: { ...conv, assignedAgent: "lan" },
    message: "Conversation is assigned to lan",
  };
  assert.equal(recordedReply(body, id), null);
  assert.equal(recordedReply({ ...body, message: msg }, id), null);
  assert.equal(recordedReply({ message: "conflict" }, id), null);
});

test("Chỉ nhận bản ghi outbound có ID và trạng thái hợp lệ trong đúng hội thoại", () => {
  for (const status of ["SENT", "FAILED", "SENDING", "UNKNOWN"]) {
    const message = { ...msg, status };
    assert.equal(recordedReply({ message }, id, msg.messageId), message);
  }
  for (const change of [
    { messageId: "" }, { direction: "INBOUND" }, { status: null }, { conversationId: "other" },
  ]) {
    assert.equal(recordedReply({ message: { ...msg, ...change } }, id), null);
  }
  assert.equal(recordedReply({ message: msg }, id, "other"), null);
});

test("Giới hạn 4000 tính cả trích dẫn và xuống dòng, không cắt nội dung người dùng", () => {
  const quote = { content: "Giá bao nhiêu?" };
  const prefix = '> "Giá bao nhiêu?"\n';
  assert.equal(REPLY_LIMIT, 4000);
  for (const length of [3999, 4000, 4001]) {
    const draft = "đ".repeat(length - prefix.length);
    const payload = formatReply(draft, quote);
    assert.equal(payload, prefix + draft);
    assert.equal(payload.length > REPLY_LIMIT, length === 4001);
  }
  assert.equal(formatReply("  ", quote), "");
  assert.equal(formatReply("  còn hàng  "), "còn hàng");
  const long = "a".repeat(89) + "😀";
  assert.equal(formatReply("OK", { content: long + "b" }), `> "${long}…"\nOK`);
});

test("Reload chỉ kiểm tra tin cuối của ca cần đối chiếu và không tạo lịch sử giả", async () => {
  const list = [conv, { ...conv, status: "RESOLVED" }, { ...conv, unreadCount: 1 },
    { ...conv, lastMessageDirection: "OUTBOUND" }, { ...conv, status: "OPEN" }];
  let state = { conversations: [conv], messages: {} };
  const calls = [];
  await reconcileReplies(list, async (cid, options) => {
    calls.push([cid, options]);
    return { messages: [msg] };
  }, () => true, (message) => {
    state = reducer(state, { type: "replySummary", message });
  });
  assert.deepEqual(calls, [[id, { limit: 1 }]]);
  assert.deepEqual(state.messages, {});
  assert.equal(isAwaitingReply(state.conversations[0]), false);
  assert.equal(resolveWaitingSince(state.conversations[0]), null);
});

test("Retry qua WS không xóa lượt chờ của khách nhắn xen giữa", () => {
  const initial = { conversations: [conv], messages: {} };
  const event = { type: "event", evt: { event: "OUTBOUND_MESSAGE", message: msg } };
  const after = reducer(initial, event);
  assert.equal(isAwaitingReply(after.conversations[0]), false);
  const newer = { ...conv, lastMessageAt: "2026-12-15T07:03:00Z" };
  const next = reducer(after, { type: "conversation", conversation: newer });
  assert.equal(isAwaitingReply(next.conversations[0]), true);
  assert.equal(reducer(next, { type: "replySummary", message: msg }), next);
  const failed = { ...msg, status: "FAILED" };
  assert.equal(reducer(initial, { type: "replySummary", message: failed }), initial);
});

test("Không ghi kết quả đối chiếu khi đã đổi phiên, sai hội thoại hoặc API lỗi", async () => {
  const replies = [];
  for (const outcome of ["stale", "error", "wrong"]) {
    let active = true;
    await reconcileReplies([conv], async () => {
      if (outcome === "stale") active = false;
      if (outcome === "error") throw new Error("offline");
      return { messages: [outcome === "wrong" ? { ...msg, conversationId: "other" } : msg] };
    }, () => active, (m) => replies.push(m));
  }
  assert.deepEqual(replies, []);
});
