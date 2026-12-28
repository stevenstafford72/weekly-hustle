import { test, expect } from '@playwright/test';

test('sign-in page loads', async ({ page }) => {
  await page.goto('https://weekly-hustle-chi.vercel.app/');
  await expect(
    page.getByRole('button', { name: 'Email me a sign-in link' })
  ).toBeVisible();
});