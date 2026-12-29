import { getStoredToken } from '@/lib/authClient';
import type { IntercessoryPrayer } from '@/app/types';

// Reads the prayers for others that older versions of the app saved online for every signed-in person. New ones stay on
// the phone and go online only in the optional prayer backup (lib/prayerBackup.ts).
// Sends the stored token, because cookies don't always ride along inside the Android app.

function authHeaders(): HeadersInit {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchIntercessoryPrayers(): Promise<IntercessoryPrayer[]> {
  const res = await fetch('/api/intercessory-prayers', {
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { prayers?: IntercessoryPrayer[] };
  return data.prayers ?? [];
}
