import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Inbox,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import { useInbox } from "../../hooks/useInbox.js";
import { getAgentName, USE_MOCK } from "../../services/auth.js";
import {
  clampSidebarWidth,
  formatWaitBadge,
  isAwaitingReply,
  resolveWaitingSince,
  sortConversationsByMode,
} from "../../services/uiFormat.js";
import {
  clearHandoverNote,
  loadAllHandoverNotes,
  notesForAgent,
  saveHandoverNote,
  subscribeHandoverNotes,
} from "../../services/handoverNotes.js";
import { seedSameNamePair } from "../../services/mockBackend.js";
import QaDiagnosticsBar from "./QaDiagnosticsBar.jsx";
import QueueSidebar from "./QueueSidebar.jsx";
import ThreadHeader from "./ThreadHeader.jsx";
import ChatTimeline from "./ChatTimeline.jsx";
import ComposerDock from "./ComposerDock.jsx";
import ContextInspector from "./ContextInspector.jsx";

const SIMULATED_CHANNELS = new Set(["shopee", "zalo", "webchat"]);

function inboxPrompt(inbox, visibleCount) {
  if (visibleCount) {
    return {
      title: "Chọn một ca hội thoại để bắt đầu xử lý",
      description: "Danh sách ưu tiên khách chờ lâu nhất lên đầu để tránh bỏ sót phản hồi trong ca trực.",
    };
  }
  if (inbox.loadingConversations) {
    return { title: "Đang tải danh sách hội thoại…", description: "" };
  }
  if (inbox.nextToken) {
    return {
      title: "Chưa thấy hội thoại trên trang này",
      description: "Chọn “Tải thêm hội thoại cũ hơn” trong danh sách bên trái để xem trang tiếp theo.",
    };
  }
  if (inbox.conversations.length) {
    return {
      title: "Không có hội thoại phù hợp",
      description: "Thử từ khóa khác hoặc xóa bộ lọc để xem lại các hội thoại đã tải.",
    };
  }
  return {
    title: "Hộp thư đang chờ tin nhắn đầu tiên",
    description: "Tin nhắn từ Telegram (kênh thật) và ba kênh mô phỏng sẽ xuất hiện theo thời gian thực ở cột bên trái.",
    empty: true,
  };
}

