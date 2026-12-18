import { expect, test } from '@playwright/test';

for (const language of ['de', 'en'] as const) {
  test(`guest navigation is accessible and fits the viewport (${language})`, async ({ page, isMobile }) => {
    // Guest-mode checks use local fixtures and never send requests to live APIs.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === 'http://127.0.0.1:4181' ? route.continue() : route.abort();
    });
    await page.addInitScript(lang => localStorage.setItem('kinovault-language', lang), language);
    await page.goto('/');
    const guest = page.getByRole('button', { name: language === 'de' ? /Erst mal entdecken/ : /Explore first/ });
    await expect(guest).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await guest.click();
    const viewport = page.locator('meta[name="viewport"]');
    await expect(viewport).not.toHaveAttribute('content', /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\s*,|$)/i);
    if (isMobile) {
      const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
      await expect(nav).toBeVisible();
      const menu = page.getByRole('button', { name: language === 'de' ? 'Funktionsmenü öffnen' : 'Open function menu' });
      await expect(menu).toBeVisible();
      const bounds = await menu.boundingBox();
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      await menu.click();
      const dialog = page.getByRole('dialog', { name: language === 'de' ? 'Funktionen' : 'Functions' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: language === 'de' ? 'Einstellungen öffnen' : 'Open settings' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
    } else {
      await expect(page.getByRole('navigation', { name: language === 'de' ? 'Hauptnavigation' : 'Main navigation' })).toBeVisible();
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
