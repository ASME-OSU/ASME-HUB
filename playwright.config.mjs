import { defineConfig, devices } from "@playwright/test";

const port = 4173;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "browser",
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    // Route every external request, even on pages where the PWA registers.
    serviceWorkers: "block",
  },
  webServer: {
    command: `python3 browser/serve.py ${port}`,
    url: baseURL,
  },
});
