import {
  test, expect, ALPHA, BRAVO, cid, button, bubble, hold, openThread, snapshot, telegram, visibility,
} from "./fixtures.js";

const patches = calls => calls.filter(c => c.method === "PATCH");
const read = "Đánh dấu đã đọc";
const unread = "Đánh dấu chưa đọc";

test("MF-08 đánh dấu đọc, chưa đọc, nhận, hoàn tất và hoàn tác", async ({ client }) => {
  const { page, calls } = await client();
  await telegram(page);
  await openThread(page);
  const { lastMessageAt } = (await snapshot(page)).conversation;
  await button(page, read).click();
  await button(page, unread).click();
  await button(page, read).click();
  await expect(button(page, unread)).toBeVisible();
  await button(page, "Nhận ca").click();
  await button(page, "Hoàn tất ca").click();
  await button(page, "Hoàn tác").click();
  await expect(button(page, "Hoàn tất ca")).toBeVisible();
  const expectedLastMessageAt = lastMessageAt;
  expect(patches(calls).map(c => c.body)).toMatchObject([
    { expectedVersion: 1, expectedLastMessageAt, unreadCount: 0 },
    { expectedVersion: 2, expectedLastMessageAt, unreadCount: 1 },
    { expectedVersion: 3, expectedLastMessageAt, unreadCount: 0 },
    { expectedVersion: 4, assignedAgent: ALPHA, expectedAssignedAgent: "unassigned" },
    { expectedVersion: 5, status: "RESOLVED", expectedLastMessageAt },
    { expectedVersion: 6, status: "OPEN" },
  ]);
  expect((await snapshot(page)).conversation).toMatchObject({ version: 7, status: "OPEN" });
});

test("MF-08 không phát lại PATCH dấu đọc cũ sau 409", async ({ client }) => {
  const { page, calls } = await client();
  await telegram(page);
  await openThread(page);
  const gate = await hold(page, "**/prod/conversations/" + encodeURIComponent(cid));
  await button(page, read).click();
  await gate.entered;
  await telegram(page, 1, 2);
  await expect(bubble(page, "Tin thử 2")).toBeVisible();
  gate.release();
  await expect(page.getByText(/Hội thoại đã thay đổi \(409\)/)).toBeVisible();
  await expect(page.getByLabel("2 tin chưa đọc")).toBeVisible();
  expect(patches(calls)).toMatchObject([{
    body: { expectedVersion: 1, unreadCount: 0 },
    status: 409, result: { conversation: { version: 2, unreadCount: 2 } },
  }]);
  expect((await snapshot(page)).conversation.unreadCount).toBe(2);
});

for (const version of [undefined, "1", Number.MAX_SAFE_INTEGER]) {
  test("MF-08 version " + (version === undefined ? "legacy" : JSON.stringify(version)), async ({ client }) => {
    const { page, calls } = await client();
    await telegram(page);
    await page.evaluate(({ id, version }) => {
      const db = JSON.parse(localStorage.getItem("omni_mock_db"));
      db.conversations[id].version = version; // JSON bỏ thuộc tính undefined.
      localStorage.setItem("omni_mock_db", JSON.stringify(db));
    }, { id: cid, version });
    await page.reload();
    await openThread(page);
    await button(page, "Nhận ca").click();
    if (version === undefined) {
      await expect(button(page, "Hoàn tất ca")).toBeVisible();
      expect(patches(calls)[0]).toMatchObject({
        body: { expectedVersion: 0 }, status: 200, result: { conversation: { version: 1 } },
      });
    } else {
      await expect(page.getByText(/Phiên bản hội thoại không hợp lệ/)).toBeVisible();
      expect(patches(calls)).toHaveLength(0);
    }
  });
}

test("MF-09 chỉ chủ ca ở tab hiện và tải đủ 51 tin mới tự đánh dấu đọc", async ({ client }) => {
  const a = await client();
  await telegram(a.page, 51);
  await a.page.reload();
  await openThread(a.page);
  await expect(button(a.page, "Xem tin cũ hơn")).toBeVisible();
  await expect(bubble(a.page, "Tin thử 1")).toHaveCount(0);
  await button(a.page, "Nhận ca").click();
  await expect(button(a.page, "Hoàn tất ca")).toBeVisible();
  const b = await client(BRAVO);
  await openThread(b.page);
  await button(b.page, "Xem tin cũ hơn").click();
  await expect(bubble(b.page, "Tin thử 1")).toHaveCount(1);
  await visibility(a.page, "hidden");
  await button(a.page, "Xem tin cũ hơn").click();
  await expect(bubble(a.page, "Tin thử 1")).toHaveCount(1);
  await expect(a.page.getByLabel("51 tin chưa đọc")).toBeVisible();
  expect((await snapshot(a.page)).conversation.unreadCount).toBe(51);
  expect(patches(b.calls)).toHaveLength(0);
  await visibility(a.page, "visible");
  await expect(button(a.page, unread)).toBeVisible();
  expect(patches(a.calls).map(c => c.body)).toMatchObject([
    { expectedVersion: 51, assignedAgent: ALPHA },
    { expectedVersion: 52, unreadCount: 0, expectedLastMessageAt: expect.any(String) },
  ]);
  expect((await snapshot(a.page)).conversation).toMatchObject({ version: 53, unreadCount: 0 });
});

test("MF-09 sự kiện cùng phiên bản, trùng ID và tin cũ đến sau", async ({ client }) => {
  const { page, events, sockets, calls } = await client();
  await telegram(page);
  await openThread(page);
  await expect(bubble(page, "Tin thử 1")).toBeVisible();
  // Nếu bị mất sự kiện, GET tải bù không được làm phép thử WS báo đạt.
  await page.route("**/prod/conversations/*/messages?*", route => route.abort());
  const socket = sockets.get("portal");
  sockets.delete("portal");
  await telegram(page, 3, 2);
  await expect.poll(() => events.length).toBe(4);
  sockets.set("portal", socket);
  const [, older, third, latest] = events;
  for (const event of [latest, latest, { ...third, conversation: latest.conversation }, older]) {
    socket.send(JSON.stringify(event));
  }
  for (const n of [4, 3, 2]) await expect(bubble(page, "Tin thử " + n)).toHaveCount(1);
  await expect(page.getByLabel("4 tin chưa đọc")).toBeVisible();
  await button(page, read).click();
  await expect(button(page, unread)).toBeVisible();
  expect(patches(calls)).toMatchObject([{ status: 200, body: { expectedVersion: 4 } }]);
});
