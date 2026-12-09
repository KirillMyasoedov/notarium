import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  fullyParallel: false,
  use: {
    baseURL: "http://127.0.0.1:1420",
    headless: true,
    launchOptions: {
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
      args: ["--no-sandbox"],
    },
  },
  webServer: {
    command:
      "npm run ui:build && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 1420 --strictPort",
    timeout: 120000,
    url: "http://127.0.0.1:1420",
    reuseExistingServer: false,
  },
  reporter: "list",
});
