"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Home,
  Lock,
  PlaySquare,
  Settings,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { KHOIHUB_BRAND, KHOIHUB_ROUTES } from "@khoihub/config";
import { formatSpeed } from "@khoihub/shared";
import {
  cn,
  KhoihubLogo,
  LiquidBadge,
  LiquidButton,
  LiquidCard,
  LiquidGlassSvgFilters,
  LiquidProgressBar,
  ThemeSwitcher,
} from "@khoihub/ui";
import { useKhoihub } from "@/hooks/useKhoihub";
import { khoihubApi } from "@/services/api";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    language,
    setLanguage,
    t,
    health,
    wakingBackend,
    isStaticPreview,
    authStatus,
    refreshAuth,
    activeJobs,
    sseConnected,
    toasts,
    dismissToast,
    pushToast,
  } = useKhoihub();

  const [secretInput, setSecretInput] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isStreamSection = pathname.startsWith("/stream");
  const primaryActiveJob = activeJobs[0] ?? null;

  const navItems = useMemo(
    () => [
      { href: KHOIHUB_ROUTES.hub, label: t.hub, Icon: Home, matchExact: true },
      { href: KHOIHUB_ROUTES.stream, label: t.stream, Icon: PlaySquare, matchExact: true },
      {
        href: KHOIHUB_ROUTES.streamManager,
        label: t.manager,
        Icon: Download,
        matchExact: false,
        badge: activeJobs.length > 0 ? activeJobs.length : undefined,
      },
      { href: KHOIHUB_ROUTES.streamHistory, label: t.history, Icon: Clock, matchExact: false },
    ],
    [activeJobs.length, t.history, t.hub, t.manager, t.stream]
  );

  const handleLanLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInput.trim()) return;
    setLoggingIn(true);
    setAuthError(null);
    try {
      await khoihubApi.login(secretInput.trim());
      setSecretInput("");
      await refreshAuth();
      pushToast({
        tone: "success",
        title: language === "vi" ? "Đã xác thực LAN" : "LAN Authenticated",
        description:
          language === "vi"
            ? "Phiên kết nối nội bộ đã được kích hoạt."
            : "Your local network session is now active.",
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoggingIn(false);
    }
  };

  const needsLanAuth = authStatus !== null && !authStatus.authenticated;

  return (
    <>
      <LiquidGlassSvgFilters />

      {/* Refractive Ambient Canvas */}
      <div className="khoihub-ambient-canvas" aria-hidden="true">
        <div className="khoihub-orb khoihub-orb-1" />
        <div className="khoihub-orb khoihub-orb-2" />
        <div className="khoihub-orb khoihub-orb-3" />
        <div className="khoihub-orb khoihub-orb-4" />
      </div>

      {/* Main Content Wrapper */}
      <div className="relative z-10 min-h-screen flex flex-col">
        {/* Top Floating Liquid Glass Navigation Bar */}
        <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-2">
          <div className="max-w-7xl mx-auto">
            <div className="liquid-dock-capsule rounded-full px-3.5 sm:px-5 h-15 flex items-center justify-between gap-3">
              {/* Brand & Active Module */}
              <Link
                href={KHOIHUB_ROUTES.hub}
                className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kh-accent)] rounded-full pr-2"
              >
                <KhoihubLogo
                  size={34}
                  subtitle={isStreamSection ? "STREAM" : "ECOSYSTEM"}
                />
              </Link>

              {/* Desktop Pill Navigation */}
              <nav
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-0.5 p-1 rounded-full liquid-pill-subtle shrink-0"
              >
                {navItems.map(({ href, label, Icon, matchExact, badge }) => {
                  const active = matchExact ? pathname === href : pathname.startsWith(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={cn(
                        "relative inline-flex items-center gap-1.5 px-3 lg:px-4 h-9 rounded-full text-xs lg:text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kh-accent)]",
                        active
                          ? "text-[var(--kh-text-primary)]"
                          : "text-[var(--kh-text-muted)] hover:text-[var(--kh-text-primary)]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="desktop-nav-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full liquid-pill-active -z-10"
                        />
                      )}
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                      {badge !== undefined && (
                        <span className="ml-0.5 px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-blue-500 text-white">
                          {badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              {/* Right Utilities: Status, Lang, Theme, System, Settings */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Backend Live Pulse */}
                <Link
                  href={KHOIHUB_ROUTES.system}
                  title={
                    health?.status === "ok"
                      ? `Backend online (v${health.version})${sseConnected ? " • SSE Live" : ""}`
                      : "System status"
                  }
                  className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-full liquid-pill-subtle text-xs font-medium text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)] transition-colors"
                >
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full",
                      health?.status === "ok"
                        ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                        : health?.status === "degraded"
                        ? "bg-amber-400"
                        : "bg-rose-400"
                    )}
                  />
                  <span>{t.system}</span>
                </Link>

                {/* Language VI/EN Toggle */}
                <button
                  type="button"
                  onClick={() => setLanguage(language === "vi" ? "en" : "vi")}
                  className="h-9 px-3 rounded-full liquid-pill-subtle text-xs font-semibold text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)] transition-colors cursor-pointer"
                  aria-label="Toggle language"
                >
                  {language.toUpperCase()}
                </button>

                <div className="hidden sm:block">
                  <ThemeSwitcher compact />
                </div>

                <Link
                  href={KHOIHUB_ROUTES.settings}
                  aria-label={t.settings}
                  className={cn(
                    "inline-flex items-center justify-center w-9 h-9 rounded-full liquid-pill-subtle transition-colors",
                    pathname.startsWith(KHOIHUB_ROUTES.settings)
                      ? "text-[var(--kh-accent)] border-[var(--kh-accent)]"
                      : "text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)]"
                  )}
                >
                  <Settings className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body or LAN Auth Gate */}
        <main className="flex-1 px-3 sm:px-6 pt-4 pb-36 md:pb-16">
          <div className="max-w-7xl mx-auto">
            {wakingBackend && (
              <div className="mb-4 rounded-2xl px-4 py-3 liquid-pill-subtle border-blue-400/35 flex items-center gap-2.5 text-xs text-[var(--kh-text-secondary)]">
                <Activity className="w-4 h-4 text-[var(--kh-accent)] animate-pulse shrink-0" />
                <span>
                  {language === "vi"
                    ? "Đang đánh thức máy chủ KHOIHUB Cloud (Render Free thường mất ~30–50 giây ở lần truy cập đầu tiên sau khi ngủ)..."
                    : "Waking up KHOIHUB Cloud Server (Render Free takes ~30–50s on the first request after sleeping)..."}
                </span>
              </div>
            )}
            {isStaticPreview && (
              <div className="mb-4 rounded-2xl px-4 py-3 liquid-pill-subtle border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-start sm:items-center gap-2 text-[var(--kh-text-secondary)]">
                  <Sparkles className="w-4 h-4 text-[var(--kh-accent)] shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    {language === "vi"
                      ? "Đang mở bản GitHub Pages (Static UI Preview). GitHub Pages chỉ chạy giao diện tĩnh — để tải video 4K thật, hãy chạy KHOIHUB trên PC Windows (http://192.168.x.x:3000) hoặc nhập Backend URL trong Cài đặt."
                      : "GitHub Pages Static UI Preview. GitHub Pages hosts the frontend only — to download real 4K videos, run KHOIHUB on your Windows PC or configure a Backend API URL in Settings."}
                  </span>
                </div>
                <Link
                  href={KHOIHUB_ROUTES.settings}
                  className="text-[var(--kh-accent)] font-semibold hover:underline whitespace-nowrap shrink-0"
                >
                  {language === "vi" ? "Kết nối Backend →" : "Connect Backend →"}
                </Link>
              </div>
            )}
            {needsLanAuth ? (
              <div className="max-w-md mx-auto mt-10">
                <LiquidCard elevated className="p-6 sm:p-8">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-[var(--kh-accent)]">
                      {authStatus?.lan_access_enabled ? (
                        <Lock className="w-5 h-5" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 text-amber-400" />
                      )}
                    </div>
                    <div>
                      <h1 className="text-lg font-semibold">
                        {authStatus?.cloud_mode
                          ? language === "vi"
                            ? "Mở khóa KHOIHUB Cloud"
                            : "Unlock KHOIHUB Cloud"
                          : authStatus?.lan_access_enabled
                          ? language === "vi"
                            ? "Xác thực truy cập LAN"
                            : "LAN Access Authentication"
                          : language === "vi"
                          ? "Truy cập LAN đang tắt"
                          : "LAN Access Disabled"}
                      </h1>
                      <p className="text-xs text-[var(--kh-text-muted)]">
                        {KHOIHUB_BRAND.name} Security Shield
                      </p>
                    </div>
                  </div>

                  {authStatus?.cloud_mode || authStatus?.lan_access_enabled ? (
                    <form onSubmit={handleLanLogin} className="space-y-4">
                      <p className="text-sm text-[var(--kh-text-secondary)]">
                        {authStatus?.cloud_mode
                          ? language === "vi"
                            ? "Nhập mật khẩu truy cập KHOIHUB do chủ hệ thống cung cấp để bắt đầu tải video."
                            : "Enter the KHOIHUB access password to start using KHOIHUB STREAM."
                          : language === "vi"
                          ? "Nhập mật khẩu hoặc mã token LAN bạn đã thiết lập trên máy tính Windows để kết nối an toàn."
                          : "Enter the LAN access password or token configured on your Windows host PC."}
                      </p>
                      <input
                        type="password"
                        value={secretInput}
                        onChange={(e) => setSecretInput(e.target.value)}
                        placeholder={
                          language === "vi" ? "Mật khẩu / Access Token..." : "Password / Access Token..."
                        }
                        className="w-full h-11 px-4 rounded-2xl liquid-input text-sm"
                        autoFocus
                      />
                      {authError && (
                        <div className="text-xs text-rose-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{authError}</span>
                        </div>
                      )}
                      <LiquidButton
                        type="submit"
                        variant="primary"
                        className="w-full"
                        disabled={loggingIn || !secretInput.trim()}
                      >
                        {loggingIn
                          ? language === "vi"
                            ? "Đang xác thực..."
                            : "Signing in..."
                          : language === "vi"
                          ? "Mở khóa KHOIHUB"
                          : "Unlock KHOIHUB"}
                      </LiquidButton>
                    </form>
                  ) : (
                    <p className="text-sm text-[var(--kh-text-secondary)] leading-relaxed">
                      {language === "vi"
                        ? "Mặc định KHOIHUB chỉ chạy cục bộ trên máy tính Windows. Hãy mở Cài đặt trên máy tính chủ, bật LAN Access và đặt mật khẩu truy cập trước khi kết nối từ điện thoại."
                        : "KHOIHUB runs locally by default. Open Settings on the host PC, enable LAN Access, and configure a password/token to connect from mobile devices."}
                    </p>
                  )}
                </LiquidCard>
              </div>
            ) : (
              children
            )}
          </div>
        </main>

        {/* Floating Live Activity Download Pill (OS27 Inspired Mini Bar) */}
        <AnimatePresence>
          {primaryActiveJob && pathname !== KHOIHUB_ROUTES.streamManager && (
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="fixed left-3 right-3 md:left-auto md:right-6 bottom-24 md:bottom-16 z-40 md:w-[390px]"
            >
              <Link
                href={KHOIHUB_ROUTES.streamManager}
                className="block liquid-dock-capsule rounded-full px-3.5 py-2.5 hover:scale-[1.01] transition-transform"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-blue-500/20 border border-[var(--kh-border-strong)] shrink-0 flex items-center justify-center">
                    {primaryActiveJob.thumbnail_url ? (
                      <img
                        src={primaryActiveJob.thumbnail_url}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Download className="w-4 h-4 text-[var(--kh-accent)] animate-bounce" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold truncate text-[var(--kh-text-primary)]">
                        {primaryActiveJob.title}
                      </p>
                      <span className="text-[11px] font-mono-tech font-semibold text-[var(--kh-accent)] shrink-0">
                        {Math.round(primaryActiveJob.progress_percent)}%
                      </span>
                    </div>
                    <div className="mt-1">
                      <LiquidProgressBar
                        value={primaryActiveJob.progress_percent}
                        indeterminate={
                          primaryActiveJob.status === "merging" ||
                          primaryActiveJob.status === "verifying"
                        }
                        className="h-1.5"
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--kh-text-muted)]">
                      <span className="capitalize">{primaryActiveJob.status}</span>
                      <span>
                        {primaryActiveJob.speed_bytes_per_sec
                          ? formatSpeed(primaryActiveJob.speed_bytes_per_sec)
                          : primaryActiveJob.resolution || "Processing"}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile OS27 Floating Liquid Glass Capsule Dock + Detached Circular System Pill */}
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 flex items-center justify-center gap-2.5 pointer-events-none">
          <nav
            aria-label="Mobile navigation"
            className="pointer-events-auto liquid-dock-capsule rounded-full p-1.5 flex items-center gap-1 flex-1 max-w-[360px]"
          >
            {navItems.map(({ href, label, Icon, matchExact, badge }) => {
              const active = matchExact ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "relative flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition-colors",
                    active
                      ? "text-[var(--kh-accent)]"
                      : "text-[var(--kh-text-muted)]"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-dock-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 30 }}
                      className="absolute inset-0 rounded-full liquid-pill-active -z-10"
                    />
                  )}
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {badge !== undefined && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-blue-500 text-[9px] font-bold text-white flex items-center justify-center">
                        {badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium mt-0.5 truncate max-w-full">
                    {label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Detached Circular Liquid Glass Lens Action Button (OS27 signature) */}
          <Link
            href={KHOIHUB_ROUTES.system}
            aria-label={t.system}
            className={cn(
              "pointer-events-auto liquid-dock-capsule w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95",
              pathname.startsWith(KHOIHUB_ROUTES.system)
                ? "text-[var(--kh-accent)]"
                : "text-[var(--kh-text-primary)]"
            )}
          >
            <Cpu className="w-5 h-5" />
          </Link>
        </div>

        {/* Liquid Glass Notifications / Toasts */}
        <div
          aria-live="polite"
          className="fixed top-20 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        >
          <AnimatePresence>
            {toasts.map((toast) => (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, x: 24, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.96 }}
                className="pointer-events-auto liquid-dock-capsule rounded-2xl px-4 py-3 flex items-start gap-3"
              >
                {toast.tone === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : toast.tone === "error" ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : toast.tone === "warning" ? (
                  <Activity className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[var(--kh-accent)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[var(--kh-text-primary)]">
                    {toast.title}
                  </p>
                  {toast.description && (
                    <p className="text-[11px] text-[var(--kh-text-secondary)] mt-0.5 break-words">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="text-[var(--kh-text-muted)] hover:text-[var(--kh-text-primary)] cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Footer (Desktop) */}
        <footer className="hidden md:block px-6 py-5 text-center text-xs text-[var(--kh-text-muted)]">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 border-t border-[var(--kh-border)] pt-4">
            <span>
              <strong className="text-[var(--kh-text-secondary)]">{KHOIHUB_BRAND.name}</strong> —{" "}
              {KHOIHUB_BRAND.tagline}
            </span>
            <div className="flex items-center gap-2">
              <LiquidBadge tone="neutral">v{KHOIHUB_BRAND.version}</LiquidBadge>
              <LiquidBadge tone={health?.status === "ok" ? "success" : "warning"}>
                {health?.status === "ok" ? "All Engines Ready" : "Checking Engines"}
              </LiquidBadge>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
