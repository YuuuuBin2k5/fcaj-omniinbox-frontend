import { ArrowRight, ArrowUp } from "lucide-react";
import BrandLogo from "../../components/BrandLogo.jsx";

function ClosingHorizonArtwork({ theme = "light" }) {
  const isDark = theme === "dark";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <svg
        viewBox="0 0 1440 520"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        fill="none"
      >
        <defs>
          <radialGradient id="closingHorizonGlow" cx="50%" cy="100%" r="72%">
            <stop
              offset="0%"
              stopColor={isDark ? "#1D4ED8" : "#BFDBFE"}
              stopOpacity={isDark ? "0.45" : "0.92"}
            />
            <stop
              offset="52%"
              stopColor={isDark ? "#0F172A" : "#EFF6FF"}
              stopOpacity={isDark ? "0.25" : "0.65"}
            />
            <stop
              offset="100%"
              stopColor={isDark ? "#0D1117" : "#F8FAFC"}
              stopOpacity="0"
            />
          </radialGradient>
        </defs>

        <rect width="1440" height="520" fill="url(#closingHorizonGlow)" />

        {/* Architectural colonnade arcs framing left & right flanks */}
        <g
          stroke={isDark ? "rgba(147,197,253,0.16)" : "rgba(29,78,216,0.14)"}
          strokeWidth="1.2"
        >
          <path d="M-40 460 Q 220 340, 260 -20" />
          <path d="M40 500 Q 300 370, 350 -20" />
          <path d="M1480 460 Q 1220 340, 1180 -20" />
          <path d="M1400 500 Q 1140 370, 1090 -20" />
        </g>

        <line
          x1="0"
          y1="448"
          x2="1440"
          y2="448"
          stroke={isDark ? "rgba(96,165,250,0.22)" : "rgba(29,78,216,0.18)"}
          strokeWidth="1"
        />
      </svg>
      <div className="grain-overlay absolute inset-0" />
    </div>
  );
}

export default function ClosingBand({
  authed = false,
  theme = "light",
  onPrimaryAction,
  onOpenSimulator,
}) {
  return (
    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      {/* Horizon CTA Band */}
      <section className="relative overflow-hidden py-24 sm:py-28">
        <ClosingHorizonArtwork theme={theme} />

        <div className="relative z-10 mx-auto max-w-4xl px-5 text-center sm:px-8">
          <h2
            className="text-balance font-extrabold tracking-[-0.034em] text-[var(--text-primary)]"
            style={{
              fontSize: "clamp(2rem, 4.4vw, 3.5rem)",
              lineHeight: 1.09,
            }}
          >
            Sẵn sàng gom mọi kênh về một hộp thư rõ ràng?
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-[17.5px]">
            Đăng nhập bằng tài khoản nhân viên để tiếp nhận tin nhắn thật từ
            Telegram và kiểm thử toàn bộ quy trình bàn giao ca ngay trên AWS.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-[var(--accent-solid)] px-7 text-[15px] font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-[var(--accent-solid-hover)] active:scale-[0.98]"
            >
              <span>{authed ? "Mở hộp thư ngay" : "Đăng nhập Portal"}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            {authed && onOpenSimulator ? (
              <button
                type="button"
                onClick={onOpenSimulator}
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 text-[14.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface-subtle)]"
              >
                <span>Mở trình giả lập</span>
              </button>
            ) : (
              <a
                href="#hero-stage"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-6 text-[14.5px] font-medium text-[var(--text-secondary)] transition-[color,border-color,background-color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <span>Quay lại bàn trực thử</span>
                <ArrowUp className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Editorial Footer + Monumental Wordmark Close */}
      <footer className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pt-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-8 pb-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <BrandLogo size={28} showText />
              <p className="mt-3 max-w-sm text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                Hộp thư đa kênh trên kiến trúc AWS Serverless dành cho đội trực
                CSKH bán lẻ: rõ người phụ trách, giữ mốc chờ thật và minh bạch
                mọi kết quả gửi.
              </p>
            </div>

            <div className="md:col-span-3">
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                Điều hướng nhanh
              </p>
              <ul className="mt-3 space-y-2 text-[13.5px] text-[var(--text-secondary)]">
                <li>
                  <a href="#hero-stage" className="hover:text-[var(--text-primary)]">
                    Bàn trực thử nghiệm
                  </a>
                </li>
                <li>
                  <a href="#story-theater" className="hover:text-[var(--text-primary)]">
                    Bốn tình huống ca trực
                  </a>
                </li>
                <li>
                  <a href="#channel-truth" className="hover:text-[var(--text-primary)]">
                    Kênh thật và mô phỏng
                  </a>
                </li>
                <li>
                  <a href="#cloud-architecture" className="hover:text-[var(--text-primary)]">
                    Kiến trúc AWS Serverless
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                Phạm vi hệ thống
              </p>
              <ul className="mt-3 space-y-2 text-[13.5px] text-[var(--text-secondary)]">
                <li>1 kênh thật hai chiều: Telegram Bot API</li>
                <li>3 kênh kiểm thử mô phỏng: Shopee, Zalo, WebChat</li>
                <li>Định mức hạ tầng AWS: $8.50 USD / tháng (2 nhân viên)</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] py-5 text-[12.5px] text-[var(--text-muted)]">
            <span>OmniInbox · AWS Serverless Multi-Channel Support Inbox</span>
            <span>FCAJ Cloud Project</span>
          </div>
        </div>

        {/* Monumental Architectural Wordmark Baseline */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none overflow-hidden pt-2 text-center leading-none"
        >
          <span
            className="block translate-y-[18%] font-extrabold tracking-[-0.055em] text-[var(--text-primary)]/[0.06] dark:text-white/[0.05]"
            style={{ fontSize: "clamp(4.2rem, 15.5vw, 13.5rem)" }}
          >
            OmniInbox
          </span>
        </div>
      </footer>
    </div>
  );
}
