import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDown, Loader2 } from "lucide-react";
import { groupMessages } from "../../services/messageGrouping.js";
import { visiblePendingReply } from "../../services/reply.js";
import { ChannelBadge, ChannelIcon } from "../../components/ChannelBadge.jsx";
import MessageBubble from "./MessageBubble.jsx";

function originInitials(name) {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ChatTimeline({
  conv,
  convId,
  messages,
  loading = false,
  pendingOutgoing: pending = null,
  searchQuery = "",
  hasOlder,
  retryingMessageId,
  onLoadOlder,
  onRetry,
  onSyncStatus,
  onQuoteMessage,
}) {
  const containerRef = useRef(null);
  const nearBottomRef = useRef(true);
  const prevLenRef = useRef(0);
  const prevConvRef = useRef(null);
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const [firstNewMessageId, setFirstNewMessageId] = useState(null);
  const [farFromBottom, setFarFromBottom] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const reduced = useReducedMotion();

  const grouped = useMemo(() => groupMessages(messages), [messages]);
  const pendingOutgoing = visiblePendingReply(pending, messages);

  function handleScroll() {
    const el = containerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance <= 80;
    nearBottomRef.current = near;
    setFarFromBottom(distance > 280);
    if (near) {
      setHasNewBelow(false);
    }
  }

  function scrollToBottom() {
    const el = containerRef.current;
    if (!el) return;
    if (typeof el.scrollTo === "function") {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: reduced ? "auto" : "smooth",
      });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    nearBottomRef.current = true;
    setFarFromBottom(false);
    setHasNewBelow(false);
  }

  async function handleLoadOlder() {
    if (loadingOlder || !onLoadOlder) return;
    setLoadingOlder(true);
    try {
      await onLoadOlder();
    } finally {
      setLoadingOlder(false);
    }
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const switchedConv = prevConvRef.current !== convId;
    const grew = messages.length > prevLenRef.current;

    if (switchedConv) {
      el.scrollTop = el.scrollHeight;
      nearBottomRef.current = true;
      setFarFromBottom(false);
      setHasNewBelow(false);
      setFirstNewMessageId(null);
    } else if (grew || pendingOutgoing) {
      if (nearBottomRef.current) {
        el.scrollTop = el.scrollHeight;
        setFirstNewMessageId(null);
      } else if (grew) {
        const newest = messages[messages.length - 1];
        if (newest?.direction === "INBOUND") {
          setHasNewBelow(true);
          setFirstNewMessageId((cur) => cur || newest.messageId);
        }
      }
    }

    prevConvRef.current = convId;
    prevLenRef.current = messages.length;
  }, [convId, messages, pendingOutgoing]);

  const isLiveChannel = conv?.channel === "telegram";

  return (
    <div className="dot-canvas relative flex-1 overflow-hidden bg-[var(--bg-canvas)]">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="gutter-stable h-full overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-6 sm:py-5"
      >
        <div className="mx-auto max-w-3xl">
          {hasOlder ? (
            <div className="mb-4 text-center">
              <button
                type="button"
                disabled={loadingOlder}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-xs transition hover:bg-[var(--bg-surface-hover)] disabled:opacity-55"
                onClick={handleLoadOlder}
              >
                {loadingOlder && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{loadingOlder ? "Đang tải tin cũ…" : "Xem tin cũ hơn"}</span>
              </button>
            </div>
          ) : (
            conv && (
              <div className="mb-6 flex flex-col items-center border-b border-[var(--border-subtle)]/80 pb-5 pt-2 text-center">
                <div className="relative">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] shadow-xs">
                    {originInitials(conv.customerName)}
                  </div>
                  <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--bg-canvas)] bg-[var(--bg-surface)] shadow-xs">
                    <ChannelIcon channel={conv.channel} className="h-3 w-3" />
                  </span>
                </div>
                <h2 className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                  <bdi>{conv.customerName}</bdi>
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                  <ChannelBadge channel={conv.channel} />
                  <span>
                    {isLiveChannel
                      ? "Phản hồi sẽ gửi trực tiếp tới Telegram của khách"
                      : "Phiên kiểm thử trên kênh mô phỏng"}
                  </span>
                </div>
              </div>
            )
          )}

          {loading && grouped.length === 0 ? (
            <div aria-label="Đang tải lịch sử tin nhắn" className="space-y-4 py-4">
              <div className="flex items-end gap-2.5">
                <div className="skeleton-shimmer h-7 w-7 shrink-0 rounded-full" />
                <div className="skeleton-shimmer h-14 w-64 rounded-2xl rounded-bl-md" />
              </div>
              <div className="flex justify-end">
                <div className="skeleton-shimmer h-12 w-52 rounded-2xl rounded-br-md" />
              </div>
              <div className="flex items-end gap-2.5">
                <div className="skeleton-shimmer h-7 w-7 shrink-0 rounded-full" />
                <div className="skeleton-shimmer h-16 w-72 rounded-2xl rounded-bl-md" />
              </div>
            </div>
          ) : grouped.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Chưa có tin nhắn nào trong lịch sử đã tải.
            </div>
          ) : (
            grouped.map((item) =>
              item.type === "date" ? (
                <div key={item.id} className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
                    {item.label}
                  </span>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>
              ) : (
                <Fragment key={item.id}>
                  {firstNewMessageId && item.msg.messageId === firstNewMessageId && (
                    <div
                      role="separator"
                      aria-label="Ranh giới tin nhắn mới"
                      className="my-4 flex items-center gap-3"
                    >
                      <div className="h-px flex-1 bg-[var(--accent-solid)]/35" />
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                        Tin nhắn mới
                      </span>
                      <div className="h-px flex-1 bg-[var(--accent-solid)]/35" />
                    </div>
                  )}
                  <MessageBubble
                    msg={item.msg}
                    conversationChannel={conv?.channel}
                    isGroupStart={item.isGroupStart}
                    isGroupEnd={item.isGroupEnd}
                    highlightQuery={searchQuery}
                    isRetrying={retryingMessageId === item.msg.messageId}
                    onRetry={onRetry}
                    onSyncStatus={onSyncStatus}
                    onQuote={onQuoteMessage}
                  />
                </Fragment>
              )
            )
          )}

          {pendingOutgoing && (
            <div className="mt-3 flex flex-col items-end">
              <div className="bubble-outbound max-w-[min(62ch,82%)] rounded-[18px] rounded-br-[6px] px-3.5 py-2.5 text-[14px] opacity-85">
                <div className="whitespace-pre-wrap break-words leading-relaxed">
                  {pendingOutgoing.content}
                </div>
              </div>
              <div className="mt-1 flex items-center gap-1.5 pr-1 text-[11px] font-medium text-[var(--text-muted)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Đang gửi…</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scroll-to-bottom Floating Pill */}
      <AnimatePresence>
        {(hasNewBelow || farFromBottom) && (
          <motion.button
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            type="button"
            onClick={scrollToBottom}
            className={`popover-surface absolute bottom-4 right-5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold active:scale-[0.97] ${
              hasNewBelow
                ? "bg-[var(--accent-solid)] text-white hover:bg-[var(--accent-solid-hover)]"
                : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            }`}
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>{hasNewBelow ? "Có tin mới bên dưới" : "Về cuối hội thoại"}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
