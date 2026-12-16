import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import PerformancePanel from "./PerformancePanel.jsx";
import { USE_MOCK } from "../../services/auth.js";
import {
  resetMock,
  seedManyForPagination,
  seedSameNamePair,
} from "../../services/mockBackend.js";

export default function QaDiagnosticsBar({
  open,
  failNextArmed,
  onToggleFailNext,
  onRefresh,
}) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduced ? { opacity: 1 } : { height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]"
        >
          <div className="max-h-[45dvh] space-y-2 overflow-auto px-3.5 py-2 text-xs text-[var(--text-secondary)]">
            <PerformancePanel />

            {USE_MOCK && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  onClick={() => {
                    seedSameNamePair();
                    onRefresh?.();
                  }}
                >
                  Tạo 2 khách trùng tên
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  onClick={() => {
                    seedManyForPagination(60);
                    onRefresh?.();
                  }}
                >
                  Tạo 60 hội thoại
                </button>
                <button
                  type="button"
                  aria-pressed={failNextArmed}
                  className={`rounded-lg border px-2.5 py-1 font-medium ${
                    failNextArmed
                      ? "border-amber-600 bg-amber-500 font-semibold text-slate-950"
                      : "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                  }`}
                  onClick={onToggleFailNext}
                >
                  {failNextArmed ? "Đang bật lỗi gửi (tắt)" : "Giả lập gửi lỗi"}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2.5 py-1 font-medium text-[var(--status-danger-text)]"
                  onClick={() => {
                    resetMock();
                    window.location.reload();
                  }}
                >
                  Xóa dữ liệu thử
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
