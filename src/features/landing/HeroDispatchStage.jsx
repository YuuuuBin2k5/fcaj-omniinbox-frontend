import { useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CheckCheck,
  Clock3,
  NotebookPen,
  RotateCcw,
  Send,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  ChannelBadge,
  ChannelIcon,
  StatusIcon,
} from "../../components/ChannelBadge.jsx";
import SignalCanvasBg from "./SignalCanvasBg.jsx";

const DISPATCH_CHANNELS = [
  {
    id: "telegram",
    label: "Telegram · Thật",
    short: "Telegram",
    simulated: false,
    customer: "Lan Anh",
    text: "Shop ơi mẫu áo khoác size M còn hàng giao trong hôm nay không?",
  },
  {
    id: "shopee",
    label: "Shopee · Mô phỏng",
    short: "Shopee",
    simulated: true,
    customer: "Minh Quân",
    text: "Mình vừa đặt đơn #SP8841, cho mình đổi sang giao giờ hành chính nhé.",
  },
  {
    id: "zalo",
    label: "Zalo · Mô phỏng",
    short: "Zalo",
    simulated: true,
    customer: "Hoài Thương",
    text: "Shop gửi giúp mình hóa đơn VAT cho đơn hàng sáng nay với.",
  },
];

const INITIAL_THREADS = [
  {
    id: "th-1",
    customer: "Thu Hà",
    channel: "telegram",
    status: "OPEN",
    assignee: null,
    waitingMinutes: 14,
    handoverNote: "",
    messages: [
      {
        id: "m-1",
        dir: "INBOUND",
        time: "09:00",
        text: "Shop kiểm tra giúp mình đơn #TG2041 có kịp giao trước 17h không?",
      },
      {
        id: "m-2",
        dir: "INBOUND",
        time: "09:14",
        text: "Alo shop ơi, mình đang cần gấp để mang đi công tác tối nay.",
      },
    ],
  },
  {
    id: "th-2",
    customer: "Quốc Bảo",
    channel: "shopee",
    status: "IN_PROGRESS",
    assignee: "Minh",
    waitingMinutes: null,
    handoverNote: "Đã hỏi kho, hẹn báo khách trước 15:00",
    messages: [
      {
        id: "m-3",
        dir: "INBOUND",
        time: "09:08",
        text: "Tai nghe bản màu bạc còn bảo hành chính hãng 12 tháng phải không shop?",
      },
      {
        id: "m-4",
        dir: "OUTBOUND",
        time: "09:10",
        sender: "Minh",
        delivery: "SIMULATED_OK",
        text: "Chào Bảo, hàng nguyên seal bảo hành 12 tháng. Mình đang kiểm tra kho chi nhánh gần bạn nhất.",
      },
    ],
  },
  {
    id: "th-3",
    customer: "Ngọc Mai",
    channel: "zalo",
    status: "RESOLVED",
    assignee: "Lan",
    waitingMinutes: null,
    handoverNote: "",
    messages: [
      {
        id: "m-5",
        dir: "INBOUND",
        time: "08:42",
        text: "Cảm ơn shop, mình đã nhận được hàng và kiểm tra đủ phụ kiện rồi.",
      },
      {
        id: "m-6",
        dir: "OUTBOUND",
        time: "08:45",
        sender: "Lan",
        delivery: "SIMULATED_OK",
        text: "Cảm ơn Mai nhiều nhé. Nếu cần hỗ trợ thêm bạn cứ nhắn lại bất cứ lúc nào.",
      },
    ],
  },
];

const EASE_OUT = [0.23, 1, 0.32, 1];

