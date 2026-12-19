import assert from 'node:assert/strict';
import test from 'node:test';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { generateVapidKeys } from '@portable/web-push';

test('device-scoped reminders are cancellable and duplicate saves deliver once', async () => {
  const keys = await generateVapidKeys();
  const uaKeys = await generateVapidKeys();
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/synthetic-test',
    keys: { p256dh: uaKeys.publicKey, auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url') },
  };
  const output = await build({
    entryPoints: ['worker/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    external: ['cloudflare:*', 'node:*'],
  });
  const delivery = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: output.outputFiles[0].text,
    compatibilityDate: '2026-12-09',
    compatibilityFlags: ['nodejs_compat'],
    durableObjects: { REMINDERS: { className: 'ReminderDO', useSQLite: true } },
    bindings: {
      PUSH_PUBLIC_KEY: keys.publicKey,
      PUSH_PRIVATE_KEY: keys.privateKey,
      PUSH_SUBJECT: 'mailto:push@example.test',
    },
    outboundService: async (req) => {
      delivery.push({
        url: req.url,
        auth: (req.headers.get('authorization') || '').startsWith('vapid'),
        encrypted: req.headers.get('content-encoding'),
        bytes: (await req.arrayBuffer()).byteLength,
      });
      return new Response(null, { status: 201 });
    },
  }));
  const origin = 'https://kinovault.example';
  const token = 'ab'.repeat(32);
  const post = (body, key = token, from = origin) => mf.dispatchFetch(origin + '/api/reminders', {
    method: 'POST',
    headers: {
      Origin: from,
      'Content-Type': 'application/json',
      'X-KinoVault-Reminder-Key': key,
    },
    body: JSON.stringify(body),
  });
  try {
    const config = await mf.dispatchFetch(origin + '/api/reminders');
    assert.deepEqual(await config.json(), { publicKey: keys.publicKey });
    const base = { action: 'save', subscription, reminder: {
      id: 'r_ep1', at: Date.now() + 2000, title: 'Test title', label: 'Episode 1',
    } };
    assert.equal((await post(base, token, 'https://other.example')).status, 403);
    assert.equal((await post({ ...base, subscription: { ...subscription, endpoint: 'https://example.test/other' } })).status, 400);
    assert.equal((await post({ action: 'remove', id: 'r_' + 'a'.repeat(5000) })).status, 400);
    assert.equal((await post(base)).status, 200);
    assert.equal((await post(base)).status, 200);
    const list = await (await post({ action: 'list' })).json();
    assert.deepEqual(list.pending, [base.reminder]);
    assert.deepEqual(await (await post({ action: 'list' }, 'cd'.repeat(32))).json(), { pending: [] });
    assert.equal((await post({ ...base, reminder: { ...base.reminder, id: 'r_ep2' } })).status, 200);
    assert.equal((await post({ action: 'remove', id: 'r_ep2' })).status, 200);
    const end = Date.now() + 8000;
    while (!delivery.length && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(delivery.length, 1);
    assert.equal(delivery[0].url, subscription.endpoint);
    assert.equal(delivery[0].encrypted, 'aes128gcm');
    assert.equal(delivery[0].auth, true);
    assert.ok(delivery[0].bytes > 30);
    assert.equal((await post({ ...base, reminder: { ...base.reminder, at: Date.now() + 60_000 } })).status, 409);
    assert.deepEqual(await (await post({ action: 'list' })).json(), { pending: [] });
  } finally {
    await mf.dispose();
  }
});
