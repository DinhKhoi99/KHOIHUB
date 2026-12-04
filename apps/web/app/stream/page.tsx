"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ClipboardPaste,
  Clock,
  Download,
  ExternalLink,
  Info,
  Loader2,
  PlaySquare,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { KHOIHUB_ROUTES } from "@khoihub/config";
import {
  detectPlatformFromUrl,
  formatDuration,
  formatFps,
  formatResolutionLabel,
  isValidSupportedUrl,
} from "@khoihub/shared";
import { LiquidBadge, LiquidButton, LiquidCard } from "@khoihub/ui";
import { QualitySelector } from "@/components/stream/QualitySelector";
import { JobCard } from "@/components/stream/JobCard";
import { useKhoihub } from "@/hooks/useKhoihub";
import { khoihubApi } from "@/services/api";
import type { AnalyzeResponse, ContainerChoice, QualityMode } from "@/types/api";

export default function StreamPage() {
  const { language, t, settings, jobs, upsertJob, pushToast, recordRecentApp } = useKhoihub();

  const [urlInput, setUrlInput] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);

  const [selectedMode, setSelectedMode] = useState<QualityMode>("MAX_QUALITY");
  const [manualVideoId, setManualVideoId] = useState<string | null>(null);
  const [manualAudioId, setManualAudioId] = useState<string | null>(null);
  const [container, setContainer] = useState<ContainerChoice>("auto");

  const [startingDownload, setStartingDownload] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);

  useEffect(() => {
    recordRecentApp("stream");
  }, [recordRecentApp]);

  useEffect(() => {
    if (settings) {
      setSelectedMode(settings.default_quality);
      setContainer(settings.default_container);
    }
  }, [settings]);

  const detectedPlatform = useMemo(() => detectPlatformFromUrl(urlInput), [urlInput]);
  const currentJob = useMemo(
    () => (currentJobId ? jobs.find((j) => j.id === currentJobId) || null : null),
    [currentJobId, jobs]
  );

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrlInput(text.trim());
        setAnalyzeError(null);
      }
    } catch {
      pushToast({
        tone: "warning",
        title: language === "vi" ? "Không thể đọc Clipboard" : "Clipboard access blocked",
        description:
          language === "vi"
            ? "Hãy dán trực tiếp bằng Ctrl+V hoặc chạm giữ vào ô nhập."
            : "Paste directly with Ctrl+V or long-press the input field.",
      });
    }
  };

  const handleClear = () => {
    setUrlInput("");
    setAnalyzeError(null);
    setAnalysis(null);
    setCurrentJobId(null);
  };

  const handleAnalyze = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) return;
    if (!isValidSupportedUrl(cleaned)) {
      setAnalyzeError(
        language === "vi"
          ? "Vui lòng nhập liên kết hợp lệ từ YouTube, Facebook hoặc TikTok (bắt đầu bằng http:// hoặc https://)."
          : "Please enter a valid YouTube, Facebook, or TikTok URL starting with http:// or https://."
      );
      return;
    }

    setAnalyzing(true);
    setAnalyzeError(null);
    setAnalysis(null);
    try {
      const result = await khoihubApi.analyzeUrl(cleaned);
      setAnalysis(result);
      const defaultRec = result.recommendations[selectedMode] || result.recommendations.MAX_QUALITY;
      setManualVideoId(
        defaultRec?.video_format_id ||
          result.video_formats[0]?.format_id ||
          result.muxed_formats[0]?.format_id ||
          null
      );
      setManualAudioId(
        defaultRec?.audio_format_id || result.audio_formats[0]?.format_id || null
      );
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : "Failed to analyze video URL.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDownloadNow = async () => {
    if (!analysis) return;
    setStartingDownload(true);
    try {
      const job = await khoihubApi.createDownload({
        url: analysis.url,
        video_id: analysis.video_id,
        quality_mode: selectedMode,
        video_format_id: selectedMode === "MANUAL" ? manualVideoId : undefined,
        audio_format_id: selectedMode === "MANUAL" ? manualAudioId : undefined,
        container,
        preserve_original_streams: settings?.preserve_original_streams ?? true,
      });
      upsertJob(job);
      setCurrentJobId(job.id);
      pushToast({
        tone: "success",
        title: language === "vi" ? "Đã bắt đầu tải video" : "Download Started",
        description: `${job.title} (${job.resolution || job.quality_mode})`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: language === "vi" ? "Không thể khởi tạo tác vụ" : "Failed to start download",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setStartingDownload(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner + Large Central URL Input */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <LiquidCard elevated className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <LiquidBadge tone="accent" className="whitespace-nowrap">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  KHOIHUB STREAM
                </LiquidBadge>
                <LiquidBadge tone="neutral" className="whitespace-nowrap">
                  YouTube • Facebook • TikTok
                </LiquidBadge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--kh-text-primary)]">
                {language === "vi"
                  ? "Trình tải video chất lượng tối đa"
                  : "Ultimate Lossless-Copy Video Downloader"}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--kh-text-secondary)]">
                {language === "vi"
                  ? "Phân tích toàn bộ luồng video & audio thực tế (lên tới 4K/8K, 60/120 FPS, HDR) và ghép không chuyển mã bằng FFmpeg."
                  : "Inspect every real stream up to 4K/8K, high FPS, and HDR—muxed cleanly via FFmpeg stream copy."}
              </p>
            </div>
            <Link href={KHOIHUB_ROUTES.streamManager}>
              <LiquidButton variant="glass" size="sm">
                <Download className="w-4 h-4" />
                <span>{t.manager}</span>
              </LiquidButton>
            </Link>
          </div>

          {/* Central URL Input Form */}
          <form onSubmit={handleAnalyze} className="space-y-3">
            <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-[var(--kh-text-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (analyzeError) setAnalyzeError(null);
                  }}
                  placeholder="Paste your YouTube, Facebook or TikTok link..."
                  aria-label="Video URL"
                  className={`w-full h-14 pl-12 ${urlInput ? "pr-28" : "pr-4"} rounded-full liquid-input text-sm sm:text-base`}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  {detectedPlatform && (
                    <LiquidBadge tone="accent" className="uppercase text-[10px]">
                      {detectedPlatform}
                    </LiquidBadge>
                  )}
                  {urlInput && (
                    <button
                      type="button"
                      onClick={handleClear}
                      aria-label={t.clear}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--kh-text-muted)] hover:text-[var(--kh-text-primary)] hover:bg-[var(--kh-hover)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <LiquidButton
                  type="button"
                  variant="glass"
                  onClick={handlePaste}
                  className="shrink-0 h-14 px-5 whitespace-nowrap"
                >
                  <ClipboardPaste className="w-4 h-4 shrink-0" />
                  <span>{t.paste}</span>
                </LiquidButton>
                <LiquidButton
                  type="submit"
                  variant="primary"
                  disabled={analyzing || !urlInput.trim()}
                  className="flex-1 sm:flex-none h-14 px-6 whitespace-nowrap"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.analyzing}</span>
                    </>
                  ) : (
                    <>
                      <PlaySquare className="w-4 h-4" />
                      <span>{t.analyzeVideo}</span>
                    </>
                  )}
                </LiquidButton>
              </div>
            </div>

            {analyzeError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl p-3.5 bg-rose-500/12 border border-rose-400/35 text-xs sm:text-sm text-rose-600 dark:text-rose-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{analyzeError}</span>
              </div>
            )}
          </form>
        </LiquidCard>
      </motion.section>

      {/* Video Preview + Quality Selection + DOWNLOAD NOW */}
      {analysis && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Video Preview Card */}
          <LiquidCard className="p-5 sm:p-6">
            <div className="flex flex-col md:flex-row gap-5">
              <div className="w-full md:w-80 aspect-video rounded-2xl overflow-hidden bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] shrink-0 relative">
                {analysis.thumbnail_url ? (
                  <img
                    src={analysis.thumbnail_url}
                    alt={analysis.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-[var(--kh-text-muted)]">
                    No Thumbnail
                  </div>
                )}
                {analysis.duration !== null && (
                  <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono-tech font-semibold bg-black/75 text-white backdrop-blur-md">
                    {formatDuration(analysis.duration)}
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <LiquidBadge tone="accent" className="uppercase">
                      {analysis.platform}
                    </LiquidBadge>
                    <LiquidBadge tone="neutral">
                      Peak: {formatResolutionLabel(analysis.max_resolution)}
                    </LiquidBadge>
                    <LiquidBadge tone="neutral">Peak: {formatFps(analysis.max_fps)}</LiquidBadge>
                    {analysis.has_hdr && <LiquidBadge tone="hdr">HDR Available</LiquidBadge>}
                    <LiquidBadge tone="neutral">
                      {analysis.formats.length}{" "}
                      {language === "vi" ? "luồng khả dụng" : "streams found"}
                    </LiquidBadge>
                  </div>

                  <h2 className="text-lg sm:text-xl font-bold text-[var(--kh-text-primary)] leading-snug">
                    {analysis.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--kh-text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[var(--kh-text-muted)]" />
                      {analysis.channel || "N/A"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[var(--kh-text-muted)]" />
                      {formatDuration(analysis.duration)}
                    </span>
                    <a
                      href={analysis.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--kh-accent)] hover:underline"
                    >
                      <span>{language === "vi" ? "Mở nguồn" : "Open Source"}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Quality Transparency Notice */}
                <div className="rounded-2xl p-3 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] flex items-start gap-2 text-[11px] text-[var(--kh-text-secondary)] leading-relaxed">
                  <Info className="w-4 h-4 text-[var(--kh-accent)] shrink-0 mt-0.5" />
                  <span>{analysis.source_quality_notice}</span>
                </div>
              </div>
            </div>
          </LiquidCard>

          {/* 5-Tab Quality Selection Engine */}
          <QualitySelector
            analysis={analysis}
            selectedMode={selectedMode}
            onSelectMode={setSelectedMode}
            manualVideoId={manualVideoId}
            manualAudioId={manualAudioId}
            onSelectManualVideo={setManualVideoId}
            onSelectManualAudio={setManualAudioId}
            container={container}
            onSelectContainer={setContainer}
            showAdvancedMetadata={settings?.show_advanced_metadata ?? true}
            language={language}
          />

          {/* Prominent DOWNLOAD NOW CTA */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-[26px] liquid-glass-elevated liquid-glass">
            <div className="text-center sm:text-left">
              <div className="text-sm font-bold text-[var(--kh-text-primary)]">
                {language === "vi"
                  ? "Sẵn sàng tải xuống chất lượng tối đa"
                  : "Ready to Download with Stream Preservation"}
              </div>
              <div className="text-xs text-[var(--kh-text-muted)] mt-0.5">
                {language === "vi"
                  ? "Không re-encode • Kiểm tra hậu kỳ bằng FFprobe • Lưu vào D:\\app\\TienLoi\\KHOIHUB\\storage\\downloads"
                  : "No re-encoding • FFprobe verified • Saved to D:\\app\\TienLoi\\KHOIHUB\\storage\\downloads"}
              </div>
            </div>
            <LiquidButton
              variant="primary"
              size="lg"
              onClick={handleDownloadNow}
              disabled={startingDownload}
              className="w-full sm:w-auto min-w-[240px]"
            >
              {startingDownload ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{t.startingDownload}</span>
                </>
              ) : (
                <>
                  <Download className="w-5 h-5" />
                  <span>{t.downloadNow}</span>
                </>
              )}
            </LiquidButton>
          </div>
        </motion.div>
      )}

      {/* Live Task Progress / Completed Card */}
      {currentJob && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--kh-text-secondary)]">
              {language === "vi" ? "Tiến trình tác vụ hiện tại" : "Current Download Task"}
            </h2>
            <Link
              href={KHOIHUB_ROUTES.streamManager}
              className="text-xs font-medium text-[var(--kh-accent)] hover:underline"
            >
              {language === "vi" ? "Xem tất cả trong Quản lý tải →" : "View all in Download Manager →"}
            </Link>
          </div>
          <JobCard job={currentJob} />
        </section>
      )}
    </div>
  );
}