export default function HeroDispatchStage({
  authed = false,
  theme = "light",
  onPrimaryAction,
  onOpenSimulator,
}) {
  const reduced = useReducedMotion();
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 30,
    mass: 0.4,
  });
  const headerY = useTransform(smoothScroll, [0, 0.7], [0, -28]);
  const headerOpacity = useTransform(smoothScroll, [0, 0.65], [1, 0.4]);
  const cockpitScale = useTransform(smoothScroll, [0, 0.35, 0.9], [0.975, 1.01, 0.985]);
  const cockpitRotateX = useTransform(smoothScroll, [0, 0.32], [3.5, 0]);
  const cockpitY = useTransform(smoothScroll, [0, 0.4, 1], [8, 0, -14]);

  const [selectedDispatch, setSelectedDispatch] = useState("telegram");
  const [threads, setThreads] = useState(INITIAL_THREADS);
  const [activeId, setActiveId] = useState("th-1");
  const [pulseEvent, setPulseEvent] = useState(null);
  const [interactionCount, setInteractionCount] = useState(0);
  const [toast, setToast] = useState("");

  const activeThread = useMemo(
    () => threads.find((item) => item.id === activeId) || threads[0],
    [threads, activeId]
  );

  const openWaitingCount = useMemo(
    () => threads.filter((item) => item.waitingMinutes !== null).length,
    [threads]
  );

  const showToast = (msg) => {
    setToast(msg);
  };

  const handleDispatchTest = () => {
    const preset =
      DISPATCH_CHANNELS.find((c) => c.id === selectedDispatch) ||
      DISPATCH_CHANNELS[0];
    const nowId = `live-${Date.now()}`;
    const newThread = {
      id: nowId,
      customer: preset.customer,
      channel: preset.id,
      status: "OPEN",
      assignee: null,
      waitingMinutes: 1,
      handoverNote: "",
      messages: [
        {
          id: `msg-${nowId}`,
          dir: "INBOUND",
          time: "Vừa xong",
          text: preset.text,
        },
      ],
    };

    setPulseEvent({ id: Date.now(), channel: preset.id });
    setThreads((prev) => [newThread, ...prev.slice(0, 3)]);
    setActiveId(nowId);
    setInteractionCount((c) => c + 1);
    showToast(
      preset.simulated
        ? `Đã bắn tin thử từ ${preset.short} (Mô phỏng) vào đầu hàng chờ.`
        : "Đã nhận tin mới từ Telegram (Kênh thật) và kích hoạt đồng hồ chờ."
    );
  };

  const handleClaim = (threadId) => {
    setThreads((prev) =>
      prev.map((item) =>
        item.id === threadId
          ? {
              ...item,
              status: "IN_PROGRESS",
              assignee: "Bạn (Ca trực)",
            }
          : item
      )
    );
    setInteractionCount((c) => c + 1);
    showToast(
      "Bạn đã nhận ca thành công. Mọi nhân viên khác thấy rõ người phụ trách ngay lập tức."
    );
  };

  const handleTakeover = (threadId) => {
    setThreads((prev) =>
      prev.map((item) =>
        item.id === threadId
          ? {
              ...item,
              status: "IN_PROGRESS",
              assignee: "Bạn (Tiếp quản)",
              handoverNote:
                item.handoverNote || "Đã tiếp quản ca trực từ đồng nghiệp.",
            }
          : item
      )
    );
    setInteractionCount((c) => c + 1);
    showToast(
      "Đã ghi nhận tiếp quản ca trực kèm ghi chú bàn giao của Minh."
    );
  };

  const handleSendSampleReply = (threadId) => {
    setThreads((prev) =>
      prev.map((item) => {
        if (item.id !== threadId) return item;
        const isLive = item.channel === "telegram";
        return {
          ...item,
          status: "IN_PROGRESS",
          assignee: item.assignee || "Bạn (Ca trực)",
          waitingMinutes: null,
          messages: [
            ...item.messages,
            {
              id: `reply-${Date.now()}`,
              dir: "OUTBOUND",
              time: "Vừa xong",
              sender: "Bạn",
              delivery: isLive ? "TELEGRAM_SENT" : "SIMULATED_OK",
              text: isLive
                ? "Chào bạn, kho vừa xác nhận kịp giao trước 16h30 hôm nay. Mình gửi mã vận đơn ngay nhé."
                : "Mình đã cập nhật yêu cầu của bạn trên hệ thống và sẽ báo lại ngay khi hoàn tất.",
            },
          ],
        };
      })
    );
    setInteractionCount((c) => c + 1);
    showToast(
      activeThread?.channel === "telegram"
        ? "Telegram xác nhận đã nhận tin. Đồng hồ chờ của khách đã dừng."
        : "Đã ghi nhận phản hồi trên kênh mô phỏng. Đồng hồ chờ đã dừng."
    );
  };

  const handleReset = () => {
    setThreads(INITIAL_THREADS);
    setActiveId("th-1");
    setInteractionCount(0);
    setToast("");
  };

  const enterProps = (delay, instantLead = false) =>
    reduced
      ? { initial: false, animate: { opacity: 1, y: 0 } }
      : instantLead
        ? {
            initial: { opacity: 0.96, y: 8 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.34, delay: 0, ease: EASE_OUT },
          }
        : {
            initial: { opacity: 0, y: 10 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.38, delay, ease: EASE_OUT },
          };

  return (
    <section
      id="top"
      ref={sectionRef}
      className="relative overflow-hidden bg-[var(--bg-canvas)] pt-24 pb-16 sm:pt-28 sm:pb-24"
    >
      <SignalCanvasBg theme={theme} pulseEvent={pulseEvent} />

      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8">
        {/* Centered Editorial Opening Block (Lead -> Support -> Actions) */}
        <motion.div
          style={reduced ? undefined : { y: headerY, opacity: headerOpacity }}
          className="mx-auto max-w-4xl text-center"
        >
          <motion.h1
            {...enterProps(0, true)}
            className="text-balance font-extrabold tracking-[-0.036em] text-[var(--text-primary)]"
            style={{
              fontSize: "clamp(2.35rem, 5.2vw, 4.35rem)",
              lineHeight: 1.07,
            }}
          >
            <span>Mọi tin nhắn khách hàng,</span>
            <span className="mt-1.5 block">
              gọn vào{" "}
              <span
                aria-hidden="true"
                className="mx-1 inline-flex -translate-y-0.5 items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 align-middle shadow-xs"
              >
                <ChannelIcon channel="telegram" className="h-5 w-5 sm:h-6 sm:w-6" />
                <ChannelIcon channel="shopee" className="h-5 w-5 sm:h-6 sm:w-6" />
                <ChannelIcon channel="zalo" className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>{" "}
              một bàn trực chung.
            </span>
          </motion.h1>

          <motion.p
            {...enterProps(0.07)}
            className="mx-auto mt-5 max-w-2xl text-balance text-base leading-relaxed text-[var(--text-secondary)] sm:text-[18px]"
          >
            Gom Telegram thật và ba kênh mô phỏng vào chung một hộp thư AWS. Rõ
            người nhận ca, không trễ hạn chờ, không gửi lặp.
          </motion.p>

          <motion.div
            {...enterProps(0.13)}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={onPrimaryAction}
              className="group inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-solid)] px-6 text-[14px] font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-[var(--accent-solid-hover)] active:scale-[0.98]"
            >
              <span>{authed ? "Mở hộp thư ngay" : "Đăng nhập Portal"}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            {authed && onOpenSimulator ? (
              <button
                type="button"
                onClick={onOpenSimulator}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 px-5 text-[14px] font-medium text-[var(--text-primary)] transition-[background-color,border-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
              >
                <span>Mở trình giả lập</span>
              </button>
            ) : (
              <a
                href="#story-theater"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-5 text-[14px] font-medium text-[var(--text-secondary)] transition-[color,background-color,border-color] duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <span>Xem 4 tình huống thực chiến</span>
                <ArrowDown className="h-4 w-4" />
              </a>
            )}
          </motion.div>
        </motion.div>

        {/* Live Interactive Mini-Cockpit right on Screen 1 with Apple/Linear Scroll Perspective Scrub */}
        <motion.div
          id="hero-stage"
          {...enterProps(0.19)}
          className="scroll-mt-24 mt-10 sm:mt-12"
          style={reduced ? undefined : { perspective: 1200 }}
        >
          <motion.div
            style={
              reduced
                ? undefined
                : {
                    scale: cockpitScale,
                    rotateX: cockpitRotateX,
                    y: cockpitY,
                    transformOrigin: "center top",
                  }
            }
            className="landing-cockpit-shadow overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            {/* Interactive Dispatch Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)]/80 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Bàn trực thử nghiệm trực tiếp
                </span>
                <span className="hidden text-[13px] text-[var(--text-muted)] sm:inline">
                  · {openWaitingCount} khách đang chờ phản hồi
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Chọn kênh bắn tin thử"
                  className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
                >
                  {DISPATCH_CHANNELS.map((item) => {
                    const active = selectedDispatch === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedDispatch(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium transition-[background-color,color] duration-150 sm:px-3 ${
                          active
                            ? "bg-[var(--bg-surface-selected)] text-[var(--accent-text)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <ChannelIcon channel={item.id} className="h-3.5 w-3.5" />
                        <span>{item.short}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleDispatchTest}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3.5 text-[13px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[var(--accent-solid-hover)] active:scale-[0.98]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Bắn thử tin khách</span>
                </button>

                {interactionCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReset}
                    title="Đặt lại hàng chờ mẫu"
                    aria-label="Đặt lại hàng chờ mẫu"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 2-Column Live Inbox Workspace Preview */}
            <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left Queue Pane */}
              <div className="bg-[var(--bg-canvas)]/55 p-3 lg:col-span-5">
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Hàng chờ hội thoại ({threads.length})
                  </span>
                  <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                    Ưu tiên theo thời gian chờ
                  </span>
                </div>

                <div className="space-y-1.5">
                  <AnimatePresence initial={false}>
                    {threads.map((thread) => {
                      const isSelected = thread.id === activeThread.id;
                      const lastMsg = thread.messages[thread.messages.length - 1];
                      const urgentWait =
                        thread.waitingMinutes !== null &&
                        thread.waitingMinutes >= 5;

                      return (
                        <motion.button
                          key={thread.id}
                          layout={!reduced}
                          initial={reduced ? false : { opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                          transition={{ duration: 0.22, ease: EASE_OUT }}
                          type="button"
                          onClick={() => setActiveId(thread.id)}
                          className={`relative flex w-full flex-col gap-1.5 rounded-2xl border p-3 text-left transition-[background-color,border-color] duration-150 ${
                            isSelected
                              ? "border-[var(--accent-solid)]/40 bg-[var(--bg-surface-selected)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          {urgentWait && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-rose-600"
                            />
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                                {thread.customer}
                              </span>
                              <ChannelBadge channel={thread.channel} compact />
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {thread.handoverNote && (
                                <span
                                  title={`Ghi chú bàn giao: ${thread.handoverNote}`}
                                  className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                >
                                  <NotebookPen className="h-3 w-3" />
                                </span>
                              )}
                              <StatusIcon status={thread.status} />
                            </div>
                          </div>

                          <p className="line-clamp-1 text-[13px] text-[var(--text-secondary)]">
                            {lastMsg?.text}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-0.5 text-[12px]">
                            <span className="text-[var(--text-muted)]">
                              {thread.assignee
                                ? `Phụ trách: ${thread.assignee}`
                                : "Chưa có người nhận"}
                            </span>

                            {thread.waitingMinutes !== null ? (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums ${
                                  urgentWait
                                    ? "bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]"
                                    : "bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]"
                                }`}
                              >
                                <Clock3 className="h-3 w-3" />
                                Chờ {thread.waitingMinutes}p
                              </span>
                            ) : (
                              <span className="font-mono text-[11.5px] text-[var(--status-ok-text)]">
                                Đã phản hồi
                              </span>
                            )}
                          </div>
                        </motion.button>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>

              {/* Right Active Conversation Detail Pane */}
              <div className="flex flex-col justify-between bg-[var(--bg-surface)] lg:col-span-7">
                <div>
                  {/* Thread Header with Single State-Driven CTA */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-subtle)] text-sm font-bold text-[var(--text-primary)]">
                        {activeThread.customer.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-bold text-[var(--text-primary)]">
                            {activeThread.customer}
                          </span>
                          <ChannelBadge channel={activeThread.channel} />
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                          {activeThread.assignee
                            ? `Đang do ${activeThread.assignee} phụ trách`
                            : "Chưa phân công · Bấm Nhận ca để giữ quyền xử lý"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {!activeThread.assignee && (
                        <button
                          type="button"
                          onClick={() => handleClaim(activeThread.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 text-[13px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[var(--accent-solid-hover)] active:scale-[0.98]"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Nhận ca</span>
                        </button>
                      )}

                      {activeThread.assignee === "Minh" && (
                        <button
                          type="button"
                          onClick={() => handleTakeover(activeThread.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface-subtle)]"
                        >
                          <span>Tiếp quản ca</span>
                        </button>
                      )}

                      {activeThread.assignee &&
                        activeThread.waitingMinutes !== null && (
                          <button
                            type="button"
                            onClick={() => handleSendSampleReply(activeThread.id)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 text-[13px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[var(--accent-solid-hover)] active:scale-[0.98]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Gửi phản hồi mẫu</span>
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Handover Note Callout when present */}
                  {activeThread.handoverNote && (
                    <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2 text-[13px] text-[var(--status-warn-text)] sm:mx-5">
                      <NotebookPen className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <strong>Ghi chú bàn giao:</strong>{" "}
                        {activeThread.handoverNote}
                      </span>
                    </div>
                  )}

                  {/* Messages Feed */}
                  <div className="dot-canvas space-y-3 p-4 sm:p-5">
                    {activeThread.messages.map((msg) => {
                      const isOut = msg.dir === "OUTBOUND";
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isOut ? "items-end" : "items-start"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                              isOut
                                ? "bubble-outbound rounded-br-md"
                                : "rounded-bl-md border border-[var(--bubble-in-border)] bg-[var(--bubble-in-bg)] text-[var(--text-primary)]"
                            }`}
                          >
                            {msg.text}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 px-1 text-[11.5px] text-[var(--text-muted)]">
                            <span className="font-mono tabular-nums">
                              {msg.time}
                            </span>
                            {isOut && msg.delivery === "TELEGRAM_SENT" && (
                              <span className="inline-flex items-center gap-1 font-medium text-[var(--status-ok-text)]">
                                <CheckCheck className="h-3.5 w-3.5" />
                                Telegram đã nhận
                              </span>
                            )}
                            {isOut && msg.delivery === "SIMULATED_OK" && (
                              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                                <Check className="h-3.5 w-3.5" />
                                Ghi nhận mô phỏng
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live feedback footer inside cockpit */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-rail)]/55 px-4 py-2.5 text-[12.5px] text-[var(--text-secondary)] sm:px-5">
                  <span>
                    {toast ||
                      "Thử bấm Bắn thử tin khách ở góc trên hoặc bấm Nhận ca để xem bàn trực phản hồi."}
                  </span>
                  {activeThread.assignee &&
                    activeThread.waitingMinutes === null && (
                      <span className="font-medium text-[var(--status-ok-text)]">
                        Không có khách chờ sót
                      </span>
                    )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
