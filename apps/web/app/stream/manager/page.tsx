"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Download,
  PlaySquare,
  Radio,
  RefreshCw,
} from "lucide-react";
import { KHOIHUB_ROUTES } from "@khoihub/config";
import { cn, LiquidBadge, LiquidButton, LiquidCard } from "@khoihub/ui";
import { JobCard } from "@/components/stream/JobCard";
import { useKhoihub } from "@/hooks/useKhoihub";

type FilterTab = "all" | "active" | "completed" | "failed" | "cancelled";
const ACTIVE_STATES = new Set(["queued", "analyzing", "downloading", "merging", "verifying"]);

export default function DownloadManagerPage() {
  const { language, jobs, activeJobs, settings, sseConnected, refreshJobs } = useKhoihub();
  const [filter, setFilter] = useState<FilterTab>("all");
  const [refreshing, setRefreshing] = useState(false);

  const filteredJobs = useMemo(() => {
    switch (filter) {
      case "active":
        return jobs.filter((j) => ACTIVE_STATES.has(j.status));
      case "completed":
        return jobs.filter((j) => j.status === "completed");
      case "failed":
        return jobs.filter((j) => j.status === "failed");
      case "cancelled":
        return jobs.filter((j) => j.status === "cancelled");
      default:
        return jobs;
    }
  }, [filter, jobs]);

  const counts = useMemo(
    () => ({
      all: jobs.length,
      active: activeJobs.length,
      completed: jobs.filter((j) => j.status === "completed").length,
      failed: jobs.filter((j) => j.status === "failed").length,
      cancelled: jobs.filter((j) => j.status === "cancelled").length,
    }),
    [activeJobs.length, jobs]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshJobs();
    } finally {
      setRefreshing(false);
    }
  };

  const tabs: { id: FilterTab; labelVi: string; labelEn: string }[] = [
    { id: "all", labelVi: "Tất cả", labelEn: "All" },
    { id: "active", labelVi: "Đang xử lý", labelEn: "Active" },
    { id: "completed", labelVi: "Hoàn tất", labelEn: "Completed" },
    { id: "failed", labelVi: "Lỗi", labelEn: "Failed" },
    { id: "cancelled", labelVi: "Đã hủy", labelEn: "Cancelled" },
  ];

  return (
    <div className="space-y-6">
      <LiquidCard elevated className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <LiquidBadge tone="accent">
              <Download className="w-3 h-3" />
              DOWNLOAD MANAGER
            </LiquidBadge>
            <LiquidBadge tone={sseConnected ? "success" : "warning"}>
              <Radio className="w-3 h-3" />
              {sseConnected ? "Live SSE" : "Reconnecting..."}
            </LiquidBadge>
            <LiquidBadge tone="neutral">
              <Activity className="w-3 h-3" />
              {language === "vi" ? "Tối đa song song:" : "Max concurrent:"}{" "}
              {settings?.max_concurrent_downloads ?? 2}
            </LiquidBadge>
          </div>
          <h1 className="text-2xl font-bold text-[var(--kh-text-primary)]">
            {language === "vi" ? "Quản lý tác vụ tải xuống" : "Download Task Manager"}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kh-text-secondary)]">
            {language === "vi"
              ? "Theo dõi tốc độ thực, tiến trình ghép luồng FFmpeg và xác minh FFprobe theo thời gian thực."
              : "Monitor live speeds, FFmpeg stream-copy merges, and FFprobe verifications in real time."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <LiquidButton variant="glass" size="sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
            <span>{language === "vi" ? "Làm mới" : "Refresh"}</span>
          </LiquidButton>
          <Link href={KHOIHUB_ROUTES.stream}>
            <LiquidButton variant="primary" size="sm">
              <PlaySquare className="w-4 h-4" />
              <span>{language === "vi" ? "Tải video mới" : "New Download"}</span>
            </LiquidButton>
          </Link>
        </div>
      </LiquidCard>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer border inline-flex items-center gap-2",
                active
                  ? "liquid-btn-primary text-white border-blue-300/40"
                  : "liquid-pill-subtle text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)]"
              )}
            >
              <span>{language === "vi" ? tab.labelVi : tab.labelEn}</span>
              <span
                className={cn(
                  "px-1.5 py-0.2 rounded-full text-[10px] font-mono-tech",
                  active ? "bg-white/20 text-white" : "bg-[var(--kh-hover)] text-[var(--kh-text-muted)]"
                )}
              >
                {counts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Job List */}
      {filteredJobs.length === 0 ? (
        <LiquidCard className="p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-500/12 border border-blue-400/25 flex items-center justify-center text-[var(--kh-accent)]">
            <Download className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">
              {language === "vi" ? "Không có tác vụ nào trong mục này" : "No tasks in this view"}
            </h2>
            <p className="text-xs text-[var(--kh-text-muted)]">
              {language === "vi"
                ? "Dán link YouTube, Facebook hoặc TikTok tại KHOIHUB STREAM để bắt đầu."
                : "Paste a YouTube, Facebook, or TikTok link in KHOIHUB STREAM to get started."}
            </p>
          </div>
          <div>
            <Link href={KHOIHUB_ROUTES.stream}>
              <LiquidButton variant="primary" size="sm">
                <PlaySquare className="w-4 h-4" />
                <span>{language === "vi" ? "Mở KHOIHUB STREAM" : "Open KHOIHUB STREAM"}</span>
              </LiquidButton>
            </Link>
          </div>
        </LiquidCard>
      ) : (
        <div className="space-y-4">
          {filteredJobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      )}
    </div>
  );
}
