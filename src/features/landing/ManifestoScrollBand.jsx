import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

const STATEMENT_WORDS = [
  "Khách",
  "không",
  "quan",
  "tâm",
  "shop",
  "bạn",
  "đang",
  "mở",
  "mấy",
  "ứng",
  "dụng.",
  "Họ",
  "chỉ",
  "biết",
  "mình",
  "đã",
  "chờ",
  "bao",
  "lâu,",
  "có",
  "bị",
  "trả",
  "lời",
  "lặp",
  "hay",
  "không,",
  "và",
  "liệu",
  "đổi",
  "địa",
  "chỉ",
  "phút",
  "chót",
  "có",
  "bị",
  "bỏ",
  "quên.",
];

const PRINCIPLES = [
  {
    title: "Đồng hồ chờ giữ mốc đầu",
    detail: "Khách nhắn nhắc nhiều lần vẫn tính từ câu hỏi chưa được trả lời đầu tiên.",
  },
  {
    title: "Rõ chủ quyền từng ca trực",
    detail: "Mọi thao tác nhận, bàn giao và tiếp quản đều đồng bộ giữa các nhân viên.",
  },
  {
    title: "Kết quả gửi luôn trung thực",
    detail: "Phân tách rõ tin đã tới Telegram, tin gửi lỗi và tin chưa rõ kết quả.",
  },
];

function ScrollWord({ word, index, total, progress, reduced }) {
  const start = (index / total) * 0.82;
  const end = Math.min(1, start + 0.18);
  const opacity = useTransform(progress, [start, end], [0.22, 1]);

  if (reduced) {
    return <span className="mr-[0.28em] inline-block">{word}</span>;
  }

  return (
    <motion.span
      style={{ opacity }}
      className="mr-[0.28em] inline-block will-change-[opacity]"
    >
      {word}
    </motion.span>
  );
}

export default function ManifestoScrollBand() {
  const sectionRef = useRef(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.82", "end 0.48"],
  });

  return (
    <section
      ref={sectionRef}
      aria-label="Tuyên ngôn vận hành chống sót khách"
      className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface)] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <p
          className="font-bold tracking-[-0.03em] text-[var(--text-primary)]"
          style={{
            fontSize: "clamp(1.75rem, 3.8vw, 3.15rem)",
            lineHeight: 1.24,
          }}
        >
          {STATEMENT_WORDS.map((word, idx) => (
            <ScrollWord
              key={`${word}-${idx}`}
              word={word}
              index={idx}
              total={STATEMENT_WORDS.length}
              progress={scrollYProgress}
              reduced={reduced}
            />
          ))}
        </p>

        <div className="mt-14 grid grid-cols-1 gap-8 border-t border-[var(--border-subtle)] pt-8 md:grid-cols-3">
          {PRINCIPLES.map((item) => (
            <div key={item.title} className="space-y-1.5">
              <h3 className="text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
                {item.title}
              </h3>
              <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
