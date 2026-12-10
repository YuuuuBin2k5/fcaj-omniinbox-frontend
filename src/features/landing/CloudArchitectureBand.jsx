import { useRef, useState } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ShieldCheck, Layers, Cpu, Database } from "lucide-react";

const CLOUD_LAYERS = [
  {
    id: "edge",
    index: 0,
    tabLabel: "Edge & Auth",
    short: "CloudFront · WAF · Cognito",
    icon: ShieldCheck,
    shopMeaning:
      "Nhân viên đăng nhập bằng tài khoản riêng trên đường truyền HTTPS an toàn. Mỗi thao tác nhận ca và gửi tin đều gắn đúng tên người thực hiện.",
    awsDetail:
      "Amazon CloudFront phân phối ứng dụng từ S3 riêng tư qua OAC, kết hợp AWS WAF Global Web ACL chặn lưu lượng bất thường và Cognito cấp phiên xác thực.",
  },
  {
    id: "queue",
    index: 1,
    tabLabel: "API & SQS",
    short: "API Gateway · SQS · DLQ",
    icon: Layers,
    shopMeaning:
      "Tin khách đổ về dồn dập vào giờ cao điểm vẫn được xếp hàng tuần tự, không rơi mất tin nhắn nào kể cả khi có sự cố mạng tạm thời.",
    awsDetail:
      "API Gateway (REST và WebSocket) tiếp nhận sự kiện, đẩy qua SQS kèm Dead-Letter Queue (DLQ) để tách tải và hỗ trợ xử lý lại tin lỗi an toàn.",
  },
  {
    id: "compute",
    index: 2,
    tabLabel: "5 Lambda",
    short: "5 AWS Lambda · Bedrock AI",
    icon: Cpu,
    shopMeaning:
      "Mọi tin từ Telegram và các kênh mô phỏng được chuẩn hóa chung một định dạng. Trợ lý gợi ý trả lời AI chỉ là tùy chọn bật thêm khi cần.",
    awsDetail:
      "Năm hàm Lambda lõi (ingest, normalizer, core API, ws handler, outbound) chạy theo sự kiện thực tế. Gợi ý AI Bedrock luôn ghi rõ nguồn bedrock hoặc fallback.",
  },
  {
    id: "storage",
    index: 3,
    tabLabel: "DynamoDB",
    short: "4 DynamoDB · WebSocket",
    icon: Database,
    shopMeaning:
      "Hai nhân viên mở hai máy cùng lúc luôn nhìn thấy chung một danh sách hội thoại, chung người phụ trách và chung ghi chú bàn giao theo thời gian thực.",
    awsDetail:
      "Bốn bảng DynamoDB theo mô hình Pay-per-request kiểm soát tranh nhận có điều kiện, chống gửi lặp bằng requestId và đẩy cập nhật tức thì qua WebSocket.",
  },
];

const COST_ITEMS = [
  {
    label: "Ngân sách vận hành mục tiêu",
    value: "$10.00 / tháng",
  },
  {
    label: "Quy mô định mức (2 nhân viên)",
    value: "6.000 tin / tháng",
  },
  {
    label: "Cơ chế tính phí Serverless",
    value: "Theo lượt chạy thực",
  },
];

function ExplodedSlab({ slab, idx, activeIndex, explodeProgress, reduced }) {
  const active = idx === activeIndex;
  // Exploded-view vertical spread: starts compact and gracefully separates as user scrolls into view
  const compactDelta = (1.5 - idx) * 26;
  const scrollY = useTransform(explodeProgress, [0, 1], [compactDelta, 0]);
  const cy = slab.y + (active ? -8 : 0);

  return (
    <motion.g
      style={reduced ? undefined : { y: scrollY }}
      transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
    >
      {/* Isometric dark frosted obsidian-glass slab */}
      <polygon
        points={`320,${cy - 34} 508,${cy + 14} 320,${cy + 62} 132,${cy + 14}`}
        fill={active ? "#172554" : "#111827"}
        fillOpacity={active ? "0.94" : "0.86"}
        stroke={active ? "#60A5FA" : "rgba(148,163,184,0.28)"}
        strokeWidth={active ? "1.8" : "1.1"}
      />
      {/* Slab thickness edge */}
      <polygon
        points={`132,${cy + 14} 320,${cy + 62} 320,${cy + 71} 132,${cy + 23}`}
        fill={active ? "#1D4ED8" : "#1E293B"}
        fillOpacity={active ? "0.7" : "0.85"}
      />
      <polygon
        points={`320,${cy + 62} 508,${cy + 14} 508,${cy + 23} 320,${cy + 71}`}
        fill={active ? "#1E40AF" : "#0F172A"}
        fillOpacity={active ? "0.85" : "0.92"}
      />
      {/* Micro optical aperture rings */}
      <circle
        cx="286"
        cy={cy + 14}
        r={active ? "4.5" : "3"}
        fill={active ? "#93C5FD" : "#475569"}
      />
      <circle
        cx="354"
        cy={cy + 14}
        r={active ? "5" : "3.5"}
        fill={active ? "#34D399" : "#3B82F6"}
      />
      {/* Quiet architectural margin callout line */}
      <line
        x1="508"
        y1={cy + 14}
        x2="540"
        y2={cy + 14}
        stroke={active ? "#60A5FA" : "rgba(148,163,184,0.25)"}
        strokeWidth="1"
      />
      <circle
        cx="542"
        cy={cy + 14}
        r="3"
        fill={active ? "#60A5FA" : "#475569"}
      />
    </motion.g>
  );
}

