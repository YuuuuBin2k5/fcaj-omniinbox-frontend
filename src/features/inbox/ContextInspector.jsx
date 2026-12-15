import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Check,
  Clock,
  Code2,
  Copy,
  FlaskConical,
  NotebookPen,
  X,
} from "lucide-react";
import { ChannelBadge, StatusDot } from "../../components/ChannelBadge.jsx";
import JsonCodeBlock from "../../components/JsonCodeBlock.jsx";
import { formatAgentShort } from "../../services/uiFormat.js";

const SIMULATED_CHANNELS = new Set(["shopee", "zalo", "webchat"]);

export default function ContextInspector({
  open,
  conv,
  msgsCount,
  realtime,
  waitBadge,
  waitingSinceMs,
  convAwaiting,
  isUnassigned,
  activeHandoverNote,
  sanitizedConvJson,
  onClose,
  onSaveNote,
  onClearNote,
  onToggleUnread,
  onOpenSimulator,
}) {
  const [tab, setTab] = useState("overview");
  const [noteDraft, setNoteDraft] = useState(activeHandoverNote?.note || "");
  const [noteSaved, setNoteSaved] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedConvId, setCopiedConvId] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    setNoteDraft(activeHandoverNote?.note || "");
    setNoteSaved(false);
  }, [conv?.conversationId, activeHandoverNote?.note]);

  if (!conv) return null;

  function handleSave(e) {
    e.preventDefault();
    const trimmed = noteDraft.trim();
    if (!trimmed) onClearNote?.();
    else onSaveNote?.(trimmed);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 1800);
  }

  function copyVal(value, setter) {
    void navigator.clipboard?.writeText(value)?.catch(() => {});
    setter(true);
    setTimeout(() => setter(false), 1400);
  }

  const content = (
    <div className="space-y-3.5 p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-bold tracking-tight text-[var(--text-primary)]">
          Chi tiết ca trực
        </span>
        <button
          type="button"
          aria-label="Đóng chi tiết ca trực"
          onClick={onClose}
          className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] xl:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Concentric 2-Tab Switcher (10px outer / 6px inner) */}
      <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-[var(--bg-surface-subtle)] p-1 text-xs">
        <button
          type="button"
          onClick={() => setTab("overview")}
          className={`rounded-[6px] py-1 font-medium ${
            tab === "overview"
              ? "bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Tổng quan ca
        </button>
        <button
          type="button"
          onClick={() => setTab("json")}
          className={`inline-flex items-center justify-center gap-1 rounded-[6px] py-1 font-medium ${
            tab === "json"
              ? "bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>Kỹ thuật</span>
        </button>
      </div>

      {tab === "json" ? (
        <div className="space-y-2.5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">
              Mã hội thoại
            </div>
            <div className="mt-1 flex items-center justify-between gap-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
              <span className="truncate">{conv.conversationId}</span>
              <button
                type="button"
                aria-label="Sao chép mã hội thoại"
                onClick={() => copyVal(conv.conversationId, setCopiedConvId)}
                className="shrink-0 rounded p-1 hover:bg-[var(--bg-surface-hover)]"
              >
                {copiedConvId ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <span>Chỉ mục DynamoDB</span>
              <span className="text-[var(--text-primary)]">gsi-all-by-time</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Đường gửi</span>
              <span className="text-[var(--text-primary)]">
                {SIMULATED_CHANNELS.has(conv.channel) ? "simulator" : "telegram"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Kết nối WS</span>
              <span className="text-[var(--text-primary)]">{realtime}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Tin đã tải</span>
              <span className="tabular-nums text-[var(--text-primary)]">
                {msgsCount}
              </span>
            </div>
          </div>

          <JsonCodeBlock title="Bản ghi hội thoại" code={sanitizedConvJson} />
        </div>
      ) : (
        <>
          {/* Block 1: Prominent SLA Clock & Status */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>Đồng hồ chờ SLA</span>
              </span>
              {waitBadge ? (
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    waitBadge.urgent
                      ? "border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]"
                      : "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                  }`}
                >
                  {waitBadge.label}
                </span>
              ) : convAwaiting ? (
                <span className="rounded-full border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-warn-text)]">
                  Đang chờ (&lt;5p)
                </span>
              ) : (
                <span className="rounded-full border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-ok-text)]">
                  Đã phản hồi
                </span>
              )}
            </div>
            {waitingSinceMs && (
              <div className="text-[11px] text-[var(--text-muted)]">
                Mốc đầu lượt chờ:{" "}
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {new Date(waitingSinceMs).toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="text-[var(--text-secondary)]">Trạng thái</span>
              <StatusDot status={conv.status} />
            </div>
          </div>

          {/* Block 2: Customer & Ownership Info */}
          <dl className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="flex items-center justify-between gap-2">
              <dt className="shrink-0 text-[var(--text-secondary)]">
                Kênh tiếp nhận
              </dt>
              <dd>
                <ChannelBadge channel={conv.channel} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="shrink-0 text-[var(--text-secondary)]">
                Mã khách
              </dt>
              <dd className="flex min-w-0 items-center gap-1 font-mono text-[11px] text-[var(--text-primary)]">
                <span className="truncate">{conv.customerId}</span>
                <button
                  type="button"
                  aria-label="Sao chép mã khách"
                  onClick={() => copyVal(conv.customerId, setCopiedId)}
                  className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  {copiedId ? (
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="shrink-0 text-[var(--text-secondary)]">
                Phụ trách
              </dt>
              <dd
                title={conv.assignedAgent}
                className="min-w-0 truncate text-right font-medium text-[var(--text-primary)]"
              >
                {isUnassigned
                  ? "Chưa nhận"
                  : formatAgentShort(conv.assignedAgent)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="shrink-0 text-[var(--text-secondary)]">
                Tin chưa đọc
              </dt>
              <dd className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                {conv.unreadCount ?? 0}
              </dd>
            </div>
          </dl>

          {/* Block 3: Handover Note (Synced 2-way with ComposerDock) */}
          <form
            onSubmit={handleSave}
            className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="inspector-handover-note"
                className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]"
              >
                <NotebookPen className="h-3.5 w-3.5 text-[var(--status-warn-text)]" />
                <span>Ghi chú bàn giao</span>
              </label>
              {activeHandoverNote?.updatedAt && (
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {new Date(activeHandoverNote.updatedAt).toLocaleTimeString(
                    "vi-VN",
                    { hour: "2-digit", minute: "2-digit" }
                  )}
                </span>
              )}
            </div>
            <textarea
              id="inspector-handover-note"
              rows={2}
              maxLength={280}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="VD: Đã hỏi kho, hẹn báo khách trước 15:00"
              className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none sm:text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-[var(--text-muted)]">
                {noteSaved
                  ? "Đã lưu trên trình duyệt này"
                  : activeHandoverNote?.author
                    ? `Bởi ${formatAgentShort(activeHandoverNote.author)}`
                    : "Chỉ trên trình duyệt này"}
              </span>
              <button
                type="submit"
                className="shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.97]"
              >
                Lưu
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={onToggleUnread}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-hover)] active:scale-[0.98]"
          >
            {Number(conv.unreadCount) > 0
              ? "Đánh dấu đã đọc"
              : "Đánh dấu chưa đọc"}
          </button>
        </>
      )}

      {SIMULATED_CHANNELS.has(conv.channel) && (
        <button
          type="button"
          onClick={onOpenSimulator}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] py-2 text-xs font-semibold text-[var(--status-warn-text)] transition hover:opacity-90 active:scale-[0.98]"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>Mở trang Simulator</span>
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Inspector Column (>= 1280px) */}
      {open && (
        <aside className="hidden w-[284px] shrink-0 overflow-y-auto overscroll-contain border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] xl:block">
          {content}
        </aside>
      )}

      {/* Tablet & Mobile Slide-in Drawer (< 1280px) */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 flex justify-end bg-slate-950/45 glass-panel xl:hidden"
          >
            <motion.aside
              initial={reduced ? { x: 0 } : { x: 292 }}
              animate={{ x: 0 }}
              exit={reduced ? { x: 0 } : { x: 292 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-[292px] max-w-[88vw] overflow-y-auto overscroll-contain border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
            >
              {content}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
