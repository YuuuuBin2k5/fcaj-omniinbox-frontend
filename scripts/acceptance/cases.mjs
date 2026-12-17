// Tên bài phải khớp flows.spec.js. Chỉ xuất nhãn đã biết, không ghi title tùy ý.
export const checks = {
  release: "CloudFront đúng manifest, 14 URL và cache, đã đối chiếu SHA-256 các Lambda",
  edge: "Đủ bằng chứng E01–E05, gồm OAC, đường REST, WAF, origin guard và cache",
  accounts: "Hai tài khoản Cognito thử riêng, đã đổi mật khẩu, hai phiên độc lập",
  window: "Đã duyệt thời gian và phạm vi ghi dữ liệu, có người khôi phục cờ ban đầu",
  simulator: "Route Cognito riêng, ALLOW_SIMULATOR và REQUIRE_SIMULATOR_AUTH bật trong đợt thử",
  telegram: "Webhook hoạt động qua WAF, có chat riêng và mã thử mới cho từng bài",
  sendOnce: "Chat chưa có chủ, cho phép một phản hồi Telegram",
  failed: "MF-06 · OPEN, unread 1, preview qa-in-0, đúng một FAILED, A được retry một lần sau khi xử lý lỗi",
  legacy: "MF-08 · chưa có chủ, thiếu thuộc tính version, API trả 0",
  pagination: "MF-09 · chưa có chủ, đúng 51 tin chưa đọc",
  sending: "MF-11 · tin đi SENDING ở trang lịch sử mới nhất",
  unknown: "MF-11 · tin đi UNKNOWN ở trang lịch sử mới nhất",
};

const variants = [
  ["MF-01 Telegram vào Portal", "telegram"],
  ["MF-02 Portal trả lời Telegram một lần", "telegram", "sendOnce"],
  ...["webchat", "shopee", "zalo"].map(channel => ["MF-03 " + channel + " hai chiều", "simulator"]),
  ["MF-04 cùng mã ngoài, hai khách", "simulator"],
  ["MF-05 hai agent cùng nhận ca, 409 giữ nháp", "simulator"],
  ["MF-06 retry đúng một tin FAILED đã chuẩn bị", "failed"],
  ["MF-07 ngắt Portal, đồng bộ bù rồi nhận realtime", "simulator"],
  ["MF-08 trạng thái, hoàn tác, dấu đọc và phiên bản", "simulator"],
  ["MF-08 PATCH cũ trả 409, không phát lại", "simulator"],
  ["MF-08 legacy thiếu version, lần ghi đầu tiên", "legacy"],
  ["MF-09 phân trang 51 tin, tab ẩn và chủ ca", "pagination"],
  ["MF-10 WS trước REST, một bong bóng và giữ nháp mới", "simulator"],
  ["MF-11 SENDING chỉ đồng bộ, không gửi lại", "sending"],
  ["MF-11 UNKNOWN chỉ đồng bộ, không gửi lại", "unknown"],
  ["MF-11 đổi chủ trước khi ghi phản hồi, giữ nháp", "simulator"],
];

export const cases = variants.map(([title, ...needs]) => ({
  title, mf: title.slice(0, 5), needs: ["release", "edge", "accounts", "window", ...needs],
}));

export function missing(plan, item) {
  if (plan.mode === "local-e2e") return [];
  if (plan.mode === "mock") return ["mock chỉ dùng cho CSV"];
  return item.needs.filter(key => !plan.checks[key]);
}

export function summarize(plan, runs) {
  const details = cases.map(item => {
    const results = runs.flatMap(run => run.results.filter(r => r.title === item.title));
    const unmet = missing(plan, item);
    let state = unmet.length ? "BLOCKED" : "NOT_RUN";
    if (results.some(r => !["passed", "skipped"].includes(r.status))) state = "FAIL";
    else if (results.some(r => r.status === "passed")) state = unmet.length ? "BLOCKED" : "PASS";
    else if (results.length) state = "SKIPPED";
    return { ...item, unmet, results, state };
  });
  const groups = [...new Set(cases.map(c => c.mf))].map(mf => {
    const rows = details.filter(item => item.mf === mf);
    const state = ["FAIL", "BLOCKED", "SKIPPED", "NOT_RUN", "PASS"].find(s => rows.some(r => r.state === s));
    return { mf, state, passed: rows.filter(r => r.state === "PASS").length, total: rows.length };
  });
  const complete = groups.every(g => g.state === "PASS") && runs.every(r => r.status === "passed");
  return { groups, details, complete };
}
