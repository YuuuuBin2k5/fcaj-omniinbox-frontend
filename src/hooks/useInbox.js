import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import * as api from "../services/apiClient.js";
import { getAgentName, USE_MOCK } from "../services/auth.js";
import { recordedReply, reconcileReplies } from "../services/reply.js";
import { canMarkRead, reducer } from "../services/inboxReducer.js";
import { conversationVersion } from "../services/conversationVersion.js";
import { ApiError, isNetworkOrTimeoutError } from "../services/errors.js";
import { latencyTracker } from "../services/latencyTracker.js";
import { formatAgentShort } from "../services/uiFormat.js";

const initial = { conversations: [], messages: {} };
const REQUEST_ID_TTL_MS = 60_000;

// Khóa theo phiên bản lúc người dùng thao tác, kể cả khi bấm Hoàn tác.
function patchConversation(conv, changes) {
  return api.patchConversation(conv.conversationId, {
    ...changes,
    expectedVersion: conversationVersion(conv),
  });
}

function readKey(conv) {
  return JSON.stringify([conv.conversationId, conversationVersion(conv), conv.lastMessageAt]);
}

function historyPage(id, result, forVersion) {
  return { type: "messages", id, list: result.messages || [], nextToken: result.nextToken, forVersion };
}

// Cảnh báo gửi tin phải theo trạng thái mới nhất từ WebSocket hoặc lịch sử.
function visibleNotice(notice, selectedId, messages) {
  if (typeof notice === "string") return notice;
  if (notice?.conversationId !== selectedId) return "";
  const message = messages[selectedId]?.find(m => m.messageId === notice.messageId);
  if (message?.status === "UNKNOWN") {
    return "Chọn “Tải lại trạng thái” dưới tin nhắn để kiểm tra kết quả. Đừng gửi lại để tránh trùng tin.";
  }
  if (message?.status === "SENDING") {
    return "Tin nhắn đang được gửi. Hãy chờ kết quả để tránh gửi trùng.";
  }
  return "";
}

