// UI audit screenshot capture — remote adagio prod surface
import { chromium } from 'playwright'

const BASE = process.env.AUDIT_URL || 'http://adagio.local:5200'
const OUT = 'screenshots'

const shots = [
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'mobile-375', width: 375, height: 812 },
]

const browser = await chromium.launch()
for (const s of shots) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height },
    ignoreHTTPSErrors: true,
    deviceScaleFactor: 2,
  })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/audit-${s.name}.png`, fullPage: true })

  // dark mode if a toggle exists
  const darkBtn = page.locator('[aria-label*="theme" i], [aria-label*="dark" i], [aria-label*="mode" i]').first()
  if (await darkBtn.count()) {
    await darkBtn.click().catch(() => {})
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${OUT}/audit-${s.name}-dark.png`, fullPage: true })
    await darkBtn.click().catch(() => {})
  }
  await ctx.close()
}
await browser.close()
console.log('done')
