import { test, expect } from '@playwright/test';

test.skip(!!process.env.CI, 'Needs local backend');
test('GET /jobs without login returns 401', async ({ request }) => {
  const res = await request.get('http://localhost:8000/jobs');
  expect(res.status()).toBe(401);
});