import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { cases, checks } from "./cases.mjs";
import { prepared, settings, target } from "../../e2e-aws/preflight.js";

function ensure(valid, code) {
  if (!valid) throw new Error(code);
}

function exact(object, keys) {
  return object && typeof object === "object" && !Array.isArray(object)
    && keys.length === Object.keys(object).length && keys.every(key => Object.hasOwn(object, key));
}

export function readLocal(path) {
  const stat = lstatSync(path);
  ensure(stat.isFile() && stat.size <= 1024 * 1024, "INPUT_FILE");
  return readFileSync(path, "utf8").replace(/^\uFEFF/, "");
}

function readJson(path) {
  const text = readLocal(path);
  try { return JSON.parse(text); } catch { throw new Error("INVALID_JSON"); }
}

export function writeNew(dir, file, data) {
  writeFileSync(join(dir, file), data, { flag: "wx", mode: 0o600 });
}

function directory(id, create) {
  ensure(typeof id === "string" && /^R[0-9]{2,8}$/.test(id), "RUN_ID");
  const root = ".acceptance";
  if (create) mkdirSync(root, { recursive: true });
  ensure(lstatSync(root).isDirectory(), "INPUT_FILE");
  const dir = join(root, id);
  if (create) mkdirSync(dir);
  ensure(lstatSync(dir).isDirectory(), "INPUT_FILE");
  return dir;
}

function release(path) {
  const manifest = readJson(path);
  target(manifest);
  ensure(typeof manifest.frontend_commit === "string" && /^[a-f0-9]{40}$/.test(manifest.frontend_commit), "MANIFEST");
  return {
    frontend: manifest.frontend_commit,
    digest: createHash("sha256").update(JSON.stringify(manifest)).digest("hex"),
  };
}

export function init(id, mode, manifestPath) {
  ensure(["http", "local-e2e", "mock"].includes(mode), "MODE");
  ensure((mode === "http") === Boolean(manifestPath), "MANIFEST");
  const build = manifestPath ? release(manifestPath) : { frontend: null, digest: null };
  const plan = {
    id, mode, ...build, backend: null, attempts: null, waitSeconds: null,
    checks: Object.fromEntries(Object.keys(checks).map(k => [k, false])),
  };
  const dir = directory(id, true);
  writeNew(dir, "plan.json", JSON.stringify(plan, null, 2) + "\n");
}

const optionalCount = n => n === null || (Number.isSafeInteger(n) && n >= 0 && n <= 1000000);
const revision = value => typeof value === "string" && /^[a-f0-9]{7,40}$/.test(value);

export function load(id) {
  const dir = directory(id);
  const plan = readJson(join(dir, "plan.json"));
  ensure(exact(plan, ["id", "mode", "frontend", "digest", "backend", "attempts", "waitSeconds", "checks"])
    && plan.id === id && ["http", "local-e2e", "mock"].includes(plan.mode)
    && (plan.mode === "http" ? revision(plan.frontend) && plan.frontend.length === 40
      && typeof plan.digest === "string" && /^[a-f0-9]{64}$/.test(plan.digest)
      : (plan.frontend === null || revision(plan.frontend)) && plan.digest === null)
    && (plan.backend === null || revision(plan.backend))
    && optionalCount(plan.attempts) && optionalCount(plan.waitSeconds)
    && exact(plan.checks, Object.keys(checks))
    && Object.values(plan.checks).every(v => typeof v === "boolean"), "PLAN");
  return { dir, plan };
}

function validateRun(run, plan) {
  ensure(exact(run, ["id", "mode", "digest", "at", "status", "results"])
    && run.id === plan.id && run.mode === plan.mode && run.digest === plan.digest
    && ["passed", "failed", "timedout", "interrupted"].includes(run.status)
    && Number.isSafeInteger(run.at) && run.at > 0 && run.at < 1e14 && Array.isArray(run.results)
    && run.results.length <= cases.length, "RESULT");
  const seen = new Set();
  for (const row of run.results) {
    ensure(exact(row, ["title", "status", "duration"])
      && cases.some(c => c.title === row.title) && !seen.has(row.title)
      && ["passed", "failed", "timedOut", "interrupted", "skipped"].includes(row.status)
      && Number.isSafeInteger(row.duration) && row.duration >= 0, "RESULT");
    seen.add(row.title);
  }
  return run;
}

export function recording(id, mode, manifestPath) {
  const { dir, plan } = load(id);
  ensure(mode !== "mock" && mode === plan.mode, "MODE");
  if (mode === "http") ensure(release(manifestPath).digest === plan.digest, "MANIFEST");
  return { dir, plan };
}

// Kiểm tra tĩnh, dùng đúng preflight của Playwright. Không tạo phiên hoặc cấp quyền chạy.
export function inspectInputs(id, env) {
  ensure(env.OMNI_REPORT_RUN === id, "OMNI_REPORT_RUN");
  settings(env);
  const { plan } = recording(id, "http", env.OMNI_MANIFEST);
  const mf = env.OMNI_AWS_CASE;
  const optional = { legacy: "OMNI_LEGACY", sending: "OMNI_SENDING", unknown: "OMNI_UNKNOWN" };
  const absent = new Set();
  for (const item of cases.filter(c => c.mf === mf)) {
    for (const key of item.needs) {
      if (!plan.checks[key]) absent.add(key);
      if (optional[key] && !prepared.test(env[optional[key]])) absent.add(optional[key]);
    }
  }
  if (mf === "MF-11" && env.OMNI_SENDING && env.OMNI_SENDING === env.OMNI_UNKNOWN) {
    absent.add("OMNI_SENDING = OMNI_UNKNOWN");
  }
  return [...absent];
}

export function saveResults(id, mode, result, manifestPath) {
  const { dir, plan } = recording(id, mode, manifestPath);
  const run = validateRun({ id, mode, digest: plan.digest, at: Date.now(), ...result }, plan);
  writeNew(dir, "results-" + randomUUID() + ".json", JSON.stringify(run, null, 2) + "\n");
}

export function readResults(dir, plan) {
  return readdirSync(dir).filter(name => name.startsWith("results-") && name.endsWith(".json"))
    .map(name => validateRun(readJson(join(dir, name)), plan)).sort((a, b) => a.at - b.at);
}
