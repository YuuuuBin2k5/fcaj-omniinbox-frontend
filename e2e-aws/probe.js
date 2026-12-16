// Trong trang chỉ giữ vé đến khi tạo socket. Không chuyển vé hay URL socket sang báo cáo.
export function observe({ ws, ids }) {
  const tickets = new Map();
  const sockets = new Map();
  const frames = [];
  const opens = { portal: 0, simulator: 0 };
  const gates = new Map();
  const nativeFetch = window.fetch.bind(window);

  async function pause(key) {
    const gate = gates.get(key);
    if (gate && !gate.entered) {
      gate.entered = true;
      await gate.promise;
    }
  }

  window.fetch = async (input, options) => {
    const path = new URL(input.url ?? input, location.href).pathname;
    const key = options?.method + " " + path;
    await pause("before " + key);
    const response = await nativeFetch(input, options);
    if (path === "/prod/ws-ticket" && response.ok) {
      const { ticket, clientType } = await response.clone().json();
      if (ticket && clientType === JSON.parse(options.body).clientType) tickets.set(ticket, clientType);
    }
    await pause("after " + key);
    return response;
  };

  window.WebSocket = class extends window.WebSocket {
    constructor(url, ...args) {
      const target = new URL(url);
      const key = target.searchParams.get("ticket");
      const role = tickets.get(key);
      if (target.origin + target.pathname !== ws || !["portal", "simulator"].includes(role)) {
        throw new Error("Unexpected socket");
      }
      tickets.delete(key);
      super(url, ...args);
      this.role = role;
      this.addEventListener("open", () => {
        opens[role]++;
        sockets.set(role, this);
      });
      this.addEventListener("close", () => {
        if (sockets.get(role) === this) sockets.delete(role);
      });
      this.addEventListener("message", ({ data }) => {
        let frame;
        try { frame = JSON.parse(data); } catch { return; }
        const { event, conversation: c, message: m } = frame ?? {};
        const id = m?.conversationId ?? c?.conversationId;
        if (!ids.includes(id)) return;
        frames.push({ role, event, id, version: c?.version, unread: c?.unreadCount,
          status: c?.status, assigned: c?.assignedAgent, messageId: m?.messageId,
          channel: m?.channel, external: m?.channelMessageId, direction: m?.direction,
          delivery: m?.deliveredVia, state: m?.status, generation: opens[role] });
      });
    }
  };
  window.omniProbe = {
    frames, opens,
    connected: role => sockets.has(role),
    disconnect: role => sockets.get(role)?.close(),
    hold(key) { gates.set(key, Promise.withResolvers()); },
    waiting: key => Boolean(gates.get(key)?.entered),
    release(key) { gates.get(key).resolve(); gates.delete(key); },
  };
}