export function useInbox(active = true) {
  const [listError, setListError] = useState(false);
  const [state, dispatch] = useReducer(reducer, initial);
  const [nextToken, setNextToken] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [realtime, setRealtime] = useState("connecting");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessagesByConv, setLoadingMessagesByConv] = useState({});
  const [sendingByConv, setSendingByConv] = useState({});
  const [pendingOutgoingByConv, setPendingOutgoingByConv] = useState({});
  const [retryingMessageId, setRetryingMessageId] = useState(null);
  const [assigningByConv, setAssigningByConv] = useState({});
  const [statusUpdatingByConv, setStatusUpdatingByConv] = useState({});
  const [unconfirmedByConv, setUnconfirmedByConv] = useState({});
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState(null);

  const sendRequests = useRef(new Map());
  const refreshSequence = useRef(0);
  const lastReadAttempt = useRef(null);
  const selectedRef = useRef(null);
  selectedRef.current = selectedId;
  const messagesRef = useRef(state.messages);
  messagesRef.current = state.messages;
  const toastTimerRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((nextToast) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const entry = { id: Date.now(), ...nextToast };
    setToast(entry);
    const duration = entry.undoLabel ? 6500 : 3400;
    toastTimerRef.current = setTimeout(() => {
      setToast((cur) => (cur?.id === entry.id ? null : cur));
    }, duration);
  }, []);

  useEffect(() => () => toastTimerRef.current && clearTimeout(toastTimerRef.current), []);

  // Chỉ tự xóa dấu chưa đọc khi CHÍNH nhân viên phụ trách đang xem hội thoại (tránh đồng nghiệp xem lướt làm chìm ca unassigned)
  const clearUnread = useCallback((conv, { checkVisibility = false } = {}) => {
    const me = getAgentName();
    if (!conv || !(Number(conv.unreadCount) > 0) || !me || conv.assignedAgent !== me) return;
    if (checkVisibility && typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    const attempt = readKey(conv);
    if (lastReadAttempt.current === attempt) return;
    lastReadAttempt.current = attempt;
    patchConversation(conv, {
      unreadCount: 0,
      expectedLastMessageAt: conv.lastMessageAt,
    })
      .then((r) => {
        if (r?.conversation) dispatch({ type: "conversation", conversation: r.conversation });
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 409) {
          const current = err.body?.conversation;
          if (current) {
            if (lastReadAttempt.current === attempt) lastReadAttempt.current = readKey(current);
            dispatch({ type: "conversation", conversation: current });
          }
          return;
        }
        if (lastReadAttempt.current === attempt) lastReadAttempt.current = null;
      });
  }, []);

  const checkReplies = useCallback((list, sequence) => {
    void reconcileReplies(
      list,
      api.listMessages,
      () => sequence === refreshSequence.current,
      (message) => dispatch({ type: "replySummary", message })
    );
  }, []);

  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    try {
      const r = await api.listConversations({ limit: 50 }).catch(() => null);
      if (sequence !== refreshSequence.current) return;
      setListError(!r);
      if (!r) return;
      dispatch({ type: "conversations", list: r.conversations || [] });
      setNextToken(r.nextToken ?? null);

      const sid = selectedRef.current;
      checkReplies((r.conversations || []).filter((c) => c.conversationId !== sid), sequence);
      if (sid) {
        const snapshot = r.conversations?.find((c) => c.conversationId === sid);
        const m = await api.listMessages(sid, { limit: 50 });
        if (sequence !== refreshSequence.current) return;
        dispatch(historyPage(sid, m, snapshot && conversationVersion(snapshot)));
      }
    } catch (error) {
      if (sequence === refreshSequence.current) setNotice(error.message);
    } finally {
      if (sequence === refreshSequence.current) setLoadingConversations(false);
    }
  }, [checkReplies]);

  const toggleUnread = useCallback(
    async (conv) => {
      if (!conv) return;
      const nextUnread = Number(conv.unreadCount) > 0 ? 0 : 1;
      try {
        const r = await patchConversation(conv, {
          unreadCount: nextUnread,
          expectedLastMessageAt: conv.lastMessageAt,
        });
        if (r?.conversation) {
          // Không tự xóa dấu chưa đọc thủ công khi WS kết nối lại.
          if (nextUnread && selectedRef.current === conv.conversationId) {
            lastReadAttempt.current = readKey(r.conversation);
          }
          dispatch({ type: "conversation", conversation: r.conversation, manualUnread: nextUnread > 0 });
        }
        showToast({
          tone: "info",
          text: nextUnread > 0 ? "Đã đánh dấu chưa đọc" : "Đã đánh dấu đã đọc",
        });
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          if (e.body?.conversation) {
            if (selectedRef.current === conv.conversationId) lastReadAttempt.current = readKey(e.body.conversation);
            dispatch({ type: "conversation", conversation: e.body.conversation });
          } else {
            await refresh();
          }
          setNotice("Hội thoại đã thay đổi (409). Hãy kiểm tra tin mới trước khi đánh dấu lại.");
          return;
        }
        setNotice(e.message);
      }
    },
    [refresh, showToast]
  );

  useEffect(() => {
    refresh();
    const rt = api.connectRealtime({
      clientType: "portal",
      onEvent: (evt) => {
        if (evt.event === "NEW_MESSAGE" && evt.message) {
          latencyTracker.record(evt.message);
        }
        dispatch({ type: "event", evt });
      },
      onStatus: setRealtime,
      onResync: () => refresh().catch(() => {}),
    });
    return () => {
      refreshSequence.current += 1;
      rt.close();
    };
  }, [refresh]);

  const selectedConv = state.conversations.find((c) => c.conversationId === selectedId);
  const messagePage = state.messagePages?.[selectedId];
  const cursor = messagePage?.cursor;
  const readReady = canMarkRead(state, selectedConv);
  const loadingThread = loadingMessagesByConv[selectedId];
  const selectedVersion = conversationVersion(selectedConv);
  const staleHistory = messagePage?.unverifiedUnread && cursor.forVersion !== selectedVersion;
  const waitingForInbound = Boolean(state.pendingInbound?.[selectedId] || staleHistory);

  // Cho WS một khoảng ngắn để tự lấp khoảng trống. Nếu vẫn thiếu, đọc lại
  // lịch sử một lần cho phiên bản đang mở. Không phát lại PATCH khi gặp 409.
  useEffect(() => {
    if (!active || !selectedId || loadingThread || !waitingForInbound) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await api.listMessages(selectedId, { limit: 50 });
        if (cancelled || selectedRef.current !== selectedId) return;
        dispatch(historyPage(selectedId, result, selectedVersion));
      } catch (error) {
        if (!cancelled) setNotice(error.message);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, selectedId, selectedVersion, loadingThread, waitingForInbound]);

  useEffect(() => {
    if (!active || !selectedConv || loadingThread || !readReady) return;
    const markVisible = () => clearUnread(selectedConv, { checkVisibility: true });
    markVisible();
    document.addEventListener("visibilitychange", markVisible);
    return () => document.removeEventListener("visibilitychange", markVisible);
  }, [active, selectedConv, loadingThread, readReady, clearUnread]);

  const loadMore = useCallback(async () => {
    if (!nextToken) return;
    const sequence = refreshSequence.current;
    const r = await api.listConversations({ limit: 50, nextToken });
    if (sequence !== refreshSequence.current) return;
    checkReplies(r.conversations || [], sequence);
    dispatch({ type: "moreConversations", list: r.conversations || [] });
    setNextToken(r.nextToken ?? null);
  }, [nextToken, checkReplies]);

  const select = useCallback(
    async (conv) => {
      if (!conv) {
        setSelectedId(null);
        return;
      }
      const cid = conv.conversationId;
      setSelectedId(cid);
      lastReadAttempt.current = null;
      dispatch({ type: "openConversation", id: cid });
      const needsSkeleton = !messagesRef.current[cid]?.length;
      if (needsSkeleton) {
        setLoadingMessagesByConv((p) => ({ ...p, [cid]: true }));
      }
      try {
        const m = await api.listMessages(cid, { limit: 50 });
        dispatch(historyPage(cid, m, conversationVersion(conv)));
      } catch (e) {
        setNotice(e.message);
      } finally {
        if (needsSkeleton) {
          setLoadingMessagesByConv((p) => ({ ...p, [cid]: false }));
        }
      }
    },
    []
  );

  const loadOlder = useCallback(async () => {
    if (!selectedId || !cursor?.nextToken) return;
    const m = await api.listMessages(selectedId, { limit: 50, nextToken: cursor.nextToken });
    dispatch({
      type: "olderMessages", id: selectedId, cursor, list: m.messages || [], nextToken: m.nextToken,
    });
  }, [selectedId, cursor]);

  const setStatus = useCallback(
    async (conv, status) => {
      const cid = conv.conversationId;
      const prevStatus = conv.status;
      setStatusUpdatingByConv((p) => ({ ...p, [cid]: true }));
      try {
        const payload =
          status === "RESOLVED" && conv.lastMessageAt
            ? { status, expectedLastMessageAt: conv.lastMessageAt }
            : { status };
        const r = await patchConversation(conv, payload);
        dispatch({ type: "conversation", conversation: r.conversation });
        if (status === "RESOLVED" && prevStatus !== "RESOLVED") {
          showToast({
            tone: "success",
            text: `Đã hoàn tất hội thoại ${conv.customerName}`,
            undoLabel: "Hoàn tác",
            onUndo: () => setStatus(r.conversation, prevStatus || "IN_PROGRESS"),
          });
        } else if (status === "OPEN" && prevStatus === "RESOLVED") {
          showToast({ tone: "info", text: `Đã mở lại hội thoại ${conv.customerName}` });
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          if (e.body?.conversation) {
            const current = e.body.conversation;
            if (selectedRef.current === cid) lastReadAttempt.current = readKey(current);
            dispatch({ type: "conversation", conversation: current });
            try {
              const m = await api.listMessages(cid, { limit: 50 });
              dispatch(historyPage(cid, m, conversationVersion(current)));
            } catch {
              // Bỏ qua lỗi đồng bộ tin nhắn phụ khi vừa gặp xung đột 409
            }
          } else {
            refresh().catch(() => {});
          }
          setNotice(
            "Không thể đổi trạng thái (409). Hội thoại đã thay đổi, vui lòng kiểm tra lại."
          );
        } else {
          setNotice(e.message);
        }
      } finally {
        setStatusUpdatingByConv((p) => ({ ...p, [cid]: false }));
      }
    },
    [refresh, showToast]
  );

  const assign = useCallback(
    async (conv, agent) => {
      const cid = conv.conversationId;
      setAssigningByConv((p) => ({ ...p, [cid]: true }));
      try {
        const r = await patchConversation(conv, {
          assignedAgent: agent,
          expectedAssignedAgent: conv.assignedAgent,
        });
        dispatch({ type: "conversation", conversation: r.conversation });
        showToast({
          tone: "success",
          text:
            agent === "unassigned"
              ? "Đã bỏ phân công hội thoại"
              : `Đã gán hội thoại cho ${formatAgentShort(agent)}`,
        });
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          const cur = e.body?.conversation;
          if (cur) {
            dispatch({ type: "conversation", conversation: cur });
          } else {
            refresh().catch(() => {});
          }
          const owner = cur?.assignedAgent;
          setNotice(
            owner && owner !== "unassigned"
              ? `Xung đột phân công (409). ${owner} đang phụ trách hội thoại.`
              : "Xung đột phân công (409). Hội thoại đã thay đổi, vui lòng kiểm tra lại."
          );
        } else {
          setNotice(e.message);
        }
        return false;
      } finally {
        setAssigningByConv((p) => ({ ...p, [cid]: false }));
      }
    },
    [refresh, showToast]
  );

  const send = useCallback(async (conv, content, retryOfMessageId) => {
    const cid = conv.conversationId;
    const requestKey = JSON.stringify([cid, content.trim()]);
    let requestId;
    if (retryOfMessageId) {
      setRetryingMessageId(retryOfMessageId);
    } else {
      const nowMs = Date.now();
      const cached = sendRequests.current.get(requestKey);
      if (cached && nowMs - cached.at < REQUEST_ID_TTL_MS) {
        requestId = cached.id;
      } else if (typeof crypto.randomUUID === "function") {
        requestId = `${nowMs}-${crypto.randomUUID()}`;
        sendRequests.current.set(requestKey, { id: requestId, at: nowMs });
      } else if (!USE_MOCK) {
        setNotice("Không tạo được mã gửi tin. Hãy mở Portal qua HTTPS trên trình duyệt hỗ trợ randomUUID.");
        return { ok: false, recordedOnServer: false };
      }
      setSendingByConv((p) => ({ ...p, [cid]: true }));
      // Mock qua HTTP ngoài localhost có thể thiếu randomUUID. Chỉ hiện tin tạm khi ghép được ID.
      if (requestId) {
        setPendingOutgoingByConv((p) => ({
          ...p,
          [cid]: { conversationId: cid, requestId, content },
        }));
      }
      setUnconfirmedByConv((p) => {
        if (!p[cid]) return p;
        const copy = { ...p };
        delete copy[cid];
        return copy;
      });
    }

    try {
      const r = await api.sendReply({ conversationId: cid, content, retryOfMessageId, requestId });
      const message = recordedReply(r, cid, retryOfMessageId);
      if (!message) {
        setNotice("Chưa xác nhận được tin đã lưu. Kiểm tra lịch sử trước khi gửi lại.");
        return { ok: false, recordedOnServer: false };
      }
      dispatch({ type: "event", evt: { event: "OUTBOUND_MESSAGE", conversation: r.conversation, message } });
      sendRequests.current.delete(requestKey);
      if (message.status === "UNKNOWN" || message.status === "SENDING") {
        setNotice({ conversationId: cid, messageId: message.messageId });
      }
      return { ok: Boolean(r.ok), message, recordedOnServer: true };
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const body = e.body;
        const current = body?.conversation;
        if (current?.conversationId === cid) {
          dispatch({ type: "conversation", conversation: current });
        }
        if (body?.error === "CONVERSATION_ASSIGNED_TO_OTHER") {
          sendRequests.current.delete(requestKey);
          setNotice(
            `Không thể gửi (409). Hội thoại đang do ${current?.assignedAgent || "người khác"} phụ trách. Bản nháp được giữ lại.`
          );
          return { ok: false, conflict: true, recordedOnServer: false };
        }
        const message = recordedReply(body, cid, retryOfMessageId);
        if (message && (retryOfMessageId || message.content === content.trim())) {
          sendRequests.current.delete(requestKey);
          dispatch({ type: "event", evt: { event: "OUTBOUND_MESSAGE", message } });
          setNotice({ conversationId: cid, messageId: message.messageId });
          return { ok: false, recordedOnServer: true, message };
        }
        setNotice("Xung đột khi gửi (409). Hãy kiểm tra lịch sử trước khi gửi lại.");
        return { ok: false, conflict: true, recordedOnServer: false };
      }
      if (isNetworkOrTimeoutError(e) || (e instanceof ApiError && e.status >= 500)) {
        try {
          const m = await api.listMessages(cid, { limit: 50 });
          dispatch(historyPage(cid, m));
        } catch {
          // Bỏ qua lỗi đồng bộ phụ khi thử lại tin nhắn
        }
        setUnconfirmedByConv((p) => ({
          ...p,
          [cid]:
            "Chưa xác nhận được kết quả gửi (tin có thể đã gửi tới khách). Vui lòng kiểm tra lịch sử trước khi gửi lại.",
        }));
        return { ok: false, networkUnconfirmed: true };
      }
      setNotice(e.message);
      return { ok: false, error: e.message };
    } finally {
      if (retryOfMessageId) {
        setRetryingMessageId(null);
      } else {
        setSendingByConv((p) => ({ ...p, [cid]: false }));
        setPendingOutgoingByConv((p) => {
          if (!p[cid]) return p;
          const copy = { ...p };
          delete copy[cid];
          return copy;
        });
      }
    }
  }, []);

  const clearUnconfirmed = useCallback((cid) => {
    for (const k of sendRequests.current.keys()) {
      if (k.startsWith(`[${JSON.stringify(cid)},`)) {
        sendRequests.current.delete(k);
      }
    }
    setUnconfirmedByConv((p) => {
      if (!p[cid]) return p;
      const copy = { ...p };
      delete copy[cid];
      return copy;
    });
  }, []);

  return {
    conversations: state.conversations,
    messages: state.messages,
    selectedId,
    nextToken,
    hasOlder: Boolean(cursor?.nextToken),
    realtime,
    listError,
    loadingConversations,
    loadingMessagesByConv,
    sendingByConv,
    pendingOutgoingByConv,
    retryingMessageId,
    assigningByConv,
    statusUpdatingByConv,
    unconfirmedByConv,
    clearUnconfirmed,
    notice: visibleNotice(notice, selectedId, state.messages),
    clearNotice: () => setNotice(""),
    toast,
    dismissToast,
    select,
    loadMore,
    loadOlder,
    setStatus,
    toggleUnread,
    assign,
    send,
    refresh,
  };
}
