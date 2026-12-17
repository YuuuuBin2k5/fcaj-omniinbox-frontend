import { readFileSync } from "node:fs";

export const cases = /^MF-(0[1-9]|10|11)$/;
export const prepared = /^qa[a-z0-9_-]{6,38}$/;
const cloud = /^https:\/\/d[a-z0-9]+\.cloudfront\.net\/prod$/;
const socket = /^wss:\/\/[a-z0-9]+\.execute-api\.ap-southeast-2\.amazonaws\.com\/prod\/?$/;
const sha = /^[a-f0-9]{64}$/;

export function requireValue(ok, key) {
  if (!ok) throw new Error("OMNI_" + key);
}

export function target(manifest) {
  const inputs = manifest?.public_build_inputs ?? {};
  const rest = inputs.VITE_REST_API_URL;
  const ws = inputs.VITE_WS_URL;
  requireValue(cloud.test(rest) && socket.test(ws)
    && inputs.VITE_USE_MOCK === "false" && inputs.VITE_SIMULATOR_WEBHOOK_AUTH === "true"
    && /^ap-southeast-2_[a-zA-Z0-9]+$/.test(inputs.VITE_COGNITO_USER_POOL_ID)
    && Boolean(inputs.VITE_COGNITO_CLIENT_ID?.trim())
    && inputs.VITE_ENABLE_AI === "false" && inputs.VITE_ENABLE_FAULT_UI === "false", "MANIFEST");
  const files = manifest.files;
  requireValue(sha.test(files?.["index.html"]?.sha256) && Object.keys(files).length > 1
    && Object.values(files).every(file => sha.test(file.sha256)
      && Number.isSafeInteger(file.bytes) && file.bytes > 0), "MANIFEST");
  return { origin: new URL(rest).origin, ws: ws.replace(/\/$/, ""), files };
}

export function settings(env = process.env) {
  requireValue(env.OMNI_AWS_CONFIRM === "SYDNEY_PROD_HN19", "AWS_CONFIRM");
  requireValue(cases.test(env.OMNI_AWS_CASE), "AWS_CASE");
  for (const key of ["A_USER", "A_PASSWORD", "B_USER", "B_PASSWORD", "MANIFEST"]) {
    requireValue(env["OMNI_" + key]?.trim(), key);
  }
  requireValue(env.OMNI_A_USER.trim().toLowerCase() !== env.OMNI_B_USER.trim().toLowerCase(), "B_USER");
  if (["MF-01", "MF-02"].includes(env.OMNI_AWS_CASE)) {
    requireValue(/^[1-9]\d{4,15}$/.test(env.OMNI_CHAT_ID), "CHAT_ID");
    requireValue(/^qa-[a-z0-9-]{8,40}$/.test(env.OMNI_MARKER), "MARKER");
    if (env.OMNI_AWS_CASE === "MF-02") requireValue(env.OMNI_SEND_TELEGRAM === "ONCE", "SEND_TELEGRAM");
  }
  if (["MF-06", "MF-09"].includes(env.OMNI_AWS_CASE)) {
    requireValue(prepared.test(env.OMNI_CUSTOMER), "CUSTOMER");
  }
  if (env.OMNI_AWS_CASE === "MF-06") requireValue(env.OMNI_RETRY_FAILED === "ONCE", "RETRY_FAILED");
  let manifest;
  try { manifest = JSON.parse(readFileSync(env.OMNI_MANIFEST, "utf8")); }
  catch { throw new Error("OMNI_MANIFEST"); }
  return target(manifest);
}

export default function preflight(config) {
  requireValue(!process.env.DEBUG && !process.env.PWDEBUG && config.workers === 1 &&
    config.preserveOutput === "never" && config.reporter.length === 1 &&
    config.reporter[0][0].replaceAll("\\", "/").endsWith("/e2e-aws/reporter.js") &&
    config.projects.every(p => p.retries === 0 && p.repeatEach === 1 && p.use.trace === "off"
      && p.use.video === "off" && p.use.screenshot === "off"), "UNSAFE_OPTIONS");
  settings();
  // Kiểm tra hồ sơ tùy chọn trước khi tạo phiên thật. Không thay các điều kiện an toàn ở trên.
  if (process.env.OMNI_REPORT_RUN) {
    return import("../scripts/acceptance/store.mjs").then(({ recording }) => {
      recording(process.env.OMNI_REPORT_RUN, "http", process.env.OMNI_MANIFEST);
    }).catch(() => { throw new Error("OMNI_REPORT_SETUP"); });
  }
}
