"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Film,
  Gauge,
  Info,
  Maximize2,
  Sliders,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  formatBitrate,
  formatBytes,
  formatFps,
  formatResolutionLabel,
} from "@khoihub/shared";
import { cn, LiquidBadge, LiquidCard } from "@khoihub/ui";
import type {
  AnalyzeResponse,
  ContainerChoice,
  FormatItem,
  QualityMode,
} from "@/types/api";

interface QualitySelectorProps {
  analysis: AnalyzeResponse;
  selectedMode: QualityMode;
  onSelectMode: (mode: QualityMode) => void;
  manualVideoId: string | null;
  manualAudioId: string | null;
  onSelectManualVideo: (id: string | null) => void;
  onSelectManualAudio: (id: string | null) => void;
  container: ContainerChoice;
  onSelectContainer: (c: ContainerChoice) => void;
  showAdvancedMetadata: boolean;
  language: "vi" | "en";
}

const MODE_TABS: {
  id: QualityMode;
  label: string;
  Icon: typeof Sparkles;
}[] = [
  { id: "MAX_QUALITY", label: "MAX QUALITY", Icon: Sparkles },
  { id: "MAX_RESOLUTION", label: "MAX RESOLUTION", Icon: Maximize2 },
  { id: "MAX_FPS", label: "MAX FPS", Icon: Gauge },
  { id: "BALANCED", label: "BALANCED", Icon: Cpu },
  { id: "MANUAL", label: "MANUAL", Icon: Sliders },
];

const CONTAINERS: { id: ContainerChoice; label: string; hint: string }[] = [
  { id: "auto", label: "Auto (Recommended)", hint: "MP4 if native, else MKV lossless" },
  { id: "mkv", label: "MKV (Universal Lossless)", hint: "Supports all codecs + HDR" },
  { id: "mp4", label: "MP4 (High Compatibility)", hint: "Best for H.264/HEVC/AV1 + AAC" },
  { id: "webm", label: "WebM (VP9/AV1 + Opus)", hint: "Open web container" },
];

function estimateManualSize(v?: FormatItem | null, a?: FormatItem | null): number | null {
  const vs = v ? v.filesize_bytes ?? v.filesize_approx_bytes : null;
  const as = a ? a.filesize_bytes ?? a.filesize_approx_bytes : null;
  if (vs && as) return vs + as;
  return vs || as || null;
}

