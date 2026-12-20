import { defineConfig } from '@playwright/test'

const external = process.env.TEST_URL
const baseURL = external || 'http://127.0.0.1:4173/plazma-853933/'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL,
    locale: 'ru-RU',
    trace: 'retain-on-failure',
  },
  webServer: external ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --base /plazma-853933/',
    url: baseURL,
  },
})
