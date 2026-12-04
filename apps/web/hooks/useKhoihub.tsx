"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DICTIONARY, type AppLanguage } from "@khoihub/shared";
import { useTheme } from "@khoihub/ui";
import {
  ApiError,
  getCustomApiUrl,
  getStoredAuthToken,
  hasConfiguredCloudApi,
  isStaticHostedOrigin,
  khoihubApi,
} from "@/services/api";
import type { AppSettings, AuthStatus, DownloadJob, HealthInfo } from "@/types/api";

export interface ToastItem {
  id: string;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  description?: string;
}

interface KhoihubContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: (typeof DICTIONARY)["vi"] | (typeof DICTIONARY)["en"];
  settings: AppSettings | null;
  refreshSettings: () => Promise<void>;
  updateSettingsLocal: (next: AppSettings) => void;
  health: HealthInfo | null;
  backendOffline: boolean;
  wakingBackend: boolean;
  isStaticPreview: boolean;
  authStatus: AuthStatus | null;
  refreshAuth: () => Promise<void>;
  jobs: DownloadJob[];
  activeJobs: DownloadJob[];
  refreshJobs: () => Promise<void>;
  upsertJob: (job: DownloadJob) => void;
  sseConnected: boolean;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  recentAppIds: string[];
  recordRecentApp: (appId: string) => void;
}

const KhoihubContext = createContext<KhoihubContextValue | null>(null);

const LANG_KEY = "khoihub_language";
const RECENT_KEY = "khoihub_recent_apps";
const ACTIVE_STATES = new Set(["queued", "analyzing", "downloading", "merging", "verifying"]);

