import { defineConfig } from "@playwright/test";

// End-to-end tests against the dev server. USGS requests are answered from fixtures (e2e/fixtures), so
// the tests don't depend on what the live feed holds today. WebGL runs on SwiftShader in headless Chrome.
const PORT = Number(process.env.E2E_PORT ?? 3400);

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