export function QualitySelector({
  analysis,
  selectedMode,
  onSelectMode,
  manualVideoId,
  manualAudioId,
  onSelectManualVideo,
  onSelectManualAudio,
  container,
  onSelectContainer,
  showAdvancedMetadata,
  language,
}: QualitySelectorProps) {
  const activeRec = analysis.recommendations[selectedMode] || analysis.recommendations.MAX_QUALITY;

  const manualVideo = useMemo(
    () =>
      [...analysis.video_formats, ...analysis.muxed_formats].find(
        (f) => f.format_id === manualVideoId
      ) || null,
    [analysis.muxed_formats, analysis.video_formats, manualVideoId]
  );

  const manualAudio = useMemo(
    () => analysis.audio_formats.find((f) => f.format_id === manualAudioId) || null,
    [analysis.audio_formats, manualAudioId]
  );

  // Determine manual container compatibility hint
  const manualCompatWarning = useMemo(() => {
    if (selectedMode !== "MANUAL") return null;
    if (container === "auto" || container === "mkv") return null;
    const vc = (manualVideo?.vcodec || "").toLowerCase();
    const ac = (manualAudio?.acodec || manualVideo?.acodec || "").toLowerCase();
    if (container === "webm") {
      if ((vc && !vc.startsWith("vp") && !vc.startsWith("av01")) || (ac && !ac.startsWith("opus") && !ac.startsWith("vorbis"))) {
        return language === "vi"
          ? "Codec đã chọn không tương thích ghép trực tiếp vào WebM. Khi bật Bảo toàn luồng gốc, KHOIHUB sẽ tự chuyển sang MKV để không re-encode."
          : "Selected codecs cannot be stream-copied into WebM. With Preserve Original Streams enabled, KHOIHUB will automatically use MKV to prevent re-encoding.";
      }
    }
    if (container === "mp4") {
      if (vc.startsWith("vp09") || vc.startsWith("vp9") || ac.startsWith("opus")) {
        return language === "vi"
          ? "VP9/Opus trong MP4 vẫn có thể stream-copy nhưng một số trình phát iOS/QuickTime cũ có thể không tương thích. Nên chọn Auto hoặc MKV."
          : "VP9/Opus in MP4 can be stream-copied on modern FFmpeg, but older iOS/QuickTime players may prefer MKV or H.264+AAC.";
      }
    }
    return null;
  }, [container, language, manualAudio, manualVideo, selectedMode]);

  const summary =
    selectedMode === "MANUAL"
      ? {
          resolution: manualVideo?.resolution || (manualVideo?.height ? `${manualVideo.height}p` : "Audio Only"),
          height: manualVideo?.height,
          fps: manualVideo?.fps,
          vcodec: manualVideo?.vcodec || "N/A",
          acodec:
            manualVideo?.stream_type === "muxed"
              ? manualVideo.acodec || "N/A"
              : manualAudio?.acodec || "N/A",
          bitrate:
            (manualVideo?.vbr_kbps || manualVideo?.tbr_kbps || 0) +
              (manualVideo?.stream_type === "video_only" ? manualAudio?.abr_kbps || manualAudio?.tbr_kbps || 0 : 0) ||
            null,
          container: container.toUpperCase(),
          size: estimateManualSize(
            manualVideo,
            manualVideo?.stream_type === "video_only" ? manualAudio : null
          ),
          hdr: manualVideo?.hdr,
          dynamicRange: manualVideo?.dynamic_range,
          formatExpr:
            manualVideo && manualVideo.stream_type === "video_only" && manualAudio
              ? `${manualVideo.format_id}+${manualAudio.format_id}`
              : manualVideo?.format_id || manualAudio?.format_id || "N/A",
        }
      : {
          resolution: activeRec?.resolution || "N/A",
          height: activeRec?.height,
          fps: activeRec?.fps,
          vcodec: activeRec?.video_codec || "N/A",
          acodec: activeRec?.audio_codec || "N/A",
          bitrate: activeRec?.bitrate_kbps,
          container: (container === "auto" ? activeRec?.container || "mkv" : container).toUpperCase(),
          size: activeRec?.estimated_size_bytes,
          hdr: activeRec?.hdr,
          dynamicRange: activeRec?.dynamic_range,
          formatExpr: activeRec?.format_expression || "bv*+ba/b",
        };

  return (
    <LiquidCard className="p-5 sm:p-6 space-y-5">
      {/* Header & Mode Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--kh-text-primary)]">
              {language === "vi" ? "Chọn chế độ chất lượng" : "Quality Selection Engine"}
            </h2>
            <p className="text-xs text-[var(--kh-text-muted)]">
              {language === "vi"
                ? "Dữ liệu trích xuất trực tiếp từ luồng thực tế của nguồn — không tự tạo thông số."
                : "Computed strictly from real extracted platform streams — zero fabricated specs."}
            </p>
          </div>
          <LiquidBadge tone="success">
            <CheckCircle2 className="w-3 h-3" />
            FFmpeg Stream Copy (-c copy)
          </LiquidBadge>
        </div>

        {/* 5 Quality Mode Tabs */}
        <div
          role="tablist"
          aria-label="Quality selection modes"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
        >
          {MODE_TABS.map(({ id, label, Icon }) => {
            const active = selectedMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectMode(id)}
                className={cn(
                  "flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kh-accent)]",
                  active
                    ? "liquid-btn-primary text-white border-blue-300/50"
                    : "liquid-pill-subtle text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)] hover:border-[var(--kh-border-strong)]"
                )}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Stream Technical Summary */}
      <div className="rounded-[20px] p-4 bg-[var(--kh-chip-bg)] border border-[var(--kh-border)] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[var(--kh-text-primary)]">
              {activeRec?.label || selectedMode}
            </span>
            {summary.hdr && <LiquidBadge tone="hdr">{summary.dynamicRange || "HDR"}</LiquidBadge>}
            <LiquidBadge tone="accent">{summary.container}</LiquidBadge>
          </div>
          <span className="text-[11px] font-mono-tech text-[var(--kh-text-muted)]">
            Format: {summary.formatExpr}
          </span>
        </div>

        <p className="text-xs text-[var(--kh-text-secondary)]">
          {activeRec?.description}
        </p>

        {/* Technical Specs Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <SpecTile
            label={language === "vi" ? "Độ phân giải" : "Resolution"}
            value={formatResolutionLabel(summary.resolution, summary.height)}
          />
          <SpecTile label="FPS" value={formatFps(summary.fps)} />
          <SpecTile label="Video Codec" value={summary.vcodec || "N/A"} mono />
          <SpecTile label="Audio Codec" value={summary.acodec || "N/A"} mono />
          <SpecTile label="Bitrate" value={formatBitrate(summary.bitrate)} />
          <SpecTile
            label={language === "vi" ? "Dung lượng ước tính" : "Est. Size"}
            value={formatBytes(summary.size)}
          />
        </div>

        {/* Tradeoff / Container Explanations */}
        {selectedMode !== "MANUAL" && activeRec?.tradeoff_note && (
          <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{activeRec.tradeoff_note}</span>
          </div>
        )}
        {selectedMode !== "MANUAL" && activeRec?.compatibility_note && (
          <div className="flex items-start gap-2 text-xs text-[var(--kh-text-secondary)] bg-[var(--kh-hover)] rounded-xl px-3 py-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>{activeRec.compatibility_note}</span>
          </div>
        )}
        {manualCompatWarning && (
          <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{manualCompatWarning}</span>
          </div>
        )}
      </div>

      {/* Container Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs font-medium text-[var(--kh-text-secondary)]">
          {language === "vi" ? "Định dạng đóng gói (Container):" : "Output Container:"}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CONTAINERS.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.hint}
              onClick={() => onSelectContainer(item.id)}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer border",
                container === item.id
                  ? "bg-blue-500/20 border-blue-400/50 text-[var(--kh-accent)]"
                  : "bg-[var(--kh-chip-bg)] border-[var(--kh-border)] text-[var(--kh-text-muted)] hover:text-[var(--kh-text-primary)]"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* MANUAL FORMAT TABLE (Real Extracted Video & Audio Streams) */}
      {selectedMode === "MANUAL" && (
        <div className="space-y-5 pt-2 border-t border-[var(--kh-border)]">
          {/* Video Streams Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--kh-text-secondary)] flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-[var(--kh-accent)]" />
                {language === "vi" ? "Luồng Video thực tế" : "Available Video Streams"} (
                {analysis.video_formats.length + analysis.muxed_formats.length})
              </h3>
              {manualVideoId && (
                <button
                  type="button"
                  onClick={() => onSelectManualVideo(null)}
                  className="text-[11px] text-[var(--kh-text-muted)] hover:text-[var(--kh-accent)] cursor-pointer"
                >
                  {language === "vi" ? "Chỉ tải Audio" : "Audio only"}
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--kh-border)]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[var(--kh-chip-bg)] text-[11px] text-[var(--kh-text-muted)]">
                  <tr>
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Resolution</th>
                    <th className="py-2.5 px-3">FPS</th>
                    <th className="py-2.5 px-3">Codec</th>
                    <th className="py-2.5 px-3">Bitrate</th>
                    <th className="py-2.5 px-3">HDR / Bit</th>
                    <th className="py-2.5 px-3">Ext</th>
                    <th className="py-2.5 px-3 text-right">Est. Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--kh-border)]">
                  {[...analysis.video_formats, ...analysis.muxed_formats].map((fmt) => {
                    const selected = manualVideoId === fmt.format_id;
                    return (
                      <tr
                        key={fmt.format_id}
                        onClick={() => onSelectManualVideo(fmt.format_id)}
                        className={cn(
                          "cursor-pointer transition-colors",
                          selected
                            ? "bg-blue-500/18 text-[var(--kh-text-primary)]"
                            : "hover:bg-[var(--kh-hover)] text-[var(--kh-text-secondary)]"
                        )}
                      >
                        <td className="py-2.5 px-3 font-mono-tech font-semibold whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            {selected && <Check className="w-3.5 h-3.5 text-[var(--kh-accent)]" />}
                            {fmt.format_id}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                          {formatResolutionLabel(fmt.resolution, fmt.height)}
                          {fmt.stream_type === "muxed" && (
                            <span className="ml-1.5 text-[10px] text-emerald-400">(muxed)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{formatFps(fmt.fps)}</td>
                        <td className="py-2.5 px-3 font-mono-tech whitespace-nowrap">
                          {fmt.vcodec || "N/A"}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {formatBitrate(fmt.vbr_kbps ?? fmt.tbr_kbps)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {fmt.dynamic_range || "N/A"}
                          {showAdvancedMetadata && fmt.bit_depth ? ` • ${fmt.bit_depth}-bit` : ""}
                        </td>
                        <td className="py-2.5 px-3 uppercase whitespace-nowrap">{fmt.ext || "N/A"}</td>
                        <td className="py-2.5 px-3 text-right font-mono-tech whitespace-nowrap">
                          {formatBytes(fmt.filesize_bytes ?? fmt.filesize_approx_bytes)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audio Streams Table */}
          {analysis.audio_formats.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--kh-text-secondary)] flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[var(--kh-accent)]" />
                {language === "vi" ? "Luồng Âm thanh thực tế" : "Available Audio Streams"} (
                {analysis.audio_formats.length})
              </h3>
              <div className="overflow-x-auto rounded-2xl border border-[var(--kh-border)]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[var(--kh-chip-bg)] text-[11px] text-[var(--kh-text-muted)]">
                    <tr>
                      <th className="py-2.5 px-3">ID</th>
                      <th className="py-2.5 px-3">Codec</th>
                      <th className="py-2.5 px-3">Bitrate</th>
                      <th className="py-2.5 px-3">Sample Rate</th>
                      <th className="py-2.5 px-3">Channels</th>
                      <th className="py-2.5 px-3">Ext</th>
                      <th className="py-2.5 px-3 text-right">Est. Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--kh-border)]">
                    {analysis.audio_formats.map((fmt) => {
                      const selected = manualAudioId === fmt.format_id;
                      return (
                        <tr
                          key={fmt.format_id}
                          onClick={() => onSelectManualAudio(fmt.format_id)}
                          className={cn(
                            "cursor-pointer transition-colors",
                            selected
                              ? "bg-blue-500/18 text-[var(--kh-text-primary)]"
                              : "hover:bg-[var(--kh-hover)] text-[var(--kh-text-secondary)]"
                          )}
                        >
                          <td className="py-2.5 px-3 font-mono-tech font-semibold whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              {selected && <Check className="w-3.5 h-3.5 text-[var(--kh-accent)]" />}
                              {fmt.format_id}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tech whitespace-nowrap">
                            {fmt.acodec || "N/A"}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {formatBitrate(fmt.abr_kbps ?? fmt.tbr_kbps)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {fmt.sample_rate ? `${fmt.sample_rate} Hz` : "N/A"}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {fmt.audio_channels ? `${fmt.audio_channels} ch` : "N/A"}
                          </td>
                          <td className="py-2.5 px-3 uppercase whitespace-nowrap">{fmt.ext || "N/A"}</td>
                          <td className="py-2.5 px-3 text-right font-mono-tech whitespace-nowrap">
                            {formatBytes(fmt.filesize_bytes ?? fmt.filesize_approx_bytes)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </LiquidCard>
  );
}

function SpecTile({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl px-3 py-2 bg-[var(--kh-hover)] border border-[var(--kh-border)]">
      <div className="text-[10px] uppercase tracking-wider text-[var(--kh-text-muted)]">
        {label}
      </div>
      <div
        className={cn(
          "mt-0.5 text-xs font-semibold text-[var(--kh-text-primary)] truncate",
          mono && "font-mono-tech"
        )}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}
