import {
  test, expect, ALPHA, BRAVO, cid, button, bubble, composer, hold, openThread, reply, snapshot, telegram, visibility,
} from "./fixtures.js";

const patch = "**/prod/conversations/" + encodeURIComponent(cid);
const assignments = actor => actor.calls.filter(c => c.method === "PATCH" && c.body.assignedAgent);
const replies = actor => actor.calls.filter(c => c.path === "/messages/reply");

test("MF-05 hai PATCH cùng version, bên thua giữ nháp sau 409", async ({ client }) => {
  const a = await client();
  const b = await client(BRAVO);
  await telegram(a.page);
  const actors = [a, b];
  const gates = await Promise.all(actors.map(async ({ page }, i) => {
    await openThread(page);
    await composer(page).fill("Nháp " + i);
    // Tách PATCH nhận ca khỏi PATCH tự đánh dấu đã đọc của bên thắng.
    await visibility(page, "hidden");
    const gate = await hold(page, patch);
    await button(page, "Nhận ca").click();
    return gate;
  }));
  const requests = await Promise.all(gates.map(g => g.entered));
  for (const [i, request] of requests.entries()) {
    expect(request.method()).toBe("PATCH");
    expect(request.postDataJSON()).toMatchObject({
      expectedVersion: 1, expectedAssignedAgent: "unassigned", assignedAgent: [ALPHA, BRAVO][i],
    });
  }
  gates.forEach(g => g.release());
  await expect.poll(() => actors.flatMap(assignments).map(c => c.status).sort()).toEqual([200, 409]);
  const loser = actors.findIndex(actor => assignments(actor)[0].status === 409);
  const owner = [ALPHA, BRAVO][1 - loser];
  const current = { version: 2, assignedAgent: owner };
  expect(assignments(actors[1 - loser])[0].result.conversation).toMatchObject(current);
  expect(assignments(actors[loser])[0].result).toMatchObject({ error: expect.any(String), conversation: current });
  const { page } = actors[loser];
  await expect(page.getByText(/Xung đột phân công \(409\)/)).toContainText(owner);
  await expect(composer(page)).toBeDisabled();
  await expect(composer(page)).toHaveValue("Nháp " + loser);
  await page.reload();
  await openThread(page);
  await expect(composer(page)).toBeDisabled();
  expect((await snapshot(page)).conversation).toMatchObject(current);
  expect(actors.flatMap(assignments)).toHaveLength(2);
});

test("MF-06 chỉ retry FAILED, giữ nguyên messageId", async ({ client }) => {
  const a = await client();
  const { page } = a;
  await telegram(page);
  await openThread(page);
  await visibility(page, "hidden");
  await page.evaluate(() => localStorage.setItem("omni_mock_fail_next", "1"));
  await reply(page, "Gửi lại đúng một lần");
  const retry = button(page, "Thử lại tin này");
  await expect(retry).toBeVisible();
  const failed = await snapshot(page);
  expect(failed.conversation).toMatchObject({ unreadCount: 1, lastMessage: "Tin thử 1", status: "OPEN" });
  expect(failed.messages[1].status).toBe("FAILED");
  const { messageId } = failed.messages[1];
  await retry.click();
  await expect.poll(async () => (await snapshot(page)).messages[1].status).toBe("SENT");
  await expect(retry).toHaveCount(0);
  expect(replies(a)).toMatchObject([{ result: { ok: false } }, { body: { retryOfMessageId: messageId } }]);
  await page.reload();
  await openThread(page);
  await expect(bubble(page, "Gửi lại đúng một lần")).toHaveCount(1);
  const { messages } = await snapshot(page);
  expect(messages).toHaveLength(2);
  expect(messages[1]).toMatchObject({ messageId, status: "SENT" });
});

// Mock ghi reply nguyên tử. Ở đây chỉ đảo thứ tự REST và WS mà Portal quan sát được.
test("MF-10 phản hồi REST cũ không xóa unread mới từ socket", async ({ client }) => {
  const a = await client();
  const b = await client(BRAVO);
  const { page } = a;
  await telegram(b.page);
  await openThread(page);
  await visibility(page, "hidden");
  const release = a.holdReplyResponse();
  await reply(page, "Phản hồi trước tin mới");
  await expect.poll(() => replies(a)[0]?.status).toBe(200);
  await expect(button(page, "Hoàn tất ca")).toBeVisible();
  const sent = replies(a)[0].result.conversation;
  expect(sent.unreadCount).toBe(0);
  await telegram(b.page, 1, 2);
  await expect(bubble(page, "Tin thử 2")).toHaveCount(1);
  await expect(page.getByLabel("1 tin chưa đọc")).toBeVisible();
  await expect(composer(page)).toHaveValue("Phản hồi trước tin mới");
  release();
  await expect(composer(page)).toHaveValue("");
  await expect(bubble(page, "Phản hồi trước tin mới")).toHaveCount(1);
  expect(replies(a)).toHaveLength(1);
  await expect(page.getByLabel("1 tin chưa đọc")).toBeVisible();
  expect(a.calls.filter(c => c.method === "PATCH")).toHaveLength(0);
  const { conversation, messages } = await snapshot(page);
  expect(messages.filter(m => m.direction === "OUTBOUND")).toHaveLength(1);
  expect(conversation).toMatchObject({
    version: sent.version + 1, unreadCount: 1, lastMessage: "Tin thử 2",
  });
  await page.reload();
  await expect(page.getByLabel("1 tin chưa đọc")).toBeVisible();
});

