import test from "node:test";
import assert from "node:assert/strict";
import {
  applyEvent,
  mergeMessage,
  mergeMessageList,
  reducer,
  upsertConversation,
} from "../src/services/inboxReducer.js";

test("Phép thử #1: hai khách cùng tên hiển thị khác conversationId tách biệt hoàn toàn", () => {
  const convA = {
    conversationId: "CONV#shopee#shopee_a1",
    channel: "shopee",
    customerId: "shopee_a1",
    customerName: "Nguyễn Văn A",
    lastMessage: "Chào shop A1",
    lastMessageAt: "2026-11-27T01:00:00.000Z",
    status: "OPEN",
    assignedAgent: "unassigned",
    unreadCount: 1,
  };
  const convB = {
    conversationId: "CONV#shopee#shopee_a2",
    channel: "shopee",
    customerId: "shopee_a2",
    customerName: "Nguyễn Văn A",
    lastMessage: "Chào shop A2",
    lastMessageAt: "2026-11-27T01:01:00.000Z",
    status: "OPEN",
    assignedAgent: "unassigned",
    unreadCount: 1,
  };

  let state = { conversations: [], messages: {} };
  state = reducer(state, { type: "conversations", list: [convA, convB] });
  assert.equal(state.conversations.length, 2);
  assert.equal(state.conversations[0].conversationId, "CONV#shopee#shopee_a2");

  state = reducer(state, {
    type: "messages",
    id: convA.conversationId,
    list: [{ messageId: "MSG#1#1", conversationId: convA.conversationId, content: "Tin A1" }],
  });
  state = reducer(state, {
    type: "messages",
    id: convB.conversationId,
    list: [{ messageId: "MSG#2#1", conversationId: convB.conversationId, content: "Tin A2" }],
  });

  assert.deepEqual(
    state.messages[convA.conversationId].map((m) => m.content),
    ["Tin A1"]
  );
  assert.deepEqual(
    state.messages[convB.conversationId].map((m) => m.content),
    ["Tin A2"]
  );
});

test("Phép thử #2: REST trả lịch sử cũ về SAU WebSocket NEW_MESSAGE không xóa mất tin mới và không tạo trùng", () => {
  const cid = "CONV#shopee#shopee_a1";
  const oldMsg1 = {
    conversationId: cid,
    messageId: "MSG#1732200001000#m1",
    content: "Tin cũ 1",
    status: "RECEIVED",
  };
  const wsNewMsg = {
    conversationId: cid,
    messageId: "MSG#1732200009000#m2",
    content: "Tin mới qua WS",
    status: "RECEIVED",
  };

  // Mở hội thoại A, khởi tạo mảng trống trước hoặc đã có 1 tin
  let state = {
    conversations: [
      {
        conversationId: cid,
        lastMessage: "Tin cũ 1",
        lastMessageAt: "2026-11-27T01:00:00.000Z",
        status: "OPEN",
        assignedAgent: "unassigned",
      },
    ],
    messages: { [cid]: [oldMsg1] },
  };

  // WebSocket đẩy tin mới tới trước khi REST listMessages trả về
  state = reducer(state, {
    type: "event",
    evt: {
      event: "NEW_MESSAGE",
      conversation: {
        conversationId: cid,
        lastMessage: "Tin mới qua WS",
        lastMessageAt: "2026-11-27T01:05:00.000Z",
        status: "OPEN",
        assignedAgent: "unassigned",
      },
      message: wsNewMsg,
    },
  });

  // REST listMessages cũ về muộn hơn (chỉ chứa oldMsg1)
  state = reducer(state, { type: "messages", id: cid, list: [oldMsg1] });

  assert.equal(state.messages[cid].length, 2);
  assert.deepEqual(
    state.messages[cid].map((m) => m.messageId),
    ["MSG#1732200001000#m1", "MSG#1732200009000#m2"]
  );
});

