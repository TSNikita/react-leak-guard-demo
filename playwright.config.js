import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:5184', browserName: 'chromium' },
  webServer: { command: 'npm run dev -- --port 5184 --strictPort', url: 'http://127.0.0.1:5184', reuseExistingServer: !process.env.CI, timeout: 30000 },
});
