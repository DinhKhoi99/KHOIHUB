"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  FolderCog,
  KeyRound,
  Save,
  Settings as SettingsIcon,
  Shield,
  Sliders,
  Wifi,
} from "lucide-react";
import {
  LiquidBadge,
  LiquidButton,
  LiquidCard,
  ThemeSwitcher,
} from "@khoihub/ui";
import { QrCodeBox } from "@/components/layout/QrCodeBox";
import { useKhoihub } from "@/hooks/useKhoihub";
import { getCustomApiUrl, khoihubApi, setCustomApiUrl } from "@/services/api";
import type { AppSettings, ContainerChoice, QualityMode, SystemInfo } from "@/types/api";

export default function SettingsPage() {
  const { language, settings, backendOffline, updateSettingsLocal, pushToast } = useKhoihub();
  const [form, setForm] = useState<AppSettings | null>(null);
  const [customApiInput, setCustomApiInput] = useState("");
  const [newSecret, setNewSecret] = useState("");
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);

  useEffect(() => {
    setCustomApiInput(getCustomApiUrl());
  }, []);

  useEffect(() => {
    if (settings && !form) {
      setForm(settings);
    }
  }, [form, settings]);

  useEffect(() => {
    khoihubApi
      .getSystemInfo()
      .then(setSysInfo)
      .catch(() => {});
  }, []);

  const handleSaveCustomApi = () => {
    setCustomApiUrl(customApiInput);
    pushToast({
      tone: "success",
      title: language === "vi" ? "Đã cập nhật Backend API URL" : "Backend API URL updated",
      description: customApiInput.trim() || "Default (auto-detect localhost / LAN)",
    });
    window.location.reload();
  };

  if (!form) {
    return (
      <div className="space-y-5">
        <LiquidCard elevated className="p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-xl font-bold">
                {language === "vi" ? "Cài đặt KHOIHUB" : "KHOIHUB Settings"}
              </h1>
              <p className="text-xs text-[var(--kh-text-secondary)] mt-1">
                {backendOffline
                  ? language === "vi"
                    ? "Chưa kết nối tới KHOIHUB Backend. Bạn vẫn có thể đổi giao diện Liquid Glass hoặc nhập Backend API URL bên dưới."
                    : "Backend is currently unreachable. You can switch Liquid Glass themes or configure a Backend API URL below."
                  : language === "vi"
                  ? "Đang tải cài đặt..."
                  : "Loading settings..."}
              </p>
            </div>
            <ThemeSwitcher />
          </div>

          <div className="pt-3 border-t border-[var(--kh-border)] space-y-3">
            <label className="block text-xs font-semibold text-[var(--kh-text-secondary)]">
              {language === "vi"
                ? "Custom Backend API URL (tùy chọn khi mở từ GitHub Pages)"
                : "Custom Backend API URL (optional for GitHub Pages)"}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={customApiInput}
                onChange={(e) => setCustomApiInput(e.target.value)}
                placeholder="https://your-khoihub-api.example.com"
                className="flex-1 h-10 px-3.5 rounded-xl liquid-input text-xs font-mono-tech"
              />
              <LiquidButton type="button" variant="primary" size="sm" onClick={handleSaveCustomApi}>
                <Save className="w-3.5 h-3.5" />
                <span>{language === "vi" ? "Lưu & Kết nối" : "Save & Connect"}</span>
              </LiquidButton>
            </div>
          </div>
        </LiquidCard>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setGeneratedSecret(null);
    try {
      const res = await khoihubApi.updateSettings({
        default_quality: form.default_quality,
        default_fps_mode: form.default_fps_mode,
        default_resolution: form.default_resolution,
        default_container: form.default_container,
        download_directory: form.download_directory,
        max_concurrent_downloads: form.max_concurrent_downloads,
        auto_cleanup: form.auto_cleanup,
        theme: form.theme,
        language: form.language,
        show_advanced_metadata: form.show_advanced_metadata,
        preserve_original_streams: form.preserve_original_streams,
        lan_access_enabled: form.lan_access_enabled,
        access_auth_enabled: form.lan_access_enabled ? true : form.access_auth_enabled,
        new_access_secret: newSecret.trim() ? newSecret.trim() : undefined,
      });
      setForm(res.settings);
      updateSettingsLocal(res.settings);
      setNewSecret("");
      if (res.generated_access_secret) {
        setGeneratedSecret(res.generated_access_secret);
      }
      pushToast({
        tone: "success",
        title: language === "vi" ? "Đã lưu cài đặt" : "Settings Saved",
        description: form.lan_access_enabled
          ? language === "vi"
            ? "Nếu mới bật LAN Access, hãy chạy scripts\\start.ps1 -Lan để mở cổng mạng nội bộ."
            : "If you just enabled LAN Access, restart with scripts\\start.ps1 -Lan to bind LAN interfaces."
          : undefined,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: language === "vi" ? "Lưu cài đặt thất bại" : "Failed to save settings",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyToken = async () => {
    if (!generatedSecret) return;
    await navigator.clipboard.writeText(generatedSecret);
    setCopiedSecret(true);
    window.setTimeout(() => setCopiedSecret(false), 2000);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <LiquidCard elevated className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <LiquidBadge tone="accent">
            <SettingsIcon className="w-3 h-3" />
            KHOIHUB SETTINGS
          </LiquidBadge>
          <h1 className="text-2xl font-bold">
            {language === "vi" ? "Cài đặt hệ sinh thái & Stream" : "Ecosystem & Stream Settings"}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kh-text-secondary)]">
            {language === "vi"
              ? "Tùy chỉnh chất lượng mặc định, thư mục lưu trữ, giao diện Liquid Glass và bảo mật mạng LAN."
              : "Configure default stream preservation, storage directory, Liquid Glass theme, and LAN security."}
          </p>
        </div>

        <LiquidButton type="submit" variant="primary" disabled={saving}>
          <Save className="w-4 h-4" />
          <span>
            {saving
              ? language === "vi"
                ? "Đang lưu..."
                : "Saving..."
              : language === "vi"
              ? "Lưu thay đổi"
              : "Save Changes"}
          </span>
        </LiquidButton>
      </LiquidCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Quality & Stream Preservation */}
        <LiquidCard className="p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Sliders className="w-4 h-4 text-[var(--kh-accent)]" />
            <span>
              {language === "vi" ? "Chất lượng & Bảo toàn luồng" : "Quality & Stream Preservation"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={language === "vi" ? "Chế độ mặc định" : "Default Quality"}>
              <select
                value={form.default_quality}
                onChange={(e) =>
                  setForm({ ...form, default_quality: e.target.value as QualityMode })
                }
                className="w-full h-10 px-3 rounded-xl liquid-input text-sm"
              >
                <option value="MAX_QUALITY">MAX QUALITY</option>
                <option value="MAX_RESOLUTION">MAX RESOLUTION</option>
                <option value="MAX_FPS">MAX FPS</option>
                <option value="BALANCED">BALANCED</option>
                <option value="MANUAL">MANUAL</option>
              </select>
            </Field>

            <Field label={language === "vi" ? "Chế độ FPS mặc định" : "Default FPS Mode"}>
              <select
                value={form.default_fps_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    default_fps_mode: e.target.value as "source" | "max_fps",
                  })
                }
                className="w-full h-10 px-3 rounded-xl liquid-input text-sm"
              >
                <option value="source">
                  {language === "vi" ? "Giữ nguyên FPS gốc của nguồn" : "Preserve native source FPS"}
                </option>
                <option value="max_fps">
                  {language === "vi" ? "Ưu tiên FPS cao nhất" : "Prioritize maximum FPS"}
                </option>
              </select>
            </Field>

            <Field label={language === "vi" ? "Độ phân giải mục tiêu" : "Default Resolution"}>
              <select
                value={form.default_resolution}
                onChange={(e) => setForm({ ...form, default_resolution: e.target.value })}
                className="w-full h-10 px-3 rounded-xl liquid-input text-sm"
              >
                <option value="best">Best Available (Up to 4K/8K)</option>
                <option value="2160p">4K (2160p)</option>
                <option value="1440p">2K (1440p)</option>
                <option value="1080p">Full HD (1080p)</option>
              </select>
            </Field>

            <Field label={language === "vi" ? "Container mặc định" : "Default Container"}>
              <select
                value={form.default_container}
                onChange={(e) =>
                  setForm({ ...form, default_container: e.target.value as ContainerChoice })
                }
                className="w-full h-10 px-3 rounded-xl liquid-input text-sm"
              >
                <option value="auto">Auto (MP4 if native, else MKV)</option>
                <option value="mkv">MKV (Universal Lossless)</option>
                <option value="mp4">MP4</option>
                <option value="webm">WebM</option>
              </select>
            </Field>
          </div>

          <div className="space-y-3 pt-2 border-t border-[var(--kh-border)]">
            <ToggleRow
              title={
                language === "vi"
                  ? "Bảo toàn luồng gốc (Không tự re-encode)"
                  : "Preserve Original Streams (No auto re-encoding)"
              }
              description={
                language === "vi"
                  ? "Mặc định bật. Luôn ưu tiên FFmpeg stream copy (-c copy) và dùng MKV khi codec không tương thích MP4."
                  : "Enabled by default. Always prioritizes FFmpeg stream copy (-c copy) and switches to MKV when needed."
              }
              checked={form.preserve_original_streams}
              onChange={(checked) => setForm({ ...form, preserve_original_streams: checked })}
            />
            <ToggleRow
              title={
                language === "vi" ? "Hiển thị thông số kỹ thuật nâng cao" : "Show Advanced Metadata"
              }
              description={
                language === "vi"
                  ? "Hiển thị Bit depth, HDR dynamic range, sample rate và chi tiết codec trong bảng Manual."
                  : "Show bit depth, HDR dynamic range, audio sample rate, and full codec identifiers."
              }
              checked={form.show_advanced_metadata}
              onChange={(checked) => setForm({ ...form, show_advanced_metadata: checked })}
            />
          </div>
        </LiquidCard>

        {/* Storage, Concurrency & Appearance */}
        <LiquidCard className="p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold">
            <FolderCog className="w-4 h-4 text-[var(--kh-accent)]" />
            <span>
              {language === "vi" ? "Lưu trữ, Hàng đợi & Giao diện" : "Storage, Concurrency & UI"}
            </span>
          </div>

          <Field
            label={language === "vi" ? "Thư mục lưu video trên Windows" : "Windows Download Directory"}
          >
            <input
              type="text"
              value={form.download_directory}
              onChange={(e) => setForm({ ...form, download_directory: e.target.value })}
              className="w-full h-10 px-3.5 rounded-xl liquid-input text-xs font-mono-tech"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label={`${
                language === "vi" ? "Số tác vụ tải đồng thời" : "Max Concurrent Downloads"
              } (${form.max_concurrent_downloads})`}
            >
              <input
                type="range"
                min={1}
                max={6}
                value={form.max_concurrent_downloads}
                onChange={(e) =>
                  setForm({ ...form, max_concurrent_downloads: Number(e.target.value) })
                }
                className="w-full accent-blue-500 mt-2 cursor-pointer"
              />
            </Field>

            <Field label={language === "vi" ? "Ngôn ngữ" : "Language"}>
              <select
                value={form.language}
                onChange={(e) =>
                  setForm({ ...form, language: e.target.value as "vi" | "en" })
                }
                className="w-full h-10 px-3 rounded-xl liquid-input text-sm"
              >
                <option value="vi">Tiếng Việt (VI)</option>
                <option value="en">English (EN)</option>
              </select>
            </Field>
          </div>

          <div className="flex items-center justify-between py-2 border-t border-[var(--kh-border)]">
            <div>
              <div className="text-xs font-semibold">
                {language === "vi" ? "Giao diện Liquid Glass" : "Liquid Glass Theme"}
              </div>
              <div className="text-[11px] text-[var(--kh-text-muted)]">
                {language === "vi"
                  ? "Hỗ trợ tự nhận diện theme thiết bị, Dark Mode và Light Mode."
                  : "Supports system auto-detect, Dark Mode, and Light Mode."}
              </div>
            </div>
            <ThemeSwitcher />
          </div>

          <ToggleRow
            title={language === "vi" ? "Tự động dọn thư mục tạm" : "Auto Cleanup Temp Files"}
            description={
              language === "vi"
                ? "Xóa file tạm trung gian ngay sau khi ghép luồng và kiểm tra FFprobe hoàn tất."
                : "Automatically purge intermediate temp fragments after FFprobe verification completes."
            }
            checked={form.auto_cleanup}
            onChange={(checked) => setForm({ ...form, auto_cleanup: checked })}
          />
        </LiquidCard>

        {/* LAN Access & Authentication Security */}
        <LiquidCard className="p-6 space-y-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Wifi className="w-4 h-4 text-[var(--kh-accent)]" />
              <span>
                {language === "vi"
                  ? "Truy cập từ điện thoại qua Wi-Fi LAN & Bảo mật"
                  : "Mobile LAN Access & Authentication Security"}
              </span>
            </div>
            <LiquidBadge tone={form.lan_access_enabled ? "success" : "neutral"}>
              <Shield className="w-3 h-3" />
              {form.lan_access_enabled
                ? language === "vi"
                  ? "LAN đang bật (Yêu cầu xác thực)"
                  : "LAN Enabled (Auth Required)"
                : language === "vi"
                ? "Chỉ chạy Local PC (Mặc định)"
                : "Local PC Only (Default)"}
            </LiquidBadge>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <ToggleRow
                title={language === "vi" ? "Bật LAN Access (Điện thoại cùng Wi-Fi)" : "Enable LAN Access"}
                description={
                  language === "vi"
                    ? "Chỉ cho phép các thiết bị trong mạng nội bộ (192.168.x.x / 10.x.x.x). Mọi kết nối LAN bắt buộc xác thực bằng mật khẩu/token và không bao giờ công khai ra Internet."
                    : "Allows devices on your private Wi-Fi LAN only. Always enforces password/token authentication and blocks public IPs."
                }
                checked={form.lan_access_enabled}
                onChange={(checked) =>
                  setForm({
                    ...form,
                    lan_access_enabled: checked,
                    access_auth_enabled: checked ? true : form.access_auth_enabled,
                  })
                }
              />

              <Field
                label={
                  form.has_access_secret
                    ? language === "vi"
                      ? "Đổi mật khẩu / Access Token LAN (tối thiểu 6 ký tự, để trống nếu giữ nguyên)"
                      : "Change LAN Password / Access Token (min 6 chars, leave blank to keep current)"
                    : language === "vi"
                    ? "Đặt mật khẩu / Access Token LAN (để trống khi bật LAN sẽ tự tạo token ngẫu nhiên)"
                    : "Set LAN Password / Access Token (auto-generated if left blank when enabling LAN)"
                }
              >
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--kh-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-10 pl-10 pr-4 rounded-xl liquid-input text-sm"
                  />
                </div>
              </Field>

              {generatedSecret && (
                <div className="rounded-2xl p-4 bg-emerald-500/12 border border-emerald-400/35 space-y-2">
                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-300">
                    {language === "vi"
                      ? "Access Token mới đã được tạo (chỉ hiển thị 1 lần):"
                      : "New Access Token Generated (shown once):"}
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-xl bg-black/20 font-mono-tech text-xs break-all">
                      {generatedSecret}
                    </code>
                    <LiquidButton type="button" variant="glass" size="sm" onClick={handleCopyToken}>
                      {copiedSecret ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedSecret ? "Copied" : "Copy"}</span>
                    </LiquidButton>
                  </div>
                </div>
              )}
            </div>

            {/* LAN Mobile Quick Connect Box */}
            <div className="rounded-2xl p-4 liquid-pill-subtle flex flex-col items-center justify-center text-center gap-3">
              <div className="text-xs font-semibold">
                {language === "vi" ? "Quét QR từ điện thoại" : "Scan from Phone"}
              </div>
              {sysInfo?.lan_web_urls?.[0] ? (
                <>
                  <QrCodeBox value={sysInfo.lan_web_urls[0]} size={132} />
                  <code className="text-xs font-mono-tech text-[var(--kh-accent)]">
                    {sysInfo.lan_web_urls[0]}
                  </code>
                  <p className="text-[11px] text-[var(--kh-text-muted)]">
                    {language === "vi"
                      ? "Chạy scripts\\start.ps1 -Lan trên PC Windows để mở truy cập Wi-Fi."
                      : "Run scripts\\start.ps1 -Lan on your Windows PC to listen on Wi-Fi LAN."}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[var(--kh-text-muted)]">
                  {language === "vi" ? "Đang dò địa chỉ IP LAN..." : "Detecting LAN IP..."}
                </p>
              )}
            </div>
          </div>
        </LiquidCard>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[var(--kh-text-secondary)]">{label}</span>
      {children}
    </label>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-xs font-semibold text-[var(--kh-text-primary)]">{title}</div>
        <div className="text-[11px] text-[var(--kh-text-muted)] mt-0.5 leading-relaxed">
          {description}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
          checked
            ? "bg-blue-500 border-blue-400"
            : "bg-[var(--kh-chip-bg)] border-[var(--kh-border)]"
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform mt-0.5 ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
