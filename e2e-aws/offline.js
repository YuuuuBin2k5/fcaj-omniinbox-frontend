// Chỉ import từ project offline. Vite local dùng chung kho mock giữa hai tab.
export const local = { origin: "http://127.0.0.1:5189", ws: "ws://127.0.0.1:5189/ws" };

export async function isolate(context) {
  await context.route("**/*", route => new URL(route.request().url()).origin === local.origin
    ? route.continue() : route.abort());
  await context.routeWebSocket("**/*", socket => socket.close());
}

export async function respond(page, method, path, body) {
  return page.evaluate(async args => {
    const mock = await import("./src/services/mockBackend.js");
    try { return { status: 200, json: await mock.handle(...args) }; }
    catch (e) { return { status: e.status ?? 500, json: e.body ?? {} }; }
  }, [method, path, body]);
}

export function setupMock({ agent, ws }) {
  localStorage.setItem("omni_mock_agent", agent);
  localStorage.setItem("omni_mock_delay_ms", "-1");
  // Dùng sự kiện của mockBackend. Không mở kết nối mạng, kể cả với vé giả.
  window.WebSocket = class extends EventTarget {
    constructor(url) {
      super();
      if (!url.startsWith(ws + "?")) throw new Error("Local WS only");
    }
    // Bắt đầu nhận sự kiện sau khi probe đã xác định vai trò của socket.
    get onopen() { return this.openHandler; }
    set onopen(callback) {
      this.openHandler = callback;
      this.connection ??= this.connect().catch(() => this.close());
    }
    async connect() {
      const mock = await import("./src/services/mockBackend.js");
      if (this.closed) return;
      this.subscription = mock.subscribe(evt => {
        if (this.role === "simulator" &&
          (evt.event !== "OUTBOUND_MESSAGE" || evt.message?.channel === "telegram")) return;
        const event = new MessageEvent("message", { data: JSON.stringify(evt) });
        this.dispatchEvent(event);
        this.onmessage?.(event);
      });
      const opened = new Event("open");
      this.dispatchEvent(opened);
      this.onopen?.(opened);
    }
    send(data) {
      if (this.closed || JSON.parse(data).action !== "ping") throw new Error("Unexpected local WS send");
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.subscription?.close();
      this.dispatchEvent(new Event("close"));
      this.onclose?.();
    }
  };
}

export async function prepare(page, thread, variant) {
  await page.evaluate(async ({ thread, variant }) => {
    const mock = await import("./src/services/mockBackend.js");
    const count = variant === "pagination" ? 51 : 1;
    for (let i = 0; i < count; i++) {
      await mock.handle("POST", "/simulator/webhook/webchat", {
        customerId: thread.customer, customerName: thread.name, text: "qa-in-" + i,
        externalMessageId: "qa-ext-" + i,
      });
    }
    const db = JSON.parse(localStorage.getItem("omni_mock_db"));
    const id = thread.id;
    if (variant === "legacy") delete db.conversations[id].version;
    if (["FAILED", "UNKNOWN", "SENDING"].includes(variant)) {
      db.messages[id].push({
        conversationId: id, messageId: "MSG#" + Date.now() + "#OUT-qa",
        channel: "webchat", direction: "OUTBOUND", status: variant,
        content: "qa-reply-" + thread.customer, createdAt: new Date().toISOString(),
      });
    }
    localStorage.setItem("omni_mock_db", JSON.stringify(db));
  }, { thread, variant });
}
