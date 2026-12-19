import { useEffect, useState } from 'react';
import {
  fetchReminderSetup,
  isReminderWebApp,
  removeReleaseReminder,
  type ReleaseReminder,
  saveReleaseReminder,
  supportsReminderPush,
} from '../services/releaseReminders';

export function useReleaseReminders() {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [pending, setPending] = useState<ReleaseReminder[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const supported = supportsReminderPush();

  useEffect(() => {
    if (!isReminderWebApp()) return;
    let active = true;
    void fetchReminderSetup().then((setup) => {
      if (!active) return;
      setPublicKey(setup.publicKey);
      setPending(setup.pending);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function toggle(reminder: ReleaseReminder) {
    if (!publicKey || busy) return;
    setBusy(true);
    setError('');
    try {
      const current = pending.some((r) => r.id === reminder.id);
      setPending(await (current
        ? removeReleaseReminder(reminder.id)
        : saveReleaseReminder(reminder, publicKey)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unavailable');
    } finally {
      setBusy(false);
    }
  }

  return { configured: Boolean(publicKey), supported, pending, busy, error, toggle };
}
