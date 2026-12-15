import { CheckCircle2, NotebookPen, RotateCcw, UserCheck } from "lucide-react";
import { ChannelBadge, ChannelIcon, StatusIcon } from "../../components/ChannelBadge.jsx";
import {
  formatAgentShort,
  formatRelativeTime,
  formatWaitBadge,
  isAwaitingReply,
  splitHighlight,
} from "../../services/uiFormat.js";

const AVATAR_RING = {
  telegram:
    "bg-sky-50 text-sky-800 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-200 dark:ring-sky-400/30",
  shopee:
    "bg-orange-50 text-orange-800 ring-orange-600/20 dark:bg-orange-500/15 dark:text-orange-200 dark:ring-orange-400/30",
  zalo:
    "bg-blue-50 text-blue-800 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-200 dark:ring-blue-400/30",
  webchat:
    "bg-teal-50 text-teal-800 ring-teal-600/20 dark:bg-teal-500/15 dark:text-teal-200 dark:ring-teal-400/30",
};

function initials(name) {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function HighlightText({ text, query }) {
  if (!query) return text;
  const parts = splitHighlight(text, query);
  return parts.map((p, idx) =>
    p.match ? (
      <mark
        key={idx}
        className="rounded bg-amber-300/55 px-0.5 text-inherit dark:bg-amber-400/30"
      >
        {p.text}
      </mark>
    ) : (
      <span key={idx}>{p.text}</span>
    )
  );
}

export default function ConversationRow({
  conv,
  convMsgs,
  handoverNote,
  draftPreview,
  selected,
  searchQuery,
  nowMs,
  currentAgent,
  rowRef,
  onSelect,
  onQuickAssign,
  onQuickResolve,
  onQuickReopen,
}) {
  const ringCls = AVATAR_RING[conv.channel] || AVATAR_RING.webchat;
  const hasUnread = Number(conv.unreadCount) > 0;
  const canQuickClaim =
    (!conv.assignedAgent || conv.assignedAgent === "unassigned") &&
    Boolean(currentAgent);
  const canQuickResolve = conv.status !== "RESOLVED";
  const waitBadge = formatWaitBadge(conv, nowMs, convMsgs);
  const awaitingReply = isAwaitingReply(conv, convMsgs);

  const leftBarClass = selected
    ? "bg-[var(--accent-solid)]"
    : waitBadge?.urgent
      ? "bg-rose-600 dark:bg-rose-500"
      : waitBadge
        ? "bg-amber-500"
        : "bg-transparent";

  return (
    <li
      ref={rowRef}
      className={`group relative transition-colors duration-100 ${
        selected
          ? "bg-[var(--bg-surface-selected)]"
          : "hover:bg-[var(--bg-surface-hover)]"
      }`}
    >
      {/* Left 3px SLA / Selection Priority Indicator */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-2 left-0 w-[3px] rounded-r-full ${leftBarClass}`}
      />

      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        onClick={() => onSelect(conv)}
        className="flex w-full items-start gap-3 px-3.5 py-3 text-left focus:outline-none focus-visible:bg-[var(--bg-surface-selected)]"
      >
        {/* Avatar + Channel Jewel */}
        <div className="relative mt-0.5 shrink-0">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ring-1 ${ringCls}`}
          >
            {initials(conv.customerName)}
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--bg-surface)] bg-[var(--bg-surface)] shadow-xs">
            <ChannelIcon channel={conv.channel} className="h-2.5 w-2.5" />
          </span>
        </div>

        {/* 3 Clean Visual Layers */}
        <div className="min-w-0 flex-1">
          {/* Line 1: Customer Name + Relative Time */}
          <div className="flex items-center justify-between gap-2">
            <bdi
              className={`min-w-0 truncate text-[13.5px] leading-snug ${
                hasUnread
                  ? "font-bold text-[var(--text-primary)]"
                  : "font-semibold text-[var(--text-primary)]"
              }`}
            >
              <HighlightText text={conv.customerName} query={searchQuery} />
            </bdi>

            <span
              title={
                conv.lastMessageAt
                  ? new Date(conv.lastMessageAt).toLocaleString("vi-VN")
                  : ""
              }
              className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)] transition-opacity duration-100 [@media(hover:hover)]:group-hover:opacity-0 group-focus-within:opacity-0"
            >
              {formatRelativeTime(conv.lastMessageAt, nowMs)}
            </span>
          </div>

          {/* Line 2: Message Preview / Draft + SLA / Unread Signal */}
          <div className="mt-1 flex items-center justify-between gap-2">
            {draftPreview ? (
              <span className="min-w-0 truncate text-[12.5px] text-[var(--status-warn-text)]">
                <strong className="font-semibold">Nháp:</strong> {draftPreview}
              </span>
            ) : (
              <span
                className={`min-w-0 truncate text-[12.5px] ${
                  hasUnread
                    ? "font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <HighlightText text={conv.lastMessage} query={searchQuery} />
              </span>
            )}

            <div className="flex shrink-0 items-center gap-1.5">
              {awaitingReply && waitBadge ? (
                <span
                  title="Thời gian chờ từ câu hỏi đầu chưa được phản hồi"
                  className={`inline-flex items-center rounded-full border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums leading-none ${
                    waitBadge.urgent
                      ? "border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]"
                      : "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                  }`}
                >
                  {waitBadge.label}
                </span>
              ) : awaitingReply ? (
                <span
                  title="Khách vừa nhắn · đang chờ shop"
                  aria-label="Đang chờ phản hồi"
                  className="h-2 w-2 rounded-full bg-amber-500"
                />
              ) : null}

              {hasUnread && (
                <span
                  aria-label={`${conv.unreadCount} tin chưa đọc`}
                  className="rounded-full bg-[var(--accent-solid)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums leading-none text-white"
                >
                  {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                </span>
              )}
            </div>
          </div>

          {/* Line 3: Compact Channel Truth + Handover Note Indicator + Assignee */}
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex min-w-0 items-center gap-1.5">
              <ChannelBadge channel={conv.channel} compact />
              {handoverNote && (
                <span
                  title={`Ghi chú bàn giao: ${handoverNote}`}
                  aria-label="Có ghi chú bàn giao ca"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                >
                  <NotebookPen className="h-3 w-3" />
                </span>
              )}
            </div>

            <div
              title={
                conv.assignedAgent === "unassigned" || !conv.assignedAgent
                  ? "Chưa có nhân viên nhận"
                  : conv.assignedAgent
              }
              className="flex min-w-0 shrink-0 items-center gap-1 text-[var(--text-secondary)]"
            >
              <StatusIcon status={conv.status} className="h-3 w-3 shrink-0" />
              <span className="max-w-[92px] truncate font-medium">
                {conv.assignedAgent === "unassigned" || !conv.assignedAgent
                  ? "Chưa nhận"
                  : formatAgentShort(conv.assignedAgent)}
              </span>
            </div>
          </div>
        </div>
      </button>

      {/* Hover Quick Actions (Desktop hover-capable only — never sticks on touch!) */}
      <div className="pointer-events-none absolute right-3 top-2.5 hidden items-center gap-1 opacity-0 transition-opacity duration-100 [@media(hover:hover)]:flex [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
        {canQuickClaim && (
          <button
            type="button"
            aria-label={`Nhận ca ${conv.customerName}`}
            title="Nhận ca nhanh (C)"
            onClick={() => onQuickAssign?.(conv, currentAgent)}
            className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-xs transition-[background-color,transform] duration-100 hover:bg-[var(--accent-soft)] active:scale-[0.95]"
          >
            <UserCheck className="h-3.5 w-3.5" />
          </button>
        )}
        {canQuickResolve ? (
          <button
            type="button"
            aria-label={`Hoàn tất ca ${conv.customerName}`}
            title="Hoàn tất ca (E)"
            onClick={() => onQuickResolve?.(conv)}
            className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--status-ok-text)] shadow-xs transition-[background-color,transform] duration-100 hover:bg-[var(--status-ok-bg)] active:scale-[0.95]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
          </button>
        ) : (
          onQuickReopen && (
            <button
              type="button"
              aria-label={`Mở lại ca ${conv.customerName}`}
              title="Mở lại ca (E)"
              onClick={() => onQuickReopen(conv)}
              className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-xs transition-[background-color,transform] duration-100 hover:bg-[var(--accent-soft)] active:scale-[0.95]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )
        )}
      </div>
    </li>
  );
}