test("Phép thử #3: HTTP 200 status=FAILED rồi Retry -> SENT cập nhật tại chỗ, không cho FAILED cũ đè ngược SENT", () => {
  const cid = "CONV#telegram#678901234";
  const failedMsg = {
    conversationId: cid,
    messageId: "MSG#1732200010000#OUT-1",
    direction: "OUTBOUND",
    content: "Dạ còn size L ạ",
    status: "FAILED",
    errorDetail: "Telegram timeout",
  };

  let list = mergeMessage([], failedMsg);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, "FAILED");

  // Retry thành công -> cập nhật cùng messageId thành SENT
  const sentMsg = { ...failedMsg, status: "SENT", errorDetail: undefined };
  list = mergeMessage(list, sentMsg);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, "SENT");

  // Sự kiện FAILED cũ đến trễ không được đè ngược SENT
  list = mergeMessage(list, failedMsg);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, "SENT");
});

test("upsertConversation bảo vệ lastMessageAt cũ nhưng vẫn nhận cập nhật assignedAgent/status từ PATCH", () => {
  const cid = "CONV#telegram#123";
  const newer = {
    conversationId: cid,
    lastMessage: "Tin mới nhất",
    lastMessageAt: "2026-11-27T02:00:00.000Z",
    status: "IN_PROGRESS",
    assignedAgent: "agent.minh@omniinbox.local",
  };
  const staleEventWithHandover = {
    conversationId: cid,
    lastMessage: "Tin cũ hơn",
    lastMessageAt: "2026-11-27T01:00:00.000Z",
    status: "RESOLVED",
    assignedAgent: "agent.lan@omniinbox.local",
  };

  const out = upsertConversation([newer], staleEventWithHandover);
  assert.equal(out.length, 1);
  assert.equal(out[0].lastMessage, "Tin mới nhất");
  assert.equal(out[0].lastMessageAt, "2026-11-27T02:00:00.000Z");
  assert.equal(out[0].status, "RESOLVED");
  assert.equal(out[0].assignedAgent, "agent.lan@omniinbox.local");
});

test("mergeMessageList & moreConversations khử trùng khi nạp nhiều trang", () => {
  const m1 = { messageId: "MSG#1#a", content: "1" };
  const m2 = { messageId: "MSG#2#b", content: "2" };
  const merged = mergeMessageList([m2], [m1, m2]);
  assert.deepEqual(
    merged.map((m) => m.messageId),
    ["MSG#1#a", "MSG#2#b"]
  );

  const s1 = reducer(
    { conversations: [{ conversationId: "C1", lastMessageAt: "2026-11-27T02:00:00.000Z" }], messages: {} },
    {
      type: "moreConversations",
      list: [
        { conversationId: "C1", lastMessageAt: "2026-11-27T02:00:00.000Z" },
        { conversationId: "C2", lastMessageAt: "2026-11-27T01:00:00.000Z" },
      ],
    }
  );
  assert.equal(s1.conversations.length, 2);
});

test("applyEvent cập nhật conversation khi tin nhắn lịch sử chưa mở", () => {
  const next = applyEvent(
    { conversations: [], messages: {} },
    {
      event: "NEW_MESSAGE",
      conversation: { conversationId: "C1", lastMessage: "Hi", lastMessageAt: "2026-11-27T01:00:00.000Z" },
      message: { conversationId: "C1", messageId: "MSG#1#1", content: "Hi" },
    }
  );
  assert.equal(next.conversations.length, 1);
  assert.equal(next.messages.C1, undefined);
});

test("Tin trả lời có requestId từ máy chạy chậm vẫn đứng sau câu hỏi qua WS và REST", () => {
  const question = { messageId: "MSG#1700000000000#1", createdAt: "2023-11-14T22:13:20.000Z" };
  const answer = {
    messageId: "MSG#1699999999287#OUT-1699999999287-test",
    createdAt: "2023-11-14T22:13:24.194Z",
    status: "SENT",
  };
  const expected = [question, answer];
  assert.deepEqual(mergeMessage([question], answer), expected);
  assert.deepEqual(mergeMessageList([], [answer, question]), expected);
  assert.deepEqual(mergeMessageList([answer], [question, answer]), expected);
});

