import { test, expect, bubble, button, openThread, reply, telegram } from "./fixtures.js";

const channels = { webchat: "WebChat", shopee: "Shopee", zalo: "Zalo", telegram: "Telegram" };

async function openChannel(page, channel, label) {
  if (channel === "telegram") {
    await telegram(page);
  } else {
    await page.evaluate(async ({ channel, label }) => {
      const mock = await import("./src/services/mockBackend.js");
      await mock.handle("POST", "/simulator/webhook/" + channel, {
        customerId: "42", customerName: "QA " + label, text: "Xin chào",
      });
    }, { channel, label });
  }
  await openThread(page, "QA " + label);
}

// Mock thông thường hoàn tất ngay. Giữ kết quả chưa xác định ở cả POST và lịch sử.
async function pendingReply(page, channel, status) {
  const posts = [];
  await page.route("**/prod/messages/reply", async route => {
    const { conversationId, content, requestId } = route.request().postDataJSON();
    const message = {
      conversationId, content, channel, status, direction: "OUTBOUND",
      messageId: `MSG#${requestId.slice(0, 13)}#OUT-${requestId}`,
      deliveredVia: channel === "telegram" ? "telegram" : "simulator",
      createdAt: new Date().toISOString(),
    };
    posts.push(message);
    await page.evaluate(msg => {
      const db = JSON.parse(localStorage.getItem("omni_mock_db"));
      db.messages[msg.conversationId].push(msg);
      localStorage.setItem("omni_mock_db", JSON.stringify(db));
    }, message);
    await route.fulfill({ json: { ok: false, message } });
  });
  return posts;
}

async function confirmReply(page, message) {
  await page.evaluate(({ conversationId, messageId }) => {
    const db = JSON.parse(localStorage.getItem("omni_mock_db"));
    db.messages[conversationId].find(m => m.messageId === messageId).status = "SENT";
    localStorage.setItem("omni_mock_db", JSON.stringify(db));
  }, message);
}

test("MF-11 cảnh báo WebChat không đi theo sang Telegram và biến mất khi tin đã gửi", async ({ client }) => {
  const { page } = await client();
  await openChannel(page, "webchat", "WebChat");
  const posts = await pendingReply(page, "webchat", "UNKNOWN");
  await reply(page, "Chờ xác nhận");
  const notice = page.getByRole("alert").filter({ hasText: "Tải lại trạng thái" });
  await expect(notice).toBeVisible();
  await openChannel(page, "telegram", "Telegram");
  await expect(notice).toHaveCount(0);
  await openThread(page, "QA WebChat");
  await expect(notice).toBeVisible();
  await confirmReply(page, posts[0]);
  await button(page, "Tải lại trạng thái").click();
  await expect(page.getByText("Đã ghi mô phỏng", { exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);
  expect(posts).toHaveLength(1);
});

for (const [channel, label] of Object.entries(channels)) {
  test("MF-11 UNKNOWN hiển thị đúng kênh " + label + " sau gửi và tải lại", async ({ client }) => {
    const { page, calls } = await client();
    await openChannel(page, channel, label);
    const posts = await pendingReply(page, channel, "UNKNOWN");
    await reply(page, "Chờ xác nhận");
    const warning = page.getByRole("status").filter({ has: button(page, "Tải lại trạng thái") });
    const notice = page.getByRole("alert");
    await expect(notice).toContainText("Tải lại trạng thái");
    const target = channel === "telegram" ? label : label + " (mô phỏng)";
    await expect(warning).toContainText(target);
    if (channel !== "telegram") {
      await expect(notice).not.toContainText("Telegram");
      await expect(warning).not.toContainText("Telegram");
    }
    // Bản ghi cũ thiếu channel vẫn phải dùng đúng kênh của hội thoại.
    await page.evaluate(id => {
      const db = JSON.parse(localStorage.getItem("omni_mock_db"));
      delete db.messages[id].at(-1).channel;
      localStorage.setItem("omni_mock_db", JSON.stringify(db));
    }, posts[0].conversationId);
    await page.reload();
    await openThread(page, "QA " + label);
    await expect(warning).toContainText(target);
    await expect(button(page, "Thử lại tin này")).toHaveCount(0);
    await confirmReply(page, posts[0]);
    const checkpoint = calls.length;
    await button(page, "Tải lại trạng thái").click();
    await expect.poll(() => calls.slice(checkpoint).some(c =>
      c.method === "GET" && c.path.includes("/messages") && c.status === 200
    )).toBe(true);
    await expect(warning).toHaveCount(0);
    await expect(page.getByText(channel === "telegram" ? "Telegram đã nhận" : "Đã ghi mô phỏng", { exact: true })).toBeVisible();
    await expect(bubble(page, "Chờ xác nhận")).toHaveCount(1);
    expect(posts).toHaveLength(1);
  });
}

test("MF-11 SENDING WebChat không chỉ tới thao tác tải lại của UNKNOWN", async ({ client }) => {
  const { page } = await client();
  await openChannel(page, "webchat", "WebChat");
  const posts = await pendingReply(page, "webchat", "SENDING");
  await reply(page, "Đang xử lý");
  await expect(page.getByText(/Đang gửi tới kênh mô phỏng/)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("đang được gửi");
  await expect(page.getByRole("alert")).not.toContainText(/Telegram|Đồng bộ|Tải lại trạng thái/);
  await expect(button(page, "Tải lại trạng thái")).toHaveCount(0);
  await expect(button(page, "Thử lại tin này")).toHaveCount(0);
  expect(posts).toHaveLength(1);
});
