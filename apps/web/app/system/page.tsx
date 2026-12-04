"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Info,
  RefreshCw,
  Server,
  Smartphone,
  Terminal,
} from "lucide-react";
import { formatBytes } from "@khoihub/shared";
import {
  LiquidBadge,
  LiquidButton,
  LiquidCard,
  LiquidProgressBar,
} from "@khoihub/ui";
import { QrCodeBox } from "@/components/layout/QrCodeBox";
import { useKhoihub } from "@/hooks/useKhoihub";
import { khoihubApi } from "@/services/api";
import type { EngineUpdateResult, SystemInfo } from "@/types/api";

export default function SystemPage() {
  const { language, authStatus, pushToast } = useKhoihub();
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [updateResult, setUpdateResult] = useState<EngineUpdateResult | null>(null);

  const isLocalClient = authStatus?.is_local_client ?? true;

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const data = await khoihubApi.getSystemInfo();
      setInfo(data);
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Failed to load system info",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  const handleEngineAction = async (checkOnly: boolean) => {
    setUpdating(true);
    setUpdateResult(null);
    try {
      const res = await khoihubApi.updateEngine(checkOnly);
      setUpdateResult(res);
      if (res.status === "updated" && !checkOnly) {
        await loadInfo();
      }
      pushToast({
        tone: res.status === "blocked" ? "warning" : res.status === "failed" ? "error" : "success",
        title: checkOnly ? "yt-dlp Version Check" : "yt-dlp Engine Update",
        description: res.message,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Engine action failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setUpdating(false);
    }
  };

  if (loading && !info) {
    return (
      <LiquidCard className="p-8 text-center text-sm text-[var(--kh-text-muted)]">
        {language === "vi" ? "Đang đọc thông số hệ thống..." : "Inspecting system status..."}
      </LiquidCard>
    );
  }

  if (!info) {
    return (
      <LiquidCard elevated className="p-6 space-y-3">
        <LiquidBadge tone="warning">STATIC PREVIEW / BACKEND OFFLINE</LiquidBadge>
        <h1 className="text-xl font-bold">
          {language === "vi" ? "Chưa kết nối tới KHOIHUB Backend" : "KHOIHUB Backend Not Connected"}
        </h1>
        <p className="text-sm text-[var(--kh-text-secondary)] leading-relaxed">
          {language === "vi"
            ? "Thông số hệ thống (yt-dlp, FFmpeg, FFprobe, dung lượng ổ D:) chỉ đọc được khi KHOIHUB Backend đang chạy trên PC Windows hoặc qua một Backend API URL đã cấu hình trong Cài đặt."
            : "System versions (yt-dlp, FFmpeg, FFprobe, disk space) require a running KHOIHUB Backend on your Windows PC or a configured Backend API URL in Settings."}
        </p>
      </LiquidCard>
    );
  }

  const diskUsedPct =
    info.storage.disk_total_bytes > 0
      ? (info.storage.disk_used_bytes / info.storage.disk_total_bytes) * 100
      : 0;

  return (
    <div className="space-y-6">
      <LiquidCard elevated className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <LiquidBadge tone="accent">
            <Cpu className="w-3 h-3" />
            SYSTEM INFORMATION & HEALTH
          </LiquidBadge>
          <h1 className="text-2xl font-bold">
            {language === "vi" ? "Thông tin hệ thống KHOIHUB" : "KHOIHUB System Information"}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kh-text-secondary)]">
            {info.os_info} • KHOIHUB v{info.khoihub_version}
          </p>
        </div>
        <LiquidButton variant="glass" size="sm" onClick={loadInfo} disabled={loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>{language === "vi" ? "Làm mới" : "Refresh"}</span>
        </LiquidButton>
      </LiquidCard>

      {/* Core Health Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatusCard
          title="KHOIHUB Version"
          value={`v${info.khoihub_version}`}
          badge="Active"
          ok
        />
        <StatusCard title="Frontend" value="Next.js App Router" badge={info.frontend_status} ok />
        <StatusCard title="Backend" value="FastAPI + Worker" badge={info.backend_status} ok />
        <StatusCard
          title="Database"
          value="SQLite (WAL)"
          badge={info.database_status}
          ok={info.database_status === "ok"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Runtime & Engine Versions */}
        <LiquidCard className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[var(--kh-accent)]" />
              {language === "vi" ? "Phiên bản Engine & Runtime" : "Engine & Runtime Versions"}
            </h2>
            <LiquidBadge tone={info.active_jobs > 0 ? "warning" : "success"}>
              {info.active_jobs} active jobs
            </LiquidBadge>
          </div>

          <div className="divide-y divide-[var(--kh-border)] text-xs">
            <VersionRow label="yt-dlp" value={info.yt_dlp_version} path={info.binaries.yt_dlp} />
            <VersionRow label="FFmpeg" value={info.ffmpeg_version} path={info.binaries.ffmpeg} />
            <VersionRow label="FFprobe" value={info.ffprobe_version} path={info.binaries.ffprobe} />
            <VersionRow label="Python" value={info.python_version} />
            <VersionRow label="Node.js" value={info.node_version} path={info.binaries.node} />
          </div>

          {/* Safe yt-dlp Update Control */}
          <div className="pt-3 border-t border-[var(--kh-border)] space-y-3">
            <div className="text-xs text-[var(--kh-text-secondary)]">
              {language === "vi"
                ? "Quy trình cập nhật yt-dlp riêng biệt — tự động chặn cập nhật khi đang có tác vụ tải."
                : "Dedicated yt-dlp update workflow — automatically blocked while download tasks are running."}
            </div>
            <div className="flex flex-wrap gap-2">
              <LiquidButton
                variant="glass"
                size="sm"
                onClick={() => handleEngineAction(true)}
                disabled={updating || !isLocalClient}
              >
                {language === "vi" ? "Kiểm tra bản mới yt-dlp" : "Check yt-dlp Updates"}
              </LiquidButton>
              <LiquidButton
                variant="primary"
                size="sm"
                onClick={() => handleEngineAction(false)}
                disabled={updating || info.active_jobs > 0 || !isLocalClient}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updating ? "animate-spin" : ""}`} />
                <span>{language === "vi" ? "Cập nhật yt-dlp ngay" : "Update yt-dlp Now"}</span>
              </LiquidButton>
            </div>
            {info.active_jobs > 0 && (
              <div className="text-[11px] text-amber-500 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  {language === "vi"
                    ? "Đang có tác vụ tải hoạt động — tạm khóa cập nhật engine."
                    : "Active download detected — engine update temporarily locked."}
                </span>
              </div>
            )}
            {updateResult && (
              <div className="rounded-xl p-3 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] text-xs">
                <strong>{updateResult.status.toUpperCase()}:</strong> {updateResult.message}
              </div>
            )}
          </div>
        </LiquidCard>

        {/* Storage & Mobile LAN Access */}
        <div className="space-y-5">
          <LiquidCard className="p-6 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[var(--kh-accent)]" />
              {language === "vi" ? "Lưu trữ ổ đĩa" : "Storage Available"}
            </h2>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--kh-text-secondary)]">
                  {language === "vi" ? "Dung lượng trống trên ổ đĩa:" : "Free Disk Space:"}
                </span>
                <strong className="font-mono-tech text-emerald-500">
                  {formatBytes(info.storage.disk_free_bytes)}
                </strong>
              </div>
              <LiquidProgressBar value={diskUsedPct} />
              <div className="flex justify-between text-[11px] text-[var(--kh-text-muted)] font-mono-tech">
                <span>Used: {formatBytes(info.storage.disk_used_bytes)}</span>
                <span>Total: {formatBytes(info.storage.disk_total_bytes)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--kh-border)] text-xs">
              <div className="rounded-xl p-3 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]">
                <div className="text-[11px] text-[var(--kh-text-muted)]">Downloads Folder</div>
                <div className="mt-1 font-bold font-mono-tech">
                  {formatBytes(info.storage.downloads_size_bytes)} ({info.storage.downloads_file_count} files)
                </div>
              </div>
              <div className="rounded-xl p-3 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]">
                <div className="text-[11px] text-[var(--kh-text-muted)]">Temp Cache</div>
                <div className="mt-1 font-bold font-mono-tech">
                  {formatBytes(info.storage.temp_size_bytes)}
                </div>
              </div>
            </div>

            <div className="text-[11px] font-mono-tech text-[var(--kh-text-muted)] break-all">
              {info.storage.downloads_dir}
            </div>
          </LiquidCard>

          <LiquidCard className="p-6 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--kh-accent)]" />
              {language === "vi" ? "Địa chỉ truy cập PC & Điện thoại LAN" : "PC & Mobile LAN Access"}
            </h2>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              {info.lan_web_urls[0] && <QrCodeBox value={info.lan_web_urls[0]} size={126} />}
              <div className="flex-1 space-y-2 text-xs w-full">
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]">
                  <span className="text-[var(--kh-text-muted)]">PC Web:</span>
                  <code className="font-mono-tech text-[var(--kh-accent)]">{info.local_web_url}</code>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]">
                  <span className="text-[var(--kh-text-muted)]">PC API:</span>
                  <code className="font-mono-tech">{info.local_api_url}</code>
                </div>
                {info.lan_web_urls.map((u) => (
                  <div
                    key={u}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--kh-chip-bg)] border border-[var(--kh-border)]"
                  >
                    <span className="text-[var(--kh-text-muted)]">LAN Wi-Fi:</span>
                    <code className="font-mono-tech text-emerald-500">{u}</code>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl p-3 bg-[var(--kh-hover)] text-[11px] text-[var(--kh-text-secondary)] flex items-start gap-2 leading-relaxed">
              <Info className="w-4 h-4 text-[var(--kh-accent)] shrink-0 mt-0.5" />
              <span>{info.pwa_https_notice}</span>
            </div>
          </LiquidCard>
        </div>
      </div>
    </div>
  );
}

function StatusCard({
  title,
  value,
  badge,
  ok,
}: {
  title: string;
  value: string;
  badge: string;
  ok: boolean;
}) {
  return (
    <LiquidCard className="p-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--kh-text-muted)]">{title}</span>
        <LiquidBadge tone={ok ? "success" : "danger"} className="uppercase text-[10px]">
          {ok ? <CheckCircle2 className="w-3 h-3" /> : <Server className="w-3 h-3" />}
          {badge}
        </LiquidBadge>
      </div>
      <div className="text-base font-bold text-[var(--kh-text-primary)]">{value}</div>
    </LiquidCard>
  );
}

function VersionRow({
  label,
  value,
  path,
}: {
  label: string;
  value: string | null;
  path?: string | null;
}) {
  return (
    <div className="py-2.5 space-y-0.5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[var(--kh-text-primary)]">{label}</span>
        <span className="font-mono-tech text-[var(--kh-text-secondary)] truncate max-w-[70%] text-right">
          {value || "N/A"}
        </span>
      </div>
      {path && (
        <div className="text-[10px] font-mono-tech text-[var(--kh-text-muted)] truncate">
          {path}
        </div>
      )}
    </div>
  );
}
