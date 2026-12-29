-- ────────────────────────────────────────────────────────────────────────────────
-- Prayer Fire — password-guess limit
--
-- Idempotent: safe to re-run. ⚠ `drizzle-kit push` can disable RLS on tables it touches: re-run after a push.
-- Counts recent sign-in tries so a stranger cannot keep guessing somebody's password (src/lib/loginLimit.ts).
-- `key` is a one-way code, never an email, phone number or internet address. Rows older than a day are removed by the app.
-- Only the app's own server uses this table (the owner connection), so RLS is ON with no policies (= nobody else).
-- ────────────────────────────────────────────────────────────────────────────────

create table if not exists login_attempts (
  key text primary key,
  count integer not null default 0,
  window_start timestamptz not null default now()
);
create index if not exists login_attempts_window_idx on login_attempts (window_start);

alter table login_attempts enable row level security;
revoke all on login_attempts from anon, authenticated;
