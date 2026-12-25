import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 12000 },
  use: {
    baseURL: "http://127.0.0.1:3000",
    channel: process.platform === "win32" ? "chrome" : undefined,
    screenshot: "only-on-failure",
  },
});
