import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CornerUpLeft,
  Loader2,
  MessageSquareText,
  NotebookPen,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  Zap,
} from "lucide-react";
import { AI_ENABLED, suggestReplies } from "../../services/apiClient.js";
import { getAgentName } from "../../services/auth.js";
import { filterLocalMacros, formatAgentShort } from "../../services/uiFormat.js";
import { formatReply, REPLY_LIMIT } from "../../services/reply.js";
import { ChannelIcon } from "../../components/ChannelBadge.jsx";

const DEST_LABEL = {
  telegram: "Telegram · Thật",
  shopee: "Shopee · Mô phỏng",
  zalo: "Zalo · Mô phỏng",
  webchat: "WebChat · Mô phỏng",
};

const FOCUS_TINT = {
  telegram: "focus-within:border-sky-600/60 focus-within:ring-sky-600/15",
  shopee: "focus-within:border-orange-600/60 focus-within:ring-orange-600/15",
  zalo: "focus-within:border-blue-600/60 focus-within:ring-blue-600/15",
  webchat: "focus-within:border-teal-600/60 focus-within:ring-teal-600/15",
};

const QUICK_LOCAL_MACROS = [
  {
    cmd: "/chao",
    text: "Chào bạn, shop đã nhận được tin nhắn và đang kiểm tra ngay cho bạn ạ!",
  },
  {
    cmd: "/conhang",
    text: "Mẫu này bên shop hiện còn đủ size. Bạn muốn đặt màu nào và giao về khu vực nào ạ?",
  },
  {
    cmd: "/ship",
    text: "Đơn nội thành nhận trong 1-2 ngày, ngoại thành 2-4 ngày và được kiểm tra hàng trước khi thanh toán ạ.",
  },
  {
    cmd: "/gia",
    text: "Sản phẩm đang có ưu đãi freeship cho đơn từ 299k. Mình lên đơn giữ size cho bạn nhé?",
  },
  {
    cmd: "/camon",
    text: "Cảm ơn bạn đã ủng hộ shop. Nếu cần hỗ trợ thêm bạn cứ nhắn tại đây nhé!",
  },
];

