import { KHOIHUB_ROUTES } from "@khoihub/config";

export type ModuleStatus = "active" | "coming_soon";

export interface EcosystemModule {
  id: string;
  name: string;
  shortName: string;
  subtitleVi: string;
  subtitleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  status: ModuleStatus;
  href: string | null;
  accentFrom: string;
  accentTo: string;
  iconKey: "stream" | "convert" | "image" | "files" | "tools" | "media";
  tags: string[];
}

export const ECOSYSTEM_MODULES: EcosystemModule[] = [
  {
    id: "stream",
    name: "KHOIHUB STREAM",
    shortName: "STREAM",
    subtitleVi: "Tải video chất lượng tối đa",
    subtitleEn: "Ultimate Video Downloader",
    descriptionVi:
      "Phân tích định dạng thực tế từ YouTube, Facebook, TikTok. Hỗ trợ đến 4K/8K, 60/120 FPS, HDR và ghép luồng không giảm chất lượng.",
    descriptionEn:
      "Inspect real formats from YouTube, Facebook, and TikTok. Supports up to 4K/8K, high FPS, HDR, and lossless FFmpeg stream copy.",
    status: "active",
    href: KHOIHUB_ROUTES.stream,
    accentFrom: "#3B82F6",
    accentTo: "#6366F1",
    iconKey: "stream",
    tags: ["4K/8K", "HDR", "FFmpeg Copy", "yt-dlp"],
  },
  {
    id: "convert",
    name: "KHOIHUB CONVERT",
    shortName: "CONVERT",
    subtitleVi: "Chuyển đổi media & tài liệu",
    subtitleEn: "Media & Document Converter",
    descriptionVi:
      "Chuyển đổi video, âm thanh và tài liệu tốc độ cao với cấu hình codec chuyên sâu.",
    descriptionEn:
      "High-speed local conversion for video, audio, and documents with fine-grained codec presets.",
    status: "coming_soon",
    href: null,
    accentFrom: "#06B6D4",
    accentTo: "#3B82F6",
    iconKey: "convert",
    tags: ["Video", "Audio", "Docs"],
  },
  {
    id: "image",
    name: "KHOIHUB IMAGE",
    shortName: "IMAGE",
    subtitleVi: "Xử lý hình ảnh thông minh",
    subtitleEn: "Image Studio & Optimizer",
    descriptionVi:
      "Nén ảnh không mất nét, đổi định dạng WebP/AVIF, xử lý hàng loạt trực tiếp trên máy.",
    descriptionEn:
      "Batch resize, WebP/AVIF conversion, and lossless optimization locally.",
    status: "coming_soon",
    href: null,
    accentFrom: "#8B5CF6",
    accentTo: "#EC4899",
    iconKey: "image",
    tags: ["WebP", "AVIF", "Batch"],
  },
  {
    id: "files",
    name: "KHOIHUB FILES",
    shortName: "FILES",
    subtitleVi: "Quản lý & chia sẻ tệp LAN",
    subtitleEn: "Local & LAN File Manager",
    descriptionVi:
      "Duyệt kho lưu trữ cá nhân, chia sẻ file nhanh giữa máy tính và điện thoại qua Wi-Fi nội bộ.",
    descriptionEn:
      "Browse personal storage and transfer files cleanly across PC and mobile over LAN.",
    status: "coming_soon",
    href: null,
    accentFrom: "#10B981",
    accentTo: "#06B6D4",
    iconKey: "files",
    tags: ["LAN Share", "Vault"],
  },
  {
    id: "tools",
    name: "KHOIHUB TOOLS",
    shortName: "TOOLS",
    subtitleVi: "Bộ công cụ tiện ích hàng ngày",
    subtitleEn: "Everyday Utility Suite",
    descriptionVi:
      "QR generator, kiểm tra hash, định dạng JSON/YAML và các tiện ích cá nhân nhanh gọn.",
    descriptionEn:
      "QR generator, checksum tools, JSON/YAML formatters, and daily utilities.",
    status: "coming_soon",
    href: null,
    accentFrom: "#F59E0B",
    accentTo: "#EF4444",
    iconKey: "tools",
    tags: ["Utilities", "Dev"],
  },
  {
    id: "media",
    name: "KHOIHUB MEDIA",
    shortName: "MEDIA",
    subtitleVi: "Thư viện đa phương tiện cá nhân",
    subtitleEn: "Personal Media Library",
    descriptionVi:
      "Quản lý, gắn thẻ và phát lại bộ sưu tập video, âm thanh đã lưu trong hệ sinh thái KHOIHUB.",
    descriptionEn:
      "Organize, tag, and play your saved video and audio library across devices.",
    status: "coming_soon",
    href: null,
    accentFrom: "#EC4899",
    accentTo: "#6366F1",
    iconKey: "media",
    tags: ["Library", "Player"],
  },
];

