import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4186/'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL,
    locale: 'ru-RU',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node server/index.ts',
    env: { HOST: '127.0.0.1', PORT: '4186', DB_PATH: ':memory:' },
    url: baseURL + 'api/health',
  },
})
