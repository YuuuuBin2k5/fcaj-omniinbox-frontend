import { test, expect, button, bubble, editor, gate, histories, open,
  patches, ready, refresh, replies, row, see, unreadBadge, view, visibility } from "./fixtures.js";
import { delivered, inbound, persisted, send, startReply, telegram } from "./messaging.js";

test("MF-01 Telegram vào Portal", async ({ team }) => {
  const { a, t, scope } = team;
  const event = await telegram(team);
  expect(event.status).toBe("OPEN");
  await persisted(a, t, [event.messageId], scope.marker);
  await expect(bubble(a.page, scope.marker)).toHaveCount(1);
});

test("MF-02 Portal trả lời Telegram một lần", async ({ team }) => {
  const { a, t, scope } = team;
  const event = await telegram(team);
  expect(event.assigned).toBe("unassigned");
  const text = "Phản hồi " + scope.marker;
  await startReply(team, text);
  const id = await delivered(team, text);
  await persisted(a, t, [event.messageId, id], "[NV] " + text);
});

for (const channel of ["webchat", "shopee", "zalo"]) {
  test("MF-03 " + channel + " hai chiều", async ({ team }) => {
    const { a, t, scope } = team;
    const { event, text } = await inbound(team);
    await open(a, t);
    await expect(a.page.getByTitle(/Kênh mô phỏng kiểm thử/).first()).toBeVisible();
    await expect(bubble(a.page, text)).toHaveCount(1);
    const content = "Phản hồi " + scope.run;
    await startReply(team, content);
    const id = await delivered(team, content);
    const messages = await persisted(a, t, [event.messageId, id]);
    expect(messages).toHaveLength(2);
    await expect(bubble(a.page, content)).toHaveCount(1);
  });
}

test("MF-04 cùng mã ngoài, hai khách", async ({ team }) => {
  const { a, scope } = team;
  const events = [];
  for (const t of scope.threads) {
    events.push((await inbound(team, t, scope.run, t === team.t)).event);
  }
  await refresh(a);
  for (const [i, t] of scope.threads.entries()) {
    expect(row(a, t)).toMatchObject({ unreadCount: 1, version: 1 });
    const messages = await open(a, t);
    expect(messages).toHaveLength(1);
    expect(messages[0].messageId).toBe(events[i].messageId);
  }
});

const patchGate = (actor, t) => gate(actor, "before PATCH /prod/conversations/" + encodeURIComponent(t.id));
const claim = (thread, version) => ({ id: thread.id, version, change: { expectedAssignedAgent: "unassigned" } });

test("MF-05 hai agent cùng nhận ca, 409 giữ nháp", async ({ team }) => {
  const { a, b, t } = team;
  const { event } = await inbound(team);
  await view(b, "inbox");
  const actors = [a, b];
  const gates = await Promise.all(actors.map(async (actor, i) => {
    await open(actor, t);
    await editor(actor.page).fill("Nháp " + i);
    await visibility(actor, "hidden");
    const lock = await patchGate(actor, t);
    actor.patch = claim(t, event.version);
    await button(actor.page, "Nhận ca").click();
    await lock.wait();
    return lock;
  }));
  await Promise.all(gates.map(g => g.release()));
  const requests = () => actors.flatMap(patches);
  await expect.poll(() => requests().filter(c => c.result).map(c => c.status).sort()).toEqual([200, 409]);
  for (const req of requests()) {
    expect(req.body).toMatchObject({ expectedVersion: event.version, expectedAssignedAgent: "unassigned" });
  }
  const winner = requests().find(c => c.status === 200);
  const index = requests().findIndex(c => c.status === 409);
  const loser = actors[index];
  const current = { conversationId: t.id, version: event.version + 1, assignedAgent: winner.body.assignedAgent };
  expect(requests()[index].body.assignedAgent).not.toBe(current.assignedAgent);
  expect(winner.result.conversation).toMatchObject(current);
  expect(requests()[index].result).toMatchObject({ error: expect.any(String), conversation: current });
  await expect(editor(loser.page)).toBeDisabled();
  await expect(editor(loser.page)).toHaveValue("Nháp " + index);
  await expect(loser.page.getByText(/Xung đột phân công \(409\)/)).toBeVisible();
  await see(loser, { event: "CONVERSATION_UPDATED", role: "portal", id: t.id, version: current.version });
  for (const actor of actors) {
    await refresh(actor);
    expect(row(actor, t)).toMatchObject(current);
  }
  expect(requests()).toHaveLength(2);
});

