import { existsSync } from "node:fs";
import { join } from "node:path";
import { init, inspectInputs, load, readLocal, readResults, writeNew } from "./store.mjs";
import { compareCsv } from "./metrics.mjs";
import { checklist, report } from "./report.mjs";

function pairedCsv(dir, plan) {
  const paths = ["sender.csv", "receiver.csv"].map(name => join(dir, name));
  const present = paths.filter(path => existsSync(path));
  if (!present.length) return null;
  if (present.length !== paths.length) throw new Error("CSV_PAIR");
  return compareCsv(readLocal(paths[0]), readLocal(paths[1]), plan.mode, plan.attempts);
}

function run([command, id, ...params]) {
  if (!command || command === "--help") {
    console.log("npm run acceptance -- init R01 local-e2e|mock|http [manifest]\nnpm run acceptance -- check R01\nnpm run acceptance -- inputs R01\nnpm run acceptance -- report R01");
    return;
  }
  if (command === "init" && params.length <= 2) {
    init(id, params[0] ?? "local-e2e", params[1]);
    const { dir, plan } = load(id);
    writeNew(dir, "prepare.md", checklist(plan));
    console.log("Đã tạo", dir, "· plan.json và prepare.md");
    return;
  }
  if (command === "inputs" && !params.length) {
    const absent = inspectInputs(id, process.env);
    if (absent.length) process.exitCode = 2;
    return console.log("Chỉ kiểm tra đầu vào trên máy.", absent.length ? "Cần rà lại " + absent.join(", ") : "Đủ trường đã khai báo.");
  }
  if (!["check", "report"].includes(command) || params.length) throw new Error("ARGUMENTS");
  const { dir, plan } = load(id);
  if (command === "check") return console.log(checklist(plan));

  const metrics = pairedCsv(dir, plan);
  const runs = readResults(dir, plan);
  const { text, complete } = report(plan, runs, metrics);
  const file = "report-" + Date.now() + ".md";
  writeNew(dir, file, text);
  console.log("Báo cáo", join(dir, file), "·", plan.mode,
    "·", complete ? "17/17 tự động" : "Chưa đủ 17 bài", "·", metrics ? metrics.issues.length + " cảnh báo CSV" : "Chưa đo");
  if (!complete || !metrics || metrics.issues.length) process.exitCode = 2;
}

try {
  run(process.argv.slice(2));
} catch (error) {
  // Không đưa nội dung JSON, ô CSV, biến môi trường hoặc đường dẫn do người dùng nhập ra terminal.
  const safe = /^(CSV_(HEADER|SESSION|PAIR|ROW_\d+)|ARGUMENTS|INPUT_FILE|RUN_ID|MODE|PLAN|RESULT|INVALID_JSON|MANIFEST|OMNI_[A-Z_]+)$/;
  console.error("Không thể xử lý hồ sơ.", safe.test(error.message) ? error.message : error.code ?? "INPUT_ERROR");
  process.exitCode = 1;
}
