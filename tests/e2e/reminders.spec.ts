import { expect, test } from '@playwright/test';

test('a guest opts into one Watchlist release and can cancel the reminder', async ({ browserName, page }) => {
  test.skip(browserName !== 'chromium', 'Browser push is stubbed for Chromium.');
  const future = new Date(Date.now() + 2 * 86_400_000).toISOString();
  const entry = {
    id: 'guest-release-fixture',
    title: 'My test release',
    mediaType: 'movie',
    source: 'manual',
    genres: [],
    providers: [],
    notes: 'private watchlist note',
    watchStatus: 'watchlist',
    watchedEpisodes: 0,
    releaseDate: future.slice(0, 10),
    addedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await page.addInitScript((fixture) => {
    localStorage.setItem('kinovault-language', 'de');
    localStorage.setItem('kinovault:guest-mode', 'active');
    localStorage.setItem('kinovault-cleaned-v1', 'done');
    localStorage.setItem('kinovault:anon:entries', JSON.stringify([fixture]));
    Object.defineProperty(Notification, 'permission', { value: 'default' });
    Object.defineProperty(Notification, 'requestPermission', { value: () => Promise.resolve('granted') });
    Object.defineProperty(ServiceWorkerContainer.prototype, 'getRegistration', { value: async () => ({
      active: {},
      pushManager: {
        getSubscription: async () => null,
        subscribe: async () => ({ toJSON: () => ({ endpoint: 'fixture' }) }),
      },
    }) });
  }, entry);
  let pending: unknown[] = [];
  let saves = 0;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://127.0.0.1:4181') return route.abort();
    if (url.pathname !== '/api/reminders') return route.continue();
    if (route.request().method() === 'GET') return route.fulfill({ json: { publicKey: 'BA' } });
    const data = route.request().postDataJSON();
    if (data.action === 'save') {
      saves += 1;
      expect(data.reminder.title).toBe(entry.title);
      expect(JSON.stringify(data)).not.toContain(entry.notes);
      pending = [data.reminder];
    } else if (data.action === 'remove') {
      pending = [];
    }
    return route.fulfill({ json: { pending } });
  });
  await page.goto('/?tab=calendar');
  const release = page.getByRole('article').filter({ hasText: entry.title });
  const enable = release.getByRole('button', { name: 'Erinnere mich' });
  await expect(enable).toBeVisible();
  expect(saves).toBe(0);
  await enable.click();
  const enabled = release.getByRole('button', { name: 'Erinnerung aktiv' });
  await expect(enabled).toHaveAttribute('aria-pressed', 'true');
  expect(saves).toBe(1);
  await enabled.click();
  await expect(enable).toBeVisible();
  expect(pending).toEqual([]);
});
