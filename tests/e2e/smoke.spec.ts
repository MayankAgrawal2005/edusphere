import { test, expect } from '@playwright/test';

test.describe('EduSphere E2E Smoke Suite', () => {
  test('homepage loads with EduSphere branding and navigation links', async ({ page }) => {
    await page.goto(process.env.E2E_BASE_URL || 'http://localhost:3000');
    await expect(page.getByText('EduSphere').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explore Courses' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Login' })).toBeVisible();
  });

  test('login form validates empty fields with meaningful error messages', async ({ page }) => {
    await page.goto(`${process.env.E2E_BASE_URL || 'http://localhost:3000'}/login`);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText('Please enter your email address.')).toBeVisible();
    await expect(page.getByText('Please enter your password.')).toBeVisible();
  });
});
