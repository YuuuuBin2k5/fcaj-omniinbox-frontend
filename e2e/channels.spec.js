import {
  test, expect, ALPHA, BRAVO, cid, button, bubble, hold, openThread, reply, snapshot, telegram,
} from "./fixtures.js";

test("MF-01 Telegram vào Portal đúng một lần", async ({ client }) => {
  const { page, events } = await client();
  await telegram(page);
  await expect(page.getByLabel("1 tin chưa đọc")).toBeVisible();
  const { conversation, messages } = await snapshot(page);
  expect(conversation).toMatchObject({ channel: "telegram", status: "OPEN", unreadCount: 1 });
  expect(messages).toHaveLength(1);
  expect(events).toMatchObject([{ event: "NEW_MESSAGE", message: {
    messageId: messages[0].messageId, conversationId: cid, direction: "INBOUND",
  } }]);
  await openThread(page);
  await expect(page.getByTitle("Telegram — Kênh thật hai chiều").first()).toBeVisible();
  await expect(bubble(page, "Tin thử 1")).toHaveCount(1);
  await page.reload();
  await openThread(page);
  await expect(bubble(page, "Tin thử 1")).toHaveCount(1);
  expect((await snapshot(page)).messages).toEqual(messages);
});

test("MF-02 Portal trả lời Telegram có dấu và tự nhận ca", async ({ client }) => {
  const { page, calls } = await client();
  const sim = await client(BRAVO, "simulator");
  await telegram(page);
  await openThread(page);
  const content = "Đã nhận yêu cầu đổi hàng ạ.";
  await reply(page, content);
  await expect.poll(async () => (await snapshot(page)).messages.length).toBe(2);
  const { messages, conversation } = await snapshot(page);
  expect(messages[1]).toMatchObject({ direction: "OUTBOUND", content, status: "SENT", deliveredVia: "telegram" });
  expect(conversation).toMatchObject({ assignedAgent: ALPHA, status: "IN_PROGRESS", unreadCount: 0 });
  expect(calls.filter(c => c.path === "/messages/reply")).toMatchObject([
    { method: "POST", body: { conversationId: cid, content, requestId: expect.any(String) }, status: 200 },
  ]);
  await expect(bubble(page, content)).toHaveCount(1);
  await page.reload();
  await openThread(page);
  await expect(bubble(page, content)).toHaveCount(1);
  await expect.poll(() => sim.frames.some(f => f.type === "portal" && f.event.event === "OUTBOUND_MESSAGE")).toBe(true);
  expect(sim.frames.filter(f => f.type === "simulator")).toHaveLength(0);
  await expect(sim.page.getByText(content, { exact: true })).toHaveCount(0);
});

const channels = { webchat: "WebChat", shopee: "Shopee Chat", zalo: "Zalo OA" };

test("MF-07 cấp vé mới, đồng bộ tin lỡ và nhận tin trực tiếp", async ({ client }) => {
  const a = await client();
  const b = await client(BRAVO, "simulator");
  const { page, calls, sockets } = a;
  await simulate(b.page, "webchat", "qa07", "start");
  await openThread(page, "QA qa07");
  await expect(bubble(page, "Hỏi start")).toBeVisible();
  const previous = sockets.get("portal");
  const gate = await hold(page, "**/prod/ws-ticket");
  sockets.delete("portal");
  await previous.close({ code: 1012 });
  await gate.entered;
  const checkpoint = calls.length;
  await simulate(b.page, "webchat", "qa07", "offline");
  await expect(bubble(page, "Hỏi offline")).toHaveCount(0);
  gate.release();
  await a.ready();
  await expect(bubble(page, "Hỏi offline")).toHaveCount(1);
  expect(sockets.get("portal").url()).not.toBe(previous.url());
  const resync = calls.slice(checkpoint);
  expect(resync).toEqual(expect.arrayContaining([
    expect.objectContaining({ method: "POST", path: "/ws-ticket", body: { clientType: "portal" } }),
    expect.objectContaining({ method: "GET", path: expect.stringMatching(/^\/conversations\?/) }),
    expect.objectContaining({ method: "GET", path: expect.stringContaining("CONV%23webchat%23qa07/messages") }),
  ]));
  const after = calls.length;
  await simulate(b.page, "webchat", "qa07", "live");
  await expect(bubble(page, "Hỏi live")).toHaveCount(1);
  await expect(bubble(page, "Hỏi offline")).toHaveCount(1);
  expect(calls.slice(after).filter(c => c.method === "GET")).toHaveLength(0);
});

