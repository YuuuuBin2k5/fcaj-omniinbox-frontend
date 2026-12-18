import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  CornerUpLeft,
  Loader2,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { ChannelIcon, getChannelMeta } from "../../components/ChannelBadge.jsx";
import { formatAgentShort, splitHighlight } from "../../services/uiFormat.js";

function deliveryLabels(msg, conversationChannel) {
  const channel = getChannelMeta(msg.channel) ?? getChannelMeta(conversationChannel) ?? getChannelMeta(msg.deliveredVia);
  if (channel?.simulated || msg.deliveredVia === "simulator") {
    return {
      target: channel?.simulated ? `${channel.label} (mô phỏng)` : "kênh mô phỏng",
      sending: "Đang gửi tới kênh mô phỏng…",
      sent: "Đã ghi mô phỏng",
    };
  }
  if (channel) {
    const target = channel.label;
    return { target, sending: `Đang gửi tới ${target}…`, sent: `${target} đã nhận` };
  }
  return { target: "kênh này", sending: "Đang gửi…", sent: "Đã gửi" };
}

function senderInitials(name) {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function HighlightBody({ content, query, outbound }) {
  if (!query || !query.trim()) return content;
  return splitHighlight(content, query).map((part, idx) =>
    part.match ? (
      <mark
        key={idx}
        className={`rounded px-0.5 ${
          outbound
            ? "bg-amber-300 text-slate-950"
            : "bg-amber-300/65 text-slate-950 dark:bg-amber-400/35 dark:text-white"
        }`}
      >
        {part.text}
      </mark>
    ) : (
      <span key={idx}>{part.text}</span>
    )
  );
}

export default function MessageBubble({
  msg,
  conversationChannel,
  isGroupStart = true,
  isGroupEnd = true,
  highlightQuery = "",
  isRetrying,
  onRetry,
  onSyncStatus,
  onQuote,
}) {
  const [copied, setCopied] = useState(false);
  const out = msg.direction === "OUTBOUND";
  const failed = out && msg.status === "FAILED";
  const unknown = out && msg.status === "UNKNOWN";
  const sending = out && msg.status === "SENDING";
  const sent = out && msg.status === "SENT";
  const labels = out && deliveryLabels(msg, conversationChannel);
  const rawAgent = msg.agentId || msg.senderName || "";
  const timeText = msg.createdAt
    ? new Date(msg.createdAt).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  function copyContent() {
    void navigator.clipboard?.writeText(msg.content || "")?.catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  // Bo góc liên kết cho cụm tin nhắn cùng người gửi
  let bubbleCorners;
  if (out) {
    const topRight = isGroupStart ? "rounded-tr-[18px]" : "rounded-tr-[6px]";
    bubbleCorners = `${topRight} rounded-br-[6px] rounded-l-[18px]`;
  } else {
    const topLeft = isGroupStart ? "rounded-tl-[18px]" : "rounded-tl-[6px]";
    bubbleCorners = `${topLeft} rounded-bl-[6px] rounded-r-[18px]`;
  }

  const actionDock = (
    <div className="hidden shrink-0 items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 opacity-0 shadow-xs transition-opacity duration-100 [@media(hover:hover)]:flex [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100">
      {onQuote && (
        <button
          type="button"
          aria-label="Trích dẫn tin nhắn để trả lời"
          title="Trích dẫn trả lời"
          onClick={() => onQuote(msg)}
          className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <CornerUpLeft className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        type="button"
        aria-label="Sao chép nội dung tin nhắn"
        title="Sao chép"
        onClick={copyContent}
        className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );

  return (
    <div
      className={`group flex flex-col ${out ? "items-end" : "items-start"} ${
        isGroupStart ? "mt-4" : "mt-1"
      }`}
    >
      {/* Editorial Outside-Top Sender & Timestamp Row (keeps bubble clean & compact!) */}
      {isGroupStart && (
        <div
          className={`mb-1 flex items-center gap-2 text-[11.5px] text-[var(--text-muted)] ${
            out ? "pr-1" : "pl-9"
          }`}
        >
          <bdi
            title={out ? rawAgent : msg.senderName}
            className="max-w-[200px] truncate font-medium text-[var(--text-secondary)]"
          >
            {out ? `NV · ${formatAgentShort(rawAgent)}` : msg.senderName}
          </bdi>
          {timeText && (
            <span className="font-mono text-[11px] tabular-nums">
              {timeText}
            </span>
          )}
        </div>
      )}

      <div
        className={`flex w-full items-center gap-2 ${
          out ? "justify-end" : "justify-start"
        }`}
      >
        {/* Customer Avatar anchored to last bubble of cluster */}
        {!out &&
          (isGroupEnd ? (
            <div className="relative shrink-0 self-end">
              <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--text-secondary)] shadow-xs">
                {senderInitials(msg.senderName)}
              </div>
              {msg.channel && (
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[var(--bg-canvas)] bg-[var(--bg-surface)]">
                  <ChannelIcon channel={msg.channel} className="h-2.5 w-2.5" />
                </span>
              )}
            </div>
          ) : (
            <div className="w-7 shrink-0" aria-hidden="true" />
          ))}

        {/* Hover Action Dock left of outbound bubble */}
        {out && actionDock}

        {/* Clean Message Body */}
        <div
          className={`max-w-[min(62ch,82%)] px-3.5 py-2.5 text-[14px] leading-relaxed ${bubbleCorners} ${
            out
              ? failed
                ? "bubble-outbound ring-2 ring-rose-500/80"
                : unknown
                  ? "bubble-outbound ring-2 ring-amber-500/80"
                  : "bubble-outbound"
              : "border border-[var(--bubble-in-border)] bg-[var(--bubble-in-bg)] text-[var(--text-primary)] shadow-xs"
          }`}
        >
          <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            <HighlightBody
              content={msg.content}
              query={highlightQuery}
              outbound={out}
            />
          </div>
        </div>

        {/* Hover Action Dock right of inbound bubble */}
        {!out && actionDock}
      </div>

      {/* Honest Delivery Status below Outbound Bubble */}
      {out && sent && isGroupEnd && (
        <div className="mt-1 flex items-center gap-1.5 pr-1 text-[11px] font-medium text-[var(--text-muted)]">
          <Check
            className="h-3 w-3 shrink-0 text-[var(--status-ok-text)]"
            aria-hidden="true"
          />
          <span>{labels.sent}</span>
          {!isGroupStart && timeText && (
            <span className="font-mono tabular-nums">· {timeText}</span>
          )}
        </div>
      )}

      {out && sending && (
        <div className="mt-1 flex items-center gap-1.5 pr-1 text-[11px] font-medium text-[var(--text-muted)]">
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
          <span>{labels.sending}</span>
        </div>
      )}

      {failed && (
        <div
          role="alert"
          className="mt-1.5 flex max-w-[min(62ch,86%)] flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-1.5 text-xs text-[var(--status-danger-text)]"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span
              className="truncate font-medium"
              title={msg.errorDetail || "Gửi thất bại"}
            >
              Gửi thất bại{msg.errorDetail ? ` (${msg.errorDetail})` : ""}
            </span>
          </div>
          <button
            type="button"
            disabled={isRetrying}
            onClick={() => onRetry?.(msg)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--status-danger-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--status-danger-text)] transition hover:opacity-90 active:scale-[0.97] disabled:opacity-55"
          >
            <RotateCcw
              className={`h-3 w-3 ${isRetrying ? "animate-spin" : ""}`}
            />
            <span>{isRetrying ? "Đang thử lại…" : "Thử lại tin này"}</span>
          </button>
        </div>
      )}

      {unknown && (
        <div
          role="status"
          className="mt-1.5 flex max-w-[min(62ch,86%)] flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-1.5 text-xs text-[var(--status-warn-text)]"
        >
          <div className="flex min-w-0 items-start gap-1.5">
            <ShieldAlert
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span className="leading-snug">
              Chưa xác nhận được kết quả gửi qua {labels.target}.
              Hệ thống không tự gửi lại.
            </span>
          </div>
          {onSyncStatus && (
            <button
              type="button"
              onClick={() => onSyncStatus()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--status-warn-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--status-warn-text)] transition hover:opacity-90 active:scale-[0.97]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Tải lại trạng thái</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
