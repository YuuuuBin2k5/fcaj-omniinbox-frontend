import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { cases, checks, missing, summarize } from "../scripts/acceptance/cases.mjs";
import { checklist, report } from "../scripts/acceptance/report.mjs";
import { init, inspectInputs, load, readResults, recording, saveResults } from "../scripts/acceptance/store.mjs";
import SafeReporter from "../e2e-aws/reporter.js";
import preflight from "../e2e-aws/preflight.js";

const local = { id: "R02", mode: "local-e2e" };
const passed = cases.map(c => ({ title: c.title, status: "passed", duration: 123 }));
const run = { status: "passed", results: passed, at: Date.now() };
const cli = fileURLToPath(new URL("../scripts/acceptance/cli.mjs", import.meta.url));

function sandbox(t) {
  const prev = process.cwd();
  const tmp = mkdtempSync(join(tmpdir(), "acceptance-test-"));
  process.chdir(tmp);
  t.after(() => {
    process.chdir(prev);
    rmSync(tmp, { recursive: true, force: true });
  });
  return (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: tmp, encoding: "utf8" });
}

test("11 MF gồm 17 bài, thiếu một kênh không được tính trọn nhóm", () => {
  const all = summarize(local, [run]);
  assert.equal(all.groups.length, 11);
  assert.equal(all.details.length, 17);
  assert.equal(all.complete, true);
  const partial = summarize(local, [{ ...run, results: passed.filter(r => !r.title.includes("zalo")) }]);
  assert.deepEqual(partial.groups[2], { mf: "MF-03", state: "NOT_RUN", passed: 2, total: 3 });
  assert.equal(partial.complete, false);
  assert.match(report(local, [run], null).text, /DIỄN TẬP LOCAL/);
});

test("Không che lỗi bằng kết quả chạy lại, tách lỗi thiết lập, bị bỏ qua và chưa chạy", () => {
  for (const status of ["failed", "timedOut", "interrupted"]) {
    const result = summarize(local, [{ ...run, results: [{ ...passed[0], status }] }, run]);
    assert.equal(result.groups[0].state, "FAIL");
    assert.equal(result.complete, false);
  }
  const setup = { status: "failed", results: [], at: run.at };
  assert.equal(summarize(local, [run, setup]).complete, false);
  const skipped = summarize(local, [{ ...run, results: [{ ...passed.at(-1), status: "skipped" }] }]);
  assert.equal(skipped.groups[10].state, "SKIPPED");
  assert.equal(skipped.groups[0].state, "NOT_RUN");
});

test("Checklist phân biệt 10 bài tự tạo, 5 hồ sơ khó và 2 Telegram", () => {
  const plan = { id: "R01", mode: "http", checks: Object.fromEntries(Object.keys(checks).map(k => [k, false])) };
  assert.ok(summarize(plan, []).groups.every(g => g.state === "BLOCKED"));
  Object.assign(plan.checks, { release: true, edge: true, accounts: true, window: true, simulator: true });
  assert.equal(cases.filter(c => !missing(plan, c).length).length, 10);
  assert.equal(summarize(plan, [run]).complete, false);
  assert.match(checklist(plan), /OMNI_LEGACY/);
  assert.match(checklist(plan), /51 tin/);
  plan.checks.telegram = true;
  assert.deepEqual(missing(plan, cases[1]), ["sendOnce"]);
  assert.deepEqual(missing(plan, cases[0]), []);
});

test("CLI tạo hồ sơ riêng, không ghi đè, ngăn trộn mode và kiểm tra lại kết quả đọc từ đĩa", t => {
  const exec = sandbox(t);
  assert.equal(exec("init", "R02").status, 0);
  assert.equal(exec("init", "R02").status, 1);
  assert.equal(exec("init", "../R03").status, 1);
  assert.match(exec("check", "R02").stdout, /MF-11/);
  const { dir, plan } = load("R02");
  assert.equal(exec("report", "R02").status, 2);
  assert.throws(() => saveResults("R02", "http", run), /MODE/);
  saveResults("R02", "local-e2e", run);
  assert.equal(readResults(dir, plan).length, 1);
  assert.throws(() => saveResults("R02", "local-e2e", { ...run, results: [passed[0], passed[0]] }), /RESULT/);
  writeFileSync(join(dir, "results-unsafe.json"), JSON.stringify({ ...run, body: "sensitive" }));
  const output = exec("report", "R02");
  assert.equal(output.status, 1);
  assert.doesNotMatch(output.stdout + output.stderr, /sensitive/);
});

