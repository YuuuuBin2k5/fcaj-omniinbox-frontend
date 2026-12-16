import { test, expect, button, bubble, editor, open, ready, refresh, replies, see, view, visibility } from "./fixtures.js";

const channels = { webchat: "WebChat", shopee: "Shopee Chat", zalo: "Zalo OA" };

export async function send(team, t = team.t, external = team.scope.run, duplicate = false) {
  const { b } = team;
  const { page } = b;
  const text = "Hỏi " + external;
  await view(b, "simulator");
  await page.getByRole("button", { name: channels[t.channel] + " Mô phỏng" }).click();
  await page.locator("#sim-customer-id").fill(t.customer);
  await page.locator("#sim-customer-name").fill(t.name);
  await page.locator("#sim-external-id").fill(external);
  await page.locator("#sim-message-text").fill(text);
  const count = duplicate ? 2 : 1;
  b.send = { ...t, remaining: count, external, text };
  const start = b.calls.length;
  await button(page, duplicate ? "Gửi trùng ID (Test chống trùng)" : "Gửi tin mô phỏng").click();
  await expect(page.locator("#sim-external-id")).not.toHaveValue(external);
  const calls = b.calls.slice(start).filter(c => c.path === "/simulator/webhook/" + t.channel);
  expect(calls).toHaveLength(count);
  for (const c of calls) {
    await expect.poll(() => c.result?.status).toBe("QUEUED");
    expect(c.status).toBe(200);
  }
  return text;
}

export async function inbound(team, t = team.t, external = team.scope.run, duplicate = false) {
  const text = await send(team, t, external, duplicate);
  const match = { role: "portal", id: t.id, event: "NEW_MESSAGE", direction: "INBOUND", external };
  const event = await see(team.a, match);
  await see(team.b, { ...match, messageId: event.messageId });
  expect(event).toMatchObject({ channel: t.channel, version: 1, unread: 1, status: "OPEN" });
  return { event, text };
}

export async function startReply({ a, t }, text) {
  a.reply = { id: t.id, content: text };
  await editor(a.page).fill(text);
  await editor(a.page).press("Enter");
}

export async function delivered(team, text) {
  const { a, b, t } = team;
  await expect.poll(() => replies(a)[0]?.result?.message?.status).toBe("SENT");
  expect(replies(a)).toHaveLength(1);
  const [{ status, result, body }] = replies(a);
  const delivery = t.channel === "telegram" ? "telegram" : "simulator";
  expect(status).toBe(200);
  expect(body.requestId).toBeTruthy();
  const id = "MSG#" + body.requestId.slice(0, 13) + "#OUT-" + body.requestId;
  expect(result.message).toMatchObject({ conversationId: t.id, messageId: id, content: text, deliveredVia: delivery });
  expect(result.message.agentId).toBeTruthy();
  expect(result.conversation).toMatchObject({ status: "IN_PROGRESS", assignedAgent: result.message.agentId });
  expect(result.conversation.version).toBeGreaterThan(1);
  const event = { event: "OUTBOUND_MESSAGE", id: t.id, messageId: id, delivery, state: "SENT", direction: "OUTBOUND" };
  await see(a, { ...event, role: "portal" });
  if (delivery === "simulator") {
    await see(b, { ...event, role: "simulator" });
    await expect(b.page.getByText(text, { exact: true })).toHaveCount(1);
  } else {
    await ready(b, "simulator");
    await see(b, { ...event, role: "portal" });
  }
  await expect(bubble(a.page, text)).toHaveCount(1);
  return id;
}

export async function persisted(actor, t, ids, name) {
  await refresh(actor);
  await visibility(actor, "hidden");
  const messages = await open(actor, t, name);
  for (const id of ids) expect(messages.filter(m => m.messageId === id)).toHaveLength(1);
  return messages;
}

export async function telegram(team) {
  const { a, b, t, scope, offline } = team;
  await view(b, "simulator");
  if (offline) {
    await offline.respond(b.page, "POST", "/webhook/telegram", {
      message: { chat: { id: Number(t.customer) }, message_id: 1, text: scope.marker },
    });
  } else {
    await test.step("TELEGRAM_READY", async () => {});
  }
  const event = await see(a, { event: "NEW_MESSAGE", role: "portal", id: t.id, direction: "INBOUND" }, 90000);
  expect(event.channel).toBe("telegram");
  expect(event.version).toBeGreaterThan(0);
  expect(event.unread).toBeGreaterThan(0);
  const messages = await open(a, t, scope.marker);
  expect(messages.filter(m => m.content === scope.marker && m.messageId === event.messageId)).toHaveLength(1);
  await expect(bubble(a.page, scope.marker)).toHaveCount(1);
  return event;
}
