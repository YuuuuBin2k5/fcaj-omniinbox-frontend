import { button, expect, hold, openThread, test } from "./fixtures.js";

const more = "Tải thêm hội thoại cũ hơn";
const empty = "Hộp thư đang chờ tin nhắn đầu tiên";
const partial = "Chưa thấy hội thoại trên trang này";
const first = "page+/=1";
const second = "page+/=2";
const older = {
  conversationId: "CONV#webchat#qaolder", customerId: "qaolder", customerName: "QA Older",
  channel: "webchat", status: "OPEN", assignedAgent: "unassigned", unreadCount: 0,
  version: 1, lastMessage: "Tin thử", lastMessageAt: "2026-12-17T12:00:00Z",
};

async function pages(client, initial, load) {
  const { page } = await client();
  const tokens = [];
  // Đợi lần đồng bộ khi kết nối socket xong, sau đó thay riêng GET danh sách.
  await expect(page.getByText(empty, { exact: true })).toBeAttached();
  await page.route("**/prod/conversations?*", async route => {
    const token = new URL(route.request().url()).searchParams.get("nextToken");
    if (!token) return route.fulfill({ json: { conversations: initial, nextToken: first } });
    tokens.push(token);
    return route.fulfill(load(token, tokens.length));
  });
  await button(page, "Đồng bộ danh sách hội thoại").click();
  const next = button(page, more);
  await expect(next).toBeVisible();
  return { page, next, tokens };
}

async function loadIntermediatePage(page, next) {
  const pending = await hold(page, "**/prod/conversations?*nextToken=*");
  await next.click();
  await pending.entered;
  try {
    await expect(button(page, "Đang tải thêm hội thoại…")).toBeDisabled();
  } finally {
    pending.release();
  }
  await expect(next).toBeEnabled();
}

test("Hai trang rỗng liên tiếp vẫn cho tải tới hội thoại cuối", async ({ client }) => {
  const { page, next, tokens } = await pages(client, [], token => ({
    json: token === first
      ? { conversations: [], nextToken: second }
      : { conversations: [older], nextToken: null },
  }));
  await page.setViewportSize({ width: 1280, height: 800 });
  const heading = page.getByRole("heading", { name: partial });
  await expect(heading).toBeVisible();
  await expect(page.getByText(empty)).toHaveCount(0);
  await expect(button(page, "Mở Simulator tạo tin thử")).toHaveCount(0);
  await loadIntermediatePage(page, next);
  await expect(heading).toBeVisible();
  await next.click();
  await expect(page.getByRole("heading", { name: "Chọn một ca hội thoại để bắt đầu xử lý" })).toBeVisible();
  await expect(next).toHaveCount(0);
  expect(tokens).toEqual([first, second]);
  await openThread(page, older.customerName);
});

test("Mobile giữ token khi tải lỗi, chỉ báo trống sau trang cuối", async ({ client }) => {
  const { page, next, tokens } = await pages(client, [], (_, attempt) => attempt === 1
    ? { status: 503, json: { error: "temporary" } }
    : { json: { conversations: [], nextToken: null } });
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("status").filter({ hasText: "Vẫn còn trang để kiểm tra." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByText(empty)).toHaveCount(0);
  await next.click();
  const error = page.getByText("Không tải được trang tiếp theo. Hãy thử lại.");
  await expect(error).toBeVisible();
  await next.click();
  await expect(page.getByText("Chưa có hội thoại nào.", { exact: true })).toBeVisible();
  await expect(next).toHaveCount(0);
  await expect(error).toHaveCount(0);
  expect(tokens).toEqual([first, first]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("heading", { name: empty })).toBeVisible();
});

test("Trang giữa rỗng không làm mất hội thoại đã tải", async ({ client }) => {
  const { page, next, tokens } = await pages(client, [older], token => ({
    json: { conversations: [], nextToken: token === first ? second : null },
  }));
  const row = page.getByText(older.customerName, { exact: true });
  await expect(row).toBeVisible();
  await loadIntermediatePage(page, next);
  await expect(row).toBeVisible();
  await expect(page.getByText(partial)).toHaveCount(0);
  await next.click();
  await expect(next).toHaveCount(0);
  await expect(row).toBeVisible();
  expect(tokens).toEqual([first, second]);
});

test("Lọc hết trang đã tải vẫn tìm được kết quả ở trang kế tiếp", async ({ client }) => {
  const newer = { ...older, conversationId: "CONV#webchat#qanewer", customerId: "qanewer", customerName: "QA Newer" };
  const { page, next, tokens } = await pages(client, [newer], () => ({
    json: { conversations: [older], nextToken: null },
  }));
  const search = page.getByLabel("Tìm tên khách, mã khách hoặc nội dung");
  await search.fill("Older");
  await expect(page.getByRole("heading", { name: partial })).toBeVisible();
  await expect(page.getByText("Chưa thấy ca phù hợp trong 1 hội thoại đã tải.")).toBeVisible();
  await next.click();
  await expect(page.getByText(older.customerName, { exact: true })).toBeVisible();
  await expect(next).toHaveCount(0);
  await search.fill("NoMatch");
  await expect(page.getByRole("heading", { name: "Không có hội thoại phù hợp" })).toBeVisible();
  await expect(page.getByText(empty)).toHaveCount(0);
  await search.clear();
  await expect(page.getByText(newer.customerName, { exact: true })).toBeVisible();
  expect(tokens).toEqual([first]);
});
