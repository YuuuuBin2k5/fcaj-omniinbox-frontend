import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownWideNarrow,
  Clock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { isAwaitingReply } from "../../services/uiFormat.js";
import QueueFilterPopover, {
  CHANNEL_OPTIONS,
  STATUS_OPTIONS_FILTER,
} from "./QueueFilterPopover.jsx";
import ConversationRow from "./ConversationRow.jsx";

const QUEUE_SCOPES = [
  { id: "all", label: "Tất cả" },
  { id: "mine", label: "Của tôi" },
  { id: "unassigned", label: "Chưa nhận" },
];

const REALTIME_META = {
  connected: {
    label: "Trực tuyến",
    dot: "bg-emerald-500",
    text: "text-[var(--status-ok-text)]",
  },
  connecting: {
    label: "Đang nối…",
    dot: "bg-amber-500 animate-pulse",
    text: "text-[var(--status-warn-text)]",
  },
  reconnecting: {
    label: "Kết nối lại…",
    dot: "bg-amber-500 animate-pulse",
    text: "text-[var(--status-warn-text)]",
  },
  mock: {
    label: "Mock",
    dot: "bg-amber-500",
    text: "text-[var(--status-warn-text)]",
  },
};

function LoadMore({ onLoadMore }) {
  const [state, setState] = useState("idle");

  async function load() {
    setState("loading");
    try {
      await onLoadMore();
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <>
      {state === "error" && (
        <p role="alert" className="px-4 py-2 text-center text-xs text-[var(--text-secondary)]">
          Không tải được trang tiếp theo. Hãy thử lại.
        </p>
      )}
      <button
        type="button"
        className="w-full border-t border-[var(--border-subtle)] p-2.5 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-55"
        onClick={load}
        disabled={state === "loading"}
      >
        {state === "loading" ? "Đang tải thêm hội thoại…" : "Tải thêm hội thoại cũ hơn"}
      </button>
    </>
  );
}

export default function QueueSidebar({
  allConversations,
  visibleList,
  search,
  setSearch,
  listError,
  messagesByConv = {},
  handoverNotes = {},
  selectedId,
  channel,
  status,
  queueScope = "all",
  sortBy = "wait",
  unreadOnly = false,
  awaitingOnly = false,
  currentAgent = "",
  realtime,
  nextToken,
  loading = false,
  showQaTools,
  refreshing = false,
  draftsByConv = {},
  searchInputRef,
  onToggleQaTools,
  onToggleUnreadOnly,
  onToggleAwaitingOnly,
  onSortByChange,
  onRefresh,
  onChannelChange,
  onStatusChange,
  onQueueScopeChange,
  onResetFilters,
  onQuickAssign,
  onQuickResolve,
  onQuickReopen,
  onSelect,
  onLoadMore,
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const rowRefs = useRef({});

  const rt = REALTIME_META[realtime] || {
    label: realtime || "Ngoại tuyến",
    dot: "bg-slate-400",
    text: "text-[var(--text-muted)]",
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const el = rowRefs.current[selectedId];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);

  const trimmedSearch = search.trim();

  const unreadConvCount = allConversations.filter(
    (c) => Number(c.unreadCount) > 0
  ).length;
  const awaitingConvCount = allConversations.filter((c) =>
    isAwaitingReply(c, messagesByConv[c.conversationId])
  ).length;

  const statusCounts = {
    all: allConversations.length,
    OPEN: allConversations.filter((c) => c.status === "OPEN").length,
    IN_PROGRESS: allConversations.filter((c) => c.status === "IN_PROGRESS")
      .length,
    RESOLVED: allConversations.filter((c) => c.status === "RESOLVED").length,
  };

  const scopeCounts = {
    all: allConversations.length,
    mine: currentAgent
      ? allConversations.filter((c) => c.assignedAgent === currentAgent).length
      : 0,
    unassigned: allConversations.filter(
      (c) => !c.assignedAgent || c.assignedAgent === "unassigned"
    ).length,
  };

  const activePopoverFilterCount =
    (channel !== "all" ? 1 : 0) +
    (status !== "all" ? 1 : 0) +
    (unreadOnly ? 1 : 0);

  const hasAnyActiveFilter = Boolean(
    trimmedSearch ||
      activePopoverFilterCount > 0 ||
      queueScope !== "all" ||
      awaitingOnly
  );

  const activeChannelLabel =
    CHANNEL_OPTIONS.find((o) => o.id === channel)?.short || channel;
  const activeStatusLabel =
    STATUS_OPTIONS_FILTER.find((o) => o.id === status)?.label || status;

  return (
    <div className="flex h-full flex-col bg-[var(--bg-surface)]">
      {/* Zone 1: Clean 52px Queue Header */}
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-[14px] font-bold tracking-tight text-[var(--text-primary)]">
            Hộp thư
          </h2>
          <span
            title={
              nextToken
                ? `Đang hiển thị ${allConversations.length} ca mới nhất`
                : `${allConversations.length} ca hội thoại`
            }
            className="shrink-0 rounded-md bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]"
          >
            {nextToken ? `${allConversations.length}+` : allConversations.length}
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium ${rt.text}`}
            title={`Trạng thái thời gian thực: ${rt.label}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${rt.dot}`}
              aria-hidden="true"
            />
            <span>{rt.label}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Đồng bộ danh sách hội thoại"
            title="Đồng bộ danh sách"
            onClick={onRefresh}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-[background-color,color,transform] duration-100 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] active:scale-[0.97]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            aria-label="Công cụ QA và độ trễ"
            aria-pressed={showQaTools}
            title="Công cụ QA và đo độ trễ"
            onClick={onToggleQaTools}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-[background-color,color,transform] duration-100 active:scale-[0.97] ${
              showQaTools
                ? "bg-[var(--accent-solid)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Zone 2: Ultra-Clean 2-Tier Triage Bar (replaces old 5-row chip wall) */}
      <div className="space-y-2.5 border-b border-[var(--border-subtle)] px-3 py-2.5">
        {/* Tier 1: Search Input + Filter Popover Trigger */}
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              ref={searchInputRef}
              aria-label="Tìm tên khách, mã khách hoặc nội dung"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm khách, mã đơn…"
              className="h-8.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-8 pr-7 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] transition-colors duration-100 focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-xs"
            />
            {search ? (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="kbd-cap pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                /
              </kbd>
            )}
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              aria-label="Bộ lọc kênh và trạng thái"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((v) => !v)}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-100 active:scale-[0.97] ${
                filterOpen || activePopoverFilterCount > 0
                  ? "border-[var(--accent-solid)] bg-[var(--bg-surface-selected)] text-[var(--accent-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Lọc</span>
              {activePopoverFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-solid)] px-1 font-mono text-[10px] font-bold tabular-nums text-white">
                  {activePopoverFilterCount}
                </span>
              )}
            </button>

            <QueueFilterPopover
              open={filterOpen}
              onClose={() => setFilterOpen(false)}
              channel={channel}
              status={status}
              unreadOnly={unreadOnly}
              statusCounts={statusCounts}
              unreadConvCount={unreadConvCount}
              onChannelChange={onChannelChange}
              onStatusChange={onStatusChange}
              onToggleUnreadOnly={onToggleUnreadOnly}
              onResetFilters={() => {
                onChannelChange("all");
                onStatusChange("all");
                if (unreadOnly) onToggleUnreadOnly?.();
              }}
            />
          </div>
        </div>

        {/* Tier 2: Owner Scope Segmented Control (concentric 10px outer / 6px inner) */}
        <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-[var(--bg-surface-subtle)] p-1">
          {QUEUE_SCOPES.map((s) => {
            const active = queueScope === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => onQueueScopeChange?.(s.id)}
                className={`flex items-center justify-center gap-1 rounded-[6px] py-1 text-xs font-medium ${
                  active
                    ? "bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span className="truncate">{s.label}</span>
                <span className="font-mono text-[10.5px] tabular-nums opacity-70">
                  {scopeCounts[s.id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Slim Triage Utility Row: Awaiting Shop + SLA Sort */}
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          {onToggleAwaitingOnly && (
            <button
              type="button"
              aria-pressed={awaitingOnly}
              disabled={!awaitingOnly && awaitingConvCount === 0}
              onClick={onToggleAwaitingOnly}
              title="Chỉ hiện ca khách đang chờ phản hồi"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium disabled:opacity-45 ${
                awaitingOnly
                  ? "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] font-semibold text-[var(--status-warn-text)]"
                  : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>Chờ shop</span>
              <span className="font-mono text-[11px] tabular-nums">
                {awaitingConvCount}
              </span>
            </button>
          )}

          {onSortByChange && (
            <button
              type="button"
              aria-pressed={sortBy === "wait"}
              onClick={() => onSortByChange(sortBy === "wait" ? "recent" : "wait")}
              title="Đổi thứ tự sắp xếp giữa Chờ lâu nhất và Mới nhất"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${
                sortBy === "wait"
                  ? "bg-[var(--bg-surface-selected)] font-semibold text-[var(--accent-text)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
              }`}
            >
              <ArrowDownWideNarrow className="h-3.5 w-3.5 shrink-0" />
              <span>{sortBy === "wait" ? "Chờ lâu nhất" : "Mới nhất"}</span>
            </button>
          )}
        </div>

        {/* Active Popover Filters Strip (appears ONLY when filters are active) */}
        {activePopoverFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {channel !== "all" && (
              <button
                type="button"
                onClick={() => onChannelChange("all")}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-solid)]/30 bg-[var(--bg-surface-selected)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-text)]"
              >
                <span>Kênh: {activeChannelLabel}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            {status !== "all" && (
              <button
                type="button"
                onClick={() => onStatusChange("all")}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
              >
                <span>{activeStatusLabel}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            {unreadOnly && (
              <button
                type="button"
                onClick={onToggleUnreadOnly}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-danger-text)]"
              >
                <span>Chưa đọc</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Zone 3: Scrollable Conversation List */}
      <div className="gutter-stable flex-1 overflow-y-auto overscroll-contain">
        {loading && allConversations.length === 0 ? (
          <div
            aria-label="Đang tải danh sách hội thoại"
            className="divide-y divide-[var(--border-subtle)]"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-start gap-3 px-3.5 py-3">
                <div className="skeleton-shimmer h-9 w-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div className="skeleton-shimmer h-3.5 w-28 rounded-md" />
                    <div className="skeleton-shimmer h-3 w-10 rounded-md" />
                  </div>
                  <div className="skeleton-shimmer h-3 w-4/5 rounded-md" />
                  <div className="flex items-center justify-between gap-4">
                    <div className="skeleton-shimmer h-4 w-20 rounded-md" />
                    <div className="skeleton-shimmer h-3 w-16 rounded-md" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : visibleList.length === 0 ? !listError && (
          <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
            {nextToken ? (
              <output className="block">
                {allConversations.length
                  ? `Chưa thấy ca phù hợp trong ${allConversations.length} hội thoại đã tải.`
                  : "Vẫn còn trang để kiểm tra."}
              </output>
            ) : (
              <div className="space-y-2.5">
                <p className="font-semibold text-[var(--text-primary)]">
                  {allConversations.length || hasAnyActiveFilter
                    ? "Không có hội thoại phù hợp"
                    : "Chưa có hội thoại nào."}
                </p>
                {trimmedSearch && (
                  <p className="text-[var(--text-muted)]">
                    Không tìm thấy kết quả cho “{trimmedSearch}”.
                  </p>
                )}
                {hasAnyActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      onResetFilters?.();
                    }}
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    Xóa toàn bộ bộ lọc
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {visibleList.map((conv) => (
              <ConversationRow
                key={conv.conversationId}
                conv={conv}
                convMsgs={messagesByConv[conv.conversationId] || null}
                handoverNote={handoverNotes[conv.conversationId]?.note || ""}
                draftPreview={(draftsByConv[conv.conversationId] || "").trim()}
                selected={conv.conversationId === selectedId}
                searchQuery={trimmedSearch}
                nowMs={nowMs}
                currentAgent={currentAgent}
                rowRef={(el) => {
                  rowRefs.current[conv.conversationId] = el;
                }}
                onSelect={onSelect}
                onQuickAssign={onQuickAssign}
                onQuickResolve={onQuickResolve}
                onQuickReopen={onQuickReopen}
              />
            ))}
          </ul>
        )}

        {nextToken && !listError && !loading && (
          <LoadMore onLoadMore={onLoadMore} />
        )}
      </div>
    </div>
  );
}
