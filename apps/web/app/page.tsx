"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Clock,
  Cpu,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  PlaySquare,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { KHOIHUB_BRAND, KHOIHUB_ROUTES } from "@khoihub/config";
import { ECOSYSTEM_MODULES, type EcosystemModule } from "@khoihub/shared";
import {
  KhoihubLogo,
  LiquidBadge,
  LiquidButton,
  LiquidCard,
  ThemeSwitcher,
} from "@khoihub/ui";
import { useKhoihub } from "@/hooks/useKhoihub";

function ModuleIcon({ iconKey }: { iconKey: EcosystemModule["iconKey"] }) {
  switch (iconKey) {
    case "stream":
      return <PlaySquare className="w-6 h-6 text-white" />;
    case "convert":
      return <RefreshCw className="w-6 h-6 text-white" />;
    case "image":
      return <ImageIcon className="w-6 h-6 text-white" />;
    case "files":
      return <FolderOpen className="w-6 h-6 text-white" />;
    case "tools":
      return <Wrench className="w-6 h-6 text-white" />;
    case "media":
      return <Film className="w-6 h-6 text-white" />;
  }
}

export default function HubPage() {
  const { language, t, health, jobs, activeJobs, recentAppIds, recordRecentApp } = useKhoihub();
  const [query, setQuery] = useState("");

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ECOSYSTEM_MODULES;
    return ECOSYSTEM_MODULES.filter((mod) => {
      const hay = `${mod.name} ${mod.subtitleVi} ${mod.subtitleEn} ${mod.descriptionVi} ${mod.descriptionEn} ${mod.tags.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query]);

  const recentModules = useMemo(() => {
    return recentAppIds
      .map((id) => ECOSYSTEM_MODULES.find((m) => m.id === id))
      .filter((m): m is EcosystemModule => Boolean(m));
  }, [recentAppIds]);

  const completedCount = useMemo(
    () => jobs.filter((j) => j.status === "completed").length,
    [jobs]
  );

  return (
    <div className="space-y-7">
      {/* Hero / Welcome Liquid Glass Section */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <LiquidCard elevated className="p-6 sm:p-9 overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-7">
            <div className="space-y-4 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <LiquidBadge tone="accent">
                  <Sparkles className="w-3 h-3" />
                  KHOIHUB HUB • v{KHOIHUB_BRAND.version}
                </LiquidBadge>
                <LiquidBadge tone={health?.status === "ok" ? "success" : "warning"}>
                  {health?.status === "ok"
                    ? language === "vi"
                      ? "Hệ thống sẵn sàng"
                      : "All Systems Operational"
                    : language === "vi"
                    ? "Đang kiểm tra engine"
                    : "Checking Engines"}
                </LiquidBadge>
              </div>

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--kh-text-primary)]">
                  {t.welcomeTitle}
                </h1>
                <p className="text-sm sm:text-base text-[var(--kh-text-secondary)] leading-relaxed">
                  {t.welcomeSubtitle}
                </p>
                <p className="text-xs font-medium tracking-[0.2em] uppercase text-[var(--kh-accent)]">
                  {KHOIHUB_BRAND.tagline}
                </p>
              </div>

              {/* Search App Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[var(--kh-text-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.searchAppsPlaceholder}
                    aria-label={t.searchAppsPlaceholder}
                    className="w-full h-11 pl-11 pr-4 rounded-full liquid-input text-sm"
                  />
                </div>
                <Link
                  href={KHOIHUB_ROUTES.stream}
                  onClick={() => recordRecentApp("stream")}
                >
                  <LiquidButton variant="primary" className="w-full sm:w-auto">
                    <PlaySquare className="w-4 h-4" />
                    <span>KHOIHUB STREAM</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </LiquidButton>
                </Link>
              </div>
            </div>

            {/* Live System Pulse Panel */}
            <div className="w-full lg:w-[340px] shrink-0">
              <div className="rounded-[22px] p-4 liquid-pill-subtle space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--kh-text-muted)]">
                    <Cpu className="w-3.5 h-3.5 text-[var(--kh-accent)]" />
                    <span>{t.systemPulse}</span>
                  </div>
                  <Link
                    href={KHOIHUB_ROUTES.system}
                    className="text-xs font-medium text-[var(--kh-accent)] hover:underline"
                  >
                    {language === "vi" ? "Chi tiết" : "Details"} →
                  </Link>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl p-3 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]">
                    <div className="text-[11px] text-[var(--kh-text-muted)] flex items-center gap-1">
                      <Download className="w-3 h-3 text-[var(--kh-accent)]" />
                      {language === "vi" ? "Đang tải" : "Active"}
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono-tech">
                      {activeJobs.length}
                    </div>
                  </div>
                  <div className="rounded-2xl p-3 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]">
                    <div className="text-[11px] text-[var(--kh-text-muted)] flex items-center gap-1">
                      <HardDrive className="w-3 h-3 text-emerald-400" />
                      {language === "vi" ? "Hoàn tất" : "Completed"}
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono-tech">
                      {completedCount}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <LiquidBadge tone={health?.yt_dlp_available ? "success" : "warning"}>
                    yt-dlp {health?.yt_dlp_available ? "OK" : "..."}
                  </LiquidBadge>
                  <LiquidBadge tone={health?.ffmpeg_available ? "success" : "warning"}>
                    FFmpeg {health?.ffmpeg_available ? "OK" : "..."}
                  </LiquidBadge>
                  <LiquidBadge tone={health?.ffprobe_available ? "success" : "warning"}>
                    FFprobe {health?.ffprobe_available ? "OK" : "..."}
                  </LiquidBadge>
                </div>

                <div className="pt-1 flex items-center justify-between border-t border-[var(--kh-border)]">
                  <span className="text-xs text-[var(--kh-text-muted)]">
                    {language === "vi" ? "Giao diện" : "Appearance"}
                  </span>
                  <ThemeSwitcher />
                </div>
              </div>
            </div>
          </div>
        </LiquidCard>
      </motion.section>

      {/* Recent Applications & Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <LiquidCard className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-semibold flex items-center gap-2 text-[var(--kh-text-primary)]">
              <Clock className="w-4 h-4 text-[var(--kh-accent)]" />
              {t.recentApps}
            </h2>
            <span className="text-xs text-[var(--kh-text-muted)]">
              {language === "vi" ? "Mở nhanh mô-đun" : "Quick launcher"}
            </span>
          </div>
          <div className="flex flex-wrap gap-3">
            {recentModules.map((mod) =>
              mod.status === "active" && mod.href ? (
                <Link
                  key={mod.id}
                  href={mod.href}
                  onClick={() => recordRecentApp(mod.id)}
                  className="inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl liquid-pill-subtle hover:border-[var(--kh-accent)] transition-all"
                >
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center shadow-md"
                    style={{
                      background: `linear-gradient(135deg, ${mod.accentFrom}, ${mod.accentTo})`,
                    }}
                  >
                    <ModuleIcon iconKey={mod.iconKey} />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--kh-text-primary)]">
                      {mod.name}
                    </div>
                    <div className="text-[11px] text-[var(--kh-text-muted)]">
                      {language === "vi" ? mod.subtitleVi : mod.subtitleEn}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[var(--kh-accent)] ml-1" />
                </Link>
              ) : null
            )}
            <Link
              href={KHOIHUB_ROUTES.streamManager}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl liquid-pill-subtle hover:border-[var(--kh-border-strong)] transition-all text-sm font-medium text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)]"
            >
              <Download className="w-4 h-4 text-[var(--kh-accent)]" />
              <span>{t.manager}</span>
            </Link>
            <Link
              href={KHOIHUB_ROUTES.settings}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl liquid-pill-subtle hover:border-[var(--kh-border-strong)] transition-all text-sm font-medium text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)]"
            >
              <Settings className="w-4 h-4 text-[var(--kh-accent)]" />
              <span>{t.settings}</span>
            </Link>
          </div>
        </LiquidCard>

        <LiquidCard className="p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-sm font-semibold">
              {language === "vi" ? "Quyền riêng tư & Local-first" : "Privacy & Local-First"}
            </h2>
          </div>
          <p className="text-xs text-[var(--kh-text-secondary)] leading-relaxed">
            {language === "vi"
              ? "Mọi dữ liệu và video tải về được lưu trực tiếp trong D:\\app\\TienLoi\\KHOIHUB\\storage\\downloads. Không yêu cầu đăng nhập mạng xã hội."
              : "All downloads and metadata live strictly inside D:\\app\\TienLoi\\KHOIHUB\\storage\\downloads. Zero third-party cloud uploads or social logins."}
          </p>
          <div className="flex items-center justify-between text-[11px] text-[var(--kh-text-muted)] pt-1 border-t border-[var(--kh-border)]">
            <KhoihubLogo size={22} showWordmark={false} />
            <span className="font-mono-tech">v{KHOIHUB_BRAND.version} • Windows 11</span>
          </div>
        </LiquidCard>
      </section>

      {/* Ecosystem Applications Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--kh-text-primary)]">
              {t.allApps}
            </h2>
            <p className="text-xs text-[var(--kh-text-muted)] mt-0.5">
              {language === "vi"
                ? "Kiến trúc Modular Monolith — dễ dàng mở rộng thêm ứng dụng mới dùng chung Design System & Settings."
                : "Modular ecosystem architecture sharing Design System, Theme Engine, Settings, and Storage."}
            </p>
          </div>
          <LiquidBadge tone="neutral">
            {filteredModules.length} {language === "vi" ? "ứng dụng" : "apps"}
          </LiquidBadge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredModules.map((mod, idx) => {
            const isActive = mod.status === "active" && Boolean(mod.href);
            return (
              <motion.div
                key={mod.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.3 }}
              >
                <LiquidCard
                  interactive={isActive}
                  elevated={isActive}
                  className={`p-5 h-full flex flex-col justify-between gap-5 ${
                    !isActive ? "opacity-75" : ""
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${mod.accentFrom}, ${mod.accentTo})`,
                        }}
                      >
                        <ModuleIcon iconKey={mod.iconKey} />
                      </div>
                      <LiquidBadge tone={isActive ? "success" : "neutral"}>
                        {isActive
                          ? language === "vi"
                            ? "Đang hoạt động"
                            : "Ready"
                          : t.comingSoon}
                      </LiquidBadge>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-[var(--kh-text-primary)]">
                        {mod.name}
                      </h3>
                      <p className="text-xs font-medium text-[var(--kh-accent)] mt-0.5">
                        {language === "vi" ? mod.subtitleVi : mod.subtitleEn}
                      </p>
                      <p className="text-xs text-[var(--kh-text-secondary)] mt-2.5 leading-relaxed">
                        {language === "vi" ? mod.descriptionVi : mod.descriptionEn}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {mod.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] text-[var(--kh-text-muted)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--kh-border)] flex items-center justify-between">
                    {isActive && mod.href ? (
                      <Link
                        href={mod.href}
                        onClick={() => recordRecentApp(mod.id)}
                        className="w-full"
                      >
                        <LiquidButton variant="primary" size="sm" className="w-full">
                          <span>{t.openApp}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </LiquidButton>
                      </Link>
                    ) : (
                      <div className="w-full flex items-center justify-between text-xs text-[var(--kh-text-muted)] py-1">
                        <span>
                          {language === "vi"
                            ? "Định hướng giai đoạn kế tiếp"
                            : "Planned future module"}
                        </span>
                        <span className="font-mono-tech text-[10px] uppercase tracking-wider">
                          Roadmap
                        </span>
                      </div>
                    )}
                  </div>
                </LiquidCard>
              </motion.div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
