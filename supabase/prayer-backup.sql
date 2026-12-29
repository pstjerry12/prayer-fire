-- ────────────────────────────────────────────────────────────────────────────────
-- Prayer Fire — optional prayer backup (prayer points + Prayer Journal)
--
-- Idempotent: safe to re-run. ⚠ `drizzle-kit push` can disable RLS on tables it touches: re-run after a push.
-- A row exists ONLY for people who said yes to the backup; created_at is when they said yes. Turning the backup off, or
-- deleting the account, deletes the row. Only the app's own server uses this table (the owner connection), always for the
-- signed-in person, so RLS is ON with no policies (= nobody else). Never select `data` for admin screens or reports.
-- ────────────────────────────────────────────────────────────────────────────────

create table if not exists prayer_backup (
  user_id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table prayer_backup enable row level security;
revoke all on prayer_backup from anon, authenticated;