export type DetectedPlatform = "youtube" | "facebook" | "tiktok" | null;

export function detectPlatformFromUrl(input: string): DetectedPlatform {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "youtu.be" ||
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host.endsWith(".youtube-nocookie.com")
    ) {
      return "youtube";
    }
    if (
      host === "fb.watch" ||
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host.endsWith(".fb.watch")
    ) {
      return "facebook";
    }
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
      return "tiktok";
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidSupportedUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return detectPlatformFromUrl(trimmed) !== null;
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) {
    return "N/A";
  }
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

export function formatSpeed(bytesPerSec: number | null | undefined): string {
  if (bytesPerSec === null || bytesPerSec === undefined || bytesPerSec <= 0) {
    return "N/A";
  }
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatBitrate(kbps: number | null | undefined): string {
  if (kbps === null || kbps === undefined || kbps <= 0) return "N/A";
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(2)} Mbps`;
  return `${Math.round(kbps)} kbps`;
}

export function formatFps(fps: number | null | undefined): string {
  if (fps === null || fps === undefined || fps <= 0) return "N/A";
  const rounded = Math.round(fps * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)} FPS`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return "N/A";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatEta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return "N/A";
  if (seconds === 0) return "0s";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function formatResolutionLabel(
  resolution: string | null | undefined,
  height?: number | null
): string {
  if (!resolution && !height) return "N/A";
  const h = height ?? (resolution?.includes("x") ? Number(resolution.split("x")[1]) : undefined);
  let badge = "";
  if (h && h >= 4320) badge = "8K";
  else if (h && h >= 2160) badge = "4K";
  else if (h && h >= 1440) badge = "2K";
  else if (h && h >= 1080) badge = "1080p";
  else if (h && h >= 720) badge = "720p";
  else if (h) badge = `${h}p`;

  if (resolution && badge && !resolution.includes(badge)) {
    return `${badge} (${resolution})`;
  }
  return resolution || badge || "N/A";
}

export function formatDateTime(iso: string | null | undefined, lang: "vi" | "en" = "vi"): string {
  if (!iso) return "N/A";
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  } catch {
    return iso;
  }
}

export type AppLanguage = "vi" | "en";

export const DICTIONARY = {
  vi: {
    hub: "Trung tâm",
    stream: "Stream",
    manager: "Quản lý tải",
    history: "Lịch sử",
    settings: "Cài đặt",
    system: "Hệ thống",
    welcomeTitle: "Chào mừng trở lại KHOIHUB",
    welcomeSubtitle:
      "Hệ sinh thái công cụ cá nhân chạy trực tiếp trên Windows của bạn và kết nối mượt mà từ điện thoại.",
    searchAppsPlaceholder: "Tìm ứng dụng trong KHOIHUB...",
    recentApps: "Truy cập gần đây",
    allApps: "Ứng dụng trong hệ sinh thái",
    systemPulse: "Trạng thái hệ thống",
    openApp: "Mở ứng dụng",
    comingSoon: "Sắp ra mắt",
    paste: "Dán",
    clear: "Xóa",
    analyzeVideo: "Phân tích video",
    analyzing: "Đang phân tích luồng...",
    downloadNow: "TẢI XUỐNG NGAY",
    startingDownload: "Đang khởi tạo tác vụ...",
    qualityModeTitle: "Chế độ chọn chất lượng",
    downloadToDevice: "Tải về thiết bị",
    openFolder: "Mở thư mục trên PC",
    cancel: "Hủy",
    retry: "Thử lại",
    delete: "Xóa",
    noActiveJobs: "Chưa có tác vụ tải nào.",
  },
  en: {
    hub: "Hub",
    stream: "Stream",
    manager: "Downloads",
    history: "History",
    settings: "Settings",
    system: "System",
    welcomeTitle: "Welcome back to KHOIHUB",
    welcomeSubtitle:
      "Your modular personal software suite running natively on Windows with seamless mobile access.",
    searchAppsPlaceholder: "Search KHOIHUB apps...",
    recentApps: "Recently Used",
    allApps: "Ecosystem Applications",
    systemPulse: "System Pulse",
    openApp: "Launch App",
    comingSoon: "Coming Soon",
    paste: "Paste",
    clear: "Clear",
    analyzeVideo: "Analyze Video",
    analyzing: "Analyzing streams...",
    downloadNow: "DOWNLOAD NOW",
    startingDownload: "Creating task...",
    qualityModeTitle: "Quality Selection Engine",
    downloadToDevice: "Download to Device",
    openFolder: "Open Folder on PC",
    cancel: "Cancel",
    retry: "Retry",
    delete: "Delete",
    noActiveJobs: "No download tasks yet.",
  },
} as const;
