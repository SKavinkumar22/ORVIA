import { test, expect } from '@playwright/test'

const BASE_URL = 'http://localhost:5173/'

const viewports = [
  { name: 'Small Mobile', width: 320, height: 568 },
  { name: 'Standard Mobile', width: 375, height: 812 },
  { name: 'Large Mobile', width: 430, height: 932 },
  { name: 'Tablet Portrait', width: 768, height: 1024 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Laptop', width: 1366, height: 768 },
  { name: 'Full HD Desktop', width: 1920, height: 1080 },
  { name: '4K Desktop', width: 3840, height: 2160 },
]

const requiredSections = [
  'about',
  'vision',
  'why-orvia',
  'destinations',
  'experiences',
  'travel-classes',
  'services',
  'passenger-journey',
  'reviews',
  'faq',
  'next-horizon',
]

for (const viewport of viewports) {
  test(`${viewport.name} - ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    test.setTimeout(60000)

    const runtimeErrors: string[] = []

    page.on('pageerror', (error) => {
      runtimeErrors.push(error.message)
    })

    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    })

    await page.emulateMedia({
      reducedMotion: 'reduce',
    })

    const response = await page.goto(BASE_URL, {
      waitUntil: 'domcontentloaded',
    })

    expect(response?.ok()).toBeTruthy()

    await page.evaluate(() => document.fonts.ready)

    // 1. Verify all required sections

    for (const section of requiredSections) {
      await expect(
        page.locator(`#${section}`),
      ).toBeVisible()
    }

    // 2. Verify horizontal overflow

    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }))

    expect.soft(
      dimensions.pageWidth,
      'Unexpected horizontal page overflow',
    ).toBeLessThanOrEqual(dimensions.viewportWidth + 1)

    // 3. Verify images, including lazy-loaded images

    const images = page.locator('.landing-page img')

    expect(await images.count()).toBeGreaterThan(0)

    const brokenImages = await images.evaluateAll(
      async (elements) => {
        const failed: string[] = []

        for (const element of elements) {
          const img = element as HTMLImageElement

          img.loading = 'eager'

          try {
            await img.decode()

            if (img.naturalWidth === 0) {
              failed.push(img.src)
            }
          } catch {
            failed.push(img.src)
          }
        }

        return failed
      },
    )

    expect.soft(
      brokenImages,
      'Broken landing page images',
    ).toEqual([])

    // 4. Verify description font sizes

    const expectedFontSize =
      viewport.width <= 767 ? '13px' : '14px'

    const descriptions = page.locator(
      [
        '.editorial-pair article p',
        '.reason-grid article p',
        '.experience-list dd',
        '.class-card p',
        '.service-grid li p',
        '.journey-grid li p',
        '.destination-copy p:not(.eyebrow)',
        '.about-orvia-description',
      ].join(','),
    )

    expect(await descriptions.count()).toBeGreaterThan(0)

    const incorrectFonts = await descriptions.evaluateAll(
      (elements, expected) =>
        elements
          .filter(
            (element) =>
              getComputedStyle(element).fontSize !== expected,
          )
          .map((element) => ({
            text: element.textContent?.trim().slice(0, 80),
            fontSize: getComputedStyle(element).fontSize,
          })),
      expectedFontSize,
    )

    expect.soft(
      incorrectFonts,
      'Incorrect description font sizes',
    ).toEqual([])

    // 5. Verify header and footer

    await expect(
      page.locator('.landing-header'),
    ).toBeVisible()

    await expect(
      page.locator('.landing-footer'),
    ).toBeVisible()

    // 6. Verify JavaScript runtime errors

    expect.soft(
      runtimeErrors,
      'Browser runtime errors',
    ).toEqual([])

    console.log(
      `${viewport.name}: ${viewport.width}x${viewport.height} checked`,
    )
  })
}