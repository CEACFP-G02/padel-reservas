import { defineConfig, devices } from '@playwright/test';

import { OWNER_STATE, loadEnvFile } from './env';

loadEnvFile();

export default defineConfig({
  testDir: '.',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4200',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    reducedMotion: 'no-preference',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      // The first request to a cold `ng serve` can stall while Vite optimises dependencies.
      retries: 1,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium',
      testMatch: /specs\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
        storageState: OWNER_STATE,
      },
    },
    {
      // Opt-in data prep (npm run screenshots:prepare), never part of the default run.
      name: 'prepare',
      testMatch: /prepare\/.*\.prepare\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: OWNER_STATE,
      },
    },
  ],
});
