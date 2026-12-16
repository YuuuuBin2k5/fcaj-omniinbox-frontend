import { createHash } from "node:crypto";
import { requireValue } from "./preflight.js";

const cognito = "https://cognito-idp.ap-southeast-2.amazonaws.com";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

function allowPatch(actor, path, body) {
  const pending = actor.patch;
  if (!pending || path !== "/conversations/" + encodeURIComponent(pending.id)) return false;
  const { expectedVersion, expectedLastMessageAt, assignedAgent, ...changes } = body;
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0 ||
    expectedVersion >= Number.MAX_SAFE_INTEGER || expectedVersion !== pending.version) return false;
  const [key] = Object.keys(pending.change);
  if (Object.keys(changes).length !== 1 || changes[key] !== pending.change[key]) return false;
  if (key === "expectedAssignedAgent") {
    if (!assignedAgent || assignedAgent === "unassigned" || expectedLastMessageAt !== undefined) return false;
  } else if (assignedAgent !== undefined || expectedLastMessageAt !== pending.lastMessageAt) return false;
  actor.patch = undefined;
  return true;
}

export function permitsWrite(actor, method, path, body) {
  if (method === "PATCH") return allowPatch(actor, path, body);
  if (method !== "POST") return false;
  if (path === "/ws-ticket") return ["portal", "simulator"].includes(body.clientType);
  if (path === "/messages/reply") {
    const p = actor.reply;
    if (!p || body.conversationId !== p.id || body.content !== p.content ||
      body.retryOfMessageId !== p.retry) return false;
    actor.reply = undefined; // Không cho lần gửi thứ hai đi qua, kể cả khi timeout.
    return true;
  }
  const p = actor.send;
  if (!p || p.remaining < 1 || body.forceError !== undefined ||
    !["webchat", "shopee", "zalo"].includes(p.channel) ||
    path !== "/simulator/webhook/" + p.channel || body.customerId !== p.customer ||
    body.externalMessageId !== p.external || body.text !== p.text) return false;
  p.remaining--;
  return true;
}

export async function staticFile(route, target, url) {
  const name = url.pathname.slice(1) || "index.html";
  const file = target.files[name];
  if (!Object.hasOwn(target.files, name)) return route.abort();
  const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
  const bytes = await response.body();
  requireValue(response.status() === 200 && bytes.length === file.bytes
    && hash(bytes) === file.sha256, "BUILD_MISMATCH");
  await route.fulfill({ response });
}

async function captureResponse(request, call, ids) {
  const response = await request.response();
  if (!response) return;
  call.status = response.status();
  if (call.path === "/ws-ticket") return;
  const data = await response.json();
  if (call.path === "/conversations") {
    call.rows = data.conversations.filter(c => ids.includes(c.conversationId));
  } else if (call.method === "GET") {
    call.messages = data.messages?.filter(m => ids.includes(m.conversationId));
  } else {
    call.result = data;
  }
}

// Mỗi yêu cầu ghi phải khớp với thao tác được cho phép trong phiên hiện tại.
export async function installRoutes(actor, target, scope, offline) {
  const { page, calls, failures } = actor;
  await page.route("**/*", async route => {
    try {
      const req = route.request();
      const url = new URL(req.url());
      const method = req.method();
      if (!offline && url.origin === cognito && url.pathname === "/" && method === "POST") {
        return await route.continue();
      }
      if (url.origin !== target.origin) return await route.abort();
      if (!url.pathname.startsWith("/prod/")) {
        requireValue(method === "GET", "NON_API_WRITE");
        return await (offline ? route.fallback() : staticFile(route, target, url));
      }
      const path = url.pathname.slice(5);
      const body = req.postDataJSON() ?? {};
      requireValue(Boolean(req.headers().authorization), "AUTH");
      const read = method === "GET" && /^\/conversations(?:\/[^/]+\/messages)?$/.test(path);
      requireValue(read || permitsWrite(actor, method, path, body), "OUT_OF_SCOPE");
      // Không thu Authorization, ticket, query, URL hoặc danh sách khách ngoài ca.
      const call = { method, path, body };
      calls.push(call);
      if (offline) {
        const result = await offline.respond(page, method, path + url.search, body);
        await route.fulfill(result);
      } else {
        await route.continue();
      }
      await captureResponse(req, call, scope.ids);
    } catch (error) {
      if (!page.isClosed()) failures.push(error.message?.match(/OMNI_[A-Z_]+/)?.[0] ?? "NETWORK");
      await route.abort().catch(() => {});
    }
  });
}
