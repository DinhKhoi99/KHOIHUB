"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  formatBytes,
  formatDateTime,
  formatEta,
  formatFps,
  formatResolutionLabel,
  formatSpeed,
} from "@khoihub/shared";
import {
  LiquidBadge,
  LiquidButton,
  LiquidCard,
  LiquidProgressBar,
} from "@khoihub/ui";
import { useKhoihub } from "@/hooks/useKhoihub";
import { khoihubApi } from "@/services/api";
import type { DownloadJob } from "@/types/api";

interface JobCardProps {
  job: DownloadJob;
  onUpdated?: () => void;
}

const ACTIVE_STATES = new Set(["queued", "analyzing", "downloading", "merging", "verifying"]);

function statusTone(status: DownloadJob["status"]) {
  switch (status) {
    case "completed":
      return "success" as const;
    case "failed":
      return "danger" as const;
    case "cancelled":
      return "warning" as const;
    case "downloading":
    case "merging":
    case "verifying":
      return "accent" as const;
    default:
      return "neutral" as const;
  }
}

export function JobCard({ job, onUpdated }: JobCardProps) {
  const { language, authStatus, pushToast, refreshJobs, upsertJob } = useKhoihub();
  const [busy, setBusy] = useState<string | null>(null);

  const isActive = ACTIVE_STATES.has(job.status);
  const isLocalClient = authStatus?.is_local_client ?? true;

  const handleCancel = async () => {
    setBusy("cancel");
    try {
      const updated = await khoihubApi.cancelDownload(job.id);
      upsertJob(updated);
      pushToast({
        tone: "warning",
        title: language === "vi" ? "Đã hủy tác vụ" : "Task Cancelled",
        description: job.title,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Cancel failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRetry = async () => {
    setBusy("retry");
    try {
      const updated = await khoihubApi.retryDownload(job.id);
      upsertJob(updated);
      pushToast({
        tone: "info",
        title: language === "vi" ? "Đã đưa vào hàng đợi lại" : "Job Re-queued",
        description: job.title,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Retry failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (deleteFile: boolean) => {
    setBusy("delete");
    try {
      await khoihubApi.deleteDownload(job.id, deleteFile);
      await refreshJobs();
      onUpdated?.();
      pushToast({
        tone: "info",
        title: language === "vi" ? "Đã xóa tác vụ" : "Task Removed",
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleOpenFolder = async () => {
    setBusy("open");
    try {
      await khoihubApi.openDownloadFolder(job.id);
    } catch (err) {
      pushToast({
        tone: "error",
        title: language === "vi" ? "Không mở được thư mục" : "Cannot open folder",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <LiquidCard className="p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Thumbnail */}
        <div className="w-full sm:w-44 aspect-video rounded-2xl overflow-hidden bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] shrink-0 relative">
          {job.thumbnail_url ? (
            <img
              src={job.thumbnail_url}
              alt={job.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[var(--kh-text-muted)] text-xs">
              No Preview
            </div>
          )}
          <div className="absolute top-2 left-2">
            <LiquidBadge tone={statusTone(job.status)} className="uppercase text-[10px]">
              {isActive && <Loader2 className="w-3 h-3 animate-spin" />}
              {job.status}
            </LiquidBadge>
          </div>
          {job.resolved_container && (
            <div className="absolute bottom-2 right-2">
              <LiquidBadge tone="neutral" className="uppercase text-[10px]">
                {job.resolved_container}
              </LiquidBadge>
            </div>
          )}
        </div>

        {/* Info & Live Progress */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[var(--kh-text-primary)] line-clamp-2">
                {job.title}
              </h3>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--kh-text-muted)]">
                <span className="uppercase font-semibold text-[var(--kh-accent)]">
                  {job.platform}
                </span>
                <span>•</span>
                <span className="font-mono-tech">#{job.id.slice(0, 8)}</span>
                <span>•</span>
                <span>{job.quality_mode}</span>
                <span>•</span>
                <span>{formatDateTime(job.created_at, language)}</span>
              </div>
            </div>
          </div>

          {/* Technical Badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            <LiquidBadge tone="neutral">
              {formatResolutionLabel(job.resolution, job.height)}
            </LiquidBadge>
            <LiquidBadge tone="neutral">{formatFps(job.fps)}</LiquidBadge>
            {job.video_codec && (
              <LiquidBadge tone="neutral" className="font-mono-tech">
                {job.video_codec}
              </LiquidBadge>
            )}
            {job.audio_codec && (
              <LiquidBadge tone="neutral" className="font-mono-tech">
                {job.audio_codec}
              </LiquidBadge>
            )}
            {job.dynamic_range && job.dynamic_range !== "SDR" && (
              <LiquidBadge tone="hdr">{job.dynamic_range}</LiquidBadge>
            )}
            {job.status === "completed" && job.verification_status && (
              <LiquidBadge tone="success">
                <ShieldCheck className="w-3 h-3" />
                {job.verification_status}
              </LiquidBadge>
            )}
          </div>

          {/* Live Real-Time Progress */}
          {isActive && (
            <div className="space-y-1.5 pt-1">
              <LiquidProgressBar
                value={job.progress_percent}
                indeterminate={
                  job.status === "analyzing" ||
                  job.status === "merging" ||
                  job.status === "verifying"
                }
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--kh-text-secondary)]">
                <span className="font-mono-tech font-semibold text-[var(--kh-accent)]">
                  {job.progress_percent.toFixed(1)}%
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--kh-text-muted)]">
                  {job.status === "downloading" && (
                    <>
                      <span>{formatSpeed(job.speed_bytes_per_sec)}</span>
                      <span>
                        {formatBytes(job.downloaded_bytes)} / {formatBytes(job.total_bytes)}
                      </span>
                      <span>ETA: {formatEta(job.eta_seconds)}</span>
                    </>
                  )}
                  {job.status === "merging" && (
                    <span>{job.merge_status || "Merging streams via FFmpeg (-c copy)..."}</span>
                  )}
                  {job.status === "verifying" && (
                    <span>{job.verification_status || "Verifying output with FFprobe..."}</span>
                  )}
                  {job.status === "queued" && (
                    <span>
                      {language === "vi" ? "Đang chờ lượt xử lý..." : "Waiting in queue..."}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Completed File Details */}
          {job.status === "completed" && (
            <div className="rounded-xl p-3 bg-emerald-500/8 border border-emerald-400/25 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="truncate">{job.output_filename || "Completed"}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--kh-text-secondary)]">
                <span>
                  {language === "vi" ? "Dung lượng thực:" : "Verified size:"}{" "}
                  <strong>{formatBytes(job.file_size_bytes)}</strong>
                </span>
                {isLocalClient && job.output_path && (
                  <span className="truncate max-w-full font-mono-tech text-[10px] text-[var(--kh-text-muted)]">
                    {job.output_path}
                  </span>
                )}
              </div>
              {!isLocalClient && (
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--kh-text-muted)] pt-0.5">
                  <Smartphone className="w-3.5 h-3.5 text-[var(--kh-accent)] shrink-0" />
                  <span>
                    {language === "vi"
                      ? "Nhấn Tải về thiết bị để lưu vào Tệp/Downloads trên điện thoại (iOS: chọn Lưu vào Tệp hoặc Chia sẻ sang Ảnh)."
                      : "Tap Download to Device to save to mobile Downloads/Files (iOS: Save to Files or Share to Photos)."}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Error Details */}
          {job.status === "failed" && job.error_message && (
            <div className="rounded-xl p-3 bg-rose-500/10 border border-rose-400/30 text-xs text-rose-600 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold uppercase text-[10px] mr-1.5">
                  [{job.error_stage || "error"}]
                </span>
                <span className="break-words">{job.error_message}</span>
              </div>
            </div>
          )}

          {/* Action Buttons (ZERO fake buttons) */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {job.status === "completed" && job.file_exists && (
              <LiquidButton
                variant="primary"
                size="sm"
                onClick={() =>
                  khoihubApi.triggerFileDownload(
                    job.id,
                    job.output_filename,
                    Boolean(authStatus?.auth_required)
                  )
                }
              >
                <Download className="w-3.5 h-3.5" />
                <span>{language === "vi" ? "Tải về thiết bị" : "Download to Device"}</span>
              </LiquidButton>
            )}

            {job.status === "completed" && job.file_exists && isLocalClient && (
              <LiquidButton
                variant="glass"
                size="sm"
                onClick={handleOpenFolder}
                disabled={busy !== null}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>{language === "vi" ? "Mở thư mục PC" : "Open File Location"}</span>
              </LiquidButton>
            )}

            {isActive && (
              <LiquidButton
                variant="danger"
                size="sm"
                onClick={handleCancel}
                disabled={busy !== null}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{language === "vi" ? "Hủy tải" : "Cancel"}</span>
              </LiquidButton>
            )}

            {(job.status === "failed" || job.status === "cancelled") && (
              <LiquidButton
                variant="glass"
                size="sm"
                onClick={handleRetry}
                disabled={busy !== null}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{language === "vi" ? "Thử lại" : "Retry"}</span>
              </LiquidButton>
            )}

            {!isActive && (
              <LiquidButton
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(false)}
                disabled={busy !== null}
                title={language === "vi" ? "Xóa khỏi danh sách (giữ file)" : "Remove entry (keep file)"}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{language === "vi" ? "Xóa mục" : "Remove"}</span>
              </LiquidButton>
            )}
          </div>
        </div>
      </div>
    </LiquidCard>
  );
}