test("MF-06 retry đúng một tin FAILED đã chuẩn bị", async ({ team }) => {
  const { a, t } = team;
  const text = "qa-reply-" + t.customer;
  const before = row(a, t);
  expect(before).toMatchObject({ status: "OPEN", unreadCount: 1, lastMessage: "qa-in-0" });
  await visibility(a, "hidden");
  const messages = await open(a, t);
  const failed = messages.filter(m => m.status === "FAILED");
  expect(failed).toHaveLength(1);
  expect(failed[0]).toMatchObject({ content: text, channel: "webchat", direction: "OUTBOUND" });
  const retry = failed[0].messageId;
  a.reply = { id: t.id, content: text, retry };
  await button(a.page, "Thử lại tin này").click();
  await expect.poll(() => replies(a)[0]?.result?.message?.status).toBe("SENT");
  expect(replies(a)[0].body.retryOfMessageId).toBe(retry);
  await see(a, { role: "portal", event: "OUTBOUND_MESSAGE", id: t.id, messageId: retry, state: "SENT" });
  const after = await persisted(a, t, [retry]);
  expect(after.find(m => m.messageId === retry).status).toBe("SENT");
  await expect(bubble(a.page, text)).toHaveCount(1);
  expect(replies(a)).toHaveLength(1);
});

test("MF-07 ngắt Portal, đồng bộ bù rồi nhận realtime", async ({ team }) => {
  const { a, b, t, scope } = team;
  await inbound(team);
  await open(a, t);
  const generation = await a.page.evaluate(() => window.omniProbe.opens.portal);
  const lock = await gate(a, "before POST /prod/ws-ticket");
  await a.page.evaluate(() => window.omniProbe.disconnect("portal"));
  await lock.wait();
  const missed = scope.run + "-miss";
  const text = await send(team, t, missed);
  await see(b, { role: "portal", event: "NEW_MESSAGE", id: t.id, external: missed });
  await expect(bubble(a.page, text)).toHaveCount(0);
  const n = histories(a, t).length;
  await lock.release();
  await ready(a);
  await expect.poll(() => histories(a, t).length).toBeGreaterThan(n);
  await expect(bubble(a.page, text)).toHaveCount(1);
  const next = scope.run + "-live";
  const liveText = await send(team, t, next);
  await see(a, { event: "NEW_MESSAGE", role: "portal", id: t.id, external: next, generation: generation + 1 });
  await expect(bubble(a.page, liveText)).toHaveCount(1);
  await expect(bubble(a.page, text)).toHaveCount(1);
});

test("MF-08 trạng thái, hoàn tác, dấu đọc và phiên bản", async ({ team }) => {
  const { a, t } = team;
  const { event } = await inbound(team);
  const [first] = await open(a, t);
  const actions = [
    ["Đánh dấu đã đọc", { unreadCount: 0 }],
    ["Đánh dấu chưa đọc", { unreadCount: 1 }],
    ["Đánh dấu đã đọc", { unreadCount: 0 }],
    ["Nhận ca", { expectedAssignedAgent: "unassigned" }],
    ["Hoàn tất ca", { status: "RESOLVED" }],
    ["Hoàn tác", { status: "OPEN" }],
  ];
  for (const [i, [label, expected]] of actions.entries()) {
    const checkTime = expected.unreadCount !== undefined || expected.status === "RESOLVED";
    a.patch = { id: t.id, version: event.version + i, change: expected,
      lastMessageAt: checkTime ? first.createdAt : undefined };
    await button(a.page, label).click();
    await expect.poll(() => patches(a)[i]?.result?.conversation?.version).toBe(event.version + i + 1);
    const { body, status } = patches(a)[i];
    expect(status).toBe(200);
    expect(body).toMatchObject({ ...expected, expectedVersion: event.version + i });
    if (checkTime) expect(body.expectedLastMessageAt).toBe(first.createdAt);
  }
  await refresh(a);
  expect(row(a, t)).toMatchObject({ status: "OPEN", unreadCount: 0, version: event.version + 6 });
  expect(patches(a)).toHaveLength(6);
});

// Diễn tập với một hội thoại khác có cùng số tin chưa đọc như kết quả cần kiểm tra.
async function seedMatchingUnread({ offline, a, t }, count) {
  if (!offline) return;
  const customerName = "QA unread peer";
  for (let i = 0; i < count; i++) {
    const response = await offline.respond(a.page, "POST", "/simulator/webhook/webchat", {
      customerId: "qa-unread-peer", customerName,
      externalMessageId: "peer-" + i, text: "Tin đối chứng " + i,
    });
    expect(response.status).toBe(200);
  }
  await expect(unreadBadge(a.page, customerName, count)).toBeVisible();
  await expect(unreadBadge(a.page, t.name, count)).toHaveCount(0);
}

