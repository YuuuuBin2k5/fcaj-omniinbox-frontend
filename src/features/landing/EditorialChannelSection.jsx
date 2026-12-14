import { useState } from "react";
import { ChannelBadge, ChannelIcon } from "../../components/ChannelBadge.jsx";

const CHANNELS = [
  {
    id: "telegram",
    name: "Telegram",
    simulated: false,
    role: "Kênh thật hai chiều",
    summary:
      "Kết nối trực tiếp Bot API ngoài thực tế. Nhân viên nhận tin khách thật, phản hồi đi ra máy khách thật và nhận đúng trạng thái xác nhận từ Telegram.",
  },
  {
    id: "shopee",
    name: "Shopee",
    simulated: true,
    role: "Kênh mô phỏng kiểm thử",
    summary:
      "Mô phỏng kịch bản khách hỏi đơn hàng, giục giao gấp và đổi địa chỉ để chứng minh cơ chế chuẩn hóa dữ liệu từ nhiều nguồn.",
  },
  {
    id: "zalo",
    name: "Zalo",
    simulated: true,
    role: "Kênh mô phỏng kiểm thử",
    summary:
      "Mô phỏng khách nhắn lại sau khi đóng ca để kiểm tra tự động mở lại hội thoại và giữ đúng người phụ trách trước đó.",
  },
  {
    id: "webchat",
    name: "WebChat",
    simulated: true,
    role: "Kênh mô phỏng kiểm thử",
    summary:
      "Mô phỏng luồng tin nhắn trực tiếp từ website bán hàng, chạy qua cùng hàng đợi SQS và bộ phân công ca trực.",
  },
];

function EditorialDeskArtwork({ activeChannel, theme = "light" }) {
  const isDark = theme === "dark";
  const tileOpacity = (id) => (activeChannel === id ? 1 : 0.62);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
      <svg
        viewBox="0 0 640 480"
        className="h-auto w-full"
        role="img"
        aria-label="Minh họa kiến trúc bốn kênh hội tụ về một bàn điều phối OmniInbox"
        fill="none"
      >
        <defs>
          <linearGradient id="deskBase" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isDark ? "#131C2E" : "#F8FAFC"} />
            <stop offset="100%" stopColor={isDark ? "#0D1320" : "#E2E8F0"} />
          </linearGradient>
          <linearGradient id="centralPlane" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isDark ? "#2563EB" : "#1D4ED8"} stopOpacity="0.92" />
            <stop offset="100%" stopColor={isDark ? "#1E3A8A" : "#1E40AF"} stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="glassSlab" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isDark ? "#1E293B" : "#FFFFFF"} stopOpacity="0.96" />
            <stop offset="100%" stopColor={isDark ? "#0F172A" : "#F1F5F9"} stopOpacity="0.86" />
          </linearGradient>
          <radialGradient id="deskGlow" cx="56%" cy="46%" r="48%">
            <stop offset="0%" stopColor="#2563EB" stopOpacity={isDark ? "0.28" : "0.14"} />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Studio backdrop */}
        <rect
          width="640"
          height="480"
          rx="20"
          fill={isDark ? "#0B101B" : "#F1F5F9"}
        />
        <rect width="640" height="480" rx="20" fill="url(#deskGlow)" />

        {/* Subtle architectural daylight window shadows */}
        <g opacity={isDark ? "0.08" : "0.35"}>
          <polygon points="440,0 560,0 380,480 260,480" fill="#FFFFFF" />
          <polygon points="590,0 640,0 470,480 420,480" fill="#FFFFFF" />
        </g>

        {/* Isometric desk platform slab */}
        <polygon
          points="320,92 590,224 320,384 50,252"
          fill="url(#deskBase)"
          stroke={isDark ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.10)"}
          strokeWidth="1.2"
        />
        <polygon
          points="50,252 320,384 320,402 50,270"
          fill={isDark ? "#090E18" : "#CBD5E1"}
        />
        <polygon
          points="320,384 590,224 590,242 320,402"
          fill={isDark ? "#0F172A" : "#94A3B8"}
          fillOpacity={isDark ? "0.95" : "0.45"}
        />

        {/* 4 Isometric Routing Conduits */}
        {/* Telegram LIVE conduit — solid optical emerald/cobalt beam */}
        <path
          d="M 164 252 L 265 202 L 325 232"
          stroke={activeChannel === "telegram" ? "#10B981" : "#0284C7"}
          strokeWidth={activeChannel === "telegram" ? "3" : "2"}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 164 252 L 265 202 L 325 232"
          stroke="#6EE7B7"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="landing-optical-dash"
        />

        {/* Shopee SIMULATED conduit — dashed frosted lane */}
        <path
          d="M 224 282 L 300 244 L 340 250"
          stroke={activeChannel === "shopee" ? "#EA580C" : isDark ? "#64748B" : "#94A3B8"}
          strokeWidth={activeChannel === "shopee" ? "2.4" : "1.5"}
          strokeDasharray="5 5"
          strokeLinecap="round"
        />

        {/* Zalo SIMULATED conduit */}
        <path
          d="M 284 312 L 348 278 L 368 264"
          stroke={activeChannel === "zalo" ? "#2563EB" : isDark ? "#64748B" : "#94A3B8"}
          strokeWidth={activeChannel === "zalo" ? "2.4" : "1.5"}
          strokeDasharray="5 5"
          strokeLinecap="round"
        />

        {/* WebChat SIMULATED conduit */}
        <path
          d="M 344 342 L 406 306 L 392 274"
          stroke={activeChannel === "webchat" ? "#0D9488" : isDark ? "#64748B" : "#94A3B8"}
          strokeWidth={activeChannel === "webchat" ? "2.4" : "1.5"}
          strokeDasharray="5 5"
          strokeLinecap="round"
        />

        {/* 4 Isometric Frosted Glass Routing Tiles along left edge */}
        {[
          {
            id: "telegram",
            cx: 152,
            cy: 256,
            fill: isDark ? "#064E3B" : "#ECFDF5",
            stroke: "#10B981",
            dashed: false,
          },
          {
            id: "shopee",
            cx: 212,
            cy: 286,
            fill: isDark ? "#1E293B" : "#FFF7ED",
            stroke: "#EA580C",
            dashed: true,
          },
          {
            id: "zalo",
            cx: 272,
            cy: 316,
            fill: isDark ? "#1E293B" : "#EFF6FF",
            stroke: "#2563EB",
            dashed: true,
          },
          {
            id: "webchat",
            cx: 332,
            cy: 346,
            fill: isDark ? "#1E293B" : "#F0FDFA",
            stroke: "#0D9488",
            dashed: true,
          },
        ].map((tile) => (
          <g
            key={tile.id}
            opacity={tileOpacity(tile.id)}
            style={{ transition: "opacity 200ms ease" }}
          >
            <polygon
              points={`${tile.cx},${tile.cy - 22} ${tile.cx + 38},${tile.cy - 3} ${tile.cx},${tile.cy + 16} ${tile.cx - 38},${tile.cy - 3}`}
              fill={tile.fill}
              stroke={tile.stroke}
              strokeWidth={activeChannel === tile.id ? "2" : "1.2"}
              strokeDasharray={tile.dashed ? "4 3" : undefined}
            />
            <circle
              cx={tile.cx}
              cy={tile.cy - 3}
              r={activeChannel === tile.id ? 5.5 : 4}
              fill={tile.stroke}
            />
          </g>
        ))}

        {/* Central Unified Frosted-Glass Dispatch Monolith */}
        <g>
          {/* Base shadow */}
          <polygon
            points="392,188 512,248 418,296 298,236"
            fill="#0F172A"
            fillOpacity={isDark ? "0.55" : "0.11"}
          />
          {/* Rear translucent frosted glass pane */}
          <polygon
            points="318,128 486,210 486,274 318,192"
            fill="url(#glassSlab)"
            stroke={isDark ? "rgba(148,163,184,0.28)" : "rgba(15,23,42,0.14)"}
            strokeWidth="1.2"
          />
          {/* Luminous Signal Cobalt central glass plane */}
          <polygon
            points="332,114 500,196 500,260 332,178"
            fill="url(#centralPlane)"
            stroke="rgba(147,197,253,0.65)"
            strokeWidth="1.2"
          />
          {/* Minimal architectural queue bars on the luminous slab (no garbled text) */}
          <line
            x1="352"
            y1="146"
            x2="424"
            y2="181"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.92"
          />
          <line
            x1="352"
            y1="164"
            x2="462"
            y2="218"
            stroke="#BFDBFE"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.72"
          />
          <line
            x1="352"
            y1="180"
            x2="438"
            y2="222"
            stroke="#93C5FD"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.55"
          />
          {/* Live indicator jewel */}
          <circle cx="476" cy="204" r="5" fill="#34D399" />
        </g>
      </svg>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-0.5 w-5 rounded-full bg-emerald-500" />
          <span>Đường nét liền: Telegram thật hai chiều</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-5 border-t-2 border-dashed border-[var(--text-muted)]" />
          <span>Đường nét đứt: Ba kênh mô phỏng kiểm thử</span>
        </span>
      </div>
    </div>
  );
}

