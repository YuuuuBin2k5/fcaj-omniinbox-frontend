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

// Khoảng version chưa xác nhận bắt đầu ngay trước lần tăng unread đầu tiên.
// ID dùng để chống trùng, version dùng để phân biệt tin đến trễ với tin còn thiếu.
function withConversations(state, conversations) {
  if (conversations === state.conversations) return state;
  const previous = new Map(state.conversations.map((c) => [c.conversationId, c]));
  const pendingInbound = { ...state.pendingInbound };
  const earlyInbound = { ...state.earlyInbound };
  for (const conv of conversations) {
    const id = conv.conversationId;
    if (!state.messages[id]) continue;
    const prev = previous.get(id);
    const delta = (conv.unreadCount || 0) - (prev?.unreadCount || 0);
    if (delta > 0) {
      const pending = pendingInbound[id] || {
        after: conversationVersion(prev), required: 0, ids: new Set(), versions: new Set(),
      };
      pendingInbound[id] = { ...pending, required: pending.required + delta };
    } else if (!conv.unreadCount && (delta || conversationVersion(prev) !== conversationVersion(conv))) {
      delete pendingInbound[id];
      delete earlyInbound[id];
    }
  }
  return { ...state, conversations, pendingInbound, earlyInbound };
}

function inboundIds(messages, id) {
  return new Set((messages || []).filter((m) =>
    m.direction === "INBOUND" && m.conversationId === id && m.messageId
  ).map((m) => m.messageId));
}

// Một GET có thể thấy tin trước metadata. Chỉ ghi nhớ ID mới trên lịch sử đã mở,
// rồi yêu cầu GET đúng version hoặc WS xác nhận lại. Trang lịch sử cũ không tham gia.
function mergeThread(state, id, incoming, { forVersion, eventVersion } = {}) {
  const cached = state.messages[id] || [];
  const messages = { ...state.messages, [id]: mergeMessageList(cached, incoming) };
  const next = { ...state, messages };
  const conv = state.conversations.find((c) => c.conversationId === id);
  if (!conv) return next;

  const version = conversationVersion(conv);
  const history = forVersion === version;
  const pending = state.pendingInbound?.[id];
  const ids = inboundIds(incoming, id);
  const legacy = version === 0 && eventVersion === 0;
  const outdated = eventVersion !== undefined && !legacy &&
    eventVersion <= (pending?.after ?? version);
  if (outdated) {
    // WS cho biết ID mà REST thấy sớm thực ra thuộc một phiên bản cũ.
    if (state.earlyInbound?.[id]) {
      const early = new Set(state.earlyInbound[id]);
      for (const key of ids) early.delete(key);
      next.earlyInbound = { ...state.earlyInbound, [id]: early };
    }
    return next;
  }
  if (!pending && !history) return next;
  const eligible = eligibleInbound(next, id, cached, ids, forVersion !== undefined);
  if (!pending) {
    next.syncedVersions = { ...state.syncedVersions, [id]: version };
    return next;
  }
  if (!history && eventVersion === undefined) return next;
  return reconcileInbound(next, id, pending, eligible, ids, version, eventVersion);
}

function eligibleInbound(next, id, cached, ids, fromHistory) {
  const known = new Set(cached.map((m) => m.messageId));
  const early = new Set(next.earlyInbound?.[id]);
  const eligible = [...ids].filter((key) => !known.has(key) || early.has(key));
  if (cached.length && fromHistory && eligible.length) {
    for (const key of eligible) early.add(key);
    next.earlyInbound = { ...next.earlyInbound, [id]: early };
  }
  return eligible;
}

function reconcileInbound(state, id, pending, eligible, ids, version, eventVersion) {
  const next = { ...state };
  const updated = confirmInbound(pending, eligible, eventVersion);
  const complete = updated.versions.size === version - pending.after;
  const history = eventVersion === undefined && [...ids].some((key) => updated.ids.has(key));
  if (history) next.syncedVersions = { ...state.syncedVersions, [id]: version };
  const synced = history || version === 0 || complete ||
    (eventVersion === version && state.syncedVersions?.[id] === version);
  if (updated.ids.size < updated.required || !synced) {
    next.pendingInbound = { ...state.pendingInbound, [id]: updated };
    return next;
  }
  next.syncedVersions = { ...state.syncedVersions, [id]: version };
  return clearPending(next, id);
}

// Trên contract versioned, một NEW_MESSAGE xác nhận tối đa một ID cho mỗi version.
function confirmInbound(pending, eligible, eventVersion) {
  if (!eligible.length || (eventVersion && pending.versions.has(eventVersion))) return pending;
  const ids = new Set([...pending.ids, ...eligible]);
  if (ids.size === pending.ids.size) return pending;
  const versions = new Set(pending.versions);
  if (eventVersion !== undefined) versions.add(eventVersion);
  return { ...pending, ids, versions };
}

function clearPending(state, id) {
  const pendingInbound = { ...state.pendingInbound };
  const earlyInbound = { ...state.earlyInbound };
  delete pendingInbound[id];
  delete earlyInbound[id];
  return { ...state, pendingInbound, earlyInbound };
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
      const eventVersion = evt.event === "NEW_MESSAGE" && evt.conversation ? version : undefined;
      next = mergeThread(next, convId, [evt.message], { eventVersion });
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
      return mergeThread(rememberReply(state, action.list?.at(-1)), action.id, action.list, { forVersion: action.forVersion });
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
      return clearPending(next, action.conversation.conversationId);
    }
    case "event":
      return applyEvent(state, action.evt);
    case "reset":
      return { conversations: [], messages: {} };
    default:
      return state;
  }
}
