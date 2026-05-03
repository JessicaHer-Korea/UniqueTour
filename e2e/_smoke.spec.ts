import { test, expect } from '@playwright/test'

test('home redirects to /en and renders site name', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/en\/?$/)
  await expect(page.getByRole('heading', { name: 'Jeju Tour' })).toBeVisible()
})
