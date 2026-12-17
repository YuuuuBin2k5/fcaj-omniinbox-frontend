// Định dạng cố định do LatencyTracker.toCsv() xuất. Không nhận CSV tùy ý.
const header = [
  "sessionStartMs", "mode", "kind", "operation", "outcome", "status", "startedAtMs", "finishedAtMs",
  "latencyMs", "clientSentAtMs", "messageAlias", "conversationAlias", "groupSuccess", "groupP50Ms", "groupP95Ms",
];
const channels = ["webchat", "shopee", "zalo"];
const rest = new Set(["GET /conversations", "GET /conversations/:id/messages", "PATCH /conversations/:id",
  "POST /ws-ticket", "POST /messages/reply", "POST /ai/suggest", "other"]);
const webhook = /^POST \/(?:simulator\/)?webhook\/(webchat|shopee|zalo)$/;
const errors = new Set(["http_error", "network_error", "invalid_json", "business_error"]);
const timestamp = value => /^[1-9]\d{12}$/.test(value);
const decimal = value => /^(0|[1-9]\d{0,12})(\.\d{1,3})?$/.test(value);

function validateRest(r) {
  const inbound = webhook.test(r.operation);
  if (!inbound && !rest.has(r.operation)) return false;
  if (r.messageAlias || r.conversationAlias) return false;
  if (r.clientSentAtMs && (!inbound || !timestamp(r.clientSentAtMs))) return false;
  if (r.outcome === "pending") return !r.status && !r.finishedAtMs && !r.latencyMs;
  if (!decimal(r.latencyMs) || !timestamp(r.finishedAtMs)) return false;
  if (r.status && !/^[1-5]\d\d$/.test(r.status)) return false;
  if (["408", "504"].includes(r.status)) return r.outcome === "timeout";
  if (Number(r.status) >= 400) return r.outcome === "http_error";
  if (r.outcome === "http_error") return false;
  if (r.outcome === "ok" && r.mode !== "mock" && !/^2\d\d$/.test(r.status)) return false;
  return r.outcome === "ok" || r.outcome === "timeout" || errors.has(r.outcome);
}

function validateWS(r, ids) {
  if (!channels.some(channel => r.operation === "NEW_MESSAGE " + channel)) return false;
  if (r.status || r.outcome !== "ok" || !/^M[1-9]\d{0,3}$/.test(r.messageAlias)) return false;
  if (ids.has(r.messageAlias) || (r.conversationAlias && !/^C[1-9]\d{0,3}$/.test(r.conversationAlias))) return false;
  ids.add(r.messageAlias);
  return r.clientSentAtMs === r.startedAtMs && timestamp(r.finishedAtMs) && decimal(r.latencyMs)
    && Number(r.finishedAtMs) - Number(r.clientSentAtMs) === Number(r.latencyMs);
}

function groupStats(rows) {
  const samples = rows.filter(r => r.outcome === "ok").map(r => Number(r.latencyMs)).sort((a, b) => a - b);
  const rank = percent => samples[Math.ceil(samples.length * percent / 100) - 1] ?? null;
  const p50 = rank(50);
  const p95 = rank(95);
  const matches = rows.every(r => r.groupSuccess === String(samples.length)
    && r.groupP50Ms === String(p50 ?? "") && r.groupP95Ms === String(p95 ?? ""));
  const count = outcome => rows.filter(r => r.outcome === outcome).length;
  return {
    operation: rows[0].operation, kind: rows[0].kind, total: rows.length, ok: samples.length,
    errors: rows.filter(r => errors.has(r.outcome)).length,
    conflicts: rows.filter(r => r.status === "409").length, business: count("business_error"),
    timeout: count("timeout"), pending: count("pending"), p50, p95, matches,
  };
}

export function parseCsv(input, mode) {
  if (!["mock", "local-e2e", "http"].includes(mode)) throw new Error("MODE");
  const lines = input.replace(/^\uFEFF/, "").replace(/\r?\n$/, "").split(/\r?\n/);
  if (lines.shift() !== header.join(",") || lines.length > 1000) throw new Error("CSV_HEADER");
  const ids = new Set();
  const rows = lines.map((line, index) => {
    const fields = line.split(",");
    const r = Object.fromEntries(header.map((key, i) => [key, fields[i]]));
    const valid = fields.length === header.length && r.mode === mode && timestamp(r.sessionStartMs)
      && timestamp(r.startedAtMs) && r.startedAtMs >= r.sessionStartMs && /^\d{1,4}$/.test(r.groupSuccess)
      && (!r.groupP50Ms || decimal(r.groupP50Ms)) && (!r.groupP95Ms || decimal(r.groupP95Ms))
      && (r.kind === "REST" ? validateRest(r) : r.kind === "WS" && validateWS(r, ids));
    if (!valid) throw new Error("CSV_ROW_" + (index + 2));
    return r;
  });
  if (new Set(rows.map(r => r.sessionStartMs)).size > 1) throw new Error("CSV_SESSION");
  const groups = [...Map.groupBy(rows, r => r.operation).values()].map(groupStats);
  return { rows, groups, full: rows.length === 1000 };
}

function reconcile(channel, sends, events) {
  const byTime = rows => Map.groupBy(rows, r => r.clientSentAtMs);
  const left = byTime(sends);
  const right = byTime(events);
  let matched = 0, missing = 0, extra = 0, ambiguous = 0;
  for (const time of new Set([...left.keys(), ...right.keys()])) {
    const sent = left.get(time)?.length ?? 0;
    const seen = right.get(time)?.length ?? 0;
    if (!time || sent > 1 || seen > 1) ambiguous++;
    else if (!seen) missing++;
    else if (!sent) extra++;
    else matched++;
  }
  return { channel, sent: sends.length, ok: sends.filter(r => r.outcome === "ok").length,
    seen: events.length, matched, missing, extra, ambiguous };
}

export function compareCsv(sender, receiver, mode, attempts = null) {
  const b = parseCsv(sender, mode);
  const a = parseCsv(receiver, mode);
  const groups = [
    ...b.groups.filter(g => g.kind === "REST").map(g => ({ ...g, role: "B" })),
    ...a.groups.filter(g => g.kind === "REST" || g.kind === "WS").map(g => ({ ...g, role: "A" })),
  ];
  const pairs = channels.map(channel => reconcile(channel,
    b.rows.filter(r => webhook.exec(r.operation)?.[1] === channel),
    a.rows.filter(r => r.operation === "NEW_MESSAGE " + channel)
  )).filter(p => p.sent || p.seen);
  const issues = [];
  if (sender.trim() === receiver.trim()) issues.push("Hai tệp trùng nhau");
  if (a.full || b.full) issues.push("Chạm giới hạn 1.000 dòng");
  if (!pairs.some(p => p.sent)) issues.push("Thiếu webhook của B, kiểm tra vai trò hai tệp");
  if (a.rows.some(r => webhook.test(r.operation))) issues.push("Có thêm lượt gửi ở A");
  if ([...a.groups, ...b.groups].some(g => !g.matches)) issues.push("Thống kê trong CSV lệch với mẫu thô");
  if (groups.some(g => g.total !== g.ok)) issues.push("Có lỗi, timeout hoặc yêu cầu đang chờ");
  if (pairs.some(p => p.missing || p.extra || p.ambiguous)) issues.push("Chưa đối chiếu được toàn bộ tin");
  if (attempts !== null && attempts !== pairs.reduce((n, p) => n + p.sent, 0)) issues.push("Số gửi khai báo khác số webhook");
  return { pairs, groups, issues, ignored: b.rows.filter(r => r.kind === "WS").length };
}
