import test from "node:test";
import assert from "node:assert/strict";
import {
  clampSidebarWidth,
  countMessageMatches,
  evaluatePasswordRules,
  filterLocalMacros,
  formatAgentShort,
  formatRelativeTime,
  formatWaitBadge,
  getWaitDurationMinutes,
  isAwaitingReply,
  resolveWaitingSince,
  sortConversationsByMode,
  splitHighlight,
  tokenizeJson,
} from "../src/services/uiFormat.js";

test("formatAgentShort rút gọn phần tên trước @ nhưng giữ nguyên unassigned và tên không có @", () => {
  assert.equal(formatAgentShort("agent.minh@omniinbox.local"), "agent.minh");
  assert.equal(formatAgentShort("agent.lan"), "agent.lan");
  assert.equal(formatAgentShort("unassigned"), "unassigned");
  assert.equal(formatAgentShort(""), "unassigned");
});

test("tokenizeJson phân loại chuẩn key, string, number, boolean, null và ghép lại giữ nguyên văn bản", () => {
  const sample = JSON.stringify({ status: "QUEUED", code: 200, ok: true, nextToken: null }, null, 2);
  const tokens = tokenizeJson(sample);
  assert.equal(
    tokens.map((t) => t.value).join(""),
    sample,
    "Nối toàn bộ token phải tái tạo y nguyên chuỗi JSON đầu vào"
  );
  assert.ok(tokens.some((t) => t.type === "key" && t.value === '"status"'));
  assert.ok(tokens.some((t) => t.type === "string" && t.value === '"QUEUED"'));
  assert.ok(tokens.some((t) => t.type === "number" && t.value === "200"));
  assert.ok(tokens.some((t) => t.type === "boolean" && t.value === "true"));
  assert.ok(tokens.some((t) => t.type === "null" && t.value === "null"));
});

test("splitHighlight tách chính xác các đoạn trùng khớp không phân biệt hoa thường và bảo toàn chuỗi gốc", () => {
  const parts = splitHighlight("Nguyễn Văn A (shopee_a1)", "A1");
  assert.equal(parts.map((p) => p.text).join(""), "Nguyễn Văn A (shopee_a1)");
  assert.deepEqual(
    parts.filter((p) => p.match).map((p) => p.text),
    ["a1"]
  );
  assert.deepEqual(splitHighlight("Khách mới", ""), [{ text: "Khách mới", match: false }]);
});

test("evaluatePasswordRules kiểm tra đủ 4 tiêu chí mật khẩu Cognito", () => {
  assert.deepEqual(evaluatePasswordRules("abc"), {
    minLength: false,
    hasUpper: false,
    hasLower: true,
    hasNumber: false,
  });
  assert.deepEqual(evaluatePasswordRules("OmniPass2026"), {
    minLength: true,
    hasUpper: true,
    hasLower: true,
    hasNumber: true,
  });
});

test("formatRelativeTime định dạng Vừa xong, phút, trong ngày, Hôm qua và DD/MM", () => {
  const now = new Date(2026, 10, 27, 14, 30, 0).getTime();
  assert.equal(formatRelativeTime("", now), "");
  assert.equal(formatRelativeTime(now - 15_000, now), "Vừa xong");
  assert.equal(formatRelativeTime(now - 12 * 60_000, now), "12p");
  assert.match(formatRelativeTime(new Date(2026, 10, 27, 9, 5, 0).getTime(), now), /09:05/);
  assert.equal(formatRelativeTime(new Date(2026, 10, 26, 18, 0, 0).getTime(), now), "Hôm qua");
  assert.equal(formatRelativeTime(new Date(2026, 10, 20, 10, 0, 0).getTime(), now), "20/11");
});

test("filterLocalMacros lọc chính xác theo lệnh / và trả toàn bộ khi mới gõ /", () => {
  const macros = [
    { cmd: "/chao", text: "Chào bạn" },
    { cmd: "/ship", text: "Giao hàng nhanh" },
  ];
  assert.equal(filterLocalMacros(macros, "/").length, 2);
  assert.deepEqual(
    filterLocalMacros(macros, "/sh").map((m) => m.cmd),
    ["/ship"]
  );
  assert.deepEqual(
    filterLocalMacros(macros, "/ch").map((m) => m.cmd),
    ["/chao"]
  );
  assert.equal(filterLocalMacros(macros, "/khongco").length, 0);
});

test("clampSidebarWidth giới hạn an toàn 336..480 và trả 392 khi giá trị lỗi", () => {
  assert.equal(clampSidebarWidth(410), 410);
  assert.equal(clampSidebarWidth(200), 336);
  assert.equal(clampSidebarWidth(600), 480);
  assert.equal(clampSidebarWidth("invalid"), 392);
});

test("countMessageMatches đếm đúng số tin chứa từ khóa không phân biệt hoa thường", () => {
  const sample = [
    { content: "Áo khoác còn size L không shop?" },
    { content: "Dạ còn SIZE L màu đen ạ" },
    { content: "Cảm ơn bạn" },
  ];
  assert.equal(countMessageMatches(sample, ""), 0);
  assert.equal(countMessageMatches(sample, "size l"), 2);
  assert.equal(countMessageMatches(sample, "shopee"), 0);
});

