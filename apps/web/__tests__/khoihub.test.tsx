import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  detectPlatformFromUrl,
  formatBitrate,
  formatBytes,
  formatFps,
  formatResolutionLabel,
  isValidSupportedUrl,
} from "@khoihub/shared";
import { QualitySelector } from "@/components/stream/QualitySelector";
import type { AnalyzeResponse } from "@/types/api";

const MOCK_ANALYSIS: AnalyzeResponse = {
  video_id: "vid123",
  url: "https://youtu.be/X5BWHRQcDkA",
  platform: "youtube",
  extractor_id: "X5BWHRQcDkA",
  title: "(4K) Sample Video",
  channel: "Test Channel",
  duration: 135,
  thumbnail_url: null,
  upload_date: "20261201",
  view_count: 10000,
  max_resolution: "3840x2160",
  max_fps: 60,
  has_hdr: true,
  source_quality_notice: "Transparency notice",
  formats: [],
  video_formats: [
    {
      format_id: "401",
      stream_type: "video_only",
      ext: "mp4",
      resolution: "3840x2160",
      width: 3840,
      height: 2160,
      fps: 60,
      vcodec: "av01.0.13M.08",
      acodec: null,
      tbr_kbps: 21000,
      vbr_kbps: 21000,
      abr_kbps: null,
      hdr: true,
      dynamic_range: "HDR10",
      bit_depth: 10,
      chroma_subsampling: null,
      sample_rate: null,
      audio_channels: null,
      filesize_bytes: 150_000_000,
      filesize_approx_bytes: null,
      format_note: "2160p60",
      protocol: "https",
    },
  ],
  audio_formats: [
    {
      format_id: "251",
      stream_type: "audio_only",
      ext: "webm",
      resolution: null,
      width: null,
      height: null,
      fps: null,
      vcodec: null,
      acodec: "opus",
      tbr_kbps: 160,
      vbr_kbps: null,
      abr_kbps: 160,
      hdr: null,
      dynamic_range: null,
      bit_depth: null,
      chroma_subsampling: null,
      sample_rate: 48000,
      audio_channels: 2,
      filesize_bytes: 3_000_000,
      filesize_approx_bytes: null,
      format_note: "medium",
      protocol: "https",
    },
  ],
  muxed_formats: [],
  recommendations: {
    MAX_QUALITY: {
      mode: "MAX_QUALITY",
      label: "Maximum Quality",
      description: "Best fidelity",
      video_format_id: "401",
      audio_format_id: "251",
      format_expression: "401+251",
      resolution: "3840x2160",
      width: 3840,
      height: 2160,
      fps: 60,
      video_codec: "av01.0.13M.08",
      audio_codec: "opus",
      bitrate_kbps: 21160,
      dynamic_range: "HDR10",
      hdr: true,
      container: "mkv",
      estimated_size_bytes: 153_000_000,
      stream_copy_possible: true,
      requires_merge: true,
      tradeoff_note: null,
      compatibility_note: "Auto-selected MKV to preserve original codecs losslessly.",
    },
    MAX_RESOLUTION: {
      mode: "MAX_RESOLUTION",
      label: "Maximum Resolution",
      description: "Highest pixels",
      video_format_id: "401",
      audio_format_id: "251",
      format_expression: "401+251",
      resolution: "3840x2160",
      width: 3840,
      height: 2160,
      fps: 60,
      video_codec: "av01.0.13M.08",
      audio_codec: "opus",
      bitrate_kbps: 21160,
      dynamic_range: "HDR10",
      hdr: true,
      container: "mkv",
      estimated_size_bytes: 153_000_000,
      stream_copy_possible: true,
      requires_merge: true,
      tradeoff_note: null,
      compatibility_note: null,
    },
    MAX_FPS: {
      mode: "MAX_FPS",
      label: "Maximum FPS",
      description: "Highest frame rate",
      video_format_id: "401",
      audio_format_id: "251",
      format_expression: "401+251",
      resolution: "3840x2160",
      width: 3840,
      height: 2160,
      fps: 60,
      video_codec: "av01.0.13M.08",
      audio_codec: "opus",
      bitrate_kbps: 21160,
      dynamic_range: "HDR10",
      hdr: true,
      container: "mkv",
      estimated_size_bytes: 153_000_000,
      stream_copy_possible: true,
      requires_merge: true,
      tradeoff_note: "Prioritizing highest native FPS.",
      compatibility_note: null,
    },
    BALANCED: {
      mode: "BALANCED",
      label: "Balanced",
      description: "Balanced preset",
      video_format_id: "401",
      audio_format_id: "251",
      format_expression: "401+251",
      resolution: "3840x2160",
      width: 3840,
      height: 2160,
      fps: 60,
      video_codec: "av01.0.13M.08",
      audio_codec: "opus",
      bitrate_kbps: 21160,
      dynamic_range: "HDR10",
      hdr: true,
      container: "mkv",
      estimated_size_bytes: 153_000_000,
      stream_copy_possible: true,
      requires_merge: true,
      tradeoff_note: null,
      compatibility_note: null,
    },
    MANUAL: {
      mode: "MANUAL",
      label: "Manual Format",
      description: "Pick streams",
      video_format_id: "401",
      audio_format_id: "251",
      format_expression: "401+251",
      resolution: "3840x2160",
      width: 3840,
      height: 2160,
      fps: 60,
      video_codec: "av01.0.13M.08",
      audio_codec: "opus",
      bitrate_kbps: 21160,
      dynamic_range: "HDR10",
      hdr: true,
      container: "mkv",
      estimated_size_bytes: 153_000_000,
      stream_copy_possible: true,
      requires_merge: true,
      tradeoff_note: null,
      compatibility_note: null,
    },
  },
};

