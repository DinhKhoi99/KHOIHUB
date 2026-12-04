"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  Download,
  ExternalLink,
  FolderOpen,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { KHOIHUB_ROUTES } from "@khoihub/config";
import {
  formatBytes,
  formatDateTime,
  formatFps,
  formatResolutionLabel,
} from "@khoihub/shared";
import { LiquidBadge, LiquidButton, LiquidCard } from "@khoihub/ui";
import { useKhoihub } from "@/hooks/useKhoihub";
import { khoihubApi } from "@/services/api";
import type { DownloadJob } from "@/types/api";

export default function HistoryPage() {
  const router = useRouter();
  const { language, authStatus, pushToast, refreshJobs, upsertJob } = useKhoihub();
  const [items, setItems] = useState<DownloadJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [clearing, setClearing] = useState(false);

  const isLocalClient = authStatus?.is_local_client ?? true;

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await khoihubApi.getHistory({
        search: search.trim() || undefined,
        platform: platform === "all" ? undefined : platform,
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      setItems(res.items);
    } catch (err) {
      pushToast({
        tone: "error",
        title: language === "vi" ? "Không tải được lịch sử" : "Failed to load history",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [language, platform, pushToast, search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(loadHistory, 180);
    return () => window.clearTimeout(timer);
  }, [loadHistory]);

  const handleRedownload = async (item: DownloadJob) => {
    try {
      const newJob = await khoihubApi.createDownload({
        url: item.url,
        quality_mode: (item.quality_mode as "MAX_QUALITY") || "MAX_QUALITY",
        container: (item.requested_container as "auto") || "auto",
        preserve_original_streams: item.preserve_original_streams,
      });
      upsertJob(newJob);
      pushToast({
        tone: "success",
        title: language === "vi" ? "Đang tải lại video" : "Re-download started",
        description: item.title,
      });
      router.push(KHOIHUB_ROUTES.streamManager);
    } catch (err) {
      pushToast({
        tone: "error",
        title: language === "vi" ? "Không thể tải lại" : "Re-download failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await khoihubApi.deleteDownload(id, false);
      setItems((prev) => prev.filter((item) => item.id !== id));
      await refreshJobs();
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  };

  const handleClearHistory = async () => {
    const ok = window.confirm(
      language === "vi"
        ? "Xóa toàn bộ lịch sử các tác vụ đã kết thúc? (Các file video đã lưu trong ổ D sẽ vẫn được giữ nguyên)."
        : "Clear all finished history records? (Saved video files on disk will be kept)."
    );
    if (!ok) return;
    setClearing(true);
    try {
      const res = await khoihubApi.clearHistory(false);
      await loadHistory();
      await refreshJobs();
      pushToast({
        tone: "success",
        title: language === "vi" ? "Đã dọn sạch lịch sử" : "History Cleared",
        description: `${res.cleared} ${language === "vi" ? "mục đã xóa" : "entries removed"}`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Clear failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      <LiquidCard elevated className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <LiquidBadge tone="accent">
            <Clock className="w-3 h-3" />
            DOWNLOAD HISTORY
          </LiquidBadge>
          <h1 className="text-2xl font-bold text-[var(--kh-text-primary)]">
            {language === "vi" ? "Lịch sử tải xuống" : "Download History"}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kh-text-secondary)]">
            {language === "vi"
              ? "Tìm kiếm, lọc theo nền tảng, tải lại khi nguồn còn khả dụng hoặc tải file về thiết bị."
              : "Search, filter by platform or status, re-download available sources, or download saved files."}
          </p>
        </div>
        <LiquidButton
          variant="danger"
          size="sm"
          onClick={handleClearHistory}
          disabled={clearing || items.length === 0}
        >
          <Trash2 className="w-4 h-4" />
          <span>{language === "vi" ? "Xóa lịch sử" : "Clear History"}</span>
        </LiquidButton>
      </LiquidCard>

      {/* Search & Filter Bar */}
      <LiquidCard className="p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--kh-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              language === "vi"
                ? "Tìm theo tên video, kênh hoặc URL..."
                : "Search by video title, channel, or URL..."
            }
            className="w-full h-10 pl-10 pr-4 rounded-full liquid-input text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="h-10 px-3.5 rounded-full liquid-input text-xs font-medium cursor-pointer"
          >
            <option value="all">{language === "vi" ? "Mọi nền tảng" : "All Platforms"}</option>
            <option value="youtube">YouTube</option>
            <option value="facebook">Facebook</option>
            <option value="tiktok">TikTok</option>
          </select>

          <select
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3.5 rounded-full liquid-input text-xs font-medium cursor-pointer"
          >
            <option value="all">{language === "vi" ? "Mọi trạng thái" : "All Statuses"}</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="downloading">Downloading</option>
          </select>
        </div>
      </LiquidCard>

      {/* History List */}
      {loading ? (
        <LiquidCard className="p-10 text-center text-sm text-[var(--kh-text-muted)]">
          {language === "vi" ? "Đang tải lịch sử..." : "Loading history..."}
        </LiquidCard>
      ) : items.length === 0 ? (
        <LiquidCard className="p-10 text-center space-y-2">
          <p className="text-sm font-semibold">
            {language === "vi" ? "Chưa có dữ liệu lịch sử phù hợp" : "No matching history entries"}
          </p>
          <p className="text-xs text-[var(--kh-text-muted)]">
            {language === "vi"
              ? "Mọi video bạn tải bằng KHOIHUB STREAM sẽ xuất hiện tại đây."
              : "Every video you download via KHOIHUB STREAM is tracked here."}
          </p>
        </LiquidCard>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <LiquidCard key={item.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="w-28 aspect-video rounded-xl overflow-hidden bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] shrink-0">
                  {item.thumbnail_url ? (
                    <img
                      src={item.thumbnail_url}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--kh-text-muted)]">
                      N/A
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <LiquidBadge
                      tone={
                        item.status === "completed"
                          ? "success"
                          : item.status === "failed"
                          ? "danger"
                          : "neutral"
                      }
                      className="uppercase text-[10px]"
                    >
                      {item.status}
                    </LiquidBadge>
                    <LiquidBadge tone="accent" className="uppercase text-[10px]">
                      {item.platform}
                    </LiquidBadge>
                    <LiquidBadge tone="neutral">
                      {formatResolutionLabel(item.resolution, item.height)}
                    </LiquidBadge>
                    <LiquidBadge tone="neutral">{formatFps(item.fps)}</LiquidBadge>
                    <LiquidBadge tone="neutral">
                      {formatBytes(item.file_size_bytes ?? item.total_bytes)}
                    </LiquidBadge>
                  </div>

                  <h3 className="text-sm font-bold text-[var(--kh-text-primary)] line-clamp-1">
                    {item.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--kh-text-muted)]">
                    <span>{formatDateTime(item.created_at, language)}</span>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--kh-accent)] hover:underline max-w-[260px] truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{item.url}</span>
                    </a>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.status === "completed" && item.file_exists && (
                  <LiquidButton
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      khoihubApi.triggerFileDownload(
                        item.id,
                        item.output_filename,
                        Boolean(authStatus?.auth_required)
                      )
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{language === "vi" ? "Tải về" : "Save"}</span>
                  </LiquidButton>
                )}
                {item.status === "completed" && item.file_exists && isLocalClient && (
                  <LiquidButton
                    variant="glass"
                    size="sm"
                    onClick={() => khoihubApi.openDownloadFolder(item.id).catch(() => {})}
                    title={language === "vi" ? "Mở thư mục" : "Open Folder"}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </LiquidButton>
                )}
                <LiquidButton
                  variant="glass"
                  size="sm"
                  onClick={() => handleRedownload(item)}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{language === "vi" ? "Tải lại" : "Re-download"}</span>
                </LiquidButton>
                <LiquidButton
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteEntry(item.id)}
                  aria-label="Delete history entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </LiquidButton>
              </div>
            </LiquidCard>
          ))}
        </div>
      )}
    </div>
  );
}
