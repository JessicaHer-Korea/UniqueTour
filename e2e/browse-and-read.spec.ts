import { test, expect } from '@playwright/test'

test.describe('M1 — browse and read', () => {
  test('home shows the theme filter and either the map canvas or the list fallback', async ({ page }) => {
    await page.goto('/en')
    await expect(page.getByRole('button', { name: 'Hiking & Trekking' })).toBeVisible()

    // The MapView component is dynamically imported. After mount, it either:
    // (a) initializes Mapbox GL — `canvas.mapboxgl-canvas` appears; OR
    // (b) detects no token / load failure — renders a "View list instead" link.
    // Pass if either state is reached within 15s.
    const canvas = page.locator('canvas.mapboxgl-canvas').first()
    const fallback = page.getByRole('link', { name: /view list instead/i })
    await expect(canvas.or(fallback)).toBeVisible({ timeout: 15_000 })
  })

  test('list view filters by theme', async ({ page }) => {
    await page.goto('/en/list')
    const allText = await page.getByRole('heading', { level: 1 }).textContent()
    const allMatch = allText?.match(/All spots \((\d+)\)/)
    const all = Number(allMatch?.[1] ?? 0)

    await page.goto('/en/list?theme=hiking')
    const hikingText = await page.getByRole('heading', { level: 1 }).textContent()
    const hikingMatch = hikingText?.match(/All spots \((\d+)\)/)
    const hiking = Number(hikingMatch?.[1] ?? 0)

    expect(hiking).toBeLessThan(all)
    expect(hiking).toBeGreaterThan(0)
  })

  test('clicking a list card opens the spot page', async ({ page }) => {
    await page.goto('/en/list')
    const firstCard = page.locator('main a[href^="/en/spot/"]').first()
    // The nameEn is in a `div.text-base.font-semibold` inside the card link
    const cardName = await firstCard.locator('div.text-base').first().textContent()
    await firstCard.click()
    await expect(page).toHaveURL(/\/en\/spot\/[^/]+$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(cardName?.trim() ?? '')
  })
})
