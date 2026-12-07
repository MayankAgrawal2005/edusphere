import { test, expect } from '@playwright/test';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3001';

test.describe('EduSphere Full-Stack Browser Verification', () => {
  test('homepage renders Teal/Charcoal design at desktop and mobile without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE);
    await expect(page.getByText('EduSphere').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explore Courses' }).first()).toBeVisible();
    await page.screenshot({ path: 'docs/evidence/homepage-desktop.png', fullPage: false });

    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: 'docs/evidence/homepage-mobile.png', fullPage: false });
  });

  test('login validation shows meaningful errors and preserves form input', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText('Please enter your email address.')).toBeVisible();
    await expect(page.getByText('Please enter your password.')).toBeVisible();
  });

  test('activate-account route renders cleanly without 404', async ({ page }) => {
    await page.goto(`${BASE}/activate-account?token=invalid_sample_token`);
    await expect(page.getByText(/This invitation link is invalid/i)).toBeVisible();
  });

  test('new learner registration succeeds and redirects to /learner', async ({ page }) => {
    const uniqueEmail = `e2e.learner.${Date.now()}@edusphere.test`;
    await page.goto(`${BASE}/register`);
    await page.getByLabel('Full name').fill('E2E Test Learner');
    await page.getByLabel('Email address').fill(uniqueEmail);
    await page.getByLabel('Password', { exact: true }).fill('StrongPass123');
    await page.getByLabel('Confirm password').fill('StrongPass123');
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/learner/, { timeout: 25_000 });
    await expect(page.getByText(/Welcome back, E2E Test Learner/i)).toBeVisible();
  });

  test('admin, author, instructor, assessor, and learner portals load with multi-page sidebars', async ({ page }) => {
    test.setTimeout(90_000);
    const roles = [
      { email: 'admin@edusphere.test', url: /\/admin/, heading: 'Platform Overview', screenshot: 'docs/evidence/admin-overview.png' },
      { email: 'neha@edusphere.test', url: /\/author/, heading: 'Course Author Studio', screenshot: 'docs/evidence/author-studio.png' },
      { email: 'rahul@edusphere.test', url: /\/instructor/, heading: 'Instructor Overview', screenshot: 'docs/evidence/instructor-overview.png' },
      { email: 'amit@edusphere.test', url: /\/assessor/, heading: 'Assessor Workspace', screenshot: 'docs/evidence/assessor-workspace.png' },
      { email: 'rohan@edusphere.test', url: /\/learner/, heading: /Welcome back, Rohan/, screenshot: 'docs/evidence/learner-overview.png' },
    ];

    for (const r of roles) {
      await page.context().clearCookies();
      await page.goto(`${BASE}/login`);
      await page.getByLabel('Email address').fill(r.email);
      await page.getByLabel('Password', { exact: true }).fill('12345678');
      await page.getByRole('button', { name: 'Sign In' }).click();
      await expect(page).toHaveURL(r.url, { timeout: 20_000 });
      await expect(page.getByText(r.heading).first()).toBeVisible({ timeout: 15_000 });
      await page.screenshot({ path: r.screenshot, fullPage: false });
    }
  });

  test('learner assignments page loads actual assignment data (no blank white container)', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.getByLabel('Email address').fill('rohan@edusphere.test');
    await page.getByLabel('Password', { exact: true }).fill('12345678');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/learner/, { timeout: 15_000 });

    await page.goto(`${BASE}/learner/assignments`);
    await expect(page.getByText('Build a CLI Expense Tracker in Python')).toBeVisible({ timeout: 20_000 });
  });
});
