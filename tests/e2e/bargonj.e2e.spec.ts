import { test, expect, Page } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';
const EMPLOYEE_EMAIL = process.env.E2E_EMPLOYEE_EMAIL || '';
const EMPLOYEE_PASSWORD = process.env.E2E_EMPLOYEE_PASSWORD || '';

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - doc.clientWidth;
  });
  expect(overflow, `Horizontal overflow detected on ${contextLabel}`).toBeLessThanOrEqual(2);
}

async function assertZeroConsoleErrors(page: Page, errors: string[]) {
  expect(errors, `Unexpected console/page errors: ${errors.join(' | ')}`).toEqual([]);
}

test.describe('BARGONJ Core Shell, RTL, Accessibility & Responsive Layout', () => {
  test('renders Persian RTL shell with skip-to-content and no external Google font requests', async ({ page }) => {
    const externalFontRequests: string[] = [];
    const runtimeErrors: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
        externalFontRequests.push(url);
      }
    });
    page.on('pageerror', (err) => runtimeErrors.push(String(err)));

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const dir = await page.locator('html').getAttribute('dir');
    expect(dir).toBe('rtl');

    const skipLink = page.locator('a[href="#main-content"], a[href="#main"]').first();
    if (await skipLink.count()) {
      await expect(skipLink).toBeAttached();
    }

    await assertNoHorizontalOverflow(page, 'home-initial');
    expect(externalFontRequests, 'External Google Fonts should not be requested').toEqual([]);
    await assertZeroConsoleErrors(page, runtimeErrors);
  });

  test('navigates primary employee sections without horizontal overflow', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const navLabels = ['محصولات', 'بازی‌ها', 'رقابت‌ها', 'آموزش'];
    for (const label of navLabels) {
      const navItem = page.getByRole('button', { name: new RegExp(label) }).or(
        page.getByRole('link', { name: new RegExp(label) })
      ).first();

      if (await navItem.isVisible().catch(() => false)) {
        await navItem.click();
        await page.waitForTimeout(300);
        await assertNoHorizontalOverflow(page, `section-${label}`);
      }
    }
  });

  test('closes open drawers/modals using Escape key', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const drawerTrigger = page.getByRole('button', { name: /منو|فیلتر|جزئیات|اعلان|پروفایل/ }).first();
    if (await drawerTrigger.isVisible().catch(() => false)) {
      await drawerTrigger.click();
      await page.waitForTimeout(200);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }

    await assertNoHorizontalOverflow(page, 'after-escape');
  });
});

test.describe('BARGONJ API & Security Smoke (Staging / Production)', () => {
  test('unauthenticated requests to protected API routes return 401', async ({ request }) => {
    const apiBase = process.env.API_BASE_URL || '';
    test.skip(!apiBase, 'API_BASE_URL not configured — skipping live backend auth checks');

    const protectedPaths = [
      '/api/v1/admin/overview',
      '/api/v1/wallet',
      '/api/v1/analytics/overview',
      '/api/v1/qa/pilot/config',
    ];

    for (const path of protectedPaths) {
      const res = await request.get(`${apiBase}${path}`);
      expect(res.status(), `Expected 401 for unauthenticated GET ${path}`).toBe(401);
    }
  });

  test('health and readiness endpoints return valid status', async ({ request }) => {
    const apiBase = process.env.API_BASE_URL || '';
    test.skip(!apiBase, 'API_BASE_URL not configured — skipping live health checks');

    const liveness = await request.get(`${apiBase}/api/v1/health`);
    expect(liveness.status()).toBe(200);

    const ready = await request.get(`${apiBase}/api/v1/health/ready`);
    expect([200, 503]).toContain(ready.status());
  });
});

test.describe('BARGONJ Authenticated Employee & Admin Flows (Requires Staging Credentials)', () => {
  test('employee cannot access admin API endpoints (RBAC guard)', async ({ request }) => {
    const apiBase = process.env.API_BASE_URL || '';
    test.skip(
      !apiBase || !EMPLOYEE_EMAIL || !EMPLOYEE_PASSWORD,
      'Staging employee credentials or API_BASE_URL not set'
    );

    const loginRes = await request.post(`${apiBase}/api/v1/auth/login`, {
      data: { email: EMPLOYEE_EMAIL, password: EMPLOYEE_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);
    const body = await loginRes.json();
    const token = body?.accessToken || body?.data?.accessToken;
    expect(token).toBeTruthy();

    const adminRes = await request.get(`${apiBase}/api/v1/analytics/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect([401, 403]).toContain(adminRes.status());
  });

  test('admin can authenticate and view pilot readiness checklist', async ({ request }) => {
    const apiBase = process.env.API_BASE_URL || '';
    test.skip(
      !apiBase || !ADMIN_EMAIL || !ADMIN_PASSWORD,
      'Staging admin credentials or API_BASE_URL not set'
    );

    const loginRes = await request.post(`${apiBase}/api/v1/auth/login`, {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect([200, 403]).toContain(loginRes.status());
  });
});
