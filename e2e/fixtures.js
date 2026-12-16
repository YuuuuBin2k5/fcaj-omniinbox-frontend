import { test as base, expect } from "@playwright/test";

export { expect };
export const ALPHA = "qa.alpha";
export const BRAVO = "qa.bravo";
export const cid = "CONV#telegram#42";
export const button = (page, name) => page.getByRole("button", { name, exact: true });
export const composer = page => page.getByRole("textbox", { name: "Nội dung trả lời khách hàng" });
export const bubble = (page, text) => page.locator(".whitespace-pre-wrap").and(page.getByText(text, { exact: true }));

export async function visibility(page, state) {
  await page.evaluate(state => {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

export async function openThread(page, name = "QA Telegram") {
  await page.getByRole("button").filter({ has: page.getByText(name, { exact: true }) }).first().click();
  await expect(composer(page)).toBeVisible();
}

export async function reply(page, text) {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

export function snapshot(page, id = cid) {
  return page.evaluate(id => {
    const db = JSON.parse(localStorage.getItem("omni_mock_db"));
    return { conversation: db?.conversations[id], messages: db?.messages[id] ?? [] };
  }, id);
}

export async function telegram(page, count = 1, start = 1) {
  await page.evaluate(async ({ count, start }) => {
    // page.evaluate chạy trong trình duyệt, đường dẫn tính từ trang Vite đang mở.
    const mock = await import("./src/services/mockBackend.js");
    for (let i = start; i < start + count; i++) {
      await mock.handle("POST", "/webhook/telegram", {
        message: { chat: { id: 42 }, message_id: i, from: { first_name: "QA Telegram" }, text: "Tin thử " + i },
      });
    }
  }, { count, start });
}

// Một tab đại diện một nhân viên. Cùng context để chia sẻ kho mock và BroadcastChannel.
// Playwright tạo context mới cho mỗi test. Chỉ lưu lịch sử gọi API của test hiện tại.
async function createClient(context, agent, view) {
  const page = await context.newPage();
  const calls = [];
  const tickets = new Map();
  const sockets = new Map();
  const events = [];
  const frames = [];
  let pendingReply;
  function holdReplyResponse() {
    pendingReply = Promise.withResolvers();
    return pendingReply.resolve;
  }

  await page.addInitScript(agent => {
    localStorage.setItem("omni_mock_agent", agent);
    localStorage.setItem("omni_mock_delay_ms", "-1");
  }, agent);

  await page.exposeFunction("forwardEvent", event => {
    events.push(event);
    for (const [type, socket] of sockets) {
      // Mô phỏng quy tắc phân tuyến của omni-outbound-sender.
      if (type === "simulator" && (event.event !== "OUTBOUND_MESSAGE" || event.message.channel === "telegram")) continue;
      socket.send(JSON.stringify(event));
      frames.push({ type, event });
    }
  });
  await page.routeWebSocket("**/*", socket => {
    const url = new URL(socket.url());
    const key = url.searchParams.get("ticket");
    const type = tickets.get(key);
    if (!type || url.origin + url.pathname !== "ws://127.0.0.1:5189/ws") return socket.close();
    tickets.delete(key);
    sockets.set(type, socket);
    socket.onClose(() => {
      if (sockets.get(type) === socket) sockets.delete(type);
    });
  });

  await page.route("**/prod/**", async route => {
    const request = route.request();
    const { pathname, search, origin } = new URL(request.url());
    if (origin !== "http://127.0.0.1:5189") return route.abort();
    const call = {
      method: request.method(),
      path: pathname.slice("/prod".length) + search,
      body: request.postDataJSON() ?? {},
    };
    calls.push(call);
    const result = await page.evaluate(async ({ method, path, body }) => {
      const mock = await import("./src/services/mockBackend.js");
      window.mockSubscription ??= mock.subscribe(window.forwardEvent);
      try {
        return { status: 200, json: await mock.handle(method, path, body) };
      } catch (error) {
        if (!error.status) throw error;
        return { status: error.status, json: error.body };
      }
    }, call);
    call.status = result.status;
    if (call.path === "/ws-ticket") {
      tickets.set(result.json.ticket, result.json.clientType);
    } else {
      call.result = result.json;
    }
    if (call.path === "/messages/reply" && pendingReply) {
      await pendingReply.promise;
      pendingReply = undefined;
    }
    await route.fulfill(result);
  });

  await page.goto("/#" + view);
  const ready = () => expect.poll(() => sockets.has(view === "simulator" ? "simulator" : "portal")).toBe(true);
  await ready();
  return { page, calls, sockets, events, frames, ready, holdReplyResponse };
}

export const test = base.extend({
  client: async ({ context, baseURL }, use) => {
    const errors = [];
    context.on("weberror", error => errors.push(error.error().message));
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort()
    );
    await use((agent = ALPHA, view = "inbox") => createClient(context, agent, view));
    expect(errors).toEqual([]);
  },
});

// Chặn đúng một request trước khi ghi để chủ động sắp thứ tự hai thao tác.
export async function hold(page, pattern) {
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  await page.route(pattern, async route => {
    entered.resolve(route.request());
    await release.promise;
    await route.fallback();
  }, { times: 1 });
  return { entered: entered.promise, release: release.resolve };
}
