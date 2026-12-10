import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  Code2,
  Copy,
  RefreshCw,
  Repeat,
  Send,
  Smartphone,
  Terminal,
  Trash2,
} from "lucide-react";
import { connectRealtime, listMessages, sendSimulatorMessage } from "../../services/apiClient.js";
import { mergeMessageList } from "../../services/inboxReducer.js";
import { formatAgentShort } from "../../services/uiFormat.js";
import { ChannelIcon } from "../../components/ChannelBadge.jsx";
import JsonCodeBlock from "../../components/JsonCodeBlock.jsx";

const CHANNELS = [
  {
    id: "shopee",
    name: "Shopee Chat",
    label: "Shopee Chat",
    headerBg: "bg-[#EE4D2D]",
    activeCard: "border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  },
  {
    id: "zalo",
    name: "Zalo OA",
    label: "Zalo OA",
    headerBg: "bg-[#0068FF]",
    activeCard: "border-blue-500/50 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  {
    id: "webchat",
    name: "WebChat",
    label: "WebChat",
    headerBg: "bg-[#0F766E]",
    activeCard: "border-teal-600/50 bg-teal-50 text-teal-800 dark:border-teal-400/45 dark:bg-teal-500/15 dark:text-teal-200",
  },
];

const WS_STATUS_META = {
  connected: { label: "WS: Trực tuyến", dot: "bg-emerald-500", text: "text-[var(--status-ok-text)]" },
  mock: { label: "WS: Local Mock", dot: "bg-amber-500", text: "text-[var(--status-warn-text)]" },
  connecting: { label: "WS: Đang kết nối", dot: "bg-amber-500 animate-pulse", text: "text-[var(--status-warn-text)]" },
  reconnecting: {
    label: "WS: Kết nối lại",
    dot: "bg-amber-500 animate-pulse",
    text: "text-[var(--status-warn-text)]",
  },
};

const QUICK_SCENARIO_CHIPS = [
  { label: "Khách nhắc khi chờ", text: "Shop ơi kiểm tra giúp mình với ạ, mình đợi nãy giờ rồi!" },
  { label: "Đổi địa chỉ (test đóng ca)", text: "Khoan shop ơi, cho mình đổi địa chỉ giao sang Quận 3 nhé!" },
  { label: "Khách quay lại (Reopen)", text: "Shop ơi cho mình hỏi thêm về đơn vừa chốt lúc nãy ạ!" },
  { label: "Hỏi size & phí ship", text: "Áo khoác này còn size L màu đen không, ship Quận 1 bao lâu ạ?" },
];

const FAULT_UI = ((typeof import.meta !== "undefined" && import.meta.env) || {}).VITE_ENABLE_FAULT_UI === "true";
const rid = () => `sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
const formatClock = () => new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

export default function SimulatorView({ onOpenInbox }) {
  const [channel, setChannel] = useState("shopee");
  const [customerId, setCustomerId] = useState("shopee_user_889");
  const [customerName, setCustomerName] = useState("Trần Thị Bích");
  const [externalMessageId, setExternalMessageId] = useState(rid());
  const [text, setText] = useState("Áo này còn size M không shop?");
  const [log, setLog] = useState([]);
  const [sentByConv, setSentByConv] = useState({});
  const [repliesByConv, setRepliesByConv] = useState({});
  const [wsStatus, setWsStatus] = useState("connecting");
  const [busy, setBusy] = useState(false);
  const [milestoneStep, setMilestoneStep] = useState(0);
  const [milestone, setMilestone] = useState("Chưa gửi");
  const [consoleTab, setConsoleTab] = useState("log");
  const [copiedMsgId, setCopiedMsgId] = useState(false);
  const [clockTime, setClockTime] = useState(formatClock);
  const [roundTripByConv, setRoundTripByConv] = useState({});
  const lastSentAtRef = useRef({});

  useEffect(() => {
    const id = setInterval(() => setClockTime(formatClock()), 30_000);
    return () => clearInterval(id);
  }, []);

  const cleanCustomerId = customerId.trim() || "guest_001";
  const currentConvId = `CONV#${channel}#${cleanCustomerId}`;
  const currentConvRef = useRef(currentConvId);
  currentConvRef.current = currentConvId;
  const phoneScrollRef = useRef(null);

  const activeChannelMeta = CHANNELS.find((c) => c.id === channel) || CHANNELS[0];
  const wsMeta = WS_STATUS_META[wsStatus] || {
    label: `WS: ${wsStatus}`,
    dot: "bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
  };

  useEffect(() => {
    let active = true;
    function hydrateMessages(id, messages) {
      if (!active || !Array.isArray(messages) || !messages.length) return;
      const outgoing = messages.filter((message) => message.direction === "OUTBOUND");
      const inbound = messages.filter((message) => message.direction === "INBOUND");

      if (inbound.length) {
        setSentByConv((prev) => {
          const cur = prev[id] || [];
          const next = [...cur];
          for (const m of inbound) {
            const dedupId = `${m.senderId}#${m.channelMessageId}`;
            const mapped = {
              messageId: m.messageId || `SIM_SENT_${dedupId}`,
              dedupId,
              direction: "CUSTOMER",
              senderName: m.senderName,
              content: m.content,
              createdAt: m.createdAt,
            };
            const existingIdx = next.findIndex(
              (item) => item.messageId === mapped.messageId || (mapped.dedupId && item.dedupId === mapped.dedupId)
            );
            if (existingIdx >= 0) next[existingIdx] = mapped;
            else next.push(mapped);
          }
          return { ...prev, [id]: next };
        });
      }

      if (!outgoing.length) return;
      setRepliesByConv((prev) => ({ ...prev, [id]: mergeMessageList(prev[id], outgoing) }));
      if (id === currentConvRef.current && outgoing.some((message) => message.status === "SENT")) {
        setMilestoneStep(3);
        setMilestone("Mốc 3: Đã nhận phản hồi từ Agent Portal!");
      }
      if (outgoing.some((message) => message.status === "SENT")) {
        const sentMs = lastSentAtRef.current[id];
        if (sentMs) {
          const elapsed = Date.now() - sentMs;
          if (elapsed >= 0 && elapsed < 300_000) {
            setRoundTripByConv((prev) => ({
              ...prev,
              [id]: (elapsed / 1000).toFixed(1),
            }));
          }
          delete lastSentAtRef.current[id];
        }
      }
    }

    const rt = connectRealtime({
      clientType: "simulator",
      onStatus: setWsStatus,
      onEvent: (evt) => {
        if (evt.event === "OUTBOUND_MESSAGE" && evt.message?.conversationId) {
          hydrateMessages(evt.message.conversationId, [evt.message]);
        }
      },
      onResync: () => {
        const id = currentConvRef.current;
        listMessages(id, { limit: 50 })
          .then((result) => hydrateMessages(id, result.messages || []))
          .catch(() => {});
      },
    });
    return () => {
      active = false;
      rt.close();
    };
  }, []);

  // Tự nạp lịch sử hội thoại khi chuyển preset hoặc đổi customerId trên Simulator
  useEffect(() => {
    let active = true;
    listMessages(currentConvId, { limit: 50 })
      .then((result) => {
        if (!active || !Array.isArray(result?.messages) || !result.messages.length) return;
        const outgoing = result.messages.filter((m) => m.direction === "OUTBOUND");
        const inbound = result.messages.filter((m) => m.direction === "INBOUND");
        if (inbound.length) {
          setSentByConv((prev) => {
            const cur = prev[currentConvId] || [];
            const next = [...cur];
            for (const m of inbound) {
              const dedupId = `${m.senderId}#${m.channelMessageId}`;
              const mapped = {
                messageId: m.messageId || `SIM_SENT_${dedupId}`,
                dedupId,
                direction: "CUSTOMER",
                senderName: m.senderName,
                content: m.content,
                createdAt: m.createdAt,
              };
              const idx = next.findIndex(
                (item) => item.messageId === mapped.messageId || (mapped.dedupId && item.dedupId === mapped.dedupId)
              );
              if (idx >= 0) next[idx] = mapped;
              else next.push(mapped);
            }
            return { ...prev, [currentConvId]: next };
          });
        }
        if (outgoing.length) {
          setRepliesByConv((prev) => ({
            ...prev,
            [currentConvId]: mergeMessageList(prev[currentConvId], outgoing),
          }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentConvId]);

  const replies = repliesByConv[currentConvId] || [];
  const sentMsgs = sentByConv[currentConvId] || [];
  const timeline = [...sentMsgs, ...replies].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));

  useEffect(() => {
    const el = phoneScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [timeline.length, currentConvId]);

  const note = (tag, detail) =>
    setLog((l) =>
      [{ id: `${Date.now()}_${Math.random()}`, time: new Date().toLocaleTimeString("vi-VN"), tag, detail }, ...l].slice(
        0,
        24
      )
    );

  const buildPayload = (extra = {}) => ({
    externalMessageId: externalMessageId.trim() || rid(),
    customerId: cleanCustomerId,
    customerName: customerName.trim() || `Khách ${channel.toUpperCase()}`,
    text,
    sentAtMs: Date.now(),
    ...extra,
  });

  function copyExternalId() {
    navigator.clipboard?.writeText(externalMessageId);
    setCopiedMsgId(true);
    setTimeout(() => setCopiedMsgId(false), 1200);
  }

  async function postOnce(payloadSnapshot, label, tag, recordInPhone = true) {
    setMilestoneStep(1);
    setMilestone("Mốc 1: Đã gửi request HTTP tới webhook…");
    try {
      const r = await sendSimulatorMessage(channel, payloadSnapshot);
      setMilestoneStep(2);
      setMilestone(`Mốc 2: Backend đã nhận vào hàng đợi (${r.status}). Chờ hoặc trả lời ở Hộp thư CSKH.`);
      note(tag, `${label} [${payloadSnapshot.customerId} / ${payloadSnapshot.externalMessageId}]: ${r.status}`);

      if (recordInPhone && !payloadSnapshot.forceError) {
        const targetConv = `CONV#${channel}#${payloadSnapshot.customerId}`;
        lastSentAtRef.current[targetConv] = payloadSnapshot.sentAtMs;
        setSentByConv((prev) => {
          const list = prev[targetConv] || [];
          const dedupId = `${payloadSnapshot.customerId}#${payloadSnapshot.externalMessageId}`;
          if (list.some((m) => m.dedupId === dedupId)) return prev;
          return {
            ...prev,
            [targetConv]: [
              ...list,
              {
                messageId: `SIM_SENT_${dedupId}`,
                dedupId,
                direction: "CUSTOMER",
                senderName: payloadSnapshot.customerName,
                content: payloadSnapshot.text,
                createdAt: new Date(payloadSnapshot.sentAtMs).toISOString(),
              },
            ],
          };
        });
      }
      return true;
    } catch (e) {
      setMilestoneStep(-1);
      if (e.status === 403) {
        setMilestone(
          `Lỗi 403 (${e.message || "Forbidden"}): Kiểm tra ALLOW_SIMULATOR, rule WAF hoặc URL CloudFront/Origin Guard`
        );
        note("ERR", `${label} LỖI 403: ${e.message || "Forbidden (ALLOW_SIMULATOR / WAF / Origin Guard)"}`);
      } else if (e.status === 503) {
        setMilestone(
          `Lỗi 503 (${e.message || "Service Unavailable"}): Origin Guard chưa sẵn sàng hoặc lỗi đọc secret trên backend`
        );
        note("ERR", `${label} LỖI 503: ${e.message || "Origin Guard / SSM error"}`);
      } else {
        setMilestone(`Lỗi Mốc 1 (${e.status || "Mạng"}): ${e.message}`);
        note("ERR", `${label} LỖI ${e.status || ""}: ${e.message}`);
      }
      return false;
    }
  }

  async function sendNormal() {
    if (busy || !text.trim()) return;
    setBusy(true);
    const snap = buildPayload();
    await postOnce(snap, "Gửi", "QUEUED", true);
    setExternalMessageId(rid());
    setBusy(false);
  }

  async function sendDuplicate() {
    if (busy || !text.trim()) return;
    setBusy(true);
    const snap = buildPayload();
    const ok1 = await postOnce(snap, "Gửi #1", "QUEUED", true);
    const ok2 = await postOnce({ ...snap, sentAtMs: Date.now() }, "Gửi #2 (trùng ID)", "DUP", false);
    if (ok1 && ok2) {
      setMilestoneStep(2);
      setMilestone(
        `Đã bắn lặp 2 lần cùng ID (${snap.externalMessageId}) — Normalizer khử trùng, chỉ lưu 1 bản ghi trong Inbox.`
      );
    }
    setBusy(false);
  }

  async function sendFault() {
    if (busy) return;
    setBusy(true);
    const snap = buildPayload({ forceError: true });
    await postOnce(snap, "Payload lỗi (Test DLQ)", "ERR", false);
    setExternalMessageId(rid());
    setBusy(false);
  }

  const previewJson = JSON.stringify(
    {
      channel,
      externalMessageId: externalMessageId.trim() || "<auto>",
      customerId: cleanCustomerId,
      customerName: customerName.trim() || `Khách ${channel.toUpperCase()}`,
      text,
      sentAtMs: "<Date.now()>",
    },
    null,
    2
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-canvas)]">
      {/* Dải cô lập thị giác chế độ Simulator */}
      <div className="sim-mode-strip flex flex-wrap items-center justify-between gap-2 border-b border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-4 py-2 text-xs text-[var(--status-warn-text)]">
        <div className="flex items-center gap-2 font-semibold">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
          <span>CHẾ ĐỘ MÔ PHỎNG — Dữ liệu kiểm thử đa kênh (Shopee · Zalo · WebChat) · Không gửi ra khách thật</span>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] font-medium ${wsMeta.text}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${wsMeta.dot}`} />
          {wsMeta.label}
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto overscroll-contain p-3.5 md:grid-cols-12 md:p-4">
        <section className="flex flex-col justify-between space-y-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs md:col-span-7">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  Giả lập khách hàng đa kênh
                </h1>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Bắn tin vào webhook công khai để kiểm thử luồng hàng đợi, khử trùng và phản hồi hai chiều.
                </p>
              </div>
            </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {CHANNELS.map((c) => {
              const active = channel === c.id;
              return (
                <button
                  type="button"
                  key={c.id}
                  aria-pressed={active}
                  className={`relative flex items-center gap-2.5 overflow-hidden rounded-[10px] border border-dashed px-3 py-2 text-left text-xs transition-colors active:scale-[0.98] ${
                    active
                      ? `${c.activeCard} border-solid`
                      : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                  onClick={() => setChannel(c.id)}
                >
                  <ChannelIcon channel={c.id} className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{c.name}</div>
                    <div className="text-[11px] opacity-80">Mô phỏng</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--text-secondary)]">Khách mẫu:</span>
            {[
              { ch: "shopee", id: "shopee_a1", name: "Nguyễn Văn A", label: "Shopee A1" },
              { ch: "shopee", id: "shopee_a2", name: "Nguyễn Văn A", label: "Shopee A2" },
              { ch: "zalo", id: "zalo_minh_01", name: "Lê Minh", label: "Zalo OA" },
              { ch: "webchat", id: "web_guest_09", name: "Khách Web #09", label: "WebChat" },
            ].map((p) => {
              const isPresetActive = channel === p.ch && cleanCustomerId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={isPresetActive}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    isPresetActive
                      ? "border-[var(--accent-solid)] bg-[var(--accent-solid)] text-white"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  }`}
                  onClick={() => {
                    setChannel(p.ch);
                    setCustomerId(p.id);
                    setCustomerName(p.name);
                    setExternalMessageId(rid());
                  }}
                >
                  <ChannelIcon channel={p.ch} className="h-3 w-3 shrink-0" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="sim-customer-name" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tên khách hàng
              </label>
              <input
                id="sim-customer-name"
                className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Trần Thị Bích"
              />
            </div>
            <div>
              <label htmlFor="sim-customer-id" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mã khách hàng
              </label>
              <input
                id="sim-customer-id"
                className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-xs"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                placeholder="shopee_user_889"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sim-external-id" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Mã tin nhắn ngoài (externalMessageId)
            </label>
            <div className="relative flex items-center">
              <input
                id="sim-external-id"
                className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-1.5 pl-3 pr-16 font-mono text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-xs"
                value={externalMessageId}
                onChange={(e) => setExternalMessageId(e.target.value)}
                placeholder="sim_1732264200_123"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Sao chép externalMessageId"
                  title="Sao chép ID"
                  onClick={copyExternalId}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  {copiedMsgId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label="Tạo externalMessageId mới"
                  title="Tạo ID mới"
                  onClick={() => setExternalMessageId(rid())}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="sim-message-text" className="text-xs font-medium text-[var(--text-secondary)]">
                Nội dung tin nhắn <span className="font-mono text-[11px] opacity-75">(Enter gửi)</span>
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {QUICK_SCENARIO_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setText(chip.text)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              id="sim-message-text"
              className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendNormal();
                }
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-solid-hover)] active:scale-[0.97] disabled:opacity-50"
              onClick={sendNormal}
            >
              <Send className="h-3.5 w-3.5" />
              Gửi tin mô phỏng
            </button>
            <button
              type="button"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.97] disabled:opacity-50"
              onClick={sendDuplicate}
            >
              <Repeat className="h-3.5 w-3.5" />
              Gửi trùng ID (Test chống trùng)
            </button>
            {FAULT_UI && (
              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-danger-text)] hover:opacity-90 disabled:opacity-50"
                onClick={sendFault}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Gửi lỗi DLQ
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          <div
            className={`rounded-xl border p-2.5 text-xs ${
              milestoneStep === -1
                ? "border-rose-500/35 bg-rose-500/10"
                : "border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-[#09090B]"
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 font-semibold text-zinc-700 dark:text-zinc-200">
              <div className="flex min-w-0 items-center gap-2">
                {milestoneStep === -1 ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                ) : (
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${milestoneStep >= 2 ? "text-emerald-500" : "text-zinc-400"}`}
                  />
                )}
                <span className="truncate font-normal text-zinc-600 dark:text-zinc-300">{milestone}</span>
              </div>
              {milestoneStep >= 2 && onOpenInbox && (
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:bg-[#18181C] dark:text-zinc-100"
                >
                  <span>Mở Hộp thư CSKH</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
              <div
                className={`rounded-lg px-2 py-1 text-center ${
                  milestoneStep === -1
                    ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                    : milestoneStep >= 1
                      ? "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                      : "bg-zinc-200/70 text-zinc-500 dark:bg-white/5"
                }`}
              >
                1. Client POST
              </div>
              <div
                className={`rounded-lg px-2 py-1 text-center ${
                  milestoneStep >= 2
                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    : "bg-zinc-200/70 text-zinc-500 dark:bg-white/5"
                }`}
              >
                2. Đã xếp hàng
              </div>
              <div
                className={`rounded-lg px-2 py-1 text-center ${
                  milestoneStep >= 3
                    ? "bg-emerald-500/20 font-semibold text-emerald-700 dark:text-emerald-300"
                    : "bg-zinc-200/70 text-zinc-500 dark:bg-white/5"
                }`}
              >
                3. Phản hồi WS
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px] dark:bg-[#09090B]">
                <button
                  type="button"
                  onClick={() => setConsoleTab("log")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                    consoleTab === "log"
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-[#1C1C22] dark:text-white"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  <Terminal className="h-3 w-3" />
                  <span>Nhật ký hoạt động ({log.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab("payload")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                    consoleTab === "payload"
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-[#1C1C22] dark:text-white"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  <Code2 className="h-3 w-3" />
                  <span>Dữ liệu JSON</span>
                </button>
              </div>

              {consoleTab === "log" && log.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLog([])}
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                >
                  <Trash2 className="h-3 w-3" />
                  Xóa log
                </button>
              )}
            </div>

            {consoleTab === "log" ? (
              <ul className="h-32 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 bg-[#0B0C10] p-2.5 font-mono text-[11px] dark:border-white/10">
                {log.length === 0 ? (
                  <li className="text-zinc-500">Chưa có nhật ký gửi webhook…</li>
                ) : (
                  log.map((item) => {
                    const tagCls =
                      item.tag === "ERR"
                        ? "bg-rose-500/20 text-rose-300"
                        : item.tag === "DUP"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-emerald-500/20 text-emerald-300";
                    return (
                      <li key={item.id} className="flex items-start gap-2 text-zinc-300">
                        <span className="shrink-0 text-zinc-500">{item.time}</span>
                        <span className={`shrink-0 rounded px-1 text-[9px] font-bold ${tagCls}`}>{item.tag}</span>
                        <span className="break-all">{item.detail}</span>
                      </li>
                    );
                  })
                )}
              </ul>
            ) : (
              <JsonCodeBlock title={`POST /webhook/${channel}`} code={previewJson} className="max-h-40" />
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col md:col-span-5">
        <div className="elevated-sheet mx-auto flex w-full max-w-[388px] flex-1 flex-col rounded-[40px] border border-zinc-300/90 bg-zinc-900 p-2 shadow-2xl dark:border-white/15 dark:bg-[#17171B]">
          <div className="flex flex-1 flex-col overflow-hidden rounded-[32px] border border-black/15 bg-white dark:border-white/10 dark:bg-[#0D0D10]">
            <div className={`${activeChannelMeta.headerBg} px-4 pb-3 pt-2.5 text-white`}>
              <div className="mb-2 flex items-center justify-between text-[10px] font-semibold text-white/95">
                <span className="font-mono tabular-nums">{clockTime}</span>
                <span className="flex h-4 w-20 items-center justify-end rounded-full bg-black/55 px-1.5" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400/50 ring-1 ring-white/15" />
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[9px]">
                  <span>5G</span>
                  <span className="inline-block h-2.5 w-4 rounded-xs border border-white/85 p-[1px]">
                    <span className="block h-full w-3/4 bg-white" />
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4" />
                  <span className="text-xs font-bold">{activeChannelMeta.label}</span>
                </div>
                <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px] font-bold">MÔ PHỎNG</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] text-white/90">
                <span className="truncate">{currentConvId}</span>
                {busy && <span className="shrink-0 animate-pulse text-[10px]">Đang đẩy SQS…</span>}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2 text-[11px] font-semibold text-zinc-600 dark:border-white/10 dark:text-zinc-300">
              <span className="truncate">Phản hồi CSKH</span>
              <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-[10px]">
                {roundTripByConv[currentConvId] && (
                  <span className="rounded bg-sky-500/12 px-1.5 py-0.5 text-sky-700 dark:text-sky-300">
                    sau {roundTripByConv[currentConvId]}s
                  </span>
                )}
                <span className="tabular-nums text-zinc-400">{replies.length} phản hồi</span>
                {timeline.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSentByConv((p) => ({ ...p, [currentConvId]: [] }));
                      setRepliesByConv((p) => ({ ...p, [currentConvId]: [] }));
                      setRoundTripByConv((p) => {
                        const copy = { ...p };
                        delete copy[currentConvId];
                        return copy;
                      });
                    }}
                    className="font-sans font-medium text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  >
                    Xóa
                  </button>
                )}
              </div>
            </div>

            <div
              ref={phoneScrollRef}
              className="dot-canvas gutter-stable flex-1 space-y-2.5 overflow-y-auto bg-[#F6F7F9] p-4 dark:bg-[#09090B]"
            >
              {timeline.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-400">Chưa có tin nhắn nào cho {currentConvId}</p>
              ) : (
                timeline.map((m) => {
                  const msgTime = m.createdAt
                    ? new Date(m.createdAt).toLocaleTimeString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })
                    : "";
                  return m.direction === "CUSTOMER" ? (
                    <motion.div
                      key={m.messageId}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="ml-auto max-w-[82%] rounded-2xl rounded-br-md bg-zinc-900 px-3 py-2 text-xs text-white shadow-xs dark:bg-zinc-200 dark:text-zinc-950"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] opacity-70">
                        <span className="truncate">{m.senderName}</span>
                        {msgTime && <span className="shrink-0 font-mono tabular-nums">{msgTime}</span>}
                      </div>
                      <div className="mt-0.5 leading-relaxed">{m.content}</div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={m.messageId}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="max-w-[88%] rounded-2xl rounded-bl-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <CheckCheck className="h-3 w-3 shrink-0" />
                          <span title={m.senderName} className="truncate">
                            {formatAgentShort(m.senderName)}
                          </span>
                          <span>· {m.status}</span>
                        </div>
                        {msgTime && <span className="shrink-0 tabular-nums opacity-75">{msgTime}</span>}
                      </div>
                      <div className="mt-1 text-sm text-zinc-900 dark:text-zinc-100">{m.content}</div>
                    </motion.div>
                  );
                })
              )}
              {milestoneStep === 2 && (
                <div className="flex items-center justify-center gap-1.5 pt-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                  <span>Đã đẩy vào SQS · Chờ phản hồi từ Agent Portal…</span>
                </div>
              )}
            </div>

            <div className="border-t border-zinc-200 bg-white px-3 pb-2 pt-2 dark:border-white/10 dark:bg-[#111114]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendNormal();
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  aria-label="Gửi tin trực tiếp từ điện thoại mô phỏng"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Nhập tin nhắn khách hàng…"
                  className="min-w-0 flex-1 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-white/10 dark:bg-[#09090B] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busy || !text.trim()}
                  aria-label="Gửi từ điện thoại mô phỏng"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-solid)] text-white transition hover:bg-[var(--accent-solid-hover)] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
              <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                <span>{wsMeta.label}</span>
                <span className="h-1 w-24 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
                <span aria-hidden="true" className="w-12" />
              </div>
            </div>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
