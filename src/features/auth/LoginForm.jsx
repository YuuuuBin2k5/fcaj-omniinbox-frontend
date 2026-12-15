import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Check, ChevronDown, Eye, EyeOff, Loader2, Lock, ShieldCheck, X } from "lucide-react";
import { login, USE_MOCK } from "../../services/auth.js";
import { evaluatePasswordRules } from "../../services/uiFormat.js";
import BrandLogo from "../../components/BrandLogo.jsx";

const MOCK_AGENTS = (import.meta.env.VITE_AGENT_LIST || "agent.minh@omniinbox.local,agent.lan@omniinbox.local")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const PERSONA_RING = [
  "bg-sky-500/15 text-sky-700 ring-sky-500/35 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 ring-emerald-500/35 dark:text-emerald-300",
  "bg-violet-500/15 text-violet-700 ring-violet-500/35 dark:text-violet-300",
];

const PERSONA_ROLES = [
  "Nhân viên #1 · Tiếp nhận chính",
  "Nhân viên #2 · Mở tab thứ 2 thử xung đột",
  "Nhân viên #3 · Dự phòng bàn giao",
];

function personaInitials(value) {
  const raw = String(value || "A").split("@")[0];
  const parts = raw.split(/[._\s-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

export default function LoginForm({ onDone, onClose, asModal = false }) {
  const [username, setUsername] = useState(USE_MOCK ? MOCK_AGENTS[0] || "agent.minh@omniinbox.local" : "");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(!USE_MOCK);
  const [pending, setPending] = useState(null);
  const [newPwd, setNewPwd] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const pwdRules = evaluatePasswordRules(newPwd);
  const pwdPassedCount = Object.values(pwdRules).filter(Boolean).length;

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape" && asModal && onClose) {
        e.preventDefault();
        onClose();
        return;
      }
      if (!USE_MOCK || pending) return;
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      const num = Number(e.key);
      if (num >= 1 && num <= MOCK_AGENTS.length) {
        e.preventDefault();
        setUsername(MOCK_AGENTS[num - 1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asModal, onClose, pending]);

  async function submitWith(targetUser) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const r = await login(targetUser.trim(), password);
      if (r.status === "NEW_PASSWORD_REQUIRED") {
        setPending(r);
      } else {
        onDone();
      }
    } catch (err) {
      setError(err.message || "Đăng nhập thất bại");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (pending) {
      setError("");
      setBusy(true);
      try {
        await pending.completeNewPassword(newPwd);
        return onDone();
      } catch (err) {
        setError(err.message || "Đổi mật khẩu thất bại");
      } finally {
        setBusy(false);
      }
      return;
    }
    await submitWith(username);
  }

  const card = (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, scale: 0.97, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: 6 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="popover-surface relative w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overscroll-contain"
    >
      <div className="relative border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-6 pb-4 pt-5">
        {onClose && (
          <button
            type="button"
            aria-label="Đóng hộp đăng nhập"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <BrandLogo size={30} />
        <h1 id="login-dialog-title" className="mt-3.5 text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          OmniInbox – Đăng nhập nhân viên
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          {USE_MOCK ? (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Chế độ Local Mock · Chọn tài khoản trực ca dùng thử
            </>
          ) : (
            <>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Xác thực qua Amazon Cognito
            </>
          )}
        </p>
      </div>

      <div className="space-y-4 p-6">
        {!pending ? (
          <>
            {USE_MOCK && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                  <span>Tài khoản trực ca dùng thử</span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">Phím 1–{MOCK_AGENTS.length}</span>
                </div>
                <div className="grid gap-2">
                  {MOCK_AGENTS.map((a, idx) => {
                    const selected = username === a;
                    const ringCls = PERSONA_RING[idx % PERSONA_RING.length];
                    return (
                      <div
                        key={a}
                        className={`flex items-center justify-between gap-2 rounded-[12px] border p-2 transition-colors ${
                          selected
                            ? "border-[var(--accent-solid)] bg-[var(--bg-surface-selected)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setUsername(a)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus:outline-none"
                        >
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ring-1 ${ringCls}`}
                          >
                            {personaInitials(a)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                              {a}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)]">
                              {PERSONA_ROLES[idx] || `Nhân viên CSKH #${idx + 1} · Local Mock`}
                            </div>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <kbd className="kbd-cap rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                            {idx + 1}
                          </kbd>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setUsername(a);
                              void submitWith(a);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.97]"
                          >
                            <span>Vào</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {USE_MOCK ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <span>Hoặc nhập email đăng nhập khác</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showCustomInput ? "rotate-180" : ""}`} />
                </button>
                {showCustomInput && (
                  <div>
                    <label htmlFor="login-mock-email" className="sr-only">
                      Email đăng nhập dùng thử
                    </label>
                    <input
                      id="login-mock-email"
                      autoFocus
                      className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
                      placeholder="agent.minh@omniinbox.local"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </div>
                )}
                <div className="flex items-center gap-2 rounded-[10px] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-xs text-[var(--status-warn-text)]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span>Không cần mật khẩu ở chế độ Local Mock</span>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="login-username" className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                    Tên đăng nhập (Email)
                  </label>
                  <input
                    id="login-username"
                    autoFocus
                    className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
                    placeholder="agent.minh@omniinbox.local"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 pr-10 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
                      type={showPwd ? "text" : "password"}
                      placeholder="Nhập mật khẩu Cognito"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPwd ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              <div className="rounded-lg border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-2.5 py-1 text-center text-[var(--status-ok-text)]">
                01. Tài khoản hợp lệ
              </div>
              <div className="rounded-lg border border-[var(--accent-solid)] bg-[var(--accent-soft)] px-2.5 py-1 text-center font-semibold text-[var(--accent-text)]">
                02. Đặt mật khẩu mới
              </div>
            </div>

            <div>
              <label
                htmlFor="login-new-password"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Lock className="h-3.5 w-3.5" />
                Đặt mật khẩu mới (lần đầu đăng nhập Cognito)
              </label>
              <div className="relative">
                <input
                  id="login-new-password"
                  autoFocus
                  className="w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 pr-10 text-base text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
                  type={showNewPwd ? "text" : "password"}
                  placeholder="Nhập mật khẩu mới"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  aria-label={showNewPwd ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                  onClick={() => setShowNewPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    className={`h-1 rounded-full transition-colors ${
                      idx < pwdPassedCount
                        ? pwdPassedCount === 4
                          ? "bg-emerald-500"
                          : "bg-sky-500"
                        : "bg-zinc-200 dark:bg-white/10"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-[11px] dark:border-white/10 dark:bg-[#09090B]">
              {[
                [pwdRules.minLength, "Tối thiểu 8 ký tự"],
                [pwdRules.hasUpper, "Chữ in hoa (A–Z)"],
                [pwdRules.hasLower, "Chữ thường (a–z)"],
                [pwdRules.hasNumber, "Chữ số (0–9)"],
              ].map(([ok, text]) => (
                <div
                  key={text}
                  className={`flex items-center gap-1.5 ${
                    ok ? "font-medium text-emerald-600 dark:text-emerald-400" : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  <Check className={`h-3 w-3 shrink-0 ${ok ? "opacity-100" : "opacity-30"}`} />
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-[10px] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-2.5 text-xs font-medium text-[var(--status-danger-text)]"
          >
            {error}
          </p>
        )}

        <button
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--accent-solid)] py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-solid-hover)] active:scale-[0.98] disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{busy ? "Đang xử lý…" : pending ? "Đổi mật khẩu" : "Đăng nhập"}</span>
        </button>
      </div>

      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-6 py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3 w-3" />
          {USE_MOCK ? "Phiên Local Mock" : "Bảo mật qua Amazon Cognito"}
        </span>
        {asModal && <span>Esc đóng</span>}
      </div>
    </motion.form>
  );

  if (asModal) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-dialog-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 glass-panel"
      >
        <button
          type="button"
          tabIndex={-1}
          className="absolute inset-0"
          aria-label="Đóng khi bấm ngoài biểu mẫu"
          onClick={onClose}
        />
        {card}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">{card}</div>
  );
}
