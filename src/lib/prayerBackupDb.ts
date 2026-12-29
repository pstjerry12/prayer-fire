import type { BackupDoc } from './prayerBackup';

// The database side of the prayer backup. The merge rules (lib/prayerBackup.ts) are handed in by the caller.

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> };
type Pool = { connect: () => Promise<Queryable & { release: () => void }> };

/** The stored copy, or null when this person has no backup. */
export async function readBackup(db: Queryable, userId: string): Promise<unknown> {
  const { rows } = await db.query('select data from prayer_backup where user_id = $1', [userId]);
  return rows[0]?.data ?? null;
}

/**
 * Merges a phone's copy into the backup and returns the result. Null when the person has no backup: only `start` (they just
 * said yes) may create one, so an old phone cannot bring back a backup that was turned off on another phone.
 */
export async function saveBackup(pool: Pool, userId: string, merge: (stored: unknown) => BackupDoc, start: boolean): Promise<BackupDoc | null> {
  const db = await pool.connect();
  try {
    await db.query('begin');
    if (start) await db.query('insert into prayer_backup (user_id, data) select $1, $2::jsonb where exists (select 1 from users where id = $1) on conflict (user_id) do nothing', [userId, JSON.stringify({ v: 1 })]);
    // Locked, so two phones saving at the same moment are merged one after the other.
    const { rows } = await db.query('select data from prayer_backup where user_id = $1 for update', [userId]);
    if (!rows[0]) {
      await db.query('commit');
      return null;
    }
    const merged = merge(rows[0].data);
    await db.query('update prayer_backup set data = $2, updated_at = now() where user_id = $1', [userId, JSON.stringify(merged)]);
    await db.query('commit');
    return merged;
  } catch (err) {
    await db.query('rollback').catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}

export async function deleteBackup(db: Queryable, userId: string): Promise<void> {
  await db.query('delete from prayer_backup where user_id = $1', [userId]);
}
