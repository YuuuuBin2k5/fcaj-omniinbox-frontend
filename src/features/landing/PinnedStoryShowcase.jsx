import { useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  AlertTriangle,
  CheckCheck,
  Clock3,
  Lock,
  NotebookPen,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";

const CHAPTERS = [
  {
    id: "sla",
    number: "01",
    shortLabel: "Giữ mốc chờ",
    title: "Khách nhắn nhắc không làm trôi đồng hồ chờ",
    body: "Khi khách hỏi lúc 09:00 rồi nhắn giục lúc 09:14, đồng hồ ưu tiên vẫn giữ mốc 09:00 để đẩy hội thoại lên đầu hàng chờ. Mở xem hay chuyển ca đều không xóa thời gian chờ của khách.",
    accent: "rgba(244, 63, 94, 0.24)",
  },
  {
    id: "claim",
    number: "02",
    shortLabel: "Tranh nhận 409",
    title: "Hai nhân viên trực chung, không giẫm chân nhau",
    body: "Nếu Minh và Lan cùng bấm nhận một hội thoại trống, hệ thống chỉ cấp quyền cho một người và cập nhật ngay màn hình người còn lại kèm ghi chú bàn giao đọc được trên cả hai máy.",
    accent: "rgba(37, 99, 235, 0.30)",
  },
  {
    id: "stale-close",
    number: "03",
    shortLabel: "Chặn đóng ca cũ",
    title: "Chặn đóng nhầm ca khi khách vừa đổi ý phút chót",
    body: "Nếu khách vừa gửi tin đổi địa chỉ trong lúc màn hình nhân viên chưa kịp tải mới, yêu cầu hoàn tất ca bị giữ lại để hiển thị tin mới và xác nhận lại trước khi đóng.",
    accent: "rgba(245, 158, 11, 0.24)",
  },
  {
    id: "delivery",
    number: "04",
    shortLabel: "Kết quả gửi thật",
    title: "Trạng thái gửi trung thực, tuyệt đối không gửi trùng",
    body: "Phân biệt rõ Telegram đã xác nhận nhận tin, gửi lỗi cần thử lại tại chỗ, và kết quả chưa rõ do rớt mạng để khóa tự gửi lặp tránh khách nhận hai câu trả lời giống nhau.",
    accent: "rgba(16, 185, 129, 0.24)",
  },
];

/* -------------------------------------------------------------------------- */
/* 1. Scrubbed In-Scene Micro-Choreography (Desktop Pinned Cinema)            */
/* -------------------------------------------------------------------------- */

function ScrubbedSlaScene({ progress }) {
  // Act 01 spans [0.00 .. 0.25]
  const barScaleY = useTransform(progress, [0.02, 0.16], [0.22, 1]);
  const reminderOpacity = useTransform(progress, [0.05, 0.14], [0.18, 1]);
  const reminderY = useTransform(progress, [0.05, 0.14], [18, 0]);
  const badgeScale = useTransform(progress, [0.08, 0.17], [0.92, 1]);
  const footOpacity = useTransform(progress, [0.11, 0.19], [0.25, 1]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
        <div>
          <p className="text-[15px] font-semibold text-white">
            Thu Hà · Telegram (Kênh thật)
          </p>
          <p className="text-[13px] text-slate-400">
            Mốc chờ cố định từ tin đầu tiên chưa phản hồi: 09:00
          </p>
        </div>
        <motion.span
          style={{ scale: badgeScale }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/18 px-3 py-1 font-mono text-[12.5px] font-semibold tabular-nums text-rose-200"
        >
          <Clock3 className="h-3.5 w-3.5" />
          Chờ 14 phút
        </motion.span>
      </div>

      <div className="relative space-y-3 pl-4">
        <motion.span
          aria-hidden="true"
          style={{ scaleY: barScaleY, transformOrigin: "top" }}
          className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-rose-500"
        />

        <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3.5">
          <div className="flex items-center justify-between text-[12px] text-slate-400">
            <span>Khách hỏi lần đầu</span>
            <span className="font-mono tabular-nums text-amber-300">
              09:00 · Mốc SLA
            </span>
          </div>
          <p className="mt-1.5 text-[14px] text-slate-100">
            Shop kiểm tra giúp mình đơn #TG2041 có kịp giao trước 17h không?
          </p>
        </div>

        <motion.div
          style={{ opacity: reminderOpacity, y: reminderY }}
          className="rounded-xl border border-rose-400/35 bg-rose-500/[0.10] p-3.5"
        >
          <div className="flex items-center justify-between text-[12px] text-rose-200/85">
            <span>Khách nhắn nhắc thêm</span>
            <span className="font-mono tabular-nums">
              09:14 · Không reset đồng hồ
            </span>
          </div>
          <p className="mt-1.5 text-[14px] text-white">
            Alo shop ơi, mình đang cần gấp để mang đi công tác tối nay.
          </p>
        </motion.div>
      </div>

      <motion.div
        style={{ opacity: footOpacity }}
        className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 text-[13px] text-slate-200"
      >
        <span>
          Tin nhắc vào đúng một lần. Hàng chờ vẫn ghim nguyên mốc chờ 14 phút.
        </span>
        <span className="shrink-0 font-mono text-[11.5px] text-rose-300">
          Ưu tiên #1
        </span>
      </motion.div>
    </div>
  );
}

function ScrubbedClaimScene({ progress }) {
  // Act 02 spans [0.25 .. 0.50]
  const minhX = useTransform(progress, [0.24, 0.34], [-18, 0]);
  const lanX = useTransform(progress, [0.26, 0.37], [18, 0]);
  const noteOpacity = useTransform(progress, [0.33, 0.42], [0.15, 1]);
  const noteY = useTransform(progress, [0.33, 0.42], [16, 0]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-white">
          <Users className="h-4 w-4 text-blue-400" />
          <span>Tranh nhận đồng thời giữa hai trình duyệt</span>
        </div>
        <span className="font-mono text-[12px] text-blue-300">
          Conditional Write
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3.5">
        <motion.div
          style={{ x: minhX }}
          className="rounded-2xl border border-emerald-400/45 bg-emerald-500/[0.09] p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-[13.5px] font-semibold text-white">
              Màn hình Minh
            </span>
            <span className="font-mono text-[11.5px] text-emerald-300">
              200 · Giữ quyền
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-200">
            Minh nhận ca thành công và lưu ghi chú bàn giao ngay trên phiên trực.
          </p>
          <div className="mt-3 flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-300">
            <UserCheck className="h-3.5 w-3.5" />
            <span>Phụ trách: Minh</span>
          </div>
        </motion.div>

        <motion.div
          style={{ x: lanX }}
          className="rounded-2xl border border-amber-400/40 bg-amber-500/[0.09] p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-[13.5px] font-semibold text-white">
              Màn hình Lan
            </span>
            <span className="font-mono text-[11.5px] text-amber-300">
              409 · Tự đồng bộ
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-200">
            Hệ thống báo Minh vừa nhận trước và cập nhật màn hình Lan lập tức.
          </p>
          <div className="mt-3 text-[12.5px] font-medium text-amber-200">
            Tiếp quản cần xác nhận rõ ràng
          </div>
        </motion.div>
      </div>

      <motion.div
        style={{ opacity: noteOpacity, y: noteY }}
        className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/[0.10] p-3.5 text-[13.5px] text-amber-100"
      >
        <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <div>
          <span className="font-semibold text-amber-200">
            Ghi chú bàn giao đồng bộ cho Lan:
          </span>{" "}
          Đã hỏi kho, hẹn báo khách trước 15:00.
        </div>
      </motion.div>
    </div>
  );
}

function ScrubbedStaleCloseScene({ progress }) {
  // Act 03 spans [0.50 .. 0.75]
  const incomingOpacity = useTransform(progress, [0.50, 0.59], [0.2, 1]);
  const incomingY = useTransform(progress, [0.50, 0.59], [16, 0]);
  const guardOpacity = useTransform(progress, [0.57, 0.67], [0.1, 1]);
  const guardY = useTransform(progress, [0.57, 0.67], [20, 0]);
  const guardScale = useTransform(progress, [0.57, 0.67], [0.96, 1]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3.5">
        <div>
          <p className="text-[15px] font-semibold text-white">
            Bảo vệ chống đóng nhầm ca cũ
          </p>
          <p className="text-[13px] text-slate-400">
            Đối chiếu mốc tin mới nhất trước khi cho phép hoàn tất
          </p>
        </div>
        <span className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono text-[11.5px] text-amber-200">
          expectedLastMessageAt
        </span>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 text-[13.5px] text-slate-300">
          <span className="font-mono text-[12px] text-slate-400">10:12 ·</span>{" "}
          Nhân viên mở xem từ trước và bấm Hoàn tất ca trên màn hình cũ.
        </div>

        <motion.div
          style={{ opacity: incomingOpacity, y: incomingY }}
          className="rounded-xl border border-amber-400/50 bg-amber-500/14 p-3.5"
        >
          <div className="flex items-center justify-between text-[12px] text-amber-200">
            <span className="font-semibold">Tin khách vừa đến máy chủ</span>
            <span className="font-mono tabular-nums">10:14:02</span>
          </div>
          <p className="mt-1.5 text-[14px] font-medium text-white">
            Khoan shop ơi, cho mình đổi địa chỉ giao sang Quận 3 nhé!
          </p>
        </motion.div>

        <motion.div
          style={{ opacity: guardOpacity, y: guardY, scale: guardScale }}
          className="flex items-start gap-2.5 rounded-xl border border-rose-400/45 bg-rose-500/14 p-3.5 text-[13.5px] text-rose-100"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <div>
            <p className="font-semibold text-rose-200">
              Đã giữ ca mở và nạp tin mới (Chặn đóng ca cũ)
            </p>
            <p className="mt-1 text-rose-100/90">
              Máy chủ phát hiện có tin mới sau mốc nhân viên xem nên giữ ca mở,
              khoanh sáng địa chỉ mới và yêu cầu xác nhận lại.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function ScrubbedDeliveryScene({ progress }) {
  // Act 04 spans [0.75 .. 1.00]
  const c1Y = useTransform(progress, [0.74, 0.82], [18, 0]);
  const c2Y = useTransform(progress, [0.78, 0.87], [22, 0]);
  const c3Y = useTransform(progress, [0.82, 0.92], [26, 0]);
  const c1O = useTransform(progress, [0.74, 0.82], [0.25, 1]);
  const c2O = useTransform(progress, [0.78, 0.87], [0.2, 1]);
  const c3O = useTransform(progress, [0.82, 0.92], [0.15, 1]);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <p className="text-[15px] font-semibold text-white">
          Ba trạng thái gửi trung thực theo thực tế mạng
        </p>
        <span className="font-mono text-[11.5px] text-emerald-300">
          requestId Guard
        </span>
      </div>

      <motion.div
        style={{ y: c1Y, opacity: c1O }}
        className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3.5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-emerald-200">
            <CheckCheck className="h-4 w-4" />
            <span>Telegram đã xác nhận tiếp nhận</span>
          </div>
          <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
            SENT
          </span>
        </div>
        <p className="mt-1.5 text-[13px] text-slate-200">
          Khép lượt chờ sạch sẽ; không đánh tráo thành trạng thái khách đã đọc.
        </p>
      </motion.div>

      <motion.div
        style={{ y: c2Y, opacity: c2O }}
        className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3.5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-rose-200">
            <RefreshCw className="h-4 w-4" />
            <span>Gửi lỗi đã xác nhận · Thử lại tại chỗ</span>
          </div>
          <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[11px] text-rose-200">
            FAILED
          </span>
        </div>
        <p className="mt-1.5 text-[13px] text-slate-200">
          Bấm Thử lại tin này cập nhật đúng bản ghi tin cũ và vẫn giữ đồng hồ chờ.
        </p>
      </motion.div>

      <motion.div
        style={{ y: c3Y, opacity: c3O }}
        className="rounded-xl border border-amber-400/40 bg-amber-500/12 p-3.5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-amber-200">
            <Lock className="h-4 w-4" />
            <span>Chưa rõ kết quả · Khóa tự gửi lặp</span>
          </div>
          <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[11px] text-amber-200">
            UNKNOWN
          </span>
        </div>
        <p className="mt-1.5 text-[13px] text-slate-200">
          Rớt mạng giữa chừng sẽ giữ lịch sử và chặn gửi trùng tránh khách nhận hai câu trả lời.
        </p>
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Scrubbed Slot Wrappers (Zero React re-render per scroll frame!)         */
/* -------------------------------------------------------------------------- */

const ACT_RANGES = [
  { enterStart: 0.0, holdStart: 0.0, holdEnd: 0.21, exitEnd: 0.26 },
  { enterStart: 0.21, holdStart: 0.26, holdEnd: 0.46, exitEnd: 0.51 },
  { enterStart: 0.46, holdStart: 0.51, holdEnd: 0.71, exitEnd: 0.76 },
  { enterStart: 0.71, holdStart: 0.76, holdEnd: 1.0, exitEnd: 1.0 },
];

function ScrubbedActText({ chapter, index, progress }) {
  const range = ACT_RANGES[index];
  const isFirst = index === 0;
  const isLast = index === CHAPTERS.length - 1;

  const opacity = useTransform(
    progress,
    isFirst
      ? [0, range.holdEnd, range.exitEnd]
      : isLast
        ? [range.enterStart, range.holdStart, 1]
        : [range.enterStart, range.holdStart, range.holdEnd, range.exitEnd],
    isFirst ? [1, 1, 0] : isLast ? [0, 1, 1] : [0, 1, 1, 0]
  );

  const y = useTransform(
    progress,
    isFirst
      ? [0, range.holdEnd, range.exitEnd]
      : isLast
        ? [range.enterStart, range.holdStart, 1]
        : [range.enterStart, range.holdStart, range.holdEnd, range.exitEnd],
    isFirst ? [0, 0, -24] : isLast ? [26, 0, 0] : [26, 0, 0, -24]
  );

  return (
    <motion.div
      style={{ opacity, y }}
      className="col-start-1 row-start-1 flex flex-col justify-center"
    >
      <div className="flex items-center gap-3">
        <span className="font-mono text-sm font-bold tabular-nums text-blue-400">
          {chapter.number} / 04
        </span>
        <span className="h-px w-12 bg-blue-500/50" />
      </div>
      <h3
        className="mt-4 text-balance font-extrabold tracking-[-0.03em] text-white"
        style={{ fontSize: "clamp(1.65rem, 2.7vw, 2.35rem)", lineHeight: 1.15 }}
      >
        {chapter.title}
      </h3>
      <p className="mt-4 text-[16px] leading-relaxed text-slate-300">
        {chapter.body}
      </p>
    </motion.div>
  );
}

function ScrubbedActStageCard({ index, progress, activeAct, children }) {
  const range = ACT_RANGES[index];
  const isFirst = index === 0;
  const isLast = index === CHAPTERS.length - 1;

  const opacity = useTransform(
    progress,
    isFirst
      ? [0, range.holdEnd, range.exitEnd]
      : isLast
        ? [range.enterStart, range.holdStart, 1]
        : [range.enterStart, range.holdStart, range.holdEnd, range.exitEnd],
    isFirst ? [1, 1, 0] : isLast ? [0, 1, 1] : [0, 1, 1, 0]
  );

  const scale = useTransform(
    progress,
    isFirst
      ? [0, range.holdEnd, range.exitEnd]
      : isLast
        ? [range.enterStart, range.holdStart, 1]
        : [range.enterStart, range.holdStart, range.holdEnd, range.exitEnd],
    isFirst ? [1, 1, 0.94] : isLast ? [0.94, 1, 1] : [0.94, 1, 1, 0.94]
  );

  const y = useTransform(
    progress,
    isFirst
      ? [0, range.holdEnd, range.exitEnd]
      : isLast
        ? [range.enterStart, range.holdStart, 1]
        : [range.enterStart, range.holdStart, range.holdEnd, range.exitEnd],
    isFirst ? [0, 0, -28] : isLast ? [32, 0, 0] : [32, 0, 0, -28]
  );

  return (
    <motion.div
      style={{ opacity, scale, y }}
      className={`col-start-1 row-start-1 ${
        activeAct === index ? "pointer-events-auto z-10" : "pointer-events-none z-0"
      }`}
    >
      {children}
    </motion.div>
  );
}

function FilmstripPill({ chapter, index, progress, active, onJump }) {
  const start = index * 0.25;
  const end = (index + 1) * 0.25;
  const fillScaleX = useTransform(progress, [start, end], [0, 1]);

  return (
    <button
      type="button"
      onClick={() => onJump(index)}
      aria-current={active ? "step" : undefined}
      className={`group relative overflow-hidden rounded-xl border px-3 py-2 text-left transition-colors duration-150 ${
        active
          ? "border-blue-400/50 bg-white/[0.08] text-white"
          : "border-white/10 bg-white/[0.025] text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
      }`}
    >
      <div className="flex items-center gap-2 text-[12.5px] font-semibold">
        <span className="font-mono text-[11px] tabular-nums text-blue-400">
          {chapter.number}
        </span>
        <span className="truncate">{chapter.shortLabel}</span>
      </div>
      <div
        aria-hidden="true"
        className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-white/10"
      >
        <motion.div
          style={{ scaleX: fillScaleX, transformOrigin: "left" }}
          className="h-full bg-blue-400"
        />
      </div>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Clean Interactive Fallback (Mobile < 1024px & prefers-reduced-motion)   */
/* -------------------------------------------------------------------------- */

function StaticMobileChapterCard({ id }) {
  const [reminded, setReminded] = useState(true);
  const [raced, setRaced] = useState(true);
  const [attemptedClose, setAttemptedClose] = useState(true);
  const [deliveryMode, setDeliveryMode] = useState("UNKNOWN");

  if (id === "sla") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <p className="text-[14px] font-semibold text-white">
            Thu Hà · Telegram (Kênh thật)
          </p>
          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 font-mono text-[12px] font-semibold tabular-nums text-rose-300">
            <Clock3 className="h-3.5 w-3.5" />
            Chờ 14 phút
          </span>
        </div>
        <div className="relative space-y-2.5 pl-3.5">
          <span
            aria-hidden="true"
            className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-rose-500"
          />
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[13px] text-slate-100">
            <div className="mb-1 flex justify-between font-mono text-[11px] text-amber-300">
              <span>Khách hỏi lần đầu</span>
              <span>09:00</span>
            </div>
            Shop kiểm tra giúp mình đơn #TG2041 có kịp giao trước 17h không?
          </div>
          {reminded && (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/[0.08] p-3 text-[13px] text-white">
              <div className="mb-1 flex justify-between font-mono text-[11px] text-rose-200">
                <span>Khách nhắn nhắc</span>
                <span>09:14 · Không reset</span>
              </div>
              Alo shop ơi, mình đang cần gấp để mang đi công tác tối nay.
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setReminded((v) => !v)}
          className="rounded-lg border border-blue-400/40 bg-blue-600/20 px-3 py-1.5 text-[12.5px] font-semibold text-blue-200"
        >
          {reminded ? "Ẩn tin nhắc" : "Thử khách nhắn nhắc 09:14"}
        </button>
      </div>
    );
  }

  if (id === "claim") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-semibold text-white">
            Tranh nhận Minh &amp; Lan
          </span>
          <button
            type="button"
            onClick={() => setRaced((v) => !v)}
            className="rounded-lg border border-blue-400/40 bg-blue-600/20 px-2.5 py-1 text-[12px] font-semibold text-blue-200"
          >
            {raced ? "Đặt lại" : "Thử tranh nhận"}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-[13px] text-slate-200">
            <strong className="text-emerald-300">Minh (200):</strong>{" "}
            {raced ? "Nhận ca thành công." : "Ca trống sẵn sàng."}
          </div>
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-[13px] text-slate-200">
            <strong className="text-amber-300">Lan (409):</strong>{" "}
            {raced ? "Tự đồng bộ tên Minh." : "Ca trống sẵn sàng."}
          </div>
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/[0.08] p-3 text-[12.5px] text-amber-100">
          <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <span>Ghi chú bàn giao: Đã hỏi kho, hẹn báo khách trước 15:00.</span>
        </div>
      </div>
    );
  }

  if (id === "stale-close") {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-amber-400/45 bg-amber-500/12 p-3 text-[13px] text-white">
          <strong className="text-amber-200">10:14:02 · Tin mới:</strong> Khoan
          shop ơi, cho mình đổi địa chỉ giao sang Quận 3 nhé!
        </div>
        {attemptedClose && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/12 p-3 text-[13px] text-rose-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>Đã giữ ca mở và nạp tin mới thay vì đóng nhầm.</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setAttemptedClose((v) => !v)}
          className="rounded-lg border border-blue-400/40 bg-blue-600/20 px-3 py-1.5 text-[12.5px] font-semibold text-blue-200"
        >
          {attemptedClose ? "Ẩn cảnh báo" : "Thử bấm Hoàn tất ca cũ"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {["SENT", "FAILED", "UNKNOWN"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setDeliveryMode(st)}
            className={`rounded-lg border px-2.5 py-1 font-mono text-[11.5px] font-semibold ${
              deliveryMode === st
                ? "border-blue-400 bg-blue-600 text-white"
                : "border-white/15 bg-white/[0.04] text-slate-300"
            }`}
          >
            {st}
          </button>
        ))}
      </div>
      <div className="flex items-start gap-2 rounded-xl border border-white/12 bg-white/[0.04] p-3 text-[13px] text-slate-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <span>
          {deliveryMode === "SENT" &&
            "Telegram xác nhận đã nhận yêu cầu gửi; tách biệt với trạng thái khách đã đọc."}
          {deliveryMode === "FAILED" &&
            "Gửi lỗi đã xác nhận; bấm Thử lại cập nhật đúng tin cũ, không tạo trùng."}
          {deliveryMode === "UNKNOWN" &&
            "Mất kết nối giữa chừng; giữ lịch sử và khóa tự gửi lặp theo requestId."}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Desktop Pinned Scrollytelling Cinema (isolated so target ref is mounted) */
/* -------------------------------------------------------------------------- */

function DesktopScrubCinema() {
  const runwayRef = useRef(null);
  const lastActRef = useRef(0);
  const [activeAct, setActiveAct] = useState(0);

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ["start start", "end end"],
  });

  // Apple critically-damped inertia scrubbing: buttery smooth even with stepped mouse wheels
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 28,
    mass: 0.42,
  });

  // Ambient spotlight orb glides smoothly across the cinema backdrop during scrub
  const auraX = useTransform(
    smoothProgress,
    [0, 0.35, 0.7, 1],
    ["-12%", "8%", "-6%", "10%"]
  );
  const auraScale = useTransform(smoothProgress, [0, 0.5, 1], [0.95, 1.12, 1.0]);

  useMotionValueEvent(smoothProgress, "change", (latest) => {
    const idx = Math.min(3, Math.max(0, Math.floor(latest * 4)));
    if (idx !== lastActRef.current) {
      lastActRef.current = idx;
      setActiveAct(idx);
    }
  });

  const handleJumpToAct = (index) => {
    const el = runwayRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sectionTop = rect.top + window.scrollY;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetProgress = index === 0 ? 0.04 : index * 0.25 + 0.12;
    const targetY = sectionTop + scrollable * Math.min(0.96, targetProgress);
    window.scrollTo({
      top: targetY,
      behavior: "smooth",
    });
  };

  return (
    <div ref={runwayRef} className="relative hidden lg:block lg:h-[360vh]">
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden pt-20 pb-6 xl:pt-24 xl:pb-8">
        {/* Ambient studio backlight reacting smoothly to scroll */}
        <motion.div
          aria-hidden="true"
          style={{
            x: auraX,
            scale: auraScale,
            background: `radial-gradient(circle at center, ${CHAPTERS[activeAct].accent}, transparent 68%)`,
          }}
          className="pointer-events-none absolute top-1/2 left-1/2 h-[640px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-[background] duration-500"
        />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 xl:px-8">
          {/* Top Header & Scrubbable 4-Act Filmstrip Bar */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <h2
                className="text-balance font-extrabold tracking-[-0.032em] text-white"
                style={{
                  fontSize: "clamp(1.65rem, 2.9vw, 2.45rem)",
                  lineHeight: 1.12,
                }}
              >
                Bốn tình huống dễ làm sót khách nhất trong ca trực.
              </h2>
            </div>
            <p className="text-[13px] font-medium text-slate-400">
              Cuộn chậm để tua từng tình huống hoặc bấm chọn nhanh bên dưới
            </p>
          </div>

          <div className="mt-5 grid grid-cols-4 gap-3">
            {CHAPTERS.map((chapter, idx) => (
              <FilmstripPill
                key={chapter.id}
                chapter={chapter}
                index={idx}
                progress={smoothProgress}
                active={activeAct === idx}
                onJump={handleJumpToAct}
              />
            ))}
          </div>

          {/* Asymmetric 42% / 58% Pinned Cinema Stage */}
          <div className="mt-6 grid grid-cols-12 items-center gap-8 xl:mt-8 xl:gap-10">
            {/* Left Scrubbed Narrative Copy */}
            <div className="col-span-5 grid min-h-[250px]">
              {CHAPTERS.map((chapter, idx) => (
                <ScrubbedActText
                  key={chapter.id}
                  chapter={chapter}
                  index={idx}
                  progress={smoothProgress}
                />
              ))}
            </div>

            {/* Right Scrubbed Hardware-Bezel Product Theater */}
            <div className="col-span-7">
              <div className="relative rounded-3xl border border-white/14 bg-[#111827]/95 p-5 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.9)] xl:p-6">
                <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                    <span className="text-[13.5px] font-semibold text-white">
                      Hồi {CHAPTERS[activeAct].number} ·{" "}
                      {CHAPTERS[activeAct].shortLabel}
                    </span>
                  </div>
                  <span className="font-mono text-[11.5px] tabular-nums text-slate-400">
                    Cuộn để tua hoạt cảnh
                  </span>
                </div>

                <div className="grid min-h-[285px] items-center xl:min-h-[300px]">
                  <ScrubbedActStageCard
                    index={0}
                    progress={smoothProgress}
                    activeAct={activeAct}
                  >
                    <ScrubbedSlaScene progress={smoothProgress} />
                  </ScrubbedActStageCard>

                  <ScrubbedActStageCard
                    index={1}
                    progress={smoothProgress}
                    activeAct={activeAct}
                  >
                    <ScrubbedClaimScene progress={smoothProgress} />
                  </ScrubbedActStageCard>

                  <ScrubbedActStageCard
                    index={2}
                    progress={smoothProgress}
                    activeAct={activeAct}
                  >
                    <ScrubbedStaleCloseScene progress={smoothProgress} />
                  </ScrubbedActStageCard>

                  <ScrubbedActStageCard
                    index={3}
                    progress={smoothProgress}
                    activeAct={activeAct}
                  >
                    <ScrubbedDeliveryScene progress={smoothProgress} />
                  </ScrubbedActStageCard>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Main Export: Apple / Linear Pinned Scrollytelling Cinema                */
/* -------------------------------------------------------------------------- */

export default function PinnedStoryShowcase() {
  const reduced = useReducedMotion();

  return (
    <section
      id="story-theater"
      className="landing-dark-band scroll-mt-24 relative border-y border-white/10"
    >
      {/* DESKTOP (lg+ & motion enabled): True Apple/Linear Full-Viewport Pin & Scrub Scrollytelling */}
      {!reduced && <DesktopScrubCinema />}

      {/* MOBILE (< 1024px) & prefers-reduced-motion: Clean Stacked Flow (zero sticky traps) */}
      <div className={reduced ? "py-24 sm:py-28" : "py-20 lg:hidden"}>
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <div className="max-w-3xl">
            <h2
              className="text-balance font-extrabold tracking-[-0.032em] text-white"
              style={{
                fontSize: "clamp(1.85rem, 3.8vw, 2.85rem)",
                lineHeight: 1.12,
              }}
            >
              Bốn tình huống dễ làm sót khách nhất trong ca trực.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Mỗi cơ chế dưới đây giải quyết đúng một rủi ro thực tế khi hai
              nhân viên cùng vận hành một hộp thư.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {CHAPTERS.map((chapter) => (
              <div
                key={chapter.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-white/12 bg-[#111827] p-5"
              >
                <div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-400">
                    {chapter.number}
                  </span>
                  <h3 className="mt-2 text-[18px] font-bold tracking-tight text-white">
                    {chapter.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-slate-300">
                    {chapter.body}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B101B]/80 p-3.5">
                  <StaticMobileChapterCard id={chapter.id} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
