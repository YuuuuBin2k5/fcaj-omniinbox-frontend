import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, RotateCcw, X } from "lucide-react";
import { ChannelIcon, StatusIcon } from "../../components/ChannelBadge.jsx";

export const CHANNEL_OPTIONS = [
  { id: "all", label: "Tất cả kênh", short: "Tất cả" },
  { id: "telegram", label: "Telegram · Thật", short: "Telegram", icon: "telegram", sim: false },
  { id: "shopee", label: "Shopee · Mô phỏng", short: "Shopee", icon: "shopee", sim: true },
  { id: "zalo", label: "Zalo · Mô phỏng", short: "Zalo", icon: "zalo", sim: true },
  { id: "webchat", label: "WebChat · Mô phỏng", short: "WebChat", icon: "webchat", sim: true },
];

export const STATUS_OPTIONS_FILTER = [
  { id: "all", label: "Tất cả" },
  { id: "OPEN", label: "Chưa xử lý" },
  { id: "IN_PROGRESS", label: "Đang xử lý" },
  { id: "RESOLVED", label: "Hoàn tất" },
];

export default function QueueFilterPopover({
  open,
  onClose,
  channel,
  status,
  unreadOnly,
  statusCounts,
  unreadConvCount,
  onChannelChange,
  onStatusChange,
  onToggleUnreadOnly,
  onResetFilters,
}) {
  const panelRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        onClose();
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const hasPopoverFilters = channel !== "all" || status !== "all" || unreadOnly;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-label="Bộ lọc hàng chờ hội thoại"
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
          transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          className="popover-surface origin-top-right absolute right-0 top-full z-40 mt-1.5 w-[288px] space-y-3.5 overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Lọc hàng chờ
            </span>
            <div className="flex items-center gap-1">
              {hasPopoverFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--accent-text)] hover:bg-[var(--bg-surface-hover)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Đặt lại
                </button>
              )}
              <button
                type="button"
                aria-label="Đóng bộ lọc"
                onClick={onClose}
                className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Kênh tiếp nhận */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Kênh tiếp nhận
            </div>
            <div className="grid grid-cols-1 gap-1">
              {CHANNEL_OPTIONS.map((opt) => {
                const active = channel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChannelChange(opt.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors duration-100 ${
                      active
                        ? "border-[var(--accent-solid)] bg-[var(--bg-surface-selected)] text-[var(--accent-text)]"
                        : opt.sim
                          ? "border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {opt.icon && (
                        <ChannelIcon channel={opt.icon} className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trạng thái ca */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Trạng thái xử lý
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUS_OPTIONS_FILTER.map((st) => {
                const active = status === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onStatusChange(st.id)}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-100 ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {st.id !== "all" && (
                        <StatusIcon status={st.id} className="h-3 w-3 shrink-0" />
                      )}
                      <span className="truncate">{st.label}</span>
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                      {statusCounts[st.id] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tùy chọn chưa đọc */}
          {onToggleUnreadOnly && (
            <div className="border-t border-[var(--border-subtle)] pt-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={unreadOnly}
                disabled={!unreadOnly && unreadConvCount === 0}
                onClick={onToggleUnreadOnly}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-xs disabled:opacity-45"
              >
                <span className="font-medium text-[var(--text-primary)]">
                  Chỉ hiện ca có tin chưa đọc ({unreadConvCount})
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    unreadOnly
                      ? "bg-[var(--accent-solid)]"
                      : "bg-[var(--border-strong)]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                      unreadOnly ? "translate-x-[18px]" : "translate-x-[3px]"
                    }`}
                  />
                </span>
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