test("isAwaitingReply và formatWaitBadge nhận diện đúng ca khách đang chờ >= 5 phút", () => {
  const now = 1_732_264_800_000;
  const freshInbound = { status: "OPEN", lastMessageDirection: "INBOUND", lastMessageAt: new Date(now - 120_000).toISOString() };
  const wait7m = { status: "IN_PROGRESS", lastMessageDirection: "INBOUND", lastMessageAt: new Date(now - 7 * 60_000).toISOString() };
  const wait20m = { status: "OPEN", lastMessageDirection: "INBOUND", lastMessageAt: new Date(now - 20 * 60_000).toISOString() };
  const outboundReplied = { status: "IN_PROGRESS", lastMessageDirection: "OUTBOUND", lastMessageAt: new Date(now - 30 * 60_000).toISOString() };
  const resolved = { status: "RESOLVED", lastMessageDirection: "INBOUND", lastMessageAt: new Date(now - 30 * 60_000).toISOString() };

  assert.equal(isAwaitingReply(freshInbound), true);
  assert.equal(formatWaitBadge(freshInbound, now), null);
  assert.deepEqual(formatWaitBadge(wait7m, now), { label: "Chờ 7p", urgent: false });
  assert.deepEqual(formatWaitBadge(wait20m, now), { label: "Chờ 20p", urgent: true });
  assert.equal(isAwaitingReply(outboundReplied), false);
  assert.equal(isAwaitingReply(resolved), false);
});

test("resolveWaitingSince giữ nguyên mốc câu hỏi đầu khi khách nhắn nhắc hoặc shop gửi FAILED/UNKNOWN", () => {
  const t0 = Date.parse("2026-12-08T09:00:00.000Z");
  const now = Date.parse("2026-12-08T09:16:00.000Z");
  const conv = {
    conversationId: "CONV#telegram#101",
    status: "IN_PROGRESS",
    lastMessageDirection: "INBOUND",
    lastMessageAt: "2026-12-08T09:14:00.000Z",
    lastInboundAt: "2026-12-08T09:14:00.000Z",
  };
  const msgs = [
    { direction: "INBOUND", createdAt: "2026-12-08T08:40:00.000Z", status: "RECEIVED" },
    { direction: "OUTBOUND", createdAt: "2026-12-08T08:42:00.000Z", status: "SENT" },
    { direction: "INBOUND", createdAt: "2026-12-08T09:00:00.000Z", status: "RECEIVED" },
    { direction: "OUTBOUND", createdAt: "2026-12-08T09:05:00.000Z", status: "FAILED" },
    { direction: "OUTBOUND", createdAt: "2026-12-08T09:08:00.000Z", status: "UNKNOWN" },
    { direction: "INBOUND", createdAt: "2026-12-08T09:14:00.000Z", status: "RECEIVED" },
  ];

  assert.equal(resolveWaitingSince(conv, msgs), t0);
  assert.equal(getWaitDurationMinutes(conv, now, msgs), 16);
  assert.deepEqual(formatWaitBadge(conv, now, msgs), { label: "Chờ 16p", urgent: true });

  // Khi có tin OUTBOUND SENT nằm sau cùng (kể cả sau retry), lượt chờ phải kết thúc (trả null)
  const repliedMsgs = [...msgs, { direction: "OUTBOUND", createdAt: "2026-12-08T09:15:00.000Z", status: "SENT" }];
  assert.equal(resolveWaitingSince(conv, repliedMsgs), null);
  assert.equal(formatWaitBadge(conv, now, repliedMsgs), null);
});

test("sortConversationsByMode('wait') đưa ca khách chờ lâu nhất lên đầu danh sách", () => {
  const cShortWait = {
    conversationId: "C1",
    status: "OPEN",
    lastMessageDirection: "INBOUND",
    lastMessageAt: "2026-12-08T09:14:00.000Z",
  };
  const cLongWait = {
    conversationId: "C2",
    status: "IN_PROGRESS",
    lastMessageDirection: "INBOUND",
    lastMessageAt: "2026-12-08T09:01:00.000Z",
  };
  const cReplied = {
    conversationId: "C3",
    status: "IN_PROGRESS",
    lastMessageDirection: "OUTBOUND",
    lastMessageAt: "2026-12-08T09:15:00.000Z",
  };

  const sortedWait = sortConversationsByMode([cShortWait, cReplied, cLongWait], "wait");
  assert.deepEqual(
    sortedWait.map((c) => c.conversationId),
    ["C2", "C1", "C3"]
  );
});

test("Gửi lại thành công kết thúc chờ, trừ khi đã có tin khách mới hơn", () => {
  const conv = { lastMessageDirection: "INBOUND", lastMessageAt: "2026-12-01T12:00:00Z" };
  const reply = { direction: "OUTBOUND", createdAt: "2026-12-01T12:01:00Z", status: "FAILED" };
  assert.equal(isAwaitingReply(conv, [reply]), true);
  reply.status = "SENT";
  assert.equal(isAwaitingReply(conv, [reply]), false);
  assert.equal(resolveWaitingSince(conv, [reply]), null);
  conv.lastMessageAt = "2026-12-01T12:02:00Z";
  assert.equal(isAwaitingReply(conv, [reply]), true);
});
