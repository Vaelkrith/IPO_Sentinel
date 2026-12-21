import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const path = process.env.CHROMIUM_PATH || '/usr/bin/chromium'
export default defineConfig({
  testDir: './e2e',
  timeout: 50000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:3400',
    launchOptions: existsSync(path) ? { executablePath: path } : {},
  },
  webServer: {
    url: 'http://localhost:3400/api/health',
    command: 'npm run demo',
    env: { PORT: '3400' },
    reuseExistingServer: !process.env.CI,
    timeout: 90000,
  },
})