describe("KHOIHUB URL validation & formatters", () => {
  it("detects YouTube, Facebook, TikTok and rejects unsupported URLs", () => {
    expect(detectPlatformFromUrl("https://youtu.be/X5BWHRQcDkA")).toBe("youtube");
    expect(detectPlatformFromUrl("https://www.facebook.com/watch?v=123")).toBe("facebook");
    expect(detectPlatformFromUrl("https://vt.tiktok.com/ZSY123/")).toBe("tiktok");
    expect(detectPlatformFromUrl("http://127.0.0.1:8000")).toBeNull();
    expect(isValidSupportedUrl("https://youtu.be/X5BWHRQcDkA")).toBe(true);
    expect(isValidSupportedUrl("file:///etc/passwd")).toBe(false);
  });

  it("formats metrics and displays N/A for absent values", () => {
    expect(formatBytes(null)).toBe("N/A");
    expect(formatBytes(1048576)).toBe("1.00 MB");
    expect(formatBitrate(undefined)).toBe("N/A");
    expect(formatBitrate(18500)).toBe("18.50 Mbps");
    expect(formatFps(60)).toBe("60 FPS");
    expect(formatFps(null)).toBe("N/A");
    expect(formatResolutionLabel("3840x2160", 2160)).toBe("4K (3840x2160)");
  });
});

describe("QualitySelector UI", () => {
  it("renders all 5 quality mode tabs and switches into manual real format table", () => {
    const onSelectMode = vi.fn();
    const { rerender } = render(
      <QualitySelector
        analysis={MOCK_ANALYSIS}
        selectedMode="MAX_QUALITY"
        onSelectMode={onSelectMode}
        manualVideoId="401"
        manualAudioId="251"
        onSelectManualVideo={vi.fn()}
        onSelectManualAudio={vi.fn()}
        container="auto"
        onSelectContainer={vi.fn()}
        showAdvancedMetadata={true}
        language="en"
      />
    );

    expect(screen.getByRole("tab", { name: /MAX QUALITY/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /MAX RESOLUTION/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /MAX FPS/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /BALANCED/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /MANUAL/i })).toBeInTheDocument();
    expect(screen.getByText(/4K \(3840x2160\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /MANUAL/i }));
    expect(onSelectMode).toHaveBeenCalledWith("MANUAL");

    rerender(
      <QualitySelector
        analysis={MOCK_ANALYSIS}
        selectedMode="MANUAL"
        onSelectMode={onSelectMode}
        manualVideoId="401"
        manualAudioId="251"
        onSelectManualVideo={vi.fn()}
        onSelectManualAudio={vi.fn()}
        container="auto"
        onSelectContainer={vi.fn()}
        showAdvancedMetadata={true}
        language="en"
      />
    );

    expect(screen.getByText(/Available Video Streams/i)).toBeInTheDocument();
    expect(screen.getByText(/Available Audio Streams/i)).toBeInTheDocument();
    expect(screen.getByText("401")).toBeInTheDocument();
    expect(screen.getByText("251")).toBeInTheDocument();
  });
});
