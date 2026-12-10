import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Info,
  MoreHorizontal,
  NotebookPen,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import {
  ChannelBadge,
  ChannelIcon,
  StatusIcon,
} from "../../components/ChannelBadge.jsx";
import CustomSelect from "../../components/CustomSelect.jsx";
import { countMessageMatches, formatAgentShort } from "../../services/uiFormat.js";
import HandoverPopover from "./HandoverPopover.jsx";

const STATUS_OPTIONS = [
  {
    value: "OPEN",
    label: "Chưa xử lý",
    sub: "OPEN",
    icon: <StatusIcon status="OPEN" className="h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: "IN_PROGRESS",
    label: "Đang xử lý",
    sub: "IN_PROGRESS",
    icon: <StatusIcon status="IN_PROGRESS" className="h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: "RESOLVED",
    label: "Hoàn tất",
    sub: "RESOLVED",
    icon: <StatusIcon status="RESOLVED" className="h-3.5 w-3.5 shrink-0" />,
  },
];

function customerInitials(name) {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ThreadHeader({
  conv,
  msgs,
  currentAgent,
  waitBadge,
  activeHandoverNote,
  isUnassigned,
  isMine,
  isOwnedByPeer,
  statusUpdating,
  assigning,
  agentOptions,
  handoverOpen,
  handoverTarget,
  handoverDraft,
  threadSearchOpen,
  threadSearch,
  threadSearchInputRef,
  showInspector,
  onBackToQueue,
  onStatusChange,
  onClaim,
  onTakeOver,
  onOpenHandover,
  onCloseHandover,
  onHandoverTargetChange,
  onHandoverDraftChange,
  onSubmitHandover,
  onToggleThreadSearch,
  onThreadSearchChange,
  onCloseThreadSearch,
  onToggleInspector,
  onEditHandoverInComposer,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [conv?.conversationId]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onDown = (event) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    const onEsc = (event) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [mobileMenuOpen]);

  // Single state-driven Primary CTA definition
  const primaryAction =
    conv.status === "RESOLVED"
      ? {
          label: "Mở lại ca",
          shortLabel: "Mở lại",
          icon: RotateCcw,
          disabled: statusUpdating,
          onClick: () => onStatusChange("OPEN"),
        }
      : isUnassigned && currentAgent
        ? {
            label: "Nhận ca",
            shortLabel: "Nhận ca",
            icon: UserCheck,
            disabled: assigning,
            onClick: onClaim,
          }
        : isOwnedByPeer && currentAgent
          ? {
              label: "Tiếp quản ca",
              shortLabel: "Tiếp quản",
              icon: UserCheck,
              disabled: assigning,
              onClick: onTakeOver,
            }
          : {
              label: "Hoàn tất ca",
              shortLabel: "Hoàn tất",
              icon: CheckCircle2,
              disabled: statusUpdating,
              onClick: () => onStatusChange("RESOLVED"),
            };

  const PrimaryIcon = primaryAction.icon;

  return (
    <div className="relative z-20 shrink-0 bg-[var(--bg-surface)]">
      {/* Main 1-Row Thread Header: 52px Mobile / 56px Desktop */}
      <header className="flex h-13 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-2.5 sm:px-4 md:h-14">
        {/* Left Identity Block */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            aria-label="Quay lại danh sách hàng chờ"
            onClick={onBackToQueue}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] active:scale-[0.96] md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="relative hidden shrink-0 sm:block">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-primary)]">
              {customerInitials(conv.customerName)}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--bg-surface)] bg-[var(--bg-surface)] shadow-xs">
              <ChannelIcon channel={conv.channel} className="h-2.5 w-2.5" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="min-w-0 truncate text-[14px] font-bold leading-tight text-[var(--text-primary)] sm:text-[15px]">
                <bdi>{conv.customerName}</bdi>
              </h1>
              <span className="hidden xl:inline-flex">
                <ChannelBadge channel={conv.channel} />
              </span>
              <span className="inline-flex xl:hidden">
                <ChannelBadge channel={conv.channel} compact />
              </span>
              {waitBadge && (
                <span
                  className={`hidden shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums xl:inline-flex ${
                    waitBadge.urgent
                      ? "border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]"
                      : "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                  }`}
                >
                  <Clock className="h-3 w-3 shrink-0" />
                  <span>{waitBadge.label}</span>
                </span>
              )}
            </div>

            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-[var(--text-secondary)]">
              <span className="truncate">
                Phụ trách:{" "}
                <strong className="font-semibold text-[var(--text-primary)]">
                  {isUnassigned
                    ? "Chưa nhận"
                    : isMine
                      ? `${formatAgentShort(conv.assignedAgent)} (Bạn)`
                      : formatAgentShort(conv.assignedAgent)}
                </strong>
              </span>
              {waitBadge && (
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums xl:hidden ${
                    waitBadge.urgent
                      ? "text-[var(--status-danger-text)]"
                      : "text-[var(--status-warn-text)]"
                  }`}
                >
                  · {waitBadge.label}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Controls: Clean 1-row Desktop + Compact 2-button Mobile */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Desktop Status Select (>= xl so 1024px laptop keeps full customer name breathing room) */}
          <div className="hidden xl:block">
            <CustomSelect
              ariaLabel="Trạng thái ca hội thoại"
              value={conv.status}
              options={STATUS_OPTIONS}
              disabled={statusUpdating}
              onChange={onStatusChange}
            />
          </div>

          {/* Desktop Handover Trigger + Popover */}
          <div className="relative hidden md:block">
            <button
              type="button"
              aria-expanded={handoverOpen}
              disabled={assigning}
              onClick={onOpenHandover}
              title="Bàn giao ca kèm ghi chú cho đồng nghiệp (H)"
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-100 active:scale-[0.97] disabled:opacity-50 ${
                handoverOpen
                  ? "border-[var(--accent-solid)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
              <span>Bàn giao</span>
            </button>

            <HandoverPopover
              open={handoverOpen}
              onClose={onCloseHandover}
              agentOptions={agentOptions}
              currentAgent={currentAgent}
              target={handoverTarget}
              noteDraft={handoverDraft}
              onTargetChange={onHandoverTargetChange}
              onNoteDraftChange={onHandoverDraftChange}
              onSubmit={onSubmitHandover}
            />
          </div>

          {/* Single Solid Cobalt Primary CTA */}
          <button
            type="button"
            disabled={primaryAction.disabled}
            onClick={primaryAction.onClick}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-solid)] px-2.5 text-xs font-semibold text-white transition-[background-color,transform] duration-100 hover:bg-[var(--accent-solid-hover)] active:scale-[0.97] disabled:opacity-50 sm:px-3"
          >
            <PrimaryIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{primaryAction.shortLabel}</span>
            <span className="hidden sm:inline">{primaryAction.label}</span>
          </button>

          {/* Desktop Search + Inspector Icon Buttons */}
          <button
            type="button"
            aria-label="Tìm trong hội thoại"
            aria-pressed={threadSearchOpen}
            title="Tìm nội dung trong hội thoại này"
            onClick={onToggleThreadSearch}
            className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-100 active:scale-[0.97] md:flex ${
              threadSearchOpen
                ? "border-[var(--accent-solid)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label="Mở hoặc đóng chi tiết ca trực"
            aria-pressed={showInspector}
            title="Chi tiết ca trực (I)"
            onClick={onToggleInspector}
            className={`relative hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-100 active:scale-[0.97] md:flex ${
              showInspector
                ? "border-[var(--accent-solid)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Info className="h-4 w-4" />
            {!showInspector && activeHandoverNote?.note && (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500"
              />
            )}
          </button>

          {/* Mobile/Compact More Menu (⋯) — keeps Mobile header strictly 1 clean row */}
          <div ref={mobileMenuRef} className="relative md:hidden">
            <button
              type="button"
              aria-label="Thêm thao tác hội thoại"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.96]"
            >
              <MoreHorizontal className="h-4 w-4" />
              {activeHandoverNote?.note && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                />
              )}
            </button>

            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                  className="popover-surface origin-top-right absolute right-0 top-full z-40 mt-1.5 w-60 space-y-1 overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-xs"
                >
                  <div className="px-2 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                    Đổi trạng thái
                  </div>
                  <div className="grid grid-cols-3 gap-1 px-1 pb-1.5">
                    {STATUS_OPTIONS.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        disabled={statusUpdating}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onStatusChange(st.value);
                        }}
                        className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-medium ${
                          conv.status === st.value
                            ? "border-[var(--accent-solid)] bg-[var(--bg-surface-selected)] font-semibold text-[var(--accent-text)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {st.value === "OPEN"
                          ? "Mở"
                          : st.value === "IN_PROGRESS"
                            ? "Đang xử lý"
                            : "Hoàn tất"}
                      </button>
                    ))}
                  </div>

                  <div className="h-px bg-[var(--border-subtle)]" />

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenHandover();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Bàn giao ca &amp; ghi chú</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onToggleThreadSearch();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Tìm trong hội thoại</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onToggleInspector();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Info className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Xem chi tiết ca trực</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Mobile Handover Popover anchored right here when opened from More menu */}
            <HandoverPopover
              open={handoverOpen}
              onClose={onCloseHandover}
              agentOptions={agentOptions}
              currentAgent={currentAgent}
              target={handoverTarget}
              noteDraft={handoverDraft}
              onTargetChange={onHandoverTargetChange}
              onNoteDraftChange={onHandoverDraftChange}
              onSubmit={onSubmitHandover}
            />
          </div>
        </div>
      </header>

      {/* Slim Single-Line Pinned Handover Note Bar (zero duplication!) */}
      {activeHandoverNote?.note && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-1.5 text-xs text-[var(--status-warn-text)] sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <NotebookPen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong className="font-semibold">Ghi chú bàn giao:</strong>{" "}
              {activeHandoverNote.note}
              {activeHandoverNote.author && (
                <span className="ml-1.5 font-mono text-[11px] opacity-80">
                  · {formatAgentShort(activeHandoverNote.author)}
                </span>
              )}
            </span>
          </div>
          {onEditHandoverInComposer && (
            <button
              type="button"
              onClick={onEditHandoverInComposer}
              className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold hover:bg-amber-500/15"
            >
              Sửa
            </button>
          )}
        </div>
      )}

      {/* Expandable In-Thread Search Strip */}
      <AnimatePresence>
        {threadSearchOpen && (
          <motion.div
            initial={reduced ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3.5 py-2"
          >
            <div className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <input
                ref={threadSearchInputRef}
                aria-label="Tìm nội dung trong luồng tin nhắn"
                value={threadSearch}
                onChange={(e) => onThreadSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onCloseThreadSearch();
                  }
                }}
                placeholder="Tìm từ khóa trong hội thoại này…"
                className="min-w-0 flex-1 bg-transparent text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none sm:text-xs"
              />
              {threadSearch.trim() && (
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-text)]">
                  {countMessageMatches(msgs, threadSearch)} tin khớp
                </span>
              )}
              <button
                type="button"
                aria-label="Đóng tìm trong hội thoại"
                onClick={onCloseThreadSearch}
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
