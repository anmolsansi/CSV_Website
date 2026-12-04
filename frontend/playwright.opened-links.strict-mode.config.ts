import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5184'

export default defineConfig({
  testDir: './fixtures/opened-links',
  workers: 1,
  reporter: 'list',
  projects: [
    { name: 'fixture-strict-mode', testMatch: 'strict-mode.spec.ts', use: { ...devices['Desktop Chrome'], baseURL } },
  ],
  webServer: {
    command: 'npm exec -- vite --config fixtures/opened-links/vite.config.js --host 127.0.0.1 --port 5184 --strictPort',
    env: { VITE_API_URL: '/api' },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
  },
})
