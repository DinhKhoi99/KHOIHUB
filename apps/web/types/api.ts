export type QualityMode =
  | "MAX_QUALITY"
  | "MAX_RESOLUTION"
  | "MAX_FPS"
  | "BALANCED"
  | "MANUAL";

export type ContainerChoice = "auto" | "mkv" | "mp4" | "webm";

export type JobStatus =
  | "queued"
  | "analyzing"
  | "downloading"
  | "merging"
  | "verifying"
  | "completed"
  | "failed"
  | "cancelled";

export interface FormatItem {
  format_id: string;
  stream_type: "video_only" | "audio_only" | "muxed";
  ext: string | null;
  resolution: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  vcodec: string | null;
  acodec: string | null;
  tbr_kbps: number | null;
  vbr_kbps: number | null;
  abr_kbps: number | null;
  hdr: boolean | null;
  dynamic_range: string | null;
  bit_depth: number | null;
  chroma_subsampling: string | null;
  sample_rate: number | null;
  audio_channels: number | null;
  filesize_bytes: number | null;
  filesize_approx_bytes: number | null;
  format_note: string | null;
  protocol: string | null;
}

export interface QualityRecommendation {
  mode: QualityMode;
  label: string;
  description: string;
  video_format_id: string | null;
  audio_format_id: string | null;
  format_expression: string;
  resolution: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  video_codec: string | null;
  audio_codec: string | null;
  bitrate_kbps: number | null;
  dynamic_range: string | null;
  hdr: boolean | null;
  container: string;
  estimated_size_bytes: number | null;
  stream_copy_possible: boolean;
  requires_merge: boolean;
  tradeoff_note: string | null;
  compatibility_note: string | null;
}

export interface AnalyzeResponse {
  video_id: string;
  url: string;
  platform: "youtube" | "facebook" | "tiktok";
  extractor_id: string | null;
  title: string;
  channel: string | null;
  duration: number | null;
  thumbnail_url: string | null;
  upload_date: string | null;
  view_count: number | null;
  max_resolution: string | null;
  max_fps: number | null;
  has_hdr: boolean;
  source_quality_notice: string;
  formats: FormatItem[];
  video_formats: FormatItem[];
  audio_formats: FormatItem[];
  muxed_formats: FormatItem[];
  recommendations: Record<string, QualityRecommendation>;
}

export interface DownloadJob {
  id: string;
  video_id: string | null;
  url: string;
  platform: string;
  title: string;
  channel: string | null;
  thumbnail_url: string | null;
  quality_mode: string;
  video_format_id: string | null;
  audio_format_id: string | null;
  format_expression: string;
  requested_container: string;
  resolved_container: string | null;
  preserve_original_streams: boolean;
  selection_explanation: string | null;
  status: JobStatus;
  stage: string;
  progress_percent: number;
  speed_bytes_per_sec: number | null;
  downloaded_bytes: number;
  total_bytes: number | null;
  eta_seconds: number | null;
  merge_status: string | null;
  verification_status: string | null;
  output_filename: string | null;
  output_path: string | null;
  file_size_bytes: number | null;
  resolution: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  video_codec: string | null;
  audio_codec: string | null;
  dynamic_range: string | null;
  bitrate_kbps: number | null;
  duration_seconds: number | null;
  stream_copied: boolean | null;
  error_stage: string | null;
  error_message: string | null;
  file_exists: boolean;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface DownloadListResponse {
  items: DownloadJob[];
  total: number;
  active_count: number;
}

export interface AppSettings {
  default_quality: QualityMode;
  default_fps_mode: "source" | "max_fps";
  default_resolution: string;
  default_container: ContainerChoice;
  download_directory: string;
  max_concurrent_downloads: number;
  auto_cleanup: boolean;
  theme: "system" | "dark" | "light";
  language: "vi" | "en";
  show_advanced_metadata: boolean;
  preserve_original_streams: boolean;
  lan_access_enabled: boolean;
  access_auth_enabled: boolean;
  has_access_secret: boolean;
}

export interface AuthStatus {
  is_local_client: boolean;
  authenticated: boolean;
  auth_required: boolean;
  lan_access_enabled: boolean;
  cloud_mode?: boolean;
}

export interface HealthInfo {
  status: "ok" | "degraded";
  version: string;
  database: "ok" | "error";
  yt_dlp_available: boolean;
  ffmpeg_available: boolean;
  ffprobe_available: boolean;
  active_jobs: number;
}

export interface StorageInfo {
  downloads_dir: string;
  downloads_size_bytes: number;
  downloads_file_count: number;
  temp_size_bytes: number;
  disk_total_bytes: number;
  disk_used_bytes: number;
  disk_free_bytes: number;
}

export interface SystemInfo {
  khoihub_version: string;
  frontend_status: string;
  backend_status: string;
  database_status: string;
  yt_dlp_version: string | null;
  ffmpeg_version: string | null;
  ffprobe_version: string | null;
  python_version: string;
  node_version: string | null;
  os_info: string;
  lan_ips: string[];
  local_web_url: string;
  local_api_url: string;
  lan_web_urls: string[];
  lan_access_enabled: boolean;
  cloud_mode?: boolean;
  file_ttl_minutes?: number;
  active_jobs: number;
  storage: StorageInfo;
  pwa_https_notice: string;
  binaries: Record<string, string | null>;
}

export interface EngineUpdateResult {
  status: "updated" | "up_to_date" | "blocked" | "failed";
  previous_version: string | null;
  new_version: string | null;
  message: string;
  details?: Record<string, unknown> | null;
}
