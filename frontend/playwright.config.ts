import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        channel: process.platform === "win32" ? "msedge" : undefined,
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        defaultBrowserType: "chromium",
        channel: process.platform === "win32" ? "msedge" : undefined,
      },
    },
  ],
  webServer: [
    {
      command: "npm run start",
      url: "http://localhost:3000/en",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
    {
      command: "npx tsx ../backend/scripts/e2e-server.ts",
      url: "http://localhost:5000/health",
      env: { NODE_ENV: "test" },
      reuseExistingServer: false,
      timeout: 180000,
    },
  ],
});