test("Từ chối khóa ngoài mẫu, CSV đơn lẻ và dữ liệu nhạy cảm trước khi ghi Markdown", t => {
  const exec = sandbox(t);
  init("R02", "local-e2e");
  const { dir, plan } = load("R02");
  writeFileSync(join(dir, "sender.csv"), "private-data");
  assert.match(exec("report", "R02").stderr, /CSV_PAIR/);
  writeFileSync(join(dir, "receiver.csv"), "private-data");
  assert.match(exec("report", "R02").stderr, /CSV_HEADER/);
  writeFileSync(join(dir, "plan.json"), JSON.stringify({ ...plan, token: "private-data" }));
  const bad = exec("report", "R02");
  assert.equal(bad.status, 1);
  assert.doesNotMatch(bad.stdout + bad.stderr, /private-data/);
  assert.equal(readdirSync(dir).filter(f => f.startsWith("report-")).length, 0);
});

const manifest = {
  frontend_commit: "a".repeat(40),
  public_build_inputs: {
    VITE_REST_API_URL: "https://d111111abcdef8.cloudfront.net/prod",
    VITE_WS_URL: "wss://example.execute-api.ap-southeast-2.amazonaws.com/prod",
    VITE_USE_MOCK: "false", VITE_SIMULATOR_WEBHOOK_AUTH: "true",
    VITE_COGNITO_USER_POOL_ID: "ap-southeast-2_Example", VITE_COGNITO_CLIENT_ID: "example",
    VITE_ENABLE_AI: "false", VITE_ENABLE_FAULT_UI: "false",
  },
  files: Object.fromEntries(["index.html", "assets/app.js"].map(f => [f, { sha256: "b".repeat(64), bytes: 100 }])),
};

test("Mô phỏng reporter bằng dữ liệu giả, tách MF đã chọn, không ghi lỗi gốc, kiểm tra manifest trước chạy", async t => {
  const exec = sandbox(t);
  const path = join(process.cwd(), "manifest.json");
  writeFileSync(path, JSON.stringify(manifest));
  init("R03", "http", path);
  const { dir, plan } = load("R03");
  const prev = process.env;
  process.env = { OMNI_REPORT_RUN: "R03", OMNI_MANIFEST: path, OMNI_AWS_CASE: "MF-03",
    OMNI_AWS_CONFIRM: "SYDNEY_PROD_HN19", OMNI_A_USER: "example-a", OMNI_B_USER: "example-b",
    OMNI_A_PASSWORD: "unused", OMNI_B_PASSWORD: "unused" };
  t.after(() => { process.env = prev; });
  const config = { workers: 1, preserveOutput: "never", reporter: [["/e2e-aws/reporter.js"]],
    projects: [{ retries: 0, repeatEach: 1, use: { trace: "off", video: "off", screenshot: "off" } }] };
  await preflight(config);
  const scoped = { ...process.env, OMNI_AWS_CASE: "MF-11" };
  assert.ok(inspectInputs("R03", scoped).includes("OMNI_UNKNOWN"));
  const both = { ...scoped, OMNI_SENDING: "qa-abcdefgh", OMNI_UNKNOWN: "qa-abcdefgh" };
  assert.ok(inspectInputs("R03", both).includes("OMNI_SENDING = OMNI_UNKNOWN"));
  assert.throws(() => inspectInputs("R03", { ...scoped, OMNI_AWS_CASE: "MF-06" }), /OMNI_CUSTOMER/);
  assert.throws(() => inspectInputs("R03", { ...scoped, OMNI_AWS_CONFIRM: "" }), /OMNI_AWS_CONFIRM/);
  assert.throws(() => preflight({ ...config, workers: 2 }), /UNSAFE_OPTIONS/);
  t.mock.method(console, "log", () => {});
  const reporter = new SafeReporter();
  reporter.onBegin();
  for (const result of [passed[0], passed[2]]) {
    reporter.onTestEnd({ title: result.title }, { ...result, steps: [], errors: [{ message: "private-data" }] });
  }
  reporter.onEnd({ status: "passed" });
  assert.deepEqual(readResults(dir, plan)[0].results, [passed[2]]);
  const result = readdirSync(dir).find(f => f.startsWith("results-"));
  assert.doesNotMatch(readFileSync(join(dir, result), "utf8"), /private-data|errors|example/);
  writeFileSync(path, JSON.stringify({ ...manifest, frontend_commit: "c".repeat(40) }));
  assert.throws(() => recording("R03", "http", path), /MANIFEST/);
  await assert.rejects(preflight(config), /OMNI_REPORT_SETUP/);
  process.env = prev;
  assert.equal(exec("report", "R03").status, 2);
});
