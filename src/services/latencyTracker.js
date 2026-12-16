const CHANNELS = new Set(["webchat", "zalo", "shopee"]);
export const SAMPLE_LIMIT = 1000;

// Chỉ dùng nhãn cố định. Không lưu URL, query, body, token hoặc thông báo lỗi.
function restLabel(method, path) {
  const route = method + " " + path.split("?")[0];
  if (/^GET \/conversations\/[^/]+\/messages$/.test(route)) return "GET /conversations/:id/messages";
  if (/^PATCH \/conversations\/[^/]+$/.test(route)) return "PATCH /conversations/:id";
  if (/^POST \/(simulator\/)?webhook\/(webchat|shopee|zalo)$/.test(route)) return route;
  if (["GET /conversations", "POST /ws-ticket", "POST /messages/reply", "POST /ai/suggest"].includes(route)) {
    return route;
  }
  return "other";
}

function outcomeOf(status, error, data, invalidJson) {
  if (status === 408 || status === 504 || error?.name === "TimeoutError" ||
      (error instanceof TypeError && /timeout/i.test(error.message))) return "timeout";
  if (status >= 400) return "http_error";
  if (error) return "network_error";
  if (invalidJson) return "invalid_json";
  if (data?.ok === false || ["FAILED", "UNKNOWN", "SENDING"].includes(data?.message?.status)) return "business_error";
  return "ok";
}

function summarize(rows) {
  const sorted = rows.filter(row => row.outcome === "ok").map(row => row.latencyMs).sort((a, b) => a - b);
  const count = sorted.length;
  const percentile = p => count ? sorted[Math.ceil(p * count / 100) - 1] : null;
  const timeouts = rows.filter(row => row.outcome === "timeout").length;
  const pending = rows.filter(row => row.outcome === "pending").length;
  return {
    total: rows.length, count, pending, timeouts, errors: rows.length - count - pending - timeouts,
    p50: percentile(50), p95: percentile(95),
  };
}

export class LatencyTracker {
  #listeners = new Set();
  #rows = [];
  #messages = new Set();
  #conversations = new Map();
  #snapshot;
  #start = Date.now();
  #stopped = false;

  subscribe = listener => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #publish() {
    this.#snapshot = undefined;
    for (const listener of this.#listeners) listener();
  }

  get #accepting() {
    return !this.#stopped && this.#rows.length < SAMPLE_LIMIT;
  }

  // Đóng trên đúng hàng của phiên hiện tại. Kết quả cũ không được ghi sang phiên mới.
  beginRest(method, path, sentAtMs) {
    if (!this.#accepting) return null;
    const rows = this.#rows;
    const operation = restLabel(method, path);
    const row = {
      kind: "REST", operation, outcome: "pending", startedAtMs: Date.now(),
      clientSentAtMs: operation.includes("/webhook/") && Number.isSafeInteger(sentAtMs) && sentAtMs > 0
        ? sentAtMs : undefined,
    };
    rows.push(row);
    this.#publish();
    const start = performance.now();
    return ({ status, error, data, invalidJson }) => {
      if (this.#stopped || this.#rows !== rows || row.outcome !== "pending") return;
      row.latencyMs = Number((performance.now() - start).toFixed(3));
      row.finishedAtMs = Date.now();
      row.status = Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined;
      row.outcome = outcomeOf(row.status, error, data, invalidJson);
      this.#publish();
    };
  }

  record(message, receivedAtMs = Date.now()) {
    if (!this.#accepting || !message || !CHANNELS.has(message.channel)) return null;
    const { messageId, conversationId, clientSentAtMs } = message;
    if (typeof messageId !== "string" || !messageId.trim() || this.#messages.has(messageId)) return null;
    if (!Number.isSafeInteger(clientSentAtMs) || clientSentAtMs < this.#start ||
        !Number.isSafeInteger(receivedAtMs) || receivedAtMs < clientSentAtMs) return null;

    this.#messages.add(messageId);
    if (conversationId && !this.#conversations.has(conversationId)) {
      this.#conversations.set(conversationId, "C" + (this.#conversations.size + 1));
    }
    const row = {
      kind: "WS", operation: "NEW_MESSAGE " + message.channel, outcome: "ok",
      messageAlias: "M" + this.#messages.size, conversationAlias: this.#conversations.get(conversationId),
      clientSentAtMs, startedAtMs: clientSentAtMs, finishedAtMs: receivedAtMs,
      latencyMs: receivedAtMs - clientSentAtMs,
    };
    this.#rows.push(row);
    console.log(`[LATENCY] Simulator -> WS Event: ${row.latencyMs} ms | ${row.messageAlias}`);
    this.#publish();
    return row;
  }

  getStats = () => {
    if (!this.#snapshot) {
      const buckets = new Map();
      for (const row of this.#rows) {
        if (!buckets.has(row.operation)) buckets.set(row.operation, []);
        buckets.get(row.operation).push(row);
      }
      const groups = Array.from(buckets, ([operation, rows]) => ({
        kind: rows[0].kind, operation, ...summarize(rows),
      }));
      this.#snapshot = {
        startedAtMs: this.#start, stopped: this.#stopped, total: this.#rows.length, groups,
      };
    }
    return this.#snapshot;
  };

  toCsv() {
    const groups = new Map(this.getStats().groups.map(group => [group.operation, group]));
    const header = [
      "sessionStartMs", "mode", "kind", "operation", "outcome", "status", "startedAtMs", "finishedAtMs",
      "latencyMs", "clientSentAtMs", "messageAlias", "conversationAlias", "groupSuccess", "groupP50Ms", "groupP95Ms",
    ];
    const rows = this.#rows.map(row => {
      const group = groups.get(row.operation);
      return [
        this.#start, measurementMode, row.kind, row.operation, row.outcome, row.status, row.startedAtMs,
        row.finishedAtMs, row.latencyMs, row.clientSentAtMs, row.messageAlias, row.conversationAlias,
        group.count, group.p50, group.p95,
      ].join(",");
    });
    return [header.join(","), ...rows].join("\r\n");
  }

  stop() {
    this.#stopped = true;
    this.#publish();
  }

  clear() {
    this.#start = Date.now();
    this.#stopped = false;
    this.#rows = [];
    this.#messages.clear();
    this.#conversations.clear();
    this.#publish();
  }
}

const transportMode = import.meta.env?.VITE_USE_MOCK === "true" ? "mock" : "http";
export const measurementMode = import.meta.env?.MODE === "e2e" ? "local-e2e" : transportMode;
export const latencyTracker = new LatencyTracker();