test("MF-10 chỉ hiện một bong bóng khi WS đến trước REST", async ({ client }) => {
  const a = await client();
  const { page } = a;
  await telegram(page);
  await openThread(page);
  const beforeWrite = await hold(page, "**/prod/messages/reply");
  const release = a.holdReplyResponse();
  await reply(page, "Tin đang chờ REST");
  const request = await beforeWrite.entered;
  const { requestId } = request.postDataJSON();
  await expect(bubble(page, "Tin đang chờ REST")).toHaveCount(1);
  await expect(button(page, "Đang gửi…")).toBeDisabled();
  beforeWrite.release();
  await expect(button(page, "Hoàn tất ca")).toBeVisible();
  await expect.poll(() => replies(a)[0]?.status).toBe(200);
  const messageId = `MSG#${requestId.slice(0, 13)}#OUT-${requestId}`;
  expect(a.frames).toContainEqual(expect.objectContaining({
    type: "portal",
    event: expect.objectContaining({
      event: "OUTBOUND_MESSAGE", message: expect.objectContaining({ conversationId: cid, messageId }),
    }),
  }));
  await expect(composer(page)).toHaveValue("Tin đang chờ REST");
  await expect(bubble(page, "Tin đang chờ REST")).toHaveCount(1);
  await expect(button(page, "Đang gửi…")).toBeDisabled();
  // Chỉ còn nhãn trên nút gửi, bong bóng tạm đã được thay bằng tin WebSocket.
  await expect(page.getByText("Đang gửi…", { exact: true })).toHaveCount(1);
  await composer(page).fill("Nháp tiếp theo");
  const completed = page.waitForResponse("**/prod/messages/reply");
  release();
  expect((await completed).status()).toBe(200);
  await expect(button(page, "Gửi")).toBeEnabled();
  await expect(composer(page)).toHaveValue("Nháp tiếp theo");
  await expect(bubble(page, "Tin đang chờ REST")).toHaveCount(1);
  expect(replies(a)).toHaveLength(1);
  expect((await snapshot(page)).messages).toMatchObject([
    { direction: "INBOUND" }, { direction: "OUTBOUND", messageId, status: "SENT" },
  ]);
});

for (const status of ["SENDING", "UNKNOWN"]) {
  test("MF-11 " + status + " chỉ tra cứu lịch sử, không retry", async ({ client }) => {
    const a = await client();
    const { page, calls } = a;
    await telegram(page);
    // Mock thường chỉ tạo FAILED/SENT. Nạp bản ghi giả lập trước khi mở ca.
    await page.evaluate(({ id, status }) => {
      const db = JSON.parse(localStorage.getItem("omni_mock_db"));
      db.messages[id].push({
        conversationId: id, messageId: "MSG#" + Date.now() + "#pending",
        direction: "OUTBOUND", channel: "telegram", content: "Chờ xác nhận",
        status, createdAt: new Date().toISOString(), agentId: "qa.alpha",
      });
      localStorage.setItem("omni_mock_db", JSON.stringify(db));
    }, { id: cid, status });
    await openThread(page);
    await expect(bubble(page, "Chờ xác nhận")).toHaveCount(1);
    await expect(button(page, "Thử lại tin này")).toHaveCount(0);
    const checkpoint = calls.length;
    if (status === "UNKNOWN") {
      await page.evaluate(id => {
        const db = JSON.parse(localStorage.getItem("omni_mock_db"));
        db.messages[id][1].status = "SENT";
        localStorage.setItem("omni_mock_db", JSON.stringify(db));
      }, cid);
      await button(page, "Tải lại trạng thái").click();
      await expect(button(page, "Tải lại trạng thái")).toHaveCount(0);
    } else {
      await expect(page.getByText(/Đang gửi tới Telegram/)).toBeVisible();
      await page.reload();
      await openThread(page);
      await expect(page.getByText(/Đang gửi tới Telegram/)).toBeVisible();
    }
    expect(calls.slice(checkpoint).some(c => c.method === "GET" && c.path.includes("/messages"))).toBe(true);
    await expect(bubble(page, "Chờ xác nhận")).toHaveCount(1);
    expect(replies(a)).toHaveLength(0);
  });
}

test("MF-11 ca đổi chủ trước khi gửi, 409 giữ nháp và không ghi tin", async ({ client }) => {
  const a = await client();
  const b = await client(BRAVO);
  await telegram(a.page);
  await Promise.all([openThread(a.page), openThread(b.page)]);
  const gate = await hold(a.page, "**/prod/messages/reply");
  await reply(a.page, "Nháp chưa gửi");
  await gate.entered;
  await button(b.page, "Nhận ca").click();
  await expect(button(b.page, "Hoàn tất ca")).toBeVisible();
  gate.release();
  await expect(a.page.getByText(/Không thể gửi \(409\)/)).toBeVisible();
  await expect(composer(a.page)).toHaveValue("Nháp chưa gửi");
  await expect(composer(a.page)).toBeDisabled();
  expect(replies(a)).toMatchObject([{
    status: 409, result: { error: "CONVERSATION_ASSIGNED_TO_OTHER", conversation: { assignedAgent: BRAVO } },
  }]);
  expect((await snapshot(a.page)).messages).toHaveLength(1);
});
