import { randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";
import { prepared, requireValue, settings } from "./preflight.js";
import { installRoutes } from "./network.js";
import { observe } from "./probe.js";

export { expect };
export const button = (p, name) => p.getByRole("button", { name, exact: true });
const conversationButton = (page, label) =>
  page.getByRole("button").filter({ has: page.getByText(label, { exact: true }) });
export const unreadBadge = (page, label, count) =>
  conversationButton(page, label).getByLabel(`${count} tin chưa đọc`, { exact: true });
export const editor = p => p.getByRole("textbox", { name: "Nội dung trả lời khách hàng" });
export const bubble = (p, text) => p.locator(".whitespace-pre-wrap").and(p.getByText(text, { exact: true }));
export const frames = actor => actor.page.evaluate(() => window.omniProbe.frames);
export const patches = actor => actor.calls.filter(c => c.method === "PATCH");
export const replies = actor => actor.calls.filter(c => c.path === "/messages/reply");
export const row = (actor, t) => actor.calls.findLast(c => c.rows)?.rows.find(c => c.conversationId === t.id);
export const histories = (actor, t) => actor.calls.filter(c => c.messages &&
  c.path === "/conversations/" + encodeURIComponent(t.id) + "/messages");

export async function ready(actor, role = "portal") {
  await expect.poll(() => actor.page.evaluate(r => window.omniProbe.connected(r), role)).toBe(true);
}
export async function see(actor, criteria, timeout) {
  const handle = await actor.page.waitForFunction(match =>
    window.omniProbe.frames.find(frame =>
      Object.entries(match).every(([key, value]) => frame[key] === value)),
  criteria, { polling: 100, timeout: timeout ?? 20000 });
  try {
    const event = await handle.jsonValue();
    if (!event?.event) throw new Error("Missing WebSocket event");
    return event;
  } finally {
    await handle.dispose();
  }
}

async function session(ctx, agent, target, scope, offline) {
  const page = await ctx.newPage();
  const actor = { page, calls: [], failures: [] };
  if (offline) await page.addInitScript(offline.setupMock, { agent: "qa." + agent, ws: target.ws });
  await page.addInitScript(observe, { ws: target.ws, ids: scope.ids });
  await installRoutes(actor, target, scope, offline);
  await page.goto(target.origin + (offline ? "/#inbox" : "/#login"));
  if (!offline) {
    const login = page.locator("form").filter({ has: page.locator('[autocomplete="current-password"]') });
    await login.locator('[autocomplete="username"]').fill(process.env["OMNI_" + agent + "_USER"]);
    await login.locator('[autocomplete="current-password"]').fill(process.env["OMNI_" + agent + "_PASSWORD"]);
    await button(login, "Đăng nhập").click();
  }
  await ready(actor);
  await expect.poll(() => actor.calls.some(c => c.rows && c.status === 200)).toBe(true);
  return actor;
}

export async function view(actor, hash) {
  await actor.page.evaluate(value => { location.hash = value; }, hash);
  await ready(actor, hash === "simulator" ? "simulator" : "portal");
}

export async function refresh(actor) {
  const start = actor.calls.length;
  await actor.page.reload();
  await ready(actor);
  await expect.poll(() => actor.calls.slice(start).some(c => c.status === 200 && c.rows)).toBe(true);
}

export async function open(actor, t, label = t.name) {
  const { page } = actor;
  const n = histories(actor, t).length;
  await conversationButton(page, label).click();
  await expect(editor(page)).toBeVisible();
  await expect.poll(() => histories(actor, t).length).toBeGreaterThan(n);
  return histories(actor, t).at(-1).messages;
}

// Giữ một lần fetch trước khi gửi hoặc sau khi nhận, không đổi payload hay kết quả.
export async function gate(actor, key) {
  const { page } = actor;
  await page.evaluate(k => window.omniProbe.hold(k), key);
  return {
    wait: () => expect.poll(() => page.evaluate(k => window.omniProbe.waiting(k), key)).toBe(true),
    release: () => page.evaluate(k => window.omniProbe.release(k), key),
  };
}

export async function visibility(actor, value) {
  await actor.page.evaluate(state => {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);
}

function scenario(info, live) {
  const [mf, tag] = info.title.split(" ");
  const telegram = ["MF-01", "MF-02"].includes(mf);
  let channel = "webchat";
  if (telegram) channel = "telegram";
  if (mf === "MF-03") channel = tag;
  const variant = ({ "MF-06": "FAILED", "MF-09": "pagination" })[mf] ??
    (["SENDING", "UNKNOWN", "legacy"].includes(tag) ? tag : null);
  const run = "qa" + randomUUID().replaceAll("-", "").slice(0, 14);
  let customer = run;
  if (live && variant) {
    const key = ["FAILED", "pagination"].includes(variant) ? "CUSTOMER" : variant.toUpperCase();
    customer = process.env["OMNI_" + key];
    info.skip(!customer, "Thiếu dữ liệu thử " + variant);
    requireValue(prepared.test(customer), key);
  }
  if (telegram) customer = live ? process.env.OMNI_CHAT_ID : "12345678";
  const threads = [customer, ...(mf === "MF-04" ? [run + "b"] : [])].map(id => ({
    channel, customer: id, name: "QA " + id, id: "CONV#" + channel + "#" + id,
  }));
  return { threads, ids: threads.map(t => t.id), variant, run,
    marker: live && telegram ? process.env.OMNI_MARKER : run };
}

export const test = base.extend({
  team: async ({ browser }, use, info) => {
    const live = info.project.name === "aws-sydney";
    requireValue(live || info.project.name === "offline", "PROJECT");
    if (live) {
      info.skip(!info.title.startsWith(process.env.OMNI_AWS_CASE + " "), "Chưa chọn ca này");
      requireValue(info.retry === 0 && info.repeatEachIndex === 0, "UNSAFE_OPTIONS");
    }
    const offline = live ? null : await import("./offline.js");
    const target = live ? settings() : offline.local;
    const scope = scenario(info, live);
    const contexts = [];
    async function context() {
      const ctx = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce",
        viewport: { width: 1600, height: 1000 } });
      contexts.push(ctx);
      return ctx;
    }
    try {
      const first = await context();
      if (offline) await offline.isolate(first);
      const a = await base.step("Portal A", () => session(first, "A", target, scope, offline));
      const b = await base.step("Portal B", async () =>
        session(live ? await context() : first, "B", target, scope, offline));
      const [t] = scope.threads;
      if (offline && scope.variant) {
        await offline.prepare(a.page, t, scope.variant);
        await refresh(a);
        await refresh(b);
      }
      await use({ a, b, t, scope, offline });
      for (const actor of [a, b]) {
        const leaked = (await frames(actor)).filter(f => f.role === "simulator" &&
          (f.event !== "OUTBOUND_MESSAGE" || f.channel === "telegram"));
        expect(leaked).toHaveLength(0);
      }
      expect([...a.failures, ...b.failures]).toEqual([]);
    } finally {
      await Promise.all(contexts.map(c => c.close()));
    }
  },
});

// Xóa chi tiết của assertion trước khi Playwright tạo báo cáo lỗi.
test.afterEach(async ({}, info) => {
  if (info.project.name !== "aws-sydney") return;
  for (const error of info.errors) {
    delete error.errorContext;
    delete error.message;
    delete error.stack;
    error.value = "AWS_CHECK_FAILED";
  }
});
