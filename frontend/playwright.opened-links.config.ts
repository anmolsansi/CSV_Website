import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './fixtures/opened-links',
  workers: 1,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'] },
  projects: [
    { name: 'fixture-preview', testMatch: 'opened-links.spec.ts', use: { baseURL: 'http://127.0.0.1:5183' } },
  ],
  webServer: {
    command: 'npm exec -- vite build --config fixtures/opened-links/vite.config.js && npm exec -- vite preview --config fixtures/opened-links/vite.config.js --host 127.0.0.1 --port 5183 --strictPort',
    env: { VITE_API_URL: '/api' },
    url: 'http://127.0.0.1:5183',
    reuseExistingServer: false,
    timeout: 120000,
  },
})
