import { test, expect } from '@playwright/test'

test('home redirects to /en and renders site name', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/en\/?$/)
  await expect(page.getByRole('link', { name: 'Jeju Tour' })).toBeVisible()
})
