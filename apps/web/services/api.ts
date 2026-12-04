import type {
  AnalyzeResponse,
  AppSettings,
  AuthStatus,
  ContainerChoice,
  DownloadJob,
  DownloadListResponse,
  EngineUpdateResult,
  HealthInfo,
  QualityMode,
  SystemInfo,
} from "@/types/api";

const API_PORT = process.env.NEXT_PUBLIC_API_PORT || "8000";
const CUSTOM_API_STORAGE_KEY = "khoihub_custom_api_url";
const AUTH_TOKEN_STORAGE_KEY = "khoihub_auth_token";

export function getCustomApiUrl(): string {
  if (typeof window === "undefined") return "";
  return (window.localStorage.getItem(CUSTOM_API_STORAGE_KEY) || "").trim();
}

export function setCustomApiUrl(url: string): void {
  if (typeof window === "undefined") return;
  const cleaned = url.trim().replace(/\/+$/, "");
  if (cleaned) {
    window.localStorage.setItem(CUSTOM_API_STORAGE_KEY, cleaned);
  } else {
    window.localStorage.removeItem(CUSTOM_API_STORAGE_KEY);
  }
}

export function getStoredAuthToken(): string {
  if (typeof window === "undefined") return "";
  return (window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || "").trim();
}

export function setStoredAuthToken(token: string): void {
  if (typeof window === "undefined") return;
  const cleaned = token.trim();
  if (cleaned) {
    window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, cleaned);
  } else {
    window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  }
}

export function hasConfiguredCloudApi(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_API_URL || getCustomApiUrl());
}

export function isStaticHostedOrigin(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith(".github.io") || process.env.NEXT_PUBLIC_STATIC_PREVIEW === "true";
}

export function getApiBaseUrl(): string {
  const custom = getCustomApiUrl();
  if (custom) {
    return custom;
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "https:" : "http:";
    const host = window.location.hostname || "127.0.0.1";
    // Map localhost -> 127.0.0.1 cleanly on Windows to avoid IPv6 delay, keep LAN IP as-is
    const targetHost = host === "localhost" ? "127.0.0.1" : host;
    return `${proto}//${targetHost}:${API_PORT}`;
  }
  return `http://127.0.0.1:${API_PORT}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const storedToken = getStoredAuthToken();
  const res = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(storedToken ? { "X-Khoihub-Token": storedToken } : {}),
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // keep fallback message
    }
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as T;
}

export const khoihubApi = {
  getHealth: () => apiFetch<HealthInfo>("/api/v1/health"),
  getAuthStatus: () => apiFetch<AuthStatus>("/api/v1/auth/status"),
  login: async (secret: string) => {
    const res = await apiFetch<{ authenticated: boolean; cloud_mode?: boolean }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ secret }),
    });
    if (res.authenticated) {
      setStoredAuthToken(secret);
    }
    return res;
  },
  logout: async () => {
    setStoredAuthToken("");
    return apiFetch<{ authenticated: boolean }>("/api/v1/auth/logout", {
      method: "POST",
    });
  },
  issueTicket: (purpose: string) =>
    apiFetch<{ ticket: string; expires_in: number }>("/api/v1/auth/ticket", {
      method: "POST",
      body: JSON.stringify({ purpose }),
    }),

  analyzeUrl: (url: string) =>
    apiFetch<AnalyzeResponse>("/api/v1/analyze", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),

  getFormats: (videoId: string) =>
    apiFetch<AnalyzeResponse>(`/api/v1/formats/${encodeURIComponent(videoId)}`),

  createDownload: (payload: {
    url: string;
    video_id?: string | null;
    quality_mode: QualityMode;
    video_format_id?: string | null;
    audio_format_id?: string | null;
    container?: ContainerChoice;
    preserve_original_streams?: boolean;
  }) =>
    apiFetch<DownloadJob>("/api/v1/downloads", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listDownloads: (params?: { status?: string; platform?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.platform) qs.set("platform", params.platform);
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<DownloadListResponse>(`/api/v1/downloads${suffix}`);
  },

  getDownload: (jobId: string) =>
    apiFetch<DownloadJob>(`/api/v1/downloads/${encodeURIComponent(jobId)}`),

  cancelDownload: (jobId: string) =>
    apiFetch<DownloadJob>(`/api/v1/downloads/${encodeURIComponent(jobId)}/cancel`, {
      method: "POST",
    }),

  retryDownload: (jobId: string) =>
    apiFetch<DownloadJob>(`/api/v1/downloads/${encodeURIComponent(jobId)}/retry`, {
      method: "POST",
    }),

  deleteDownload: (jobId: string, deleteFile = false) =>
    apiFetch<{ deleted: boolean }>(
      `/api/v1/downloads/${encodeURIComponent(jobId)}?delete_file=${deleteFile ? "true" : "false"}`,
      { method: "DELETE" }
    ),

  openDownloadFolder: (jobId: string) =>
    apiFetch<{ opened: boolean; path: string }>(
      `/api/v1/downloads/${encodeURIComponent(jobId)}/open`,
      { method: "POST" }
    ),

  getDownloadFileUrl: (jobId: string, ticket?: string) => {
    const base = `${getApiBaseUrl()}/api/v1/downloads/${encodeURIComponent(jobId)}/file`;
    return ticket ? `${base}?ticket=${encodeURIComponent(ticket)}` : base;
  },

  triggerFileDownload: async (jobId: string, filename?: string | null, needsTicket = false) => {
    let ticket = "";
    if (needsTicket || Boolean(getStoredAuthToken())) {
      try {
        const res = await khoihubApi.issueTicket(`file:${jobId}`);
        ticket = res.ticket;
      } catch {
        // Fallback to cookie-based download
      }
    }
    const url = khoihubApi.getDownloadFileUrl(jobId, ticket || undefined);
    const a = document.createElement("a");
    a.href = url;
    if (filename) a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  getHistory: (params?: { status?: string; platform?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.platform) qs.set("platform", params.platform);
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<DownloadListResponse>(`/api/v1/history${suffix}`);
  },

  clearHistory: (deleteFiles = false) =>
    apiFetch<{ cleared: number }>(
      `/api/v1/history?delete_files=${deleteFiles ? "true" : "false"}`,
      { method: "DELETE" }
    ),

  getSettings: () => apiFetch<AppSettings>("/api/v1/settings"),

  updateSettings: (
    payload: Partial<AppSettings> & { new_access_secret?: string }
  ) =>
    apiFetch<{ settings: AppSettings; generated_access_secret: string | null }>(
      "/api/v1/settings",
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    ),

  getSystemInfo: () => apiFetch<SystemInfo>("/api/v1/system/info"),

  updateEngine: (checkOnly = false) =>
    apiFetch<EngineUpdateResult>(
      `/api/v1/system/update-engine?check_only=${checkOnly ? "true" : "false"}`,
      { method: "POST" }
    ),

  getEventsUrl: (ticket?: string) => {
    const base = `${getApiBaseUrl()}/api/v1/events`;
    return ticket ? `${base}?ticket=${encodeURIComponent(ticket)}` : base;
  },
};
