import { defineConfig, devices } from '@playwright/test';

const WEB = 'http://localhost:5173';
const API = 'http://localhost:8787';

/**
 * 받기 화면 E2E (#38). 로컬 API(wrangler, D1·R2 에뮬레이션)와 Vite 개발 서버를 함께 쓴다.
 * 이미 떠 있으면 재사용한다 (reuseExistingServer). D1 마이그레이션은 미리 적용돼 있어야 한다.
 */
export default defineConfig({
  testDir: './e2e',
  // 상자 상태를 공유하므로 순서대로 한 번에 하나씩 실행한다
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  // 실행 산출물(trace, 실패 스크린샷)은 git 제외 폴더로 보낸다. 저장소 .gitignore는 건드리지 않는다
  outputDir: '../../.ai-context/test-results',
  use: {
    baseURL: WEB,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // wrangler dev. 테스트마다 상자를 새로 만들어서 IP당 요청 제한(기본 1분 10개)을 크게 푼다
      command:
        'pnpm -C ../api exec wrangler dev --var RATE_LIMIT_CREATE:100000 --var RATE_LIMIT_OPEN:100000',
      url: `${API}/api/health`,
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'pnpm dev',
      url: WEB,
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