async function simulate(page, channel, customer, externalId, duplicate = false) {
  await page.getByRole("button", { name: channels[channel] + " Mô phỏng" }).click();
  await page.locator("#sim-customer-id").fill(customer);
  await page.locator("#sim-customer-name").fill("QA " + customer);
  await page.locator("#sim-external-id").fill(externalId);
  await page.locator("#sim-message-text").fill("Hỏi " + externalId);
  await button(page, duplicate ? "Gửi trùng ID (Test chống trùng)" : "Gửi tin mô phỏng").click();
  await expect(page.locator("#sim-external-id")).not.toHaveValue(externalId);
}

test("MF-03 Portal giữ thứ tự theo giờ máy chủ khi requestId phía gửi bị chậm", async ({ client }) => {
  const { page } = await client();
  const sim = await client(BRAVO, "simulator");
  await simulate(sim.page, "webchat", "qaorder", "order");
  await openThread(page, "QA qaorder");
  await expect(bubble(page, "Hỏi order")).toHaveCount(1);
  // Tạo khóa đi sớm hơn khóa đến, giữ nguyên thời gian tạo do mock backend cấp.
  await page.evaluate(async () => {
    const mock = await import("./src/services/mockBackend.js");
    await mock.handle("POST", "/messages/reply", {
      conversationId: "CONV#webchat#qaorder", content: "Trả lời order",
      requestId: `${Date.now() - 60000}-${crypto.randomUUID()}`,
    });
  });
  const timeline = page.locator(".whitespace-pre-wrap").filter({ hasText: "order" });
  await expect(timeline).toHaveText(["Hỏi order", "Trả lời order"]);
  await page.reload();
  await openThread(page, "QA qaorder");
  await expect(timeline).toHaveText(["Hỏi order", "Trả lời order"]);
});

for (const channel of Object.keys(channels)) {
  test("MF-03 hai chiều " + channel, async ({ client }) => {
    const portal = await client();
    const sim = await client(BRAVO, "simulator");
    const id = "CONV#" + channel + "#qa01";
    const content = "Phản hồi " + channel;
    await simulate(sim.page, channel, "qa01", "mf03");
    await openThread(portal.page, "QA qa01");
    await expect(portal.page.getByTitle(/Kênh mô phỏng kiểm thử/).first()).toBeVisible();
    await expect(bubble(portal.page, "Hỏi mf03")).toHaveCount(1);
    expect(portal.events[0]).toMatchObject({ event: "NEW_MESSAGE", message: { conversationId: id } });
    await reply(portal.page, content);
    await expect(sim.page.getByText(content, { exact: true })).toHaveCount(1);
    expect(sim.frames.filter(f => f.type === "simulator")).toMatchObject([
      { event: { event: "OUTBOUND_MESSAGE", message: { conversationId: id, deliveredVia: "simulator", content, status: "SENT" } } },
    ]);
    await portal.page.reload();
    await openThread(portal.page, "QA qa01");
    await expect(bubble(portal.page, content)).toHaveCount(1);
    expect((await snapshot(portal.page, id)).messages).toHaveLength(2);
  });
}

test("MF-04 chống trùng theo kênh, khách và ID tin", async ({ client }) => {
  const { page, calls } = await client(BRAVO, "simulator");
  await simulate(page, "webchat", "qa01", "shared-id", true);
  await simulate(page, "webchat", "qa02", "shared-id");
  const posts = calls.filter(c => c.path === "/simulator/webhook/webchat");
  expect(posts.map(c => c.body.customerId)).toEqual(["qa01", "qa01", "qa02"]);
  for (const call of posts) {
    expect(call).toMatchObject({ method: "POST", status: 200, body: { externalMessageId: "shared-id" } });
  }
  for (const customer of ["qa01", "qa02"]) {
    const { conversation, messages } = await snapshot(page, "CONV#webchat#" + customer);
    expect(messages).toHaveLength(1);
    expect(conversation).toMatchObject({ version: 1, unreadCount: 1 });
  }
});