export function KhoihubProvider({ children }: { children: React.ReactNode }) {
  const { setTheme } = useTheme();
  const [language, setLanguageState] = useState<AppLanguage>("vi");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);
  const [wakingBackend, setWakingBackend] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [recentAppIds, setRecentAppIds] = useState<string[]>(["stream"]);

  const eventSourceRef = useRef<EventSource | null>(null);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LANG_KEY, lang);
    }
  }, []);

  const recordRecentApp = useCallback((appId: string) => {
    setRecentAppIds((prev) => {
      const next = [appId, ...prev.filter((id) => id !== appId)].slice(0, 4);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const savedLang = window.localStorage.getItem(LANG_KEY);
    if (savedLang === "vi" || savedLang === "en") {
      setLanguageState(savedLang);
    }
    try {
      const savedRecent = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(savedRecent) && savedRecent.length > 0) {
        setRecentAppIds(savedRecent);
      }
    } catch {
      // ignore
    }
  }, []);

  const upsertJob = useCallback((incoming: DownloadJob) => {
    setJobs((prev) => {
      const idx = prev.findIndex((j) => j.id === incoming.id);
      if (idx === -1) return [incoming, ...prev];
      const next = [...prev];
      next[idx] = incoming;
      return next;
    });
  }, []);

  const refreshHealth = useCallback(async () => {
    if (isStaticHostedOrigin() && !hasConfiguredCloudApi()) {
      setHealth(null);
      setBackendOffline(true);
      setWakingBackend(false);
      return false;
    }
    try {
      const h = await khoihubApi.getHealth();
      setHealth(h);
      setBackendOffline(false);
      setWakingBackend(false);
      return true;
    } catch {
      setHealth(null);
      setBackendOffline(true);
      if (hasConfiguredCloudApi()) {
        setWakingBackend(true);
      }
      return false;
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    if (isStaticHostedOrigin() && !hasConfiguredCloudApi()) {
      setAuthStatus(null);
      return;
    }
    try {
      const status = await khoihubApi.getAuthStatus();
      setAuthStatus(status);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setAuthStatus({
          is_local_client: false,
          authenticated: false,
          auth_required: true,
          lan_access_enabled: false,
        });
      }
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await khoihubApi.getSettings();
      setSettings(data);
      if (data.language === "vi" || data.language === "en") {
        setLanguageState(data.language);
      }
    } catch {
      // likely unauthenticated or backend starting
    }
  }, []);

  const refreshJobs = useCallback(async () => {
    try {
      const data = await khoihubApi.listDownloads();
      setJobs(data.items);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const updateSettingsLocal = useCallback(
    (next: AppSettings) => {
      setSettings(next);
      setTheme(next.theme);
      setLanguage(next.language);
    },
    [setLanguage, setTheme]
  );

  // Initial load + Render Free cold-start wake-up retry + periodic heartbeat
  useEffect(() => {
    let active = true;
    let wakeTimer: number | null = null;

    const bootstrap = async () => {
      const ok = await refreshHealth();
      if (!active) return;
      if (ok) {
        await refreshAuth();
      } else if (hasConfiguredCloudApi()) {
        wakeTimer = window.setTimeout(bootstrap, 4500);
      }
    };

    bootstrap();
    const timer = window.setInterval(refreshHealth, 25000);
    return () => {
      active = false;
      if (wakeTimer) window.clearTimeout(wakeTimer);
      window.clearInterval(timer);
    };
  }, [refreshAuth, refreshHealth]);

  // Load protected data & subscribe to SSE once authenticated
  useEffect(() => {
    if (!authStatus?.authenticated) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setSseConnected(false);
      return;
    }

    refreshSettings();
    refreshJobs();

    let closed = false;
    let reconnectTimer: number | null = null;

    const connectSse = async () => {
      if (closed) return;
      try {
        let ticket: string | undefined;
        if (authStatus.auth_required || Boolean(getStoredAuthToken())) {
          try {
            const res = await khoihubApi.issueTicket("sse");
            if (res.ticket) ticket = res.ticket;
          } catch {
            // Fallback to cookie-based SSE
          }
        }
        if (closed) return;
        const es = new EventSource(khoihubApi.getEventsUrl(ticket), { withCredentials: true });
        eventSourceRef.current = es;

        es.addEventListener("connected", () => {
          setSseConnected(true);
        });

        es.addEventListener("job_update", (ev: MessageEvent) => {
          try {
            const parsed = JSON.parse(ev.data) as DownloadJob;
            upsertJob(parsed);
          } catch {
            // ignore malformed event
          }
        });

        es.onerror = () => {
          setSseConnected(false);
          es.close();
          if (!closed) {
            reconnectTimer = window.setTimeout(connectSse, 3500);
          }
        };
      } catch {
        setSseConnected(false);
      }
    };

    connectSse();

    // Register Service Worker cleanly on secure contexts / localhost
    if ("serviceWorker" in navigator && window.isSecureContext) {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
      navigator.serviceWorker.register(`${basePath}/sw.js`).catch(() => {});
    }

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [authStatus?.authenticated, refreshJobs, refreshSettings, upsertJob]);

  const activeJobs = useMemo(
    () => jobs.filter((j) => ACTIVE_STATES.has(j.status)),
    [jobs]
  );

  const value: KhoihubContextValue = {
    language,
    setLanguage,
    t: DICTIONARY[language],
    settings,
    refreshSettings,
    updateSettingsLocal,
    health,
    backendOffline,
    wakingBackend,
    isStaticPreview: isStaticHostedOrigin() && !hasConfiguredCloudApi(),
    authStatus,
    refreshAuth,
    jobs,
    activeJobs,
    refreshJobs,
    upsertJob,
    sseConnected,
    toasts,
    pushToast,
    dismissToast,
    recentAppIds,
    recordRecentApp,
  };

  return <KhoihubContext.Provider value={value}>{children}</KhoihubContext.Provider>;
}

export function useKhoihub() {
  const ctx = useContext(KhoihubContext);
  if (!ctx) {
    throw new Error("useKhoihub must be used within KhoihubProvider");
  }
  return ctx;
}