export default function EditorialChannelSection({ theme = "light" }) {
  const [activeChannel, setActiveChannel] = useState("telegram");

  return (
    <section
      id="channel-truth"
      className="scroll-mt-24 bg-[var(--bg-canvas)] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-3xl">
          <h2
            className="text-balance font-extrabold tracking-[-0.032em] text-[var(--text-primary)]"
            style={{
              fontSize: "clamp(1.9rem, 3.8vw, 3rem)",
              lineHeight: 1.12,
            }}
          >
            Một bàn điều phối rõ ràng giữa kênh thật và kênh kiểm thử.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)] sm:text-[17px]">
            OmniInbox tách bạch trung thực phạm vi kết nối ngay từ giao diện.
            Chạm từng kênh bên phải để xem đường tín hiệu hội tụ trên bàn trực.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <EditorialDeskArtwork activeChannel={activeChannel} theme={theme} />
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] lg:col-span-6">
            {CHANNELS.map((ch) => {
              const active = activeChannel === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onMouseEnter={() => setActiveChannel(ch.id)}
                  onFocus={() => setActiveChannel(ch.id)}
                  onClick={() => setActiveChannel(ch.id)}
                  className={`flex w-full items-start gap-4 px-3 py-5 text-left transition-colors duration-150 sm:px-4 ${
                    active
                      ? "bg-[var(--bg-surface)]"
                      : "bg-transparent hover:bg-[var(--bg-surface)]/65"
                  }`}
                >
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <ChannelIcon channel={ch.id} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
                        {ch.name}
                      </h3>
                      <ChannelBadge channel={ch.id} />
                    </div>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                      {ch.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
