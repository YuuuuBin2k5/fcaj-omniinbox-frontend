// Dừng build nếu cấu hình production sai (đang để mock hoặc thiếu URL/Cognito).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function parseEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

function trimTrailingSlashes(pathname) {
  let end = pathname.length;
  while (end > 0 && pathname.codePointAt(end - 1) === 47) end -= 1;
  return pathname.slice(0, end);
}

export function validateProductionEnv(env) {
  const errors = [];
  const warnings = [];

  if (env.VITE_USE_MOCK !== "false") {
    errors.push('VITE_USE_MOCK phải là "false" khi build production');
  }

  const required = [
    "VITE_REST_API_URL",
    "VITE_WS_URL",
    "VITE_COGNITO_USER_POOL_ID",
    "VITE_COGNITO_CLIENT_ID",
  ];
  for (const k of required) {
    const val = (env[k] || "").trim();
    if (!val || /xxxxxx|yyyyyy|<[^>]+>/i.test(val)) {
      errors.push(`Thiếu hoặc còn là placeholder: ${k}`);
    }
  }

  const restUrl = (env.VITE_REST_API_URL || "").trim();
  if (restUrl) {
    try {
      const api = new URL(restUrl);
      if (
        api.protocol !== "https:" ||
        !api.hostname.endsWith(".cloudfront.net") ||
        trimTrailingSlashes(api.pathname) !== "/prod"
      ) {
        errors.push(
          "VITE_REST_API_URL phải là HTTPS CloudFront /prod (https://<distribution>.cloudfront.net/prod), không trỏ thẳng REST origin execute-api"
        );
      }
    } catch {
      errors.push("VITE_REST_API_URL không hợp lệ");
    }
  }
  if (env.VITE_WS_URL && !/^wss:\/\/.+/i.test(env.VITE_WS_URL.trim())) {
    errors.push("VITE_WS_URL phải bắt đầu bằng wss://");
  }

  for (const [k, v] of Object.entries(env)) {
    if (/^VITE_.*(ORIGIN_VERIFY|ORIGIN_SECRET|WEBHOOK_SECRET|BOT_TOKEN)/i.test(k) && String(v || "").trim()) {
      errors.push(`Không được đưa secret/token vào biến VITE_*: ${k}`);
    }
  }

  if (env.VITE_SIMULATOR_WEBHOOK_AUTH === "true") {
    warnings.push(
      "⚠️  VITE_SIMULATOR_WEBHOOK_AUTH=true: baseline v3 dùng public webhook /webhook/{channel} qua CloudFront; chỉ bật khi API Gateway có route /simulator/webhook/{channel} riêng."
    );
  }
  if (env.VITE_ENABLE_FAULT_UI === "true") {
    warnings.push("⚠️  VITE_ENABLE_FAULT_UI=true: nút test DLQ sẽ hiện trên bản build này.");
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function loadMergedEnv(root = process.cwd(), processEnv = process.env) {
  const files = [".env", ".env.local", ".env.production", ".env.production.local"];
  const merged = Object.assign({}, ...files.map((f) => parseEnvFile(path.join(root, f))));
  for (const [k, v] of Object.entries(processEnv)) {
    if (k.startsWith("VITE_") && v !== undefined) merged[k] = v;
  }
  return merged;
}

const isMain = process.argv[1] && fs.existsSync(process.argv[1])
  && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMain) {
  const env = loadMergedEnv();
  const res = validateProductionEnv(env);
  res.warnings.forEach((w) => console.warn(w));
  if (!res.ok) {
    console.error("❌ check-env thất bại:\n - " + res.errors.join("\n - "));
    process.exit(1);
  }
  console.log("✅ check-env OK – bản build trỏ tới AWS thật.");
}
