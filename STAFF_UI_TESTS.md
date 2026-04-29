# Staff UI Test Guide

This document describes how to add and run end‑to‑end UI tests for the **staff** user role using **Playwright**.

---

## 1. Install Playwright (once per project)
```bash
npm i -D @playwright/test
npx playwright install   # downloads Chromium, Firefox, WebKit
```

## 2. Add Playwright configuration
Create a folder `e2e/` and a config file `e2e/playwright.config.ts`:
```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  reporter: [['html', { open: 'never' }]],
  use: {
    baseURL: process.env.TEST_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

## 3. Add a test script to `package.json`
```json
"scripts": {
  "...": "...",
  "test:e2e": "playwright test"
}
```

## 4. Write the staff‑login test
Create `e2e/staff-login.spec.ts`:
```ts
import { test, expect } from '@playwright/test';

test.describe('Staff user UI flow', () => {
  const staffCreds = { email: 'staff@example.com', password: 'secret' };

  test('Staff can log in and see the leads page', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name="email"]', staffCreds.email);
    await page.fill('input[name="password"]', staffCreds.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/leads**');
    await expect(page.locator('text=Leads')).toBeVisible();
    await expect(page.locator('button', { hasText: 'Create Lead' })).toBeVisible();
    await expect(page.locator('button', { hasText: 'Create Branch' })).toBeHidden();
    const rows = await page.locator('table tbody tr').count();
    expect(rows).toBeGreaterThanOrEqual(0);
  });
});
```

## 5. Run the UI tests locally
1. **Start the Next.js server** (in one terminal):
   ```bash
   npm run dev   # or npm start after a build
   ```
2. **Execute the test suite** (in another terminal):
   ```bash
   npm run test:e2e
   ```
   - The suite runs headless by default.
   - To see the browser UI, add `--headed`:
     ```bash
     npx playwright test --headed
     ```
   - Test results and an HTML report are generated in `playwright-report/`.

## 6. CI integration (GitHub Actions example)
```yaml
name: UI Smoke Tests
on: [push, pull_request]
jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - name: Build & start server
        run: |
          npm run build
          npm start &
          npx wait-on http://localhost:3000
      - run: npx playwright install --with-deps
      - run: npm run test:e2e
      - name: Upload report on failure
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report/
```

---

### Quick checklist before running
- `npm ci` (or `npm install`) completed.
- Playwright browsers installed (`npx playwright install`).
- Server running (`npm run dev` or `npm start`).
- Use the same staff credentials as the API unit tests (`staff@example.com` / `secret`).

Following these steps gives you a reliable, automated UI smoke test that verifies the staff login flow and core staff‑only pages, helping you monitor that the site is working correctly after each change.
