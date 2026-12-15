// Pure reducer: không I/O, không mất tin WS mới khi REST trả chậm, không để sự kiện cũ đè mới.

export function conversationVersion(conv) {
  return Number.isSafeInteger(conv?.version) && conv.version >= 0 ? conv.version : 0;
}

export function sortConversations(list) {
  return [...list].sort((a, b) => (b.lastMessageAt || "").localeCompare(a.lastMessageAt || ""));
}

// So sánh messageId theo epoch ms trước, sau đó localeCompare numeric để #2 luôn đứng trước #10.
export function compareMessageIds(a, b) {
  const idA = String(a || "");
  const idB = String(b || "");
  const epochA = Number((idA.match(/^MSG#(\d+)#/) || [])[1]);
  const epochB = Number((idB.match(/^MSG#(\d+)#/) || [])[1]);
  if (Number.isFinite(epochA) && Number.isFinite(epochB) && epochA !== epochB) {
    return epochA - epochB;
  }
  return idA.localeCompare(idB, "en", { numeric: true });
}

export function upsertConversation(list, conv) {
  if (!conv || !conv.conversationId) return list;
  const idx = list.findIndex((c) => c.conversationId === conv.conversationId);
  if (idx < 0) return sortConversations([conv, ...list]);

  const prev = list[idx];
  const version = conversationVersion(conv);
  const previousVersion = conversationVersion(prev);
  if (version < previousVersion) return list;
  const incomingIsOlder =
    prev.lastMessageAt && conv.lastMessageAt && conv.lastMessageAt < prev.lastMessageAt;

  // Bảo vệ phần xem trước tin cuối không bị sự kiện cũ hơn ghi đè,
  // nhưng vẫn nhận status / assignedAgent mới nhất (PATCH không đổi lastMessageAt).
  const merged = incomingIsOlder
    ? {
        ...prev,
        ...conv,
        unreadCount: version > previousVersion ? conv.unreadCount ?? prev.unreadCount : prev.unreadCount,
        lastMessageId: prev.lastMessageId,
        lastMessage: prev.lastMessage,
        lastMessageAt: prev.lastMessageAt,
        lastMessageDirection: prev.lastMessageDirection,
        lastInboundAt: prev.lastInboundAt,
      }
    : { ...prev, ...conv };

  const next = list.map((c, k) => (k === idx ? merged : c));
  return sortConversations(next);
}

export function mergeConversationList(existing, incoming) {
  let next = [...existing];
  for (const conv of incoming || []) {
    next = upsertConversation(next, conv);
  }
  return next;
}

// Chống trùng theo messageId; cập nhật tại chỗ (ví dụ FAILED -> SENT khi retry)
// Không cho FAILED ghi đè ngược SENT nếu gói cũ về trễ.
export function mergeMessage(list, msg) {
  if (!msg || !msg.messageId) return list;
  const idx = list.findIndex((m) => m.messageId === msg.messageId);
  if (idx >= 0) {
    const prev = list[idx];
    if (
      (prev.status === "SENT" && msg.status !== "SENT") ||
      (prev.status === "UNKNOWN" && msg.status === "SENDING")
    ) {
      return list;
    }
    const next = [...list];
    next[idx] = { ...prev, ...msg };
    return next;
  }
  return [...list, msg].sort((a, b) => compareMessageIds(a.messageId, b.messageId));
}

// Hợp nhất mảng tin REST với các tin hiện có (bao gồm tin WS mới đến trong lúc REST đang bay)
export function mergeMessageList(existing = [], incoming = []) {
  let next = [...existing];
  for (const msg of incoming || []) {
    next = mergeMessage(next, msg);
  }
  return next;
}

// Retry có thể thành công mà metadata vẫn trỏ tới tin khách. Không ghi đè
// preview, không dùng retriedAt vì khách có thể đã gửi thêm trong lúc chờ.
function rememberReply(state, msg) {
  if (msg?.direction !== "OUTBOUND" || msg.status !== "SENT") return state;
  const index = state.conversations.findIndex((c) => c.conversationId === msg.conversationId);
  const conv = state.conversations[index];
  if (!conv || conv.lastMessageDirection !== "INBOUND") return state;
  if (!(Date.parse(msg.createdAt) >= Date.parse(conv.lastMessageAt))) return state;
  if (conv.answeredInboundAt === conv.lastMessageAt) return state;
  const conversations = [...state.conversations];
  conversations[index] = { ...conv, answeredInboundAt: conv.lastMessageAt };
  return { ...state, conversations };
}

// Chỉ lịch sử đã tải hoặc NEW_MESSAGE có tin đi kèm mới xác nhận dữ liệu đã đồng bộ.
// Không dùng riêng lastMessageAt vì tin đến trễ vẫn làm tăng unreadCount và version.
export function canMarkRead(state, conv) {
  if (!conv || !conv.unreadCount) return false;
  const id = conv.conversationId;
  if (state.pendingInbound?.[id] || state.syncedVersions?.[id] !== conversationVersion(conv)) return false;
  const messages = state.messages[id];
  const inbound = (messages || []).filter((m) =>
    m.conversationId === conv.conversationId && m.messageId && m.direction === "INBOUND"
  );
  if (inbound.length < conv.unreadCount) return false;
  if (conv.lastMessageId && conv.lastMessageDirection !== "OUTBOUND") {
    return inbound.some((m) => m.messageId === conv.lastMessageId);
  }
  const expectedAt = conv.lastMessageDirection === "OUTBOUND"
    ? conv.lastInboundAt
    : conv.lastMessageAt;
  return Boolean(expectedAt) && inbound.some((m) => m.createdAt === expectedAt);
}

// Khi số chưa đọc tăng trên hội thoại đã mở, các tin cũ trong cache không
// thể chứng minh đã nhận đủ tin mới. Theo dõi số ID inbound còn thiếu.
function withConversations(state, conversations) {
  if (conversations === state.conversations) return state;
  const previous = new Map(state.conversations.map((c) => [c.conversationId, c]));
  const pendingInbound = { ...state.pendingInbound };
  for (const conv of conversations) {
    const id = conv.conversationId;
    if (!state.messages[id]) continue;
    const prev = previous.get(id);
    const delta = (conv.unreadCount || 0) - (prev?.unreadCount || 0);
    if (delta > 0) pendingInbound[id] = (pendingInbound[id] || 0) + delta;
    if (delta < 0) pendingInbound[id] = Math.min(pendingInbound[id] || 0, conv.unreadCount || 0);
  }
  return { ...state, conversations, pendingInbound };
}

function mergeThread(state, id, incoming, forVersion) {
  const cached = state.messages[id] || [];
  const merged = mergeMessageList(cached, incoming);
  const next = { ...state, messages: { ...state.messages, [id]: merged } };
  const missing = state.pendingInbound?.[id] || 0;
  if (missing) {
    const known = new Set(cached.map((m) => m.messageId));
    const added = merged.filter((m) =>
      m.direction === "INBOUND" && m.conversationId === id && !known.has(m.messageId)
    ).length;
    next.pendingInbound = { ...state.pendingInbound, [id]: Math.max(0, missing - added) };
  }
  const conv = state.conversations.find((c) => c.conversationId === id);
  if (conv && forVersion === conversationVersion(conv)) {
    next.syncedVersions = { ...state.syncedVersions, [id]: forVersion };
  }
  return next;
}

export function applyEvent(state, evt) {
  if (!evt) return state;
  const convId = evt.conversation?.conversationId || evt.message?.conversationId;
  let next = evt.conversation
    ? withConversations(state, upsertConversation(state.conversations, evt.conversation))
    : state;

  if ((evt.event === "NEW_MESSAGE" || evt.event === "OUTBOUND_MESSAGE") && evt.message && convId) {
    const prev = state.conversations.find((c) => c.conversationId === convId);
    const version = conversationVersion(evt.conversation);
    const stale = version < conversationVersion(prev);
    if (!stale) next = rememberReply(next, evt.message);
    // Chỉ nạp tin cho hội thoại đã mở. Version cũ vẫn có thể mang một messageId mới.
    if (next.messages[convId]) {
      const confirmsRead = evt.event === "NEW_MESSAGE" && evt.message.direction === "INBOUND" &&
        evt.message.conversationId === convId && evt.message.messageId &&
        evt.conversation && !stale && version <= conversationVersion(prev) + 1;
      next = mergeThread(next, convId, [evt.message], confirmsRead ? version : undefined);
    }
  }
  return next;
}

export function reducer(state, action) {
  switch (action.type) {
    case "conversations":
    case "moreConversations":
      return withConversations(state, mergeConversationList(state.conversations, action.list));
    case "replaceConversations": {
      const ids = new Set((action.list || []).map((c) => c.conversationId));
      const retained = state.conversations.filter((c) => ids.has(c.conversationId));
      return withConversations(state, mergeConversationList(retained, action.list));
    }
    case "replySummary":
      return rememberReply(state, action.message);
    case "openConversation":
      // Đón sự kiện realtime trong khi chờ tải lịch sử lần đầu.
      if (state.messages[action.id]) {
        if (state.syncedVersions?.[action.id] === undefined) return state;
        const syncedVersions = { ...state.syncedVersions };
        delete syncedVersions[action.id];
        return { ...state, syncedVersions };
      }
      return { ...state, messages: { ...state.messages, [action.id]: [] } };
    case "messages":
      return mergeThread(rememberReply(state, action.list?.at(-1)), action.id, action.list, action.forVersion);
    case "olderMessages":
      return {
        ...state,
        messages: {
          ...state.messages,
          [action.id]: mergeMessageList(state.messages[action.id] || [], action.list),
        },
      };
    case "conversation": {
      const conversations = upsertConversation(state.conversations, action.conversation);
      const next = withConversations(state, conversations);
      // PATCH đánh dấu chưa đọc thủ công không tạo tin mới, kể cả khi WS tới trước REST.
      if (!action.manualUnread || next === state) return next;
      return { ...next, pendingInbound: { ...next.pendingInbound, [action.conversation.conversationId]: 0 } };
    }
    case "event":
      return applyEvent(state, action.evt);
    case "reset":
      return { conversations: [], messages: {} };
    default:
      return state;
  }
}
