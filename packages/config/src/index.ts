export const KHOIHUB_BRAND = {
  name: "KHOIHUB",
  tagline: "One Ecosystem. Unlimited Possibilities.",
  universeLine: "YOUR PERSONAL DIGITAL UNIVERSE.",
  version: "1.0.0",
  defaultWebPort: 3000,
  defaultApiPort: 8000,
  defaultDownloadsPath: "D:\\app\\TienLoi\\KHOIHUB\\storage\\downloads",
} as const;

export const KHOIHUB_ROUTES = {
  hub: "/",
  stream: "/stream",
  streamManager: "/stream/manager",
  streamHistory: "/stream/history",
  settings: "/settings",
  system: "/system",
  offline: "/offline",
} as const;