const CONFIGURED_AGENTS = (
  import.meta.env.VITE_AGENT_LIST ||
  "agent.minh@omniinbox.local,agent.lan@omniinbox.local"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export default function InboxView({
  active = true,
  onOpenSimulator,
  onConversationsChange,
  onActiveConvChange,
  externalSelectConv,
  onClearExternalSelect,
}) {
  const inbox = useInbox(active);
  const [search, setSearch] = useState("");
  const draftVersions = useRef({});
  const reduced = useReducedMotion();

  const [channel, setChannel] = useState("all");
  const [status, setStatus] = useState("all");
  const [queueScope, setQueueScope] = useState("all");
  const [sortBy, setSortBy] = useState("wait");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [awaitingOnly, setAwaitingOnly] = useState(false);

  const [sidebarWidth, setSidebarWidth] = useState(() =>
    clampSidebarWidth(
      typeof localStorage !== "undefined"
        ? localStorage.getItem("omni_sidebar_w")
        : 348
    )
  );
  const [resizingSidebar, setResizingSidebar] = useState(false);

  const [draftsByConv, setDraftsByConv] = useState({});
  const [composerMode, setComposerMode] = useState("reply");
  const [quotedMessage, setQuotedMessage] = useState(null);

  const [showQaTools, setShowQaTools] = useState(false);
  const [showInspector, setShowInspector] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : false
  );
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [failNextArmed, setFailNextArmed] = useState(
    () =>
      typeof localStorage !== "undefined" &&
      localStorage.getItem("omni_mock_fail_next") === "1"
  );

  // Handover Notes & Popover State
  const [localNotes, setHandoverNotes] = useState(() =>
    loadAllHandoverNotes()
  );
  const [handoverForm, setHandoverForm] = useState(null);
  const handoverOpen = Boolean(handoverForm && handoverForm.id === inbox.selectedId);
  const [handoverTarget, setHandoverTarget] = useState("");
  const [handoverDraft, setHandoverDraft] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const composerRef = useRef(null);
  const searchInputRef = useRef(null);
  const threadSearchInputRef = useRef(null);

  const currentAgent = getAgentName();
  const handoverNotes = useMemo(
    () => notesForAgent(localNotes, currentAgent),
    [localNotes, currentAgent]
  );

  useEffect(() => subscribeHandoverNotes(setHandoverNotes), []);

  useEffect(() => {
    if (inbox.toast?.text) {
      setLiveAnnouncement(inbox.toast.text);
    }
  }, [inbox.toast]);

  const filteredList = useMemo(() => {
    const filtered = inbox.conversations.filter((c) => {
      if (channel !== "all" && c.channel !== channel) return false;
      if (status !== "all" && c.status !== status) return false;
      if (unreadOnly && !(Number(c.unreadCount) > 0)) return false;
      if (awaitingOnly && !isAwaitingReply(c, inbox.messages[c.conversationId])) return false;
      if (queueScope === "mine" && c.assignedAgent !== currentAgent) return false;
      if (
        queueScope === "unassigned" &&
        c.assignedAgent &&
        c.assignedAgent !== "unassigned"
      ) {
        return false;
      }
      return true;
    });
    return sortConversationsByMode(filtered, sortBy, inbox.messages);
  }, [
    inbox.conversations,
    inbox.messages,
    channel,
    status,
    unreadOnly,
    awaitingOnly,
    queueScope,
    sortBy,
    currentAgent,
  ]);

  const q = search.trim().toLowerCase();
  const list = useMemo(() => q
    ? filteredList.filter((c) =>
        [c.customerName, c.customerId, c.lastMessage].some((value) =>
          (value || "").toLowerCase().includes(q)
        )
      )
    : filteredList, [filteredList, q]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1280px)");
    const syncInspector = () => setShowInspector(desktop.matches);
    desktop.addEventListener("change", syncInspector);
    return () => desktop.removeEventListener("change", syncInspector);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("omni_sidebar_w", String(sidebarWidth));
    } catch {
      // Bỏ qua lỗi khi không truy cập được bộ nhớ cục bộ
    }
  }, [sidebarWidth]);

  useEffect(() => {
    setThreadSearch("");
    setThreadSearchOpen(false);
    setHandoverForm(null);
    setQuotedMessage(null);
    setComposerMode("reply");
  }, [inbox.selectedId]);

  useEffect(() => {
    if (!resizingSidebar) return undefined;
    const onMove = (e) => setSidebarWidth(clampSidebarWidth(e.clientX - 56));
    const onUp = () => setResizingSidebar(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [resizingSidebar]);

  useEffect(() => {
    onConversationsChange?.(inbox.conversations);
  }, [inbox.conversations, onConversationsChange]);

  useEffect(() => {
    if (externalSelectConv) {
      inbox.select(externalSelectConv);
      onClearExternalSelect?.();
    }
  }, [externalSelectConv, inbox.select, onClearExternalSelect]);

  const conv =
    inbox.conversations.find((c) => c.conversationId === inbox.selectedId) ||
    null;
  const prompt = inboxPrompt(inbox, list.length);
  const msgs = (conv && inbox.messages[conv.conversationId]) || [];
  const activeHandoverNote = conv
    ? handoverNotes[conv.conversationId] || null
    : null;

  useEffect(() => {
    onActiveConvChange?.(Boolean(conv));
  }, [conv, onActiveConvChange]);

  const agentOptions = useMemo(() => {
    const set = new Set(
      [currentAgent, ...CONFIGURED_AGENTS, conv?.assignedAgent].filter(
        (a) => a && a !== "unassigned"
      )
    );
    return Array.from(set);
  }, [currentAgent, conv?.assignedAgent]);

  function openHandoverPopover() {
    if (!conv) return;
    const otherPeer =
      agentOptions.find((a) => a !== currentAgent && a !== conv.assignedAgent) ||
      "unassigned";
    setHandoverTarget(otherPeer);
    setHandoverDraft(activeHandoverNote?.note || "");
    setHandoverForm(handoverOpen ? null : { id: conv.conversationId });
  }

  function handleSaveNote(noteContent) {
    if (!conv) return;
    const trimmed = String(noteContent || "").trim();
    if (!trimmed) {
      setHandoverNotes(clearHandoverNote(conv.conversationId));
      setLiveAnnouncement("Đã xóa ghi chú bàn giao ca");
      return;
    }
    setHandoverNotes(
      saveHandoverNote(conv.conversationId, {
        note: trimmed,
        author: currentAgent || "agent",
        targetAgent: conv.assignedAgent || "unassigned",
      })
    );
    setLiveAnnouncement("Đã lưu ghi chú trên trình duyệt này");
  }

  function handleClearNote() {
    if (!conv) return;
    setHandoverNotes(clearHandoverNote(conv.conversationId));
    setLiveAnnouncement("Đã xóa ghi chú bàn giao ca");
  }

  async function submitHandover(e) {
    e.preventDefault();
    if (!conv || !handoverTarget || inbox.assigningByConv[conv.conversationId]) return;
    if (handoverTarget !== conv.assignedAgent && !(await inbox.assign(conv, handoverTarget))) return;
    const nextNote = handoverDraft.trim();
    if (nextNote) {
      setHandoverNotes(
        saveHandoverNote(conv.conversationId, {
          note: nextNote,
          author: currentAgent || "agent",
          targetAgent: handoverTarget,
        })
      );
      setLiveAnnouncement("Đã cập nhật ghi chú bàn giao ca");
    }
    // Một yêu cầu chậm chỉ được đóng đúng form đã gửi.
    setHandoverForm((current) => current === handoverForm ? null : current);
  }

  // Keyboard shortcuts: J/K navigate, R focus composer, / search, E resolve/reopen, C claim, H handover, I inspector
  useEffect(() => {
    if (!active) return undefined;
    function onKey(e) {
      if (handoverOpen || document.querySelector('[role="dialog"]')) return;
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if ((k === "j" || k === "k") && list.length > 0) {
        e.preventDefault();
        const curIdx = list.findIndex(
          (c) => c.conversationId === inbox.selectedId
        );
        const nextIdx =
          k === "j"
            ? curIdx < 0
              ? 0
              : Math.min(list.length - 1, curIdx + 1)
            : curIdx <= 0
              ? 0
              : curIdx - 1;
        inbox.select(list[nextIdx]);
      } else if (k === "r" && conv) {
        e.preventDefault();
        setComposerMode("reply");
        composerRef.current?.focus();
      } else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (k === "e" && conv) {
        e.preventDefault();
        inbox.setStatus(conv, conv.status === "RESOLVED" ? "OPEN" : "RESOLVED");
      } else if (
        k === "c" &&
        conv &&
        (!conv.assignedAgent || conv.assignedAgent === "unassigned") &&
        currentAgent
      ) {
        e.preventDefault();
        inbox.assign(conv, currentAgent);
      } else if (k === "h" && conv) {
        e.preventDefault();
        openHandoverPopover();
      } else if (k === "i" && conv) {
        e.preventDefault();
        setShowInspector((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    active,
    handoverOpen,
    list,
    conv,
    currentAgent,
    inbox.selectedId,
    inbox.select,
    inbox.setStatus,
    inbox.assign,
    agentOptions,
    activeHandoverNote,
  ]);

  const setDraft = (convId, value) => {
    draftVersions.current[convId] = (draftVersions.current[convId] || 0) + 1;
    setDraftsByConv((p) => ({ ...p, [convId]: value }));
  };

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await inbox.refresh();
    } finally {
      setRefreshing(false);
    }
  }

  function toggleFailNext() {
    const next = !failNextArmed;
    if (next) localStorage.setItem("omni_mock_fail_next", "1");
    else localStorage.removeItem("omni_mock_fail_next");
    setFailNextArmed(next);
  }

  async function handleSend(targetConv, content, retryOfMessageId) {
    const id = targetConv.conversationId;
    const version = draftVersions.current[id];
    const res = await inbox.send(targetConv, content, retryOfMessageId);
    if (!retryOfMessageId && res?.recordedOnServer &&
        version === draftVersions.current[id]) {
      setDraft(id, "");
      setQuotedMessage((current) => current === quotedMessage ? null : current);
    }
    if (typeof localStorage !== "undefined") {
      setFailNextArmed(localStorage.getItem("omni_mock_fail_next") === "1");
    }
    return res;
  }

  const isConflictNotice = Boolean(inbox.notice && inbox.notice.includes("409"));
  const isUnassigned =
    !conv?.assignedAgent || conv.assignedAgent === "unassigned";
  const isMine = Boolean(
    conv && currentAgent && conv.assignedAgent === currentAgent
  );
  const isOwnedByPeer = Boolean(conv && !isUnassigned && !isMine);
  const convWaitBadge = conv ? formatWaitBadge(conv, Date.now(), msgs) : null;
  const waitingSinceMs = conv ? resolveWaitingSince(conv, msgs) : null;
  const convAwaiting = conv ? isAwaitingReply(conv, msgs) : false;
  const isRealtimeDegraded =
    inbox.realtime === "reconnecting" || inbox.realtime === "connecting";

  const sanitizedConvJson = conv
    ? JSON.stringify(
        {
          conversationId: conv.conversationId,
          channel: conv.channel,
          customerId: conv.customerId,
          customerName: conv.customerName,
          status: conv.status,
          assignedAgent: conv.assignedAgent,
          unreadCount: conv.unreadCount ?? 0,
          lastMessage: conv.lastMessage,
          lastMessageAt: conv.lastMessageAt,
          waitingSince: waitingSinceMs
            ? new Date(waitingSinceMs).toISOString()
            : null,
          deliveredVia: SIMULATED_CHANNELS.has(conv.channel)
            ? "simulator"
            : "telegram",
        },
        null,
        2
      )
    : "";

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Polite Screen-Reader Live Region */}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {liveAnnouncement}
        </div>

        {inbox.listError && (
          <div role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-800">
            Không tải được danh sách hội thoại.{" "}
            <button type="button" onClick={inbox.refresh} className="font-semibold underline">
              Thử lại
            </button>
          </div>
        )}
        <QaDiagnosticsBar
          open={showQaTools}
          failNextArmed={failNextArmed}
          onToggleFailNext={toggleFailNext}
          onRefresh={inbox.refresh}
        />

        <div
          className="flex min-h-0 flex-1"
          style={{ "--sidebar-w": `${sidebarWidth}px` }}
        >
          {/* Left Queue Pane */}
          <aside
            className={`${
              conv ? "hidden md:block" : "block w-full"
            } shrink-0 border-r border-[var(--border-subtle)] md:w-[316px] lg:w-[var(--sidebar-w)]`}
          >
            <QueueSidebar
              allConversations={inbox.conversations}
              visibleList={list}
              search={search}
              setSearch={setSearch}
              listError={inbox.listError}
              messagesByConv={inbox.messages}
              handoverNotes={handoverNotes}
              selectedId={inbox.selectedId}
              channel={channel}
              status={status}
              queueScope={queueScope}
              sortBy={sortBy}
              unreadOnly={unreadOnly}
              awaitingOnly={awaitingOnly}
              currentAgent={currentAgent}
              realtime={inbox.realtime}
              nextToken={inbox.nextToken}
              loading={inbox.loadingConversations}
              showQaTools={showQaTools}
              refreshing={refreshing}
              draftsByConv={draftsByConv}
              searchInputRef={searchInputRef}
              onToggleQaTools={() => setShowQaTools((v) => !v)}
              onToggleUnreadOnly={() => setUnreadOnly((v) => !v)}
              onToggleAwaitingOnly={() => setAwaitingOnly((v) => !v)}
              onSortByChange={setSortBy}
              onRefresh={handleRefresh}
              onChannelChange={setChannel}
              onStatusChange={setStatus}
              onQueueScopeChange={setQueueScope}
              onResetFilters={() => {
                setChannel("all");
                setStatus("all");
                setQueueScope("all");
                setUnreadOnly(false);
                setAwaitingOnly(false);
              }}
              onQuickAssign={(c, ag) => inbox.assign(c, ag)}
              onQuickResolve={(c) => inbox.setStatus(c, "RESOLVED")}
              onQuickReopen={(c) => inbox.setStatus(c, "OPEN")}
              onSelect={inbox.select}
              onLoadMore={inbox.loadMore}
            />
          </aside>

          {/* Draggable Pane Resize Handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Kéo thay đổi độ rộng danh sách hội thoại"
            title="Kéo chỉnh độ rộng · Double-click đặt lại"
            onPointerDown={() => setResizingSidebar(true)}
            onDoubleClick={() => setSidebarWidth(348)}
            className="group hidden w-1 shrink-0 cursor-col-resize items-center justify-center bg-transparent transition-colors hover:bg-blue-600/15 lg:flex"
          >
            <span className="h-8 w-[1.5px] rounded-full bg-[var(--border-strong)] opacity-0 transition-opacity group-hover:bg-[var(--accent-solid)] group-hover:opacity-100" />
          </div>

          {/* Center Chat Stage + Right Context Inspector */}
          <main
            className={`${
              conv ? "flex" : "hidden md:flex"
            } relative min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]`}
          >
            {/* Realtime Reconnecting / Offline Banner */}
            {isRealtimeDegraded && !USE_MOCK && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 border-b border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-1.5 text-xs text-[var(--status-warn-text)]"
              >
                <div className="flex items-center gap-2">
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Đang kết nối lại kênh thời gian thực · Bản nháp vẫn được giữ
                    nguyên.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--status-warn-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-semibold"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
                  />
                  Đồng bộ ngay
                </button>
              </div>
            )}

            {!conv ? !inbox.listError && (
              /* Clean Architectural Empty State */
              <div className="dot-canvas relative flex flex-1 items-center justify-center p-6">
                <div className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 text-center shadow-xs">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <Inbox className="h-5 w-5 text-[var(--accent-text)]" />
                  </div>
                  <h1 className="mt-4 text-base font-bold tracking-tight text-[var(--text-primary)]">
                    {prompt.title}
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {prompt.description}
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-2 text-left text-xs">
                    {[
                      ["J / K", "Chuyển ca"],
                      ["C", "Nhận ca"],
                      ["H", "Bàn giao ca"],
                      ["E", "Hoàn tất / Mở lại"],
                    ].map(([keyName, label]) => (
                      <div
                        key={keyName}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                      >
                        <span className="text-[var(--text-secondary)]">
                          {label}
                        </span>
                        <kbd className="kbd-cap rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                          {keyName}
                        </kbd>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {list.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => inbox.select(list[0])}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-100 hover:bg-[var(--accent-solid-hover)] active:scale-[0.97]"
                      >
                        <span>Mở ca ưu tiên đầu tiên</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      USE_MOCK && prompt.empty && (
                        <>
                          <button
                            type="button"
                            onClick={onOpenSimulator}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-100 hover:bg-[var(--accent-solid-hover)] active:scale-[0.97]"
                          >
                            <FlaskConical className="h-3.5 w-3.5" />
                            <span>Mở Simulator tạo tin thử</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              seedSameNamePair();
                              inbox.refresh();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Tạo 2 khách trùng tên</span>
                          </button>
                        </>
                      )
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <ThreadHeader
                  conv={conv}
                  msgs={msgs}
                  currentAgent={currentAgent}
                  waitBadge={convWaitBadge}
                  activeHandoverNote={activeHandoverNote}
                  isUnassigned={isUnassigned}
                  isMine={isMine}
                  isOwnedByPeer={isOwnedByPeer}
                  statusUpdating={Boolean(
                    inbox.statusUpdatingByConv[conv.conversationId]
                  )}
                  assigning={Boolean(inbox.assigningByConv[conv.conversationId])}
                  agentOptions={agentOptions}
                  handoverOpen={handoverOpen}
                  handoverTarget={handoverTarget}
                  handoverDraft={handoverDraft}
                  threadSearchOpen={threadSearchOpen}
                  threadSearch={threadSearch}
                  threadSearchInputRef={threadSearchInputRef}
                  showInspector={showInspector}
                  onBackToQueue={() => inbox.select(null)}
                  onStatusChange={(val) => inbox.setStatus(conv, val)}
                  onClaim={() => inbox.assign(conv, currentAgent)}
                  onTakeOver={() => inbox.assign(conv, currentAgent)}
                  onOpenHandover={openHandoverPopover}
                  onCloseHandover={() => setHandoverForm(null)}
                  onHandoverTargetChange={setHandoverTarget}
                  onHandoverDraftChange={setHandoverDraft}
                  onSubmitHandover={submitHandover}
                  onToggleThreadSearch={() => {
                    setThreadSearchOpen((v) => {
                      const next = !v;
                      if (next) {
                        setTimeout(
                          () => threadSearchInputRef.current?.focus(),
                          20
                        );
                      } else {
                        setThreadSearch("");
                      }
                      return next;
                    });
                  }}
                  onThreadSearchChange={setThreadSearch}
                  onCloseThreadSearch={() => {
                    setThreadSearch("");
                    setThreadSearchOpen(false);
                  }}
                  onToggleInspector={() => setShowInspector((v) => !v)}
                  onEditHandoverInComposer={() => {
                    setComposerMode("note");
                    setTimeout(() => composerRef.current?.focus(), 20);
                  }}
                />

                <div className="relative flex min-h-0 flex-1">
                  {/* Floating Conflict / Error Notice */}
                  <AnimatePresence>
                    {inbox.notice && (
                      <motion.div
                        role="alert"
                        initial={
                          reduced ? { opacity: 1 } : { opacity: 0, y: -8, scale: 0.98 }
                        }
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={
                          reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }
                        }
                        transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                        className={`popover-surface absolute left-1/2 top-3 z-30 flex w-[92%] max-w-lg -translate-x-1/2 items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                          isConflictNotice
                            ? "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                            : "border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]"
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          {isConflictNotice ? (
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          )}
                          <span className="font-medium leading-snug">
                            {inbox.notice}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="Đóng cảnh báo"
                          className="shrink-0 rounded-md p-1 opacity-75 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                          onClick={inbox.clearNotice}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Active Chat Column */}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <ChatTimeline
                      conv={conv}
                      convId={conv.conversationId}
                      messages={msgs}
                      loading={Boolean(
                        inbox.loadingMessagesByConv[conv.conversationId]
                      )}
                      pendingOutgoing={
                        inbox.pendingOutgoingByConv[conv.conversationId]
                      }
                      searchQuery={threadSearchOpen ? threadSearch : ""}
                      hasOlder={inbox.hasOlder}
                      retryingMessageId={inbox.retryingMessageId}
                      onLoadOlder={inbox.loadOlder}
                      onRetry={(msg) =>
                        handleSend(conv, msg.content, msg.messageId)
                      }
                      onSyncStatus={handleRefresh}
                      onQuoteMessage={(msg) => {
                        setQuotedMessage(msg);
                        setComposerMode("reply");
                        setTimeout(() => composerRef.current?.focus(), 20);
                      }}
                    />

                    <ComposerDock
                      key={conv.conversationId}
                      conv={conv}
                      mode={composerMode}
                      onModeChange={setComposerMode}
                      handoverNote={activeHandoverNote}
                      onSaveInternalNote={handleSaveNote}
                      onClearInternalNote={handleClearNote}
                      quotedMessage={quotedMessage}
                      onClearQuote={() => setQuotedMessage(null)}
                      textareaRef={composerRef}
                      draft={draftsByConv[conv.conversationId] ?? ""}
                      onDraftChange={(val) =>
                        setDraft(conv.conversationId, val)
                      }
                      sending={Boolean(inbox.sendingByConv[conv.conversationId])}
                      unconfirmedNotice={
                        inbox.unconfirmedByConv[conv.conversationId]
                      }
                      onClearUnconfirmed={() =>
                        inbox.clearUnconfirmed(conv.conversationId)
                      }
                      onReopen={() => inbox.setStatus(conv, "OPEN")}
                      onTakeOver={
                        currentAgent
                          ? () => inbox.assign(conv, currentAgent)
                          : undefined
                      }
                      onSend={handleSend}
                    />
                  </div>

                  {/* Right Context Inspector & Mobile Drawer */}
                  <ContextInspector
                    open={showInspector}
                    conv={conv}
                    msgsCount={msgs.length}
                    realtime={inbox.realtime}
                    waitBadge={convWaitBadge}
                    waitingSinceMs={waitingSinceMs}
                    convAwaiting={convAwaiting}
                    isUnassigned={isUnassigned}
                    activeHandoverNote={activeHandoverNote}
                    sanitizedConvJson={sanitizedConvJson}
                    onClose={() => setShowInspector(false)}
                    onSaveNote={handleSaveNote}
                    onClearNote={handleClearNote}
                    onToggleUnread={() => inbox.toggleUnread(conv)}
                    onOpenSimulator={onOpenSimulator}
                  />
                </div>
              </>
            )}
          </main>
        </div>

        {/* Action Toast with Optional Undo */}
        <AnimatePresence>
          {inbox.toast && (
            <motion.div
              initial={
                reduced ? { opacity: 1 } : { opacity: 0, y: -8, scale: 0.97 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className="popover-surface fixed right-4 top-[60px] z-50 flex max-w-[92vw] items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-primary)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-ok-text)]" />
              <span className="font-medium">{inbox.toast.text}</span>
              {inbox.toast.undoLabel && inbox.toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    const fn = inbox.toast.onUndo;
                    inbox.dismissToast();
                    fn();
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  {inbox.toast.undoLabel}
                </button>
              )}
              <button
                type="button"
                aria-label="Đóng thông báo nhanh"
                onClick={inbox.dismissToast}
                className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
