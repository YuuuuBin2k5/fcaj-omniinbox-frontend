export const REPLY_LIMIT = 4000;

// Outbound tạo cùng messageId cho một requestId, kể cả khi gửi lại sau timeout.
// WS hoặc lịch sử có thể chứa bản ghi này trước lúc POST trả về.
export function visiblePendingReply(pending, messages) {
  if (!pending?.requestId) return null;
  const { requestId, conversationId } = pending;
  const messageId = `MSG#${requestId.slice(0, 13)}#OUT-${requestId}`;
  const recorded = messages.some((msg) =>
    msg.conversationId === conversationId && msg.direction === "OUTBOUND" && msg.messageId === messageId
  );
  return recorded ? null : pending;
}

// Lambda kiểm tra độ dài của toàn bộ content sau khi trim, kể cả trích dẫn.
export function formatReply(draft, quotedMessage) {
  const raw = (draft || "").trim();
  const quote = quotedMessage?.content?.trim();
  if (!raw || !quote) return raw;
  const chars = Array.from(quote);
  const snippet = chars.slice(0, 90).join("") + (chars.length > 90 ? "…" : "");
  return `> "${snippet}"\n${raw}`;
}

// Với 409 do đổi người phụ trách, message là mô tả lỗi, không phải tin đã lưu.
export function recordedReply(body, conversationId, retryOfMessageId) {
  if (body?.error === "CONVERSATION_ASSIGNED_TO_OTHER") return null;
  const msg = body?.message;
  if (!msg || msg.conversationId !== conversationId || msg.direction !== "OUTBOUND") return null;
  if (!["SENT", "FAILED", "SENDING", "UNKNOWN"].includes(msg.status)) return null;
  if (typeof msg.messageId !== "string" || !msg.messageId.trim()) return null;
  if (retryOfMessageId && msg.messageId !== retryOfMessageId) return null;
  return msg;
}

// Chỉ đọc tin cuối của ca có thể đã retry, không tải toàn bộ lịch sử.
// Giới hạn hai yêu cầu đồng thời và dừng khi đổi phiên hoặc refresh.
export async function reconcileReplies(list, listMessages, isCurrent, onReply) {
  const pending = list.filter((c) =>
    c.status === "IN_PROGRESS" && c.lastMessageDirection === "INBOUND" &&
    c.unreadCount === 0 && c.lastMessageAt
  );
  async function worker() {
    while (pending.length && isCurrent()) {
      const { conversationId } = pending.shift();
      let result;
      try {
        result = await listMessages(conversationId, { limit: 1 });
      } catch {
        // Giữ trạng thái từ danh sách nếu chưa xác nhận được lần gửi cuối.
        continue;
      }
      const last = result?.messages?.at(-1);
      if (isCurrent() && last?.conversationId === conversationId &&
          last.direction === "OUTBOUND" && last.status === "SENT") {
        onReply(last);
      }
    }
  }
  await Promise.all([worker(), worker()]);
}
