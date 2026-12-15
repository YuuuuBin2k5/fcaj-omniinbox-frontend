import { latencyTracker } from "./services/latencyTracker.js";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Command, FlaskConical, Home, Inbox, Keyboard, Loader2, LogOut, Moon, Search, ShieldCheck, Sun, X } from "lucide-react";
import { getAgentName, getCurrentSession, logout, USE_MOCK } from "./services/auth.js";
import { setUnauthorizedHandler } from "./services/apiClient.js";
import { seedManyForPagination, seedSameNamePair } from "./services/mockBackend.js";
import BrandLogo from "./components/BrandLogo.jsx";
import CommandPalette from "./components/CommandPalette.jsx";

const LandingPage = lazy(() => import("./features/landing/LandingPage.jsx"));
const LoginForm = lazy(() => import("./features/auth/LoginForm.jsx"));
const InboxView = lazy(() => import("./features/inbox/InboxView.jsx"));
const SimulatorView = lazy(() => import("./features/simulator/SimulatorView.jsx"));

function ViewFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
      <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 shadow-xs">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-solid)]" />
        <span className="font-mono text-xs">Đang tải không gian làm việc…</span>
      </div>
    </div>
  );
}

function ShortcutsModal({ open, onClose }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 glass-panel"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Bảng phím tắt OmniInbox"
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="popover-surface w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overscroll-contain"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Keyboard className="h-4 w-4 text-[var(--accent-solid)]" />
                <span>Phím tắt thao tác nhanh</span>
              </div>
              <button
                type="button"
                aria-label="Đóng bảng phím tắt"
                onClick={onClose}
                className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-2.5 p-4 text-xs sm:grid-cols-2">
              {[
                ["J / K", "Chuyển ca kế tiếp / trước"],
                ["R", "Focus ô trả lời"],
                ["/", "Tìm khách hoặc mở Mẫu nhanh"],
                ["C", "Nhận ca đang mở"],
                ["E", "Hoàn tất / Mở lại ca"],
                ["H", "Mở bàn giao ca"],
                ["I", "Mở / Đóng Chi tiết ca"],
                ["Ctrl + K", "Bảng lệnh nhanh"],
              ].map(([keyLabel, desc]) => (
                <div
                  key={keyLabel}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <span className="text-[var(--text-secondary)]">{desc}</span>
                  <kbd className="kbd-cap shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                    {keyLabel}
                  </kbd>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const THEME_KEY = "omni_ui_theme";

function parseHashView() {
  const h = window.location.hash;
  if (h === "#simulator") return "simulator";
  if (h === "#landing") return "landing";
  if (h === "#inbox") return "inbox";
  return null;
}

function agentInitials(name) {
  const raw = String(name || "A").split("@")[0];
  const parts = raw.split(/[._\s-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [showLogin, setShowLogin] = useState(window.location.hash === "#login");
  const [view, setView] = useState(() => parseHashView() || "inbox");
  const [visitedSimulator, setVisitedSimulator] = useState(() => (parseHashView() || "inbox") === "simulator");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [externalConversations, setExternalConversations] = useState([]);
  const [externalSelectConv, setExternalSelectConv] = useState(null);
  const [inboxHasOpenThread, setInboxHasOpenThread] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "light");
  const profileRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (view === "simulator") setVisitedSimulator(true);
  }, [view]);

  useEffect(() => {
    let active = true;
    getCurrentSession().then((s) => {
      if (!active) return;
      const ok = Boolean(s);
      setAuthed(ok);
      if (ok && window.location.hash === "#login") {
        setView("inbox");
      }
      setReady(true);
    }).catch(() => {
      if (!active) return;
      setAuthed(false);
      setShowLogin(true);
      setReady(true);
    });

    setUnauthorizedHandler(() => {
      latencyTracker.clear();
      setAuthed(false);
      setVisitedSimulator(false);
      setExternalConversations([]);
      setExternalSelectConv(null);
      setInboxHasOpenThread(false);
      setShowLogin(true);
    });

    const onHash = () => {
      if (window.location.hash === "#login") {
        setShowLogin(true);
        return;
      }
      const next = parseHashView();
      if (next) setView(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      active = false;
      setUnauthorizedHandler(null);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    const onGlobalKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (authed) {
          setProfileOpen(false);
          setShortcutsOpen(false);
          setPaletteOpen((o) => !o);
        } else {
          setShowLogin(true);
        }
        return;
      }
      if (e.key === "Escape" && shortcutsOpen) {
        e.preventDefault();
        setShortcutsOpen(false);
        return;
      }
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "?" && authed) {
        e.preventDefault();
        setProfileOpen(false);
        setPaletteOpen(false);
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [authed, shortcutsOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    function onDown(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    function onEsc(e) {
      if (e.key === "Escape") setProfileOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!authed) return;
    const targetHash = view === "simulator" ? "#simulator" : view === "landing" ? "#landing" : "#inbox";
    if (window.location.hash !== targetHash) window.location.hash = targetHash;
  }, [authed, view]);

  const totalUnread = externalConversations.reduce((acc, c) => acc + (Number(c.unreadCount) || 0), 0);

  useEffect(() => {
    const prefix = totalUnread > 0 ? `(${totalUnread > 99 ? "99+" : totalUnread}) ` : "";
    if (!authed) {
      document.title = "OmniInbox · AWS Serverless Unified Inbox";
      return;
    }
    if (view === "simulator") {
      document.title = `${prefix}OmniInbox · Customer Simulator (Mô phỏng)`;
    } else if (view === "landing") {
      document.title = `${prefix}OmniInbox · AWS Serverless Unified Inbox`;
    } else {
      document.title = `${prefix}OmniInbox · Hộp thư CSKH`;
    }
  }, [authed, view, totalUnread]);

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-instant");
    setTheme((t) => (t === "dark" ? "light" : "dark"));
    requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove("theme-instant"));
    });
  };

  if (!ready) return null;

  if (!authed) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
        <LandingPage
          authed={false}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenLogin={() => setShowLogin(true)}
        />
        <AnimatePresence>
          {showLogin && (
            <LoginForm
              asModal
              onClose={() => {
                setShowLogin(false);
                if (window.location.hash === "#login") window.location.hash = "";
              }}
              onDone={() => {
                setAuthed(true);
                setShowLogin(false);
                setView(parseHashView() || "inbox");
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>
    );
  }

  const agentName = getAgentName() || "agent";
  const navItems = [
    { id: "inbox", label: "Hộp thư CSKH", short: "Hộp thư", icon: Inbox, badge: totalUnread },
    { id: "simulator", label: "Giả lập khách (Mô phỏng)", short: "Simulator", icon: FlaskConical },
    { id: "landing", label: "Trang giới thiệu", short: "Giới thiệu", icon: Home },
  ];

  const handleLogout = () => {
    latencyTracker.clear();
    setProfileOpen(false);
    logout();
    setAuthed(false);
    setVisitedSimulator(false);
    setExternalConversations([]);
    setExternalSelectConv(null);
    setInboxHasOpenThread(false);
    setShowLogin(false);
  };

  const isLanding = view === "landing";

  return (
    <Suspense fallback={<ViewFallback />}>
      {isLanding && (
        <LandingPage
          authed={true}
          theme={theme}
          onToggleTheme={toggleTheme}
          onEnterApp={() => setView("inbox")}
          onOpenSimulator={() => setView("simulator")}
          onOpenPalette={() => setPaletteOpen(true)}
        />
      )}

      <div
        aria-hidden={isLanding || undefined}
        className={
          isLanding
            ? "hidden"
            : "flex h-screen supports-[height:100dvh]:h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] md:flex-row"
        }
      >
        <aside className="relative z-30 hidden w-14 shrink-0 flex-col items-center justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-rail)] py-3 md:flex">
          <div className="flex flex-col items-center gap-3">
            <div className="group relative">
              <button
                type="button"
                aria-label="Về trang giới thiệu OmniInbox"
                onClick={() => setView("landing")}
                className="relative rounded-lg transition hover:opacity-85 active:scale-[0.97]"
              >
                <BrandLogo size={32} showText={false} />
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg-rail)] ${
                    USE_MOCK ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
              </button>
              <span className="popover-surface pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition group-hover:opacity-100">
                OmniInbox · {USE_MOCK ? "Local Mock" : "AWS Cloud"}
              </span>
            </div>

            <div className="h-px w-7 bg-[var(--border-subtle)]" />

            <nav aria-label="Điều hướng chính" className="flex flex-col items-center gap-1.5">
              {navItems.map((n) => {
                const Icon = n.icon;
                const active = view === n.id;
                return (
                  <div key={n.id} className="group relative">
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-2 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-solid)]"
                      />
                    )}
                    <button
                      type="button"
                      aria-label={n.label}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setView(n.id)}
                      className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors active:scale-[0.97] ${
                        active
                          ? "bg-[var(--accent-solid)] text-white shadow-xs"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      {n.badge > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold tabular-nums text-white">
                          {n.badge > 99 ? "99+" : n.badge}
                        </span>
                      )}
                    </button>
                    <span className="popover-surface pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition group-hover:opacity-100">
                      {n.label}
                    </span>
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-2">
            <div className="group relative">
              <button
                type="button"
                aria-label="Tìm nhanh (Ctrl+K)"
                onClick={() => setPaletteOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.97]"
              >
                <Command className="h-4 w-4" />
              </button>
              <span className="popover-surface pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition group-hover:opacity-100">
                Tìm nhanh · Ctrl+K
              </span>
            </div>

            <div className="group relative">
              <button
                type="button"
                aria-label="Đổi giao diện Sáng/Tối"
                onClick={toggleTheme}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.97]"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <span className="popover-surface pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition group-hover:opacity-100">
                {theme === "dark" ? "Chế độ Sáng" : "Chế độ Tối"}
              </span>
            </div>

            <div ref={profileRef} className="relative">
              <button
                type="button"
                aria-label="Tài khoản nhân viên và phím tắt"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((v) => !v)}
                className={`flex h-9 w-9 items-center justify-center rounded-full border font-mono text-[11px] font-bold transition-colors active:scale-[0.97] ${
                  profileOpen
                    ? "border-[var(--accent-solid)] bg-[var(--accent-solid)] text-white"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-solid)]"
                }`}
              >
                {agentInitials(agentName)}
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, x: -4, scale: 0.97 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -4, scale: 0.97 }}
                    transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
                    className="popover-surface origin-bottom-left absolute bottom-0 left-full z-50 ml-3 w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 overscroll-contain"
                  >
                    <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-solid)] font-mono text-xs font-bold text-white">
                        {agentInitials(agentName)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {agentName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{USE_MOCK ? "Chế độ Local Mock" : "Amazon Cognito"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--text-muted)]">Phím tắt nhanh</span>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            setShortcutsOpen(true);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline"
                        >
                          <Keyboard className="h-3.5 w-3.5" />
                          Tất cả (?)
                        </button>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Chuyển ca</span>
                        <span className="flex gap-1 font-mono text-[11px]">
                          <kbd className="rounded border border-[var(--border-strong)] px-1.5">J</kbd>
                          <kbd className="rounded border border-[var(--border-strong)] px-1.5">K</kbd>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Nhận / Bàn giao / Đóng</span>
                        <span className="flex gap-1 font-mono text-[11px]">
                          <kbd className="rounded border border-[var(--border-strong)] px-1.5">C</kbd>
                          <kbd className="rounded border border-[var(--border-strong)] px-1.5">H</kbd>
                          <kbd className="rounded border border-[var(--border-strong)] px-1.5">E</kbd>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Tìm nhanh</span>
                        <kbd className="rounded border border-[var(--border-strong)] px-1.5 font-mono text-[11px]">
                          Ctrl+K
                        </kbd>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] py-2 text-xs font-semibold text-[var(--status-danger-text)] transition hover:opacity-90 active:scale-[0.98]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Đăng xuất
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </aside>

        {!(view === "inbox" && inboxHasOpenThread) && (
          <header className="flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 md:hidden">
            <button type="button" aria-label="Về trang giới thiệu" onClick={() => setView("landing")} className="shrink-0">
              <BrandLogo size={24} showText={false} />
            </button>

            <nav aria-label="Điều hướng di động" className="flex min-w-0 items-center gap-0.5 rounded-lg bg-[var(--bg-rail)] p-0.5">
              {navItems.map((n) => {
                const Icon = n.icon;
                const active = view === n.id;
                const isHome = n.id === "landing";
                return (
                  <button
                    key={n.id}
                    type="button"
                    aria-label={n.label}
                    onClick={() => setView(n.id)}
                    className={`inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md py-1 text-xs font-medium transition-colors ${
                      isHome ? "px-2" : "px-2.5"
                    } ${
                      active
                        ? "bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {!isHome && <span>{n.short}</span>}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Tìm nhanh"
                onClick={() => setPaletteOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Đổi giao diện Sáng/Tối"
                onClick={toggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                aria-label="Đăng xuất"
                onClick={handleLogout}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className={view === "inbox" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <InboxView
              active={view === "inbox"}
              onOpenSimulator={() => setView("simulator")}
              onConversationsChange={setExternalConversations}
              onActiveConvChange={setInboxHasOpenThread}
              externalSelectConv={externalSelectConv}
              onClearExternalSelect={() => setExternalSelectConv(null)}
            />
          </div>
          {visitedSimulator && (
            <div className={view === "simulator" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
              <SimulatorView onOpenInbox={() => setView("inbox")} />
            </div>
          )}
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        conversations={externalConversations}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={setView}
        onSelectConversation={(c) => setExternalSelectConv(c)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onSeedSameName={seedSameNamePair}
        onSeedPagination={() => seedManyForPagination(60)}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </Suspense>
  );
}
