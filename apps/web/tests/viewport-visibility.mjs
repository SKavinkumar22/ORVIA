import { expect } from '@playwright/test'

// Check before Playwright can auto-scroll a click target into view.
export async function expectReachable(target) {
  await expect
    .poll(
      () =>
        target.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const viewport = window.visualViewport
          const width = Math.min(
            document.documentElement.clientWidth,
            viewport?.width ?? innerWidth,
          )
          const height = viewport?.height ?? innerHeight
          if (
            !r.width ||
            !r.height ||
            r.top < -0.5 ||
            r.left < -0.5 ||
            r.bottom > height + 0.5 ||
            r.right > width + 0.5
          )
            return ['outside viewport', r.toJSON(), width, height]
          for (
            let a = el.parentElement;
            a && a !== document.body;
            a = a.parentElement
          ) {
            const s = getComputedStyle(a),
              b = a.getBoundingClientRect()
            if (
              s.overflowY !== 'visible' &&
              (r.top < b.top + a.clientTop - 1 ||
                r.bottom > b.top + a.clientTop + a.clientHeight + 1)
            )
              return ['vertical clip', a.className]
            if (
              s.overflowX !== 'visible' &&
              (r.left < b.left + a.clientLeft - 1 ||
                r.right > b.left + a.clientLeft + a.clientWidth + 1)
            )
              return ['horizontal clip', a.className]
          }
          for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) {
            for (const x of [
              r.left + r.width * 0.2,
              r.left + r.width * 0.5,
              r.right - r.width * 0.2,
            ]) {
              const hit = document.elementFromPoint(x, y)
              if (!el.contains(hit)) return ['covered', hit?.className, x, y]
            }
          }
          return []
        }),
      { timeout: 2000 },
    )
    .toEqual([])
}

export async function checkEnd(page, action) {
  await page.evaluate(async () => {
    const root = document.scrollingElement
    for (
      let y = scrollY;
      y < root.scrollHeight - innerHeight;
      y += Math.max(50, innerHeight / 4)
    ) {
      window.scrollTo({ top: y, behavior: 'instant' })
      await new Promise(requestAnimationFrame)
    }
    window.scrollTo({ top: root.scrollHeight, behavior: 'instant' })
    await new Promise(requestAnimationFrame)
  })
  await expectReachable(page.locator('.od-disclaimer'))
  if (action) await expectReachable(action)
}
