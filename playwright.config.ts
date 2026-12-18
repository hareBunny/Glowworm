import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  use: { baseURL: "http://localhost:5173", channel: "chrome" },
  webServer: {
    command: "pnpm dev",
    url: "http://127.0.0.1:3000/api/home",
    reuseExistingServer: true,
    timeout: 90000,
  },
});
