import { cases, checks, missing, summarize } from "./cases.mjs";

const value = v => v ?? "—";

function table(headers, rows) {
  const line = cells => "| " + cells.map(value).join(" | ") + " |";
  return [line(headers), line(headers.map(() => "---")), ...rows.map(line), ""];
}

export function checklist(plan) {
  const lines = [
    "# Chuẩn bị nghiệm thu · " + plan.id + " · " + plan.mode, "",
    "Chỉ kiểm tra hồ sơ trên máy. Không xác nhận hiện trạng AWS, quyền ghi hay nội dung hội thoại.", "",
  ];
  if (plan.mode === "http") {
    lines.push(...Object.entries(checks).map(([key, description]) =>
      "- [" + (plan.checks[key] ? "x" : " ") + "] `" + key + "` — " + description), "");
  }
  lines.push(...table(["Bài Playwright", "Còn thiếu trong hồ sơ"],
    cases.map(c => [c.title, missing(plan, c).join(", ") || "—"])));
  lines.push("## Dữ liệu WebChat cần chuẩn bị", "",
    "Năm hồ sơ mẫu dưới đây chỉ minh họa. Dùng các ca thử riêng trong 50 hội thoại đầu. Tên hiển thị theo mẫu `QA <customerId>`. Không ghi thẳng vào DynamoDB hoặc gây lỗi trên AWS.", "",
    ...table(["Hồ sơ", "Biến khi chạy", "Ví dụ customerId", "Điều kiện"],
      [["failed", "CUSTOMER"], ["legacy", "LEGACY"], ["pagination", "CUSTOMER"], ["sending", "SENDING"], ["unknown", "UNKNOWN"]]
        .map(([key, env]) => [key, "OMNI_" + env, "qa-" + plan.id.toLowerCase() + "-" + key, checks[key]])),
    "Tin đi dùng mẫu `qa-reply-<customerId>`. MF-06 cần preview `qa-in-0` và quyền thử lại một lần. Đổi OMNI_CUSTOMER trước MF-09. MF-01 và MF-02 dùng chat thử riêng, mỗi lần một mã mới sau TELEGRAM_READY.", "",
    "Chạy thử WebChat trước, sau đó kiểm tra MF-05 và MF-10. Đối chiếu riêng thứ tự ghi ở backend cho GAP C. Giữ nguyên cờ xác thực và xác nhận khôi phục Simulator khi kết thúc.", "");
  return lines.join("\n");
}

function performance(metrics, plan) {
  const lines = ["## 5.4.4 · Hiệu năng", ""];
  if (!metrics) return [...lines, "Chưa có cặp CSV. Chưa đánh giá hiệu năng.", ""];
  const { groups, pairs, ignored, issues } = metrics;
  lines.push("B gửi từ Simulator, A nhận ở Portal. Đã loại " + ignored + " dòng WS ở tab B. "
    + "Số lần gửi khai báo " + value(plan.attempts) + ". Khoảng chờ (giây) " + value(plan.waitSeconds) + ".", "",
    ...table(["Kênh", "Webhook B", "OK", "WS A", "Khớp 1–1", "Thiếu WS", "Dư WS", "Mốc mơ hồ"],
      pairs.map(p => [p.channel, p.sent, p.ok, p.seen, p.matched, p.missing, p.extra, p.ambiguous])),
    "Ghép theo kênh và clientSentAtMs. Mốc trùng hoặc thiếu được tách riêng. Thiếu WS chưa đủ để kết luận timeout.", "",
    ...table(["Tab", "Loại", "Thao tác", "Tổng", "OK", "Lỗi", "409", "Nghiệp vụ", "Timeout", "Chờ", "p50 ms", "p95 ms", "Khớp CSV"],
      groups.map(g => [g.role, g.kind, g.operation, g.total, g.ok,
        ...(g.kind === "WS" ? [null, null, null, null, null] : [g.errors, g.conflicts, g.business, g.timeout, g.pending]),
        g.p50, g.p95, g.matches ? "Có" : "Không"])),
    "Chỉ tính dòng ok theo hạng ceil(p × n / 100) từ 1. Cột 409 và lỗi nghiệp vụ là tập con của Lỗi. WS đo đến callback Portal. Thời gian render, Telegram và Lambda cần minh chứng riêng.", "",
    ...issues.map(issue => "- Cần kiểm tra — " + issue), "");
  return lines;
}

export function report(plan, runs, metrics) {
  const { groups, details, complete } = summarize(plan, runs);
  const count = state => details.filter(d => d.state === state).length;
  const outcome = complete ? "Đủ 17 bài tự động" : "Chưa đạt đủ 17 bài tự động";
  const lines = [
    "# OmniInbox · " + plan.id + " · " + plan.mode, "",
    plan.mode === "http"
      ? "> Hồ sơ HTTP do người chạy cung cấp. Cần xác nhận AWS và minh chứng thủ công."
      : "> DIỄN TẬP LOCAL · Không dùng làm minh chứng AWS.",
    "", "Tạo lúc " + new Date().toISOString() + ". Frontend " + value(plan.frontend) + ". Backend khai báo " + value(plan.backend) + ".", "",
    ...(plan.mode === "http" ? ["SHA-256 của JSON manifest đã chuẩn hóa bằng JSON.stringify · " + plan.digest, ""] : []),
    "## 5.4.1 · " + outcome, "",
    ["PASS", "FAIL", "SKIPPED", "BLOCKED", "NOT_RUN"].map(s => s + " " + count(s)).join(" · "), "",
    ...table(["Kịch bản", "Kết quả", "Đạt / tổng"], groups.map(g => [g.mf, g.state, g.passed + "/" + g.total])),
    ...table(["Bài", "Kết quả", "Điều kiện thiếu", "Lịch sử (ms)"], details.map(d => [
      d.title, d.state, d.unmet.join(", ") || "—", d.results.map(r => r.status + " " + r.duration).join(", ") || "—",
    ])),
    ...runs.map(run => "- " + new Date(run.at).toISOString() + " · " + run.status + " · " + run.results.length + " bài"),
    "", "Giữ mọi lần chạy. Lỗi trước đó vẫn được tính. Một lần chạy lỗi ở bước thiết lập cũng ngăn kết luận đủ bộ.", "",
    ...performance(metrics, plan),
    "## Đối chiếu thủ công", "",
    "- [ ] Xác nhận bản phát hành trên CloudFront, Lambda, E01–E05 và dữ liệu thử.",
    "- [ ] Kiểm tra Telegram trên thiết bị, lịch sử sau tải lại và thao tác đổi tab thật.",
    "- [ ] Xác nhận thứ tự ghi GAP C ở backend cho MF-10.",
    "- [ ] Bổ sung ảnh, CloudWatch REPORT và xác nhận đã khôi phục cờ Simulator.", "",
  ];
  return { text: lines.join("\n"), complete };
}
