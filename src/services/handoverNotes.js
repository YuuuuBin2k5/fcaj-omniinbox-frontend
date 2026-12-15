// Lưu và đồng bộ ghi chú bàn giao ca trực giữa các tab (localStorage + BroadcastChannel, có fallback bộ nhớ cho test Node).

const STORAGE_KEY = "omni_handover_notes_v1";
const CHANNEL_NAME = "omni_handover_notes_bus";

const memFallback = new Map();

function getStore() {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return {
    getItem: (k) => (memFallback.has(k) ? memFallback.get(k) : null),
    setItem: (k, v) => memFallback.set(k, String(v)),
    removeItem: (k) => memFallback.delete(k),
  };
}

const bus =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

const listeners = new Set();

export function loadAllHandoverNotes() {
  try {
    const raw = getStore().getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function persistAll(map) {
  try {
    getStore().setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Bỏ qua lỗi quota hoặc chế độ riêng tư
  }
  listeners.forEach((fn) => fn(map));
  if (bus) {
    try {
      bus.postMessage({ type: "SYNC_NOTES", map });
    } catch {
      // Bỏ qua lỗi BroadcastChannel nếu đã đóng
    }
  }
}

export function saveHandoverNote(conversationId, { note, author, targetAgent = "" }) {
  if (!conversationId) return loadAllHandoverNotes();
  const cleanNote = String(note || "").trim();
  const all = loadAllHandoverNotes();
  if (!cleanNote) {
    if (all[conversationId]) {
      delete all[conversationId];
      persistAll(all);
    }
    return all;
  }
  const next = {
    ...all,
    [conversationId]: {
      note: cleanNote.slice(0, 280),
      author: String(author || "").trim(),
      targetAgent: String(targetAgent || "").trim(),
      updatedAt: new Date().toISOString(),
    },
  };
  persistAll(next);
  return next;
}

export function clearHandoverNote(conversationId) {
  if (!conversationId) return loadAllHandoverNotes();
  const all = loadAllHandoverNotes();
  if (!all[conversationId]) return all;
  const next = { ...all };
  delete next[conversationId];
  persistAll(next);
  return next;
}

export function subscribeHandoverNotes(onChange) {
  listeners.add(onChange);
  const onBus = (e) => {
    if (e?.data?.type === "SYNC_NOTES" && e.data.map) {
      onChange(e.data.map);
    }
  };
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY) {
      onChange(loadAllHandoverNotes());
    }
  };
  if (bus) bus.addEventListener("message", onBus);
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (bus) bus.removeEventListener("message", onBus);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

// Chỉ hiển thị ghi chú cho người viết và người nhận trên cùng trình duyệt.
export function notesForAgent(notes, agent) {
  if (!agent || agent === "unassigned") return {};
  return Object.fromEntries(Object.entries(notes).filter(([, item]) =>
    item?.author === agent || item?.targetAgent === agent
  ));
}