function CloudLayersArtwork({ activeIndex, explodeProgress, reduced }) {
  const slabs = [
    { y: 68, id: "edge", label: "01 · Edge & Auth" },
    { y: 138, id: "queue", label: "02 · Queue Buffer" },
    { y: 208, id: "compute", label: "03 · Serverless Compute" },
    { y: 278, id: "storage", label: "04 · State & Realtime" },
  ];

  return (
    <svg
      viewBox="0 0 640 390"
      className="h-auto w-full"
      role="img"
      aria-label="Sơ đồ cắt lớp bốn tầng kiến trúc AWS Serverless của OmniInbox"
      fill="none"
    >
      <defs>
        <radialGradient id="cloudCoreGlow" cx="50%" cy="48%" r="52%">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#0B101B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="opticalShaft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#2563EB" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#34D399" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      <rect width="640" height="390" rx="18" fill="#0B101B" />
      <rect width="640" height="390" rx="18" fill="url(#cloudCoreGlow)" />

      {/* Vertical optical signal spines piercing all 4 slabs */}
      <line
        x1="286"
        y1="36"
        x2="286"
        y2="348"
        stroke="url(#opticalShaft)"
        strokeWidth="1.5"
        strokeOpacity="0.45"
      />
      <line
        x1="354"
        y1="36"
        x2="354"
        y2="348"
        stroke="url(#opticalShaft)"
        strokeWidth="2"
        className="landing-optical-dash"
      />

      {/* Render slabs bottom-to-top for correct isometric depth layering */}
      {[...slabs].reverse().map((slab, revIdx) => {
        const idx = slabs.length - 1 - revIdx;
        return (
          <ExplodedSlab
            key={slab.id}
            slab={slab}
            idx={idx}
            activeIndex={activeIndex}
            explodeProgress={explodeProgress}
            reduced={reduced}
          />
        );
      })}
    </svg>
  );
}

export default function CloudArchitectureBand() {
  const [activeLayerId, setActiveLayerId] = useState("edge");
  const sectionRef = useRef(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.85", "center 0.5"],
  });
  const explodeProgress = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 28,
    mass: 0.4,
  });

  const activeLayer =
    CLOUD_LAYERS.find((layer) => layer.id === activeLayerId) || CLOUD_LAYERS[0];

  return (
    <section
      id="cloud-architecture"
      ref={sectionRef}
      className="scroll-mt-24 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-24 sm:py-32"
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
            Kiến trúc Serverless AWS gọn nhẹ, chi phí thật dưới 9 đô mỗi tháng.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)] sm:text-[17px]">
            Không duy trì máy chủ chạy chờ suốt ngày đêm. Bấm vào từng tầng bên
            dưới để xem cả ý nghĩa vận hành lẫn cơ chế kỹ thuật phía sau.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Interactive 4-tier Architectural Cutaway & Dual Explanation */}
          <div className="space-y-4 lg:col-span-7">
            <div className="overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[#0B101B] p-4 sm:p-5">
              <div
                role="tablist"
                aria-label="Chọn tầng kiến trúc AWS"
                className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {CLOUD_LAYERS.map((layer) => {
                  const Icon = layer.icon;
                  const active = layer.id === activeLayer.id;
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveLayerId(layer.id)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-[12px] font-semibold transition-[background-color,border-color,color] duration-150 ${
                        active
                          ? "border-blue-400 bg-blue-600/25 text-white"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-blue-300" />
                      <span className="whitespace-nowrap">{layer.tabLabel}</span>
                    </button>
                  );
                })}
              </div>

              <CloudLayersArtwork
                activeIndex={activeLayer.index}
                explodeProgress={explodeProgress}
                reduced={reduced}
              />

              <div className="mt-4 grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[12px] font-semibold text-blue-300">
                    Ý nghĩa với chủ shop
                  </p>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-100">
                    {activeLayer.shopMeaning}
                  </p>
                </div>
                <div className="border-t border-white/10 pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                  <p className="text-[12px] font-semibold text-emerald-300">
                    Cơ chế AWS thực tế · {activeLayer.short}
                  </p>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
                    {activeLayer.awsDetail}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Transparent Cost & Architecture Baseline Ledger */}
          <div className="flex flex-col justify-between rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6 sm:p-7 lg:col-span-5">
            <div>
              <p className="text-[14px] font-semibold text-[var(--text-secondary)]">
                Chi phí định mức triển khai thực tế
              </p>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono text-5xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)]">
                  $8.50
                </span>
                <span className="text-base font-medium text-[var(--text-muted)]">
                  USD / tháng
                </span>
              </div>
              <p className="mt-3 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                Ước tính từ hồ sơ cấu hình gốc cho đội hai nhân viên trực và
                6.000 tin nhắn mỗi tháng trên hạ tầng AWS Serverless.
              </p>

              <dl className="mt-6 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {COST_ITEMS.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 py-3.5 text-[13.5px]"
                  >
                    <dt className="text-[var(--text-secondary)]">{item.label}</dt>
                    <dd className="shrink-0 whitespace-nowrap text-right font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Gợi ý trả lời AI là tùy chọn, không bắt buộc
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                Khi gọi Amazon Bedrock gặp giới hạn hoặc tắt AI, hệ thống tự
                chuyển về mẫu gợi ý an toàn và hiển thị rõ nguồn phản hồi để
                nhân viên kiểm duyệt trước khi gửi.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
