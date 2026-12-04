import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./__tests__/setup.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
      "@khoihub/ui": path.resolve(__dirname, "../../packages/ui/src/index.tsx"),
      "@khoihub/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts"),
      "@khoihub/config": path.resolve(__dirname, "../../packages/config/src/index.ts"),
    },
  },
});
