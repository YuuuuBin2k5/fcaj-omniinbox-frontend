import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { formatAgentShort } from "../../services/uiFormat.js";

export default function HandoverPopover({
  open,
  onClose,
  agentOptions,
  currentAgent,
  target,
  noteDraft,
  onTargetChange,
  onNoteDraftChange,
  assigning,
  onSubmit,
}) {
  const formRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (formRef.current && !formRef.current.contains(event.target) &&
          !event.target.closest("[data-handover-trigger]")) {
        onClose();
      }
    };
    const onEsc = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.form
          ref={formRef}
          onSubmit={onSubmit}
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
          transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          className="popover-surface origin-top-right absolute right-2 top-full z-40 mt-1.5 w-[292px] space-y-3 overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Bàn giao ca hội thoại
            </span>
            <button
              type="button"
              aria-label="Đóng hộp bàn giao"
              onClick={onClose}
              className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div>
            <label
              htmlFor="handover-target-select"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Chuyển phụ trách cho
            </label>
            <select
              id="handover-target-select"
              disabled={assigning}
              value={target}
              onChange={(e) => onTargetChange(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none sm:text-xs"
            >
              <option value="unassigned">Trả về hàng chờ chung (Chưa nhận)</option>
              {agentOptions.map((a) => (
                <option key={a} value={a}>
                  {formatAgentShort(a)}
                  {a === currentAgent ? " (Bạn)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="handover-note-input"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Ghi chú · Chỉ lưu trên trình duyệt này
            </label>
            <input
              id="handover-note-input"
              disabled={assigning}
              type="text"
              maxLength={280}
              value={noteDraft}
              onChange={(e) => onNoteDraftChange(e.target.value)}
              placeholder="VD: Đã hỏi kho, hẹn báo khách trước 15:00"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none sm:text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={assigning}
              className="rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-white transition-[background-color,transform] duration-100 hover:bg-[var(--accent-solid-hover)] active:scale-[0.97]"
            >
              Xác nhận bàn giao
            </button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