test("Cập nhật cùng ID bổ sung createdAt, bỏ qua retriedAt khi xếp lịch sử", () => {
  const old = { messageId: "MSG#1700000000000#1", status: "SENDING" };
  const question = { messageId: "MSG#1700000001000#2", createdAt: "2023-11-14T22:13:21Z" };
  const next = { messageId: "MSG#1700000003000#3", createdAt: "không hợp lệ" };
  const answer = { ...old, status: "SENT", createdAt: "2023-11-14T22:13:22Z", retriedAt: "2023-11-14T22:14:00Z" };
  const prior = [old, question, next];
  assert.deepEqual(mergeMessage(prior, answer), [question, answer, next]);
  assert.deepEqual(prior, [old, question, next]);
});

test("Máy gửi chạy nhanh không đẩy phản hồi xuống sau tin khách đến sau", () => {
  const sent = { messageId: "MSG#1700000010000#OUT-1", createdAt: "2023-11-14T22:13:20Z" };
  const later = { messageId: "MSG#1700000003000#2", createdAt: "2023-11-14T22:13:23Z" };
  const sameTime = { ...later, messageId: "MSG#1700000003000#10" };
  const unknown = { messageId: "legacy" };
  assert.deepEqual(mergeMessageList([], [unknown, sameTime, later, sent]), [sent, later, sameTime, unknown]);
});

test("mergeMessage sắp xếp theo epoch ms và thứ tự số thay vì #10 đứng trước #2", () => {
  const m10 = { conversationId: "C1", messageId: "MSG#1732200001000#10", content: "Tin 10" };
  const m2 = { conversationId: "C1", messageId: "MSG#1732200001000#2", content: "Tin 2" };
  const mOut = { conversationId: "C1", messageId: "MSG#1732200002000#OUT-1", content: "NV trả lời" };
  const sorted = mergeMessageList([m10, mOut], [m2]);
  assert.deepEqual(
    sorted.map((m) => m.messageId),
    ["MSG#1732200001000#2", "MSG#1732200001000#10", "MSG#1732200002000#OUT-1"]
  );
});

test("upsertConversation giữ nguyên lastMessageDirection mới nhất khi sự kiện cũ về trễ", () => {
  const newer = {
    conversationId: "C1",
    lastMessage: "[NV] Dạ còn ạ",
    lastMessageAt: "2026-11-27T05:00:00.000Z",
    lastMessageDirection: "OUTBOUND",
    status: "IN_PROGRESS",
  };
  const older = {
    conversationId: "C1",
    lastMessage: "Còn không shop?",
    lastMessageAt: "2026-11-27T04:59:00.000Z",
    lastMessageDirection: "INBOUND",
    status: "RESOLVED",
  };
  const out = upsertConversation([newer], older);
  assert.equal(out[0].lastMessageDirection, "OUTBOUND");
  assert.equal(out[0].lastMessage, "[NV] Dạ còn ạ");
});

test("Mở lần đầu giữ tin realtime và số chưa đọc khi REST cũ về muộn", () => {
  const id = "conv-1";
  const newer = { conversationId: id, lastMessageAt: "2026-12-01T12:01:00Z", unreadCount: 2 };
  const old = { conversationId: id, lastMessageAt: "2026-12-01T12:00:00Z", unreadCount: 1 };
  let state = reducer({ conversations: [old], messages: {} }, { type: "openConversation", id });
  state = applyEvent(state, {
    event: "NEW_MESSAGE", conversation: newer,
    message: { messageId: "MSG#2#new", createdAt: newer.lastMessageAt, conversationId: id },
  });
  state = reducer(state, { type: "messages", id, list: [
    { messageId: "MSG#1#old", createdAt: old.lastMessageAt, conversationId: id },
  ] });
  state = reducer(state, { type: "conversations", list: [old] });
  assert.deepEqual(state.messages[id].map((m) => m.messageId), ["MSG#1#old", "MSG#2#new"]);
  assert.equal(state.conversations[0].unreadCount, 2);
  assert.equal(reducer(state, { type: "openConversation", id }), state);
});
