// Pure UI formatting, search highlight & validation utilities (không phụ thuộc DOM, dễ unit test).

// Rút gọn email nhân viên hiển thị gọn trên bong bóng và header (giữ full email ở tooltip).
export function formatAgentShort(agent) {
  const raw = String(agent || "").trim();
  if (!raw || raw === "unassigned") return raw || "unassigned";
  const atIdx = raw.indexOf("@");
  return atIdx > 0 ? raw.slice(0, atIdx) : raw;
}

// Tách chuỗi JSON thành mảng token màu cú pháp an toàn (không dùng dangerouslySetInnerHTML).
export function tokenizeJson(input) {
  const src = String(input ?? "");
  const tokens = [];
  const re =
    /("(?:\\u[0-9a-fA-F]{4}|\\[^u]|[^\\"])*"(?=\s*:))|("(?:\\u[0-9a-fA-F]{4}|\\[^u]|[^\\"])*")|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\]:,])|(\s+|[^\s{}[\]:,"]+)/g;

  let m;
  while ((m = re.exec(src)) !== null) {
    if (m[1]) tokens.push({ type: "key", value: m[1] });
    else if (m[2]) tokens.push({ type: "string", value: m[2] });
    else if (m[3]) tokens.push({ type: "boolean", value: m[3] });
    else if (m[4]) tokens.push({ type: "null", value: m[4] });
    else if (m[5]) tokens.push({ type: "number", value: m[5] });
    else if (m[6]) tokens.push({ type: "punct", value: m[6] });
    else tokens.push({ type: "text", value: m[0] });
  }
  return tokens;
}

// Tách đoạn văn thành các phần khớp/không khớp với từ khóa tìm kiếm (an toàn XSS, không phân biệt hoa thường).
export function splitHighlight(text, query) {
  const source = String(text ?? "");
  const q = String(query ?? "").trim();
  if (!q || !source) return [{ text: source, match: false }];

  const lowerSrc = source.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts = [];
  let start = 0;

  while (start < source.length) {
    const idx = lowerSrc.indexOf(lowerQ, start);
    if (idx === -1) {
      parts.push({ text: source.slice(start), match: false });
      break;
    }
    if (idx > start) {
      parts.push({ text: source.slice(start, idx), match: false });
    }
    parts.push({ text: source.slice(idx, idx + q.length), match: true });
    start = idx + q.length;
  }

  return parts.length ? parts : [{ text: source, match: false }];
}

// Đánh giá nhanh các tiêu chí mật khẩu chuẩn Cognito cho bước NEW_PASSWORD_REQUIRED.
export function evaluatePasswordRules(password) {
  const pwd = String(password ?? "");
  return {
    minLength: pwd.length >= 8,
    hasUpper: /[A-Z]/.test(pwd),
    hasLower: /[a-z]/.test(pwd),
    hasNumber: /\d/.test(pwd),
  };
}

// Định dạng thời gian tương đối ngắn gọn cho danh sách hội thoại CSKH.
export function formatRelativeTime(isoOrMs, nowMs = Date.now()) {
  if (isoOrMs === undefined || isoOrMs === null || isoOrMs === "") return "";
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return "";

  const diffMs = nowMs - ms;
  if (diffMs >= 0 && diffMs < 60_000) return "Vừa xong";
  if (diffMs >= 0 && diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}p`;

  const d = new Date(ms);
  const n = new Date(nowMs);
  const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();

  if (targetDay === today) {
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  }
  if (today - targetDay === 86_400_000) return "Hôm qua";

  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Lọc danh sách mẫu trả lời nhanh cục bộ theo lệnh gõ sau dấu "/".
export function filterLocalMacros(macros = [], draft = "") {
  const raw = String(draft ?? "");
  if (!raw.startsWith("/")) return macros;
  const query = raw.slice(1).trim().toLowerCase();
  if (!query) return macros;
  return macros.filter((m) => String(m.cmd || "").toLowerCase().includes(query));
}

// Giới hạn độ rộng thanh danh sách hội thoại trên desktop (mặc định 392px).
export function clampSidebarWidth(width, min = 336, max = 480) {
  const n = Number(width);
  if (!Number.isFinite(n)) return 392;
  return Math.min(max, Math.max(min, Math.round(n)));
}

// Đếm số tin nhắn chứa từ khóa tìm kiếm trong luồng chat hiện tại.
export function countMessageMatches(messages = [], query = "") {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q || !Array.isArray(messages)) return 0;
  return messages.reduce(
    (count, m) => (String(m?.content || "").toLowerCase().includes(q) ? count + 1 : count),
    0
  );
}

// Xác định hội thoại có đang chờ shop trả lời hay không (khách nhắn gần nhất và chưa RESOLVED).
export function isAwaitingReply(conv, messages = null) {
  if (!conv || conv.status === "RESOLVED") return false;
  if (conv.lastMessageAt && conv.answeredInboundAt === conv.lastMessageAt) return false;
  // Sau khi gửi lại thành công, metadata của hội thoại có thể vẫn là INBOUND.
  const last = messages?.at(-1);
  if (last?.direction === "OUTBOUND" && last.status === "SENT" &&
      Date.parse(last.createdAt) >= Date.parse(conv.lastMessageAt)) return false;
  if (conv.lastMessageDirection) return conv.lastMessageDirection === "INBOUND";
  return !String(conv.lastMessage || "").startsWith("[NV] ");
}

// Xác định mốc bắt đầu lượt chờ hiện tại của khách (không bị reset khi khách nhắn nhắc thêm hoặc khi shop gửi FAILED/UNKNOWN).
export function resolveWaitingSince(conv, messages = null) {
  if (!isAwaitingReply(conv, messages)) return null;
  if (conv.waitingSince) {
    const ms = typeof conv.waitingSince === "number" ? conv.waitingSince : Date.parse(conv.waitingSince);
    if (Number.isFinite(ms)) return ms;
  }

  if (Array.isArray(messages) && messages.length > 0) {
    let firstUnansweredMs = null;
    let sawSentOutbound = false;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (!m) continue;
      if (m.direction === "OUTBOUND" && m.status === "SENT") {
        sawSentOutbound = true;
        break;
      }
      if (m.direction === "INBOUND" && m.createdAt) {
        const ms = typeof m.createdAt === "number" ? m.createdAt : Date.parse(m.createdAt);
        if (Number.isFinite(ms)) {
          firstUnansweredMs = ms;
        }
      }
    }
    if (firstUnansweredMs !== null) return firstUnansweredMs;
    if (sawSentOutbound) return null;
  }

  const ref = conv.lastInboundAt || conv.lastMessageAt;
  const ms = typeof ref === "number" ? ref : Date.parse(ref);
  return Number.isFinite(ms) ? ms : null;
}

// Tính số phút khách đang chờ trong lượt hiện tại (trả null nếu không ở trạng thái chờ shop).
export function getWaitDurationMinutes(conv, nowMs = Date.now(), messages = null) {
  const sinceMs = resolveWaitingSince(conv, messages);
  if (sinceMs === null) return null;
  return Math.max(0, Math.floor((nowMs - sinceMs) / 60_000));
}

// Nhãn SLA thời gian chờ cho hội thoại khách đang đợi phản hồi (chỉ hiện từ >= 5 phút).
export function formatWaitBadge(conv, nowMs = Date.now(), messages = null) {
  const waitMin = getWaitDurationMinutes(conv, nowMs, messages);
  if (waitMin === null || waitMin < 5) return null;
  const label = waitMin < 60 ? `Chờ ${waitMin}p` : `Chờ ${Math.floor(waitMin / 60)}h`;
  return { label, urgent: waitMin >= 15 };
}

// Sắp xếp danh sách hội thoại theo "recent" (mới nhất) hoặc "wait" (khách đang chờ lâu nhất lên trước).
export function sortConversationsByMode(list = [], mode = "recent", messagesByConv = {}, nowMs = Date.now()) {
  const arr = [...list];
  if (mode !== "wait") {
    return arr.sort((a, b) => (b.lastMessageAt || "").localeCompare(a.lastMessageAt || ""));
  }
  return arr.sort((a, b) => {
    const aWait = resolveWaitingSince(a, messagesByConv?.[a.conversationId]);
    const bWait = resolveWaitingSince(b, messagesByConv?.[b.conversationId]);
    if (aWait !== null && bWait === null) return -1;
    if (aWait === null && bWait !== null) return 1;
    if (aWait !== null && bWait !== null && aWait !== bWait) {
      return aWait - bWait; // Chờ lâu hơn (timestamp nhỏ hơn) đứng trên
    }
    return (b.lastMessageAt || "").localeCompare(a.lastMessageAt || "");
  });
}
