/**
 * Playwright configuration: browser journeys and axe accessibility scans.
 *
 * Responsibility: run e2e/ at desktop size (1440x900) and at the 390x844 phone viewport against
 * the production build served by the real server (`npm start`), or against a deployed site when
 * E2E_BASE_URL is set, so the same suite verifies the live URL. Local runs blank the gateway
 * settings, so every AI feature answers with its labelled offline twin and the run is
 * deterministic. Boundary: test tooling only; the journeys live in e2e/.
 */
import { defineConfig, devices } from '@playwright/test';

/** Local server port; matches the container port and the server's PORT default. */
const LOCAL_PORT = 8080;

/**
 * Per journey: against a live deployment one AI step can wait out every model attempt in turn
 * (models x LLM_TIMEOUT_MS: 3 x 25 s with Vertex in front) before the offline answer renders, plus
 * the journey's other steps.
 */
const E2E_TEST_TIMEOUT_MS = 150_000;

/** Per assertion: every model attempt (3 x 25 s) plus 15 s for the page to render the answer. */
const E2E_EXPECT_TIMEOUT_MS = 90_000;

/** `npm start` serves an existing build, so two minutes covers even a cold first start. */
const SERVER_START_TIMEOUT_MS = 120_000;

const liveBaseUrl = process.env.E2E_BASE_URL;
const baseURL = liveBaseUrl ?? `http://localhost:${LOCAL_PORT}`;

export default defineConfig({
  testDir: 'e2e',
  timeout: E2E_TEST_TIMEOUT_MS,
  expect: { timeout: E2E_EXPECT_TIMEOUT_MS },
  fullyParallel: false,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI === undefined ? 0 : 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // 390x844 is the phone viewport every user-facing change is verified at.
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  ...(liveBaseUrl === undefined
    ? {
        webServer: {
          command: 'npm start',
          url: `http://localhost:${LOCAL_PORT}/api/health`,
          reuseExistingServer: process.env.CI === undefined,
          timeout: SERVER_START_TIMEOUT_MS,
          // Offline and deterministic: with the gateway blank, the offline twins answer.
          env: {
            PORT: String(LOCAL_PORT),
            LLM_SERVICE_URL: '',
            LLM_SERVICE_KEY: '',
            LLM_UPSTREAM_KEY: '',
            WEATHER_SOURCE: 'offline',
          },
        },
      }
    : {}),
});
