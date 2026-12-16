import { getIdToken, USE_MOCK } from "./auth.js";
import { ApiError } from "./errors.js";
import { latencyTracker } from "./latencyTracker.js";
import { conversationVersion, validatePatchPreconditions } from "./conversationVersion.js";
import * as mock from "./mockBackend.js";

const ENV = (typeof import.meta !== "undefined" && import.meta.env) || {};
export const normalizeBaseUrl = (url = "") => String(url || "").trim().replace(/\/+$/, "");
const REST = normalizeBaseUrl(ENV.VITE_REST_API_URL);
const WS_URL = normalizeBaseUrl(ENV.VITE_WS_URL);
const AUTH_SCHEME = (ENV.VITE_AUTH_HEADER_PREFIX || "").trim();
const SIMULATOR_WEBHOOK_AUTH = ENV.VITE_SIMULATOR_WEBHOOK_AUTH === "true";
const PING_MS = 5 * 60 * 1000;

export const AI_ENABLED = ENV.VITE_ENABLE_AI === "true";
export const EVENTS = new Set(["NEW_MESSAGE", "OUTBOUND_MESSAGE", "CONVERSATION_UPDATED"]);

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

function qs(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// conversationId có ký tự '#': BẮT BUỘC encodeURIComponent
export const convPath = (id) => `/conversations/${encodeURIComponent(id)}`;

async function request(method, path, body) {
  if (USE_MOCK) return dispatchRequest(method, path, body);

  let token;
  try {
    token = await getIdToken();
  } catch {
    if (unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(401, { error: "Not authenticated" });
  }

  return dispatchRequest(method, path, body, { Authorization: AUTH_SCHEME ? `${AUTH_SCHEME} ${token}` : token });
}

// Đo sau khi lấy token, đến khi đọc xong JSON. Giữ nguyên lỗi và kết quả cho caller.
async function dispatchRequest(method, path, body, authHeaders) {
  const finish = latencyTracker.beginRest(method, path, body?.sentAtMs);
  try {
    if (USE_MOCK) {
      const data = await mock.handle(method, path, body);
      finish?.({ data });
      return data;
    }
    const res = await fetch(`${REST}${path}`, {
      method,
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let invalidJson = false;
    const data = await res.json().catch(() => {
      invalidJson = true;
      return {};
    });
    if (!res.ok) throw new ApiError(res.status, data);
    finish?.({ status: res.status, data, invalidJson });
    return data;
  } catch (error) {
    finish?.({ status: error.status, error });
    if (authHeaders && error.status === 401) unauthorizedHandler?.();
    throw error;
  }
}

// ---------- REST (Cognito bắt buộc) ----------
export const listConversations = (params) => request("GET", `/conversations${qs(params)}`);
export const listMessages = (conversationId, params) =>
  request("GET", `${convPath(conversationId)}/messages${qs(params)}`);
export async function patchConversation(conversationId, patch) {
  validatePatchPreconditions(patch ?? {});
  return request("PATCH", convPath(conversationId), patch);
}
export const sendReply = ({ conversationId, content, retryOfMessageId, requestId }) =>
  request("POST", "/messages/reply", { conversationId, content, retryOfMessageId, requestId });
export const requestWsTicket = (clientType = "portal") =>
  request("POST", "/ws-ticket", { clientType });
export const suggestReplies = (conversationId) => request("POST", "/ai/suggest", { conversationId });

// ---------- Simulator Webhook (hỗ trợ cả /webhook/{channel} công khai hoặc /simulator/webhook/{channel} có Cognito) ----------
export async function sendSimulatorMessage(channel, payload) {
  if (!USE_MOCK && SIMULATOR_WEBHOOK_AUTH) {
    return request("POST", `/simulator/webhook/${encodeURIComponent(channel)}`, payload);
  }
  return dispatchRequest("POST", `/webhook/${encodeURIComponent(channel)}`, payload);
}

// ---------- WebSocket (one-time ticket + clientType + ping 5p + backoff + resync + dừng khi 401) ----------
export function connectRealtime({
  onEvent,
  onStatus = () => {},
  onResync = () => {},
  clientType = "portal",
}) {
  if (USE_MOCK) return mock.subscribe(onEvent, onStatus);

  let ws = null;
  let closed = false;
  let attempt = 0;
  let pingTimer = null;
  let retryTimer = null;
  const seen = new Set();

  function scheduleReconnect() {
    if (closed) return;
    onStatus("reconnecting");
    const delay = Math.min(30000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 500);
    attempt += 1;
    retryTimer = setTimeout(startConnection, delay);
  }

  async function open() {
    if (closed) return;
    onStatus("connecting");
    let ticket;
    try {
      ({ ticket } = await requestWsTicket(clientType));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        closed = true;
        return;
      }
      return scheduleReconnect();
    }
    if (closed) return;

    ws = new WebSocket(`${WS_URL}?ticket=${encodeURIComponent(ticket)}`);

    ws.onopen = () => {
      attempt = 0;
      onStatus("connected");
      onResync();
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action: "ping" }));
      }, PING_MS);
    };

    ws.onmessage = (ev) => {
      let evt;
      try {
        evt = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!evt || !EVENTS.has(evt.event)) return;
      if (evt.message) {
        // JSON.stringify biến undefined trong mảng thành null. Phân biệt legacy với version lỗi.
        const version = evt.conversation ? conversationVersion(evt.conversation) : "no-snapshot";
        const k = JSON.stringify([evt.event, evt.message.conversationId, evt.message.messageId, evt.message.status, version]);
        if (seen.has(k)) return;
        if (seen.size > 500) seen.clear();
        seen.add(k);
      }
      onEvent(evt);
    };

    ws.onclose = () => {
      clearInterval(pingTimer);
      scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  function startConnection() {
    open().catch(scheduleReconnect);
  }

  startConnection();
  return {
    close() {
      closed = true;
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      if (ws) ws.close();
    },
  };
}
