import { readFile } from "node:fs/promises";
import { BRAVO, button, expect, test } from "./fixtures.js";
import { parseCsv } from "../scripts/acceptance/metrics.mjs";
import { load, writeNew } from "../scripts/acceptance/store.mjs";

async function openMetrics(page) {
  await button(page, "Công cụ QA và độ trễ").click();
  await expect(page.getByText("Hiệu năng · local-e2e")).toBeVisible();
}

async function download(page, role) {
  const event = page.waitForEvent("download");
  await button(page, "Tải CSV").click();
  const file = await event;
  expect(file.suggestedFilename()).toMatch(/^omniinbox-local-e2e-\d+\.csv$/);
  const csv = await readFile(await file.path(), "utf8");
  expect(csv).not.toMatch(/private|CONV#|MSG#|nextToken|mock-|qa\.bravo/i);
  if (role && process.env.OMNI_REPORT_RUN) {
    const { dir, plan } = load(process.env.OMNI_REPORT_RUN);
    expect(plan.mode).toBe("local-e2e");
    parseCsv(csv, plan.mode);
    writeNew(dir, role + ".csv", csv);
  }
  const [header, ...lines] = csv.split("\r\n");
  const keys = header.split(",");
  return lines.map(line => {
    const values = line.split(",");
    expect(values).toHaveLength(keys.length);
    return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
  });
}

function checkPercentiles(rows) {
  expect(rows).toHaveLength(20);
  const times = rows.map(row => Number(row.latencyMs)).sort((a, b) => a - b);
  for (const row of rows) {
    expect(row.clientSentAtMs).toMatch(/^[1-9]\d*$/);
    expect(row.latencyMs).toMatch(/^\d+(\.\d+)?$/);
    expect(row).toMatchObject({
      mode: "local-e2e", outcome: "ok", groupSuccess: "20",
      groupP50Ms: String(times[9]), groupP95Ms: String(times[18]),
    });
  }
}

test("5.4.4 • hai tab, 20 lần gửi REST và 20 NEW_MESSAGE, CSV khớp nearest rank", async ({ client }) => {
  const { page } = await client();
  const { page: sender } = await client(BRAVO, "simulator");
  await openMetrics(page);
  await sender.evaluate(async () => {
    const { sendSimulatorMessage } = await import("./src/services/apiClient.js");
    for (let i = 0; i < 20; i++) {
      await sendSimulatorMessage("webchat", {
        customerId: "private", customerName: "private", externalMessageId: "private" + i,
        text: "private", sentAtMs: Date.now(),
      });
    }
  });
  const row = page.getByRole("row").filter({ hasText: "NEW_MESSAGE webchat" });
  await expect(row.getByRole("cell").first()).toHaveText("20");
  await button(page, "Dừng đo").click();
  const events = (await download(page, "receiver")).filter(item => item.kind === "WS");
  checkPercentiles(events);
  expect(new Set(events.map(item => item.messageAlias)).size).toBe(20);
  expect(new Set(events.map(item => item.conversationAlias))).toEqual(new Set(["C1"]));
  await sender.evaluate(() => { location.hash = "#inbox"; });
  await openMetrics(sender);
  const requests = (await download(sender, "sender")).filter(item => item.operation === "POST /simulator/webhook/webchat");
  checkPercentiles(requests);
  expect(requests.every(item => item.kind === "REST" && item.status === "200")).toBe(true);
  const timestamps = rows => rows.map(item => Number(item.clientSentAtMs)).sort((a, b) => a - b);
  expect(timestamps(events)).toEqual(timestamps(requests));
  for (const event of events) {
    expect(Number(event.finishedAtMs) - Number(event.clientSentAtMs)).toBe(Number(event.latencyMs));
  }
});

test("5.4.4 • 409 giữ nguyên dữ liệu xung đột, lỗi API tách khỏi p95 và sao chép có phản hồi", async ({ client }) => {
  const { page } = await client();
  await openMetrics(page);
  await page.route("**/prod/conversations/private", route => route.fulfill({
    status: 409, json: { error: "private", conversation: { version: 2 } },
  }));
  const conflict = await page.evaluate(async () => {
    const { patchConversation } = await import("./src/services/apiClient.js");
    try {
      await patchConversation("private", { status: "IN_PROGRESS", expectedVersion: 1 });
    } catch (error) {
      return [error.status, error.body.conversation.version];
    }
  });
  expect(conflict).toEqual([409, 2]);
  const row = page.getByRole("row").filter({ hasText: "PATCH /conversations/:id" });
  await expect(row.getByRole("cell")).toHaveText(["1", "0", "1", "0", "0", "—", "—"]);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await button(page, "Xuất CSV").click();
  await expect(page.getByText("Không thể sao chép. Hãy chọn Tải CSV.")).toBeVisible();
  expect(await download(page)).toContainEqual(expect.objectContaining({
    kind: "REST", outcome: "http_error", status: "409", groupP95Ms: "",
  }));
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Phiên mới").click();
  await expect(button(page, "Tải CSV")).toBeDisabled();
  await expect(page.getByText("Không thể sao chép. Hãy chọn Tải CSV.")).toHaveCount(0);
  await expect(row).toHaveCount(0);
});