export default function ComposerDock({
  conv,
  mode = "reply",
  onModeChange,
  draft,
  onDraftChange,
  handoverNote = null,
  onSaveInternalNote,
  onClearInternalNote,
  quotedMessage = null,
  onClearQuote,
  sending,
  unconfirmedNotice,
  onClearUnconfirmed,
  onReopen,
  onTakeOver,
  onSend,
  textareaRef,
}) {
  const [ai, setAi] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [showMacros, setShowMacros] = useState(false);
  const [macroIdx, setMacroIdx] = useState(0);
  const [noteText, setNoteText] = useState(handoverNote?.note || "");
  const [noteSavedToast, setNoteSavedToast] = useState(false);

  const localRef = useRef(null);
  const activeConvRef = useRef(conv.conversationId);
  activeConvRef.current = conv.conversationId;
  const reduced = useReducedMotion();

  function setMergedRef(node) {
    localRef.current = node;
    if (typeof textareaRef === "function") textareaRef(node);
    else if (textareaRef) textareaRef.current = node;
  }

  useEffect(() => {
    setAi(null);
    setAiError("");
    setShowMacros(false);
    setMacroIdx(0);
  }, [conv.conversationId]);

  useEffect(() => {
    setNoteText(handoverNote?.note || "");
  }, [conv.conversationId, handoverNote?.note]);

  const isNoteMode = mode === "note";
  const activeValue = isNoteMode ? noteText : draft || "";

  useLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(168, Math.max(44, el.scrollHeight))}px`;
  }, [activeValue, isNoteMode, conv.conversationId]);

  const currentAgent = getAgentName();
  const otherAssignee =
    conv.assignedAgent &&
    conv.assignedAgent !== "unassigned" &&
    conv.assignedAgent !== currentAgent
      ? conv.assignedAgent
      : null;

  async function askAi() {
    const targetId = conv.conversationId;
    setAiError("");
    setAiLoading(true);
    try {
      const res = await suggestReplies(targetId);
      if (activeConvRef.current === targetId) setAi(res);
    } catch (e) {
      if (activeConvRef.current === targetId) {
        setAiError(e.message || "Không lấy được gợi ý trả lời");
      }
    } finally {
      if (activeConvRef.current === targetId) setAiLoading(false);
    }
  }

  const payloadText = formatReply(draft, quotedMessage);
  const draftLen = payloadText.length;
  const tooLong = draftLen > REPLY_LIMIT;
  const cannotSend = !payloadText || tooLong || sending || Boolean(otherAssignee);

  async function submitReply() {
    if (cannotSend) return;
    setShowMacros(false);
    await onSend(conv, payloadText);
  }

  function submitInternalNote() {
    const trimmed = noteText.trim();
    if (!trimmed) {
      onClearInternalNote?.();
    } else {
      onSaveInternalNote?.(trimmed);
    }
    setNoteSavedToast(true);
    setTimeout(() => setNoteSavedToast(false), 1800);
  }

  function applyMacro(m) {
    onDraftChange(m.text);
    setShowMacros(false);
    setMacroIdx(0);
    localRef.current?.focus();
  }

  function handleInput(val) {
    if (isNoteMode) {
      setNoteText(val);
      return;
    }
    onDraftChange(val);
    if (val.startsWith("/") && !val.includes("\n") && val.length <= 16) {
      setShowMacros(true);
      setMacroIdx(0);
    } else if (showMacros && (!val.startsWith("/") || val.length > 16)) {
      setShowMacros(false);
    }
  }

  const isBedrock = ai?.source === "bedrock";
  const focusTint = isNoteMode
    ? "focus-within:border-amber-500/75 focus-within:ring-amber-500/20"
    : FOCUS_TINT[conv.channel] ||
      "focus-within:border-[var(--border-focus)] focus-within:ring-blue-600/15";

  const filteredMacros = filterLocalMacros(QUICK_LOCAL_MACROS, draft);
  const safeMacroIdx = filteredMacros.length
    ? Math.min(macroIdx, filteredMacros.length - 1)
    : 0;

  return (
    <div className="shrink-0 bg-[var(--bg-canvas)] px-3 pb-3 pt-1.5 sm:px-5 sm:pb-4">
      <div className="mx-auto max-w-3xl space-y-2">
        {/* Contextual Status Banners */}
        {conv.status === "RESOLVED" && !isNoteMode && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3.5 py-2 text-xs text-[var(--status-ok-text)]">
            <div className="flex min-w-0 items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Ca đã hoàn tất · Khách nhắn lại sẽ tự động mở lại ca.
              </span>
            </div>
            {onReopen && (
              <button
                type="button"
                onClick={onReopen}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--status-ok-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--status-ok-text)] transition hover:opacity-90 active:scale-[0.97]"
              >
                <RotateCcw className="h-3 w-3" />
                Mở lại ca
              </button>
            )}
          </div>
        )}

        {otherAssignee && !isNoteMode && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2 text-xs text-[var(--status-warn-text)]">
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                <strong className="font-semibold">
                  {formatAgentShort(otherAssignee)}
                </strong>{" "}
                đang phụ trách ca này · Ô trả lời được khóa để tránh trả lời đè.
              </span>
            </div>
            {onTakeOver && (
              <button
                type="button"
                onClick={onTakeOver}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--status-warn-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--status-warn-text)] transition hover:opacity-90 active:scale-[0.97]"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Tiếp quản ca
              </button>
            )}
          </div>
        )}

        {unconfirmedNotice && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2 text-xs text-[var(--status-warn-text)]"
          >
            <span className="leading-snug">{unconfirmedNotice}</span>
            <button
              type="button"
              className="shrink-0 font-semibold underline hover:opacity-80"
              onClick={onClearUnconfirmed}
            >
              Đã hiểu
            </button>
          </div>
        )}

        {/* Slash Macros Popover */}
        <AnimatePresence>
          {showMacros && !isNoteMode && (
            <motion.div
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
              className="popover-surface origin-bottom-left space-y-1.5 overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
            >
              <div className="flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
                <span className="font-medium">
                  Mẫu trả lời nhanh · ↑↓ Chọn · Enter Chèn
                </span>
                <button
                  type="button"
                  onClick={() => setShowMacros(false)}
                  className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Đóng (Esc)
                </button>
              </div>
              {filteredMacros.length === 0 ? (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-center text-xs text-[var(--text-muted)]">
                  Không có mẫu nào khớp với{" "}
                  <code className="font-mono">{draft}</code>
                </div>
              ) : (
                filteredMacros.map((m, i) => (
                  <button
                    key={m.cmd}
                    type="button"
                    onMouseEnter={() => setMacroIdx(i)}
                    onClick={() => applyMacro(m)}
                    className={`flex w-full items-start gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      i === safeMacroIdx
                        ? "border-[var(--accent-solid)] bg-[var(--bg-surface-selected)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="shrink-0 rounded bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                      {m.cmd}
                    </span>
                    <span className="leading-snug">{m.text}</span>
                  </button>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* AI Suggestions Tray */}
        <AnimatePresence>
          {ai && !isNoteMode && (
            <motion.div
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
              className="popover-surface space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                      isBedrock
                        ? "border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]"
                        : "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                    }`}
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>
                      {isBedrock ? "Bedrock AI" : "Mẫu dự phòng · Fallback"}
                    </span>
                  </span>
                  <span className="text-[var(--text-muted)]">
                    Bấm để chèn vào ô soạn (không tự gửi)
                    {!isBedrock && ai.reason ? ` · ${ai.reason}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Đóng khay gợi ý trả lời"
                  onClick={() => setAi(null)}
                  className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid gap-1.5">
                {(ai.suggestions || []).map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs leading-snug text-[var(--text-primary)] transition-colors hover:border-[var(--accent-solid)] hover:bg-[var(--bg-surface-selected)]"
                    onClick={() => {
                      onDraftChange(s);
                      localRef.current?.focus();
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dual-Mode Floating Elevated Composer Dock (Concentric 16px outer / 10px inner) */}
        <div
          className={`composer-dock-shadow rounded-2xl border transition-[background-color,border-color,box-shadow] duration-150 focus-within:ring-2 ${focusTint} ${
            isNoteMode
              ? "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          }`}
        >
          {/* Mode Switcher Bar inside Dock */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 pb-1.5 text-xs ${
              isNoteMode
                ? "text-[var(--status-warn-text)]"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <div
              role="tablist"
              aria-label="Chế độ khung soạn thảo"
              className="inline-flex items-center gap-1 rounded-[10px] bg-black/[0.045] p-0.5 dark:bg-white/[0.06]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isNoteMode}
                onClick={() => {
                  onModeChange?.("reply");
                  setTimeout(() => localRef.current?.focus(), 0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs font-medium transition-colors duration-100 ${
                  !isNoteMode
                    ? "bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                <span>Trả lời khách</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isNoteMode}
                onClick={() => {
                  onModeChange?.("note");
                  setShowMacros(false);
                  setTimeout(() => localRef.current?.focus(), 0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs font-medium transition-colors duration-100 ${
                  isNoteMode
                    ? "bg-amber-500 font-semibold text-slate-950 shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <NotebookPen className="h-3.5 w-3.5 shrink-0" />
                <span>Ghi chú nội bộ</span>
              </button>
            </div>

            {isNoteMode ? (
              <span className="text-[11px] font-medium">
                Chỉ nhân viên thấy · Không gửi cho khách
              </span>
            ) : (
              <div className="flex min-w-0 items-center gap-1.5 text-[11.5px]">
                <ChannelIcon channel={conv.channel} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {DEST_LABEL[conv.channel] || conv.channel}
                </span>
              </div>
            )}
          </div>

          {/* Quoted Message Reference Pill */}
          {quotedMessage && !isNoteMode && (
            <div className="mx-3 mb-1 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-[var(--text-secondary)]">
                <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                <span className="truncate">
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {quotedMessage.direction === "OUTBOUND"
                      ? formatAgentShort(
                          quotedMessage.agentId || quotedMessage.senderName
                        )
                      : quotedMessage.senderName}
                    :
                  </strong>{" "}
                  {quotedMessage.content}
                </span>
              </div>
              <button
                type="button"
                aria-label="Bỏ trích dẫn"
                onClick={onClearQuote}
                className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!isNoteMode && tooLong && (
            <p role="alert" className="px-3 py-1 text-xs text-[var(--status-danger-text)]">
              Tin nhắn gồm cả trích dẫn vượt giới hạn {REPLY_LIMIT} ký tự. Hãy bớt {draftLen - REPLY_LIMIT} ký tự.
            </p>
          )}
          {/* Textarea */}
          <textarea
            ref={setMergedRef}
            aria-label={
              isNoteMode
                ? "Ghi chú bàn giao nội bộ cho ca trực"
                : "Nội dung trả lời khách hàng"
            }
            disabled={!isNoteMode && Boolean(otherAssignee)}
            className="max-h-[168px] min-h-[44px] w-full resize-none bg-transparent px-3.5 py-2 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            rows={1}
            value={activeValue}
            maxLength={isNoteMode ? 280 : REPLY_LIMIT}
            aria-invalid={!isNoteMode && tooLong}
            placeholder={
              isNoteMode
                ? "Viết ghi chú bàn giao ca cho đồng nghiệp…"
                : otherAssignee
                  ? "Bấm Tiếp quản ca để mở khóa ô trả lời…"
                  : `Nhập phản hồi cho ${conv.customerName}…`
            }
            onChange={(e) => handleInput(e.target.value)}
            onKeyDown={(e) => {
              if (!isNoteMode && showMacros && filteredMacros.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setMacroIdx((i) => (i + 1) % filteredMacros.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setMacroIdx(
                    (i) => (i - 1 + filteredMacros.length) % filteredMacros.length
                  );
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setShowMacros(false);
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  applyMacro(filteredMacros[safeMacroIdx]);
                  return;
                }
              } else if (showMacros && e.key === "Escape") {
                e.preventDefault();
                setShowMacros(false);
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (isNoteMode) submitInternalNote();
                else void submitReply();
              }
            }}
          />

          {/* GPU ScaleX Character Budget Bar */}
          {!isNoteMode && draftLen > 2500 && (
            <div className="mx-3.5 mb-1.5 h-1 overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
              <div
                style={{
                  transform: `scaleX(${Math.min(1, draftLen / REPLY_LIMIT)})`,
                  transformOrigin: "left",
                }}
                className={`h-full transition-transform duration-150 ${
                  draftLen > 3600 ? "bg-rose-600" : "bg-amber-500"
                }`}
              />
            </div>
          )}

          {/* Bottom Dock Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            {isNoteMode ? (
              <>
                <div className="flex items-center gap-2 text-[11.5px] text-[var(--status-warn-text)]">
                  {noteSavedToast ? (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Check className="h-3.5 w-3.5" />
                      Đã lưu trên trình duyệt này
                    </span>
                  ) : (
                    <span>Chỉ lưu trên trình duyệt này</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {handoverNote?.note && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteText("");
                        onClearInternalNote?.();
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[var(--status-warn-border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--status-warn-text)] hover:opacity-90 active:scale-[0.97]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa ghi chú</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={submitInternalNote}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 transition-[background-color,transform] duration-100 hover:bg-amber-400 active:scale-[0.97]"
                  >
                    <NotebookPen className="h-3.5 w-3.5" />
                    <span>Lưu ghi chú</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-expanded={showMacros}
                    disabled={Boolean(otherAssignee)}
                    onClick={() => setShowMacros((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-medium transition-colors duration-100 active:scale-[0.97] disabled:opacity-45 ${
                      showMacros
                        ? "border-[var(--accent-solid)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5 shrink-0" />
                    <span>Mẫu nhanh</span>
                  </button>

                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-100 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.97] disabled:opacity-45"
                    disabled={!AI_ENABLED || aiLoading || Boolean(otherAssignee)}
                    title={
                      AI_ENABLED
                        ? "Gợi ý 3 câu trả lời từ AI / Fallback"
                        : "AI là pha 2 · chưa bật (VITE_ENABLE_AI)"
                    }
                    onClick={askAi}
                  >
                    {aiLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{aiLoading ? "Đang gợi ý…" : "Gợi ý AI"}</span>
                  </button>

                  {aiError && (
                    <span
                      role="alert"
                      className="text-xs font-medium text-[var(--status-danger-text)]"
                    >
                      {aiError}
                    </span>
                  )}
                  {draftLen > 2500 && (
                    <span className="font-mono text-[11px] tabular-nums text-[var(--status-warn-text)]">
                      {draftLen}/{REPLY_LIMIT}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="hidden font-mono text-[11px] text-[var(--text-muted)] sm:inline">
                    Enter gửi · Shift+Enter xuống dòng
                  </span>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[var(--accent-solid)] px-3.5 text-xs font-semibold text-white transition-[background-color,transform] duration-100 hover:bg-[var(--accent-solid-hover)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
                    disabled={cannotSend}
                    onClick={submitReply}
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {sending
                        ? "Đang gửi…"
                        : otherAssignee
                          ? "Đang khóa ca"
                          : "Gửi"}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
