-- ────────────────────────────────────────────────────────────────────────────────
-- Prayer Fire — "Forgot password" by email
--
-- Idempotent: safe to re-run. ⚠ `drizzle-kit push` can disable RLS on tables it touches: re-run after a push.
-- One row per person who asked for a code; deleted when the code is used, and with the account. Only a one-way code of the
-- 6 digits is kept, never the digits. users.password_changed_at signs out every phone that signed in before the change.
-- Only the app's own server uses this table (the owner connection), so RLS is ON with no policies (= nobody else).
-- ────────────────────────────────────────────────────────────────────────────────

alter table users add column if not exists password_changed_at timestamptz;

create table if not exists password_resets (
  user_id text primary key references users(id) on delete cascade,
  code_hash text not null,
  tries integer not null default 0,
  expires_at timestamptz not null
);

alter table password_resets enable row level security;
revoke all on password_resets from anon, authenticated;
