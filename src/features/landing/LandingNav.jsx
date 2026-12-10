import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Command, Menu, Moon, Sun, X } from "lucide-react";
import BrandLogo from "../../components/BrandLogo.jsx";

const NAV_LINKS = [
  { href: "#hero-stage", label: "Trực tiếp" },
  { href: "#story-theater", label: "Xử lý ca" },
  { href: "#channel-truth", label: "Minh bạch" },
  { href: "#cloud-architecture", label: "Hạ tầng" },
];

export default function LandingNav({
  authed = false,
  theme = "light",
  onToggleTheme,
  onPrimaryAction,
  onOpenSimulator,
  onOpenPalette,
}) {
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      setScrolled(y >= 48);
      setProgress(Math.min(1, Math.max(0, y / docHeight)));
    };

    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const primaryLabel = authed ? "Mở hộp thư" : "Đăng nhập Portal";
  const mobilePrimaryLabel = authed ? "Hộp thư" : "Đăng nhập";
  const showCapsule = scrolled || mobileOpen;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="pointer-events-auto relative mx-auto max-w-5xl px-3 py-2 sm:px-5">
        {/* Dedicated GPU-composited capsule layer (zero max-width/padding reflow or color-mix repaint glitches) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden rounded-full border border-slate-200/90 bg-white/95 landing-capsule-shadow transition-[opacity,transform] duration-200 ease-[var(--ease-out)] dark:border-white/12 dark:bg-[#131924]/95 ${
            showCapsule
              ? "opacity-100 scale-100"
              : "opacity-0 scale-[0.985]"
          }`}
        >
          {/* Hairline reading progress indicator inside scrolled capsule */}
          {scrolled && (
            <div className="absolute inset-x-5 bottom-0 h-[2px] overflow-hidden rounded-full bg-transparent">
              <div
                className="h-full origin-left bg-[var(--accent-solid)]"
                style={{
                  transform: `scaleX(${progress})`,
                  transition: reduced ? "none" : "transform 80ms linear",
                }}
              />
            </div>
          )}
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand wordmark */}
          <a
            href="#top"
            className="flex min-w-0 shrink-0 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--border-focus)]"
            aria-label="OmniInbox trang chủ"
          >
            <BrandLogo size={28} showText />
          </a>

          {/* 4 concise story anchors */}
          <nav
            aria-label="Điều hướng trang giới thiệu"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-full px-3.5 py-1.5 text-[13.5px] font-medium text-[var(--text-secondary)] transition-[color,background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]/80 hover:text-[var(--text-primary)]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Actions: theme toggle + single primary cobalt CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {authed && onOpenPalette && (
              <button
                type="button"
                onClick={onOpenPalette}
                title="Mở bảng lệnh nhanh (Ctrl+K)"
                className="hidden h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-[color,border-color,background-color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] lg:inline-flex"
              >
                <Command className="h-3.5 w-3.5" />
                <span className="font-mono text-[11px]">K</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === "dark"
                  ? "Chuyển sang giao diện Sáng"
                  : "Chuyển sang giao diện Tối"
              }
              title={theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent text-[var(--text-secondary)] transition-[color,background-color,border-color] duration-150 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onPrimaryAction}
              data-testid={!authed ? "open-login-btn" : undefined}
              className="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3 text-[13px] font-semibold whitespace-nowrap text-white shadow-xs transition-[background-color,transform] duration-150 hover:bg-[var(--accent-solid-hover)] active:scale-[0.98] sm:px-4"
            >
              <span className="sm:hidden">{mobilePrimaryLabel}</span>
              <span className="hidden sm:inline">{primaryLabel}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Đóng menu" : "Mở menu điều hướng"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface-subtle)] md:hidden"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile navigation sheet */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="pointer-events-auto landing-capsule-shadow glass-panel mx-auto mt-2 max-w-4xl overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-3 md:hidden"
          >
            <nav aria-label="Điều hướng di động" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface-subtle)]"
                >
                  {item.label}
                </a>
              ))}
              {authed && onOpenSimulator && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenSimulator();
                  }}
                  className="mt-1 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5 text-left text-sm font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  Mở trình giả lập khách (Mô phỏng)
                </button>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