test("MF-08 PATCH cũ trả 409, không phát lại", async ({ team }) => {
  const { a, t, scope } = team;
  await seedMatchingUnread(team, 2);
  await inbound(team);
  const [first] = await open(a, t);
  a.patch = { id: t.id, version: 1, change: { unreadCount: 0 }, lastMessageAt: first.createdAt };
  const lock = await patchGate(a, t);
  await button(a.page, "Đánh dấu đã đọc").click();
  await lock.wait();
  const external = scope.run + "-2";
  await send(team, t, external);
  await see(a, { id: t.id, external, event: "NEW_MESSAGE", version: 2 });
  await lock.release();
  await expect.poll(() => patches(a)[0]?.result?.conversation?.version).toBe(2);
  expect(patches(a)[0]).toMatchObject({ status: 409, body: { expectedVersion: 1 },
    result: { error: expect.any(String), conversation: { unreadCount: 2 } } });
  await expect(unreadBadge(a.page, t.name, 2)).toBeVisible();
  await refresh(a);
  expect(row(a, t).unreadCount).toBe(2);
  expect(patches(a)).toHaveLength(1);
});

test("MF-08 legacy thiếu version, lần ghi đầu tiên", async ({ team }) => {
  const { a, t } = team;
  expect(row(a, t)).toMatchObject({ version: 0, assignedAgent: "unassigned" });
  await open(a, t);
  await visibility(a, "hidden");
  a.patch = claim(t, 0);
  await button(a.page, "Nhận ca").click();
  await expect.poll(() => patches(a)[0]?.result?.conversation?.version).toBe(1);
  expect(patches(a)[0].body.expectedVersion).toBe(0);
  await refresh(a);
  expect(row(a, t).version).toBe(1);
});

test("MF-09 phân trang 51 tin, tab ẩn và chủ ca", async ({ team }) => {
  const { a, b, t } = team;
  const initial = row(a, t);
  expect(initial).toMatchObject({ unreadCount: 51, assignedAgent: "unassigned" });
  const first = await open(a, t);
  expect(first).toHaveLength(50);
  a.patch = claim(t, initial.version);
  await button(a.page, "Nhận ca").click();
  await expect(button(a.page, "Hoàn tất ca")).toBeVisible();
  await open(b, t);
  await button(b.page, "Xem tin cũ hơn").click();
  await expect.poll(() => histories(b, t).length).toBeGreaterThan(1);
  await visibility(a, "hidden");
  const before = histories(a, t).length;
  await button(a.page, "Xem tin cũ hơn").click();
  await expect.poll(() => histories(a, t).length).toBeGreaterThan(before);
  const all = [...first, ...histories(a, t).at(-1).messages];
  expect(new Set(all.map(m => m.messageId)).size).toBe(51);
  await expect(a.page.getByLabel("51 tin chưa đọc")).toBeVisible();
  expect(patches(b)).toHaveLength(0);
  expect(patches(a)).toHaveLength(1);
  a.patch = { id: t.id, version: initial.version + 1, change: { unreadCount: 0 },
    lastMessageAt: initial.lastMessageAt };
  await visibility(a, "visible");
  await expect.poll(() => patches(a)[1]?.result?.conversation?.unreadCount).toBe(0);
  expect(patches(a)[1].body).toMatchObject({ expectedVersion: initial.version + 1,
    expectedLastMessageAt: initial.lastMessageAt, unreadCount: 0 });
  await refresh(a);
  expect(row(a, t)).toMatchObject({ version: initial.version + 2, unreadCount: 0 });
});

test("MF-10 WS trước REST, một bong bóng và giữ nháp mới", async ({ team }) => {
  const { a, t, scope } = team;
  await seedMatchingUnread(team, 1);
  await inbound(team);
  await open(a, t);
  await visibility(a, "hidden");
  const before = await gate(a, "before POST /prod/messages/reply");
  const after = await gate(a, "after POST /prod/messages/reply");
  const text = "Phản hồi " + scope.run;
  const pending = bubble(a.page, text);
  await startReply(team, text);
  await before.wait();
  await expect(pending).toHaveCount(1);
  await before.release();
  await after.wait();
  const id = await delivered(team, text);
  await expect(button(a.page, "Đang gửi…")).toBeDisabled();
  await expect(pending).toHaveCount(1);
  const next = scope.run + "-2";
  await editor(a.page).fill("Nháp mới");
  const newer = await send(team, t, next);
  const incoming = await see(a, { id: t.id, event: "NEW_MESSAGE", external: next, unread: 1 });
  await expect(bubble(a.page, newer)).toHaveCount(1);
  await after.release();
  await expect(button(a.page, "Gửi")).toBeEnabled();
  await expect(editor(a.page)).toHaveValue("Nháp mới");
  await expect(pending).toHaveCount(1);
  await expect(unreadBadge(a.page, t.name, 1)).toBeVisible();
  expect(patches(a)).toHaveLength(0);
  expect(replies(a)).toHaveLength(1);
  await refresh(a);
  expect(row(a, t)).toMatchObject({ version: incoming.version, unreadCount: 1, lastMessage: newer });
  await visibility(a, "hidden");
  const messages = await open(a, t);
  expect(messages.filter(m => m.direction === "OUTBOUND").map(m => m.messageId)).toEqual([id]);
  await expect(pending).toHaveCount(1);
});

async function checkPendingWebChat(page, messages, text, status) {
  const outbound = messages.filter(m => m.direction === "OUTBOUND" && m.content === text);
  expect(outbound).toHaveLength(1);
  const [message] = outbound;
  expect(message.channel).toBe("webchat");
  expect(message.status).toBe(status);
  expect(message.messageId).toBeTruthy();
  await expect(bubble(page, text)).toHaveCount(1);
  await expect(button(page, "Thử lại tin này")).toHaveCount(0);
  await expect(page.getByText("WebChat · Mô phỏng", { exact: true }).first()).toBeVisible();

  // Nhãn hội thoại vẫn đúng trên #14 dù cảnh báo UNKNOWN ghi nhầm Telegram.
  const reload = button(page, "Tải lại trạng thái");
  if (status === "UNKNOWN") {
    const warning = page.getByRole("status").filter({ has: reload });
    await expect(warning).toBeVisible();
    await expect(warning).toContainText("WebChat (mô phỏng)");
    await expect(warning).not.toContainText("Telegram");
  } else {
    await expect(page.getByText("Đang gửi tới kênh mô phỏng…", { exact: true })).toBeVisible();
    await expect(reload).toHaveCount(0);
  }
  return message.messageId;
}

for (const status of ["SENDING", "UNKNOWN"]) {
  test("MF-11 " + status + " chỉ đồng bộ, không gửi lại", async ({ team }) => {
    const { a, t } = team;
    await visibility(a, "hidden");
    const messages = await open(a, t);
    const text = "qa-reply-" + t.customer;
    const id = await checkPendingWebChat(a.page, messages, text, status);
    const count = histories(a, t).length;
    if (status === "UNKNOWN") await button(a.page, "Tải lại trạng thái").click();
    else await persisted(a, t, [id]);
    await expect.poll(() => histories(a, t).length).toBeGreaterThan(count);
    const latest = histories(a, t).at(-1);
    expect(latest.status).toBe(200);
    expect(await checkPendingWebChat(a.page, latest.messages, text, status)).toBe(id);
    expect(replies(a)).toHaveLength(0);
  });
}

test("MF-11 đổi chủ trước khi ghi phản hồi, giữ nháp", async ({ team }) => {
  const { a, b, t, scope } = team;
  await inbound(team);
  await view(b, "inbox");
  await open(a, t);
  await open(b, t);
  const lock = await gate(a, "before POST /prod/messages/reply");
  const text = "Nháp " + scope.run;
  await startReply(team, text);
  await lock.wait();
  await visibility(b, "hidden");
  b.patch = claim(t, 1);
  await button(b.page, "Nhận ca").click();
  await expect.poll(() => patches(b)[0]?.result?.conversation?.version).toBe(2);
  await lock.release();
  await expect.poll(() => replies(a)[0]?.result?.error).toBe("CONVERSATION_ASSIGNED_TO_OTHER");
  expect(replies(a)[0].status).toBe(409);
  await expect(editor(a.page)).toHaveValue(text);
  await expect(editor(a.page)).toBeDisabled();
  await refresh(a);
  expect(row(a, t).assignedAgent).toBe(patches(b)[0].body.assignedAgent);
  const messages = await open(a, t);
  expect(messages.some(m => m.direction === "OUTBOUND")).toBe(false);
  expect(replies(a)).toHaveLength(1);
});
