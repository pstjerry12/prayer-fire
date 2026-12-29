import { NextResponse } from "next/server";
import { pool } from "@/db";
import { getUserIdFromRequest } from "@/lib/auth";
import { countBackup, MAX_BACKUP_BYTES, mergeBackups, sanitizeBackup } from "@/lib/prayerBackup";
import { deleteBackup, readBackup, saveBackup } from "@/lib/prayerBackupDb";

// The optional prayer backup (supabase/prayer-backup.sql). Off until the person says yes; private to their account.

// The phone says which account it thinks is signed in. If the session belongs to somebody else (an old cookie on a shared
// phone), refuse: one person's prayers must never be written to, or read from, another person's account.
async function person(request: Request): Promise<string | NextResponse> {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (request.headers.get("x-pf-user") !== userId) return NextResponse.json({ error: "Please sign in again." }, { status: 409 });
  return userId;
}

const failed = (what: string, err: unknown) => {
  console.error(`prayer backup ${what} error`, err instanceof Error ? err.message : "unknown"); // never the prayers themselves
  return NextResponse.json({ error: "The backup is not available right now." }, { status: 500 });
};

/** Is there a backup, and how many prayers are in it? (No prayers are sent.) */
export async function GET(request: Request) {
  try {
    const who = await person(request);
    if (typeof who !== "string") return who;
    const stored = await readBackup(pool, who);
    return NextResponse.json({ on: stored !== null, count: countBackup(sanitizeBackup(stored)) });
  } catch (err) {
    return failed("check", err);
  }
}

export async function PUT(request: Request) {
  try {
    const who = await person(request);
    if (typeof who !== "string") return who;
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BACKUP_BYTES) return NextResponse.json({ error: "Too many prayers to back up." }, { status: 413 });
    let body: { doc?: unknown; start?: unknown };
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const incoming = sanitizeBackup(body?.doc, Date.now());
    const doc = await saveBackup(pool, who, (stored) => mergeBackups(sanitizeBackup(stored), incoming), body?.start === true);
    return NextResponse.json(doc ? { on: true, doc } : { on: false });
  } catch (err) {
    return failed("save", err);
  }
}

export async function DELETE(request: Request) {
  try {
    const who = await person(request);
    if (typeof who !== "string") return who;
    await deleteBackup(pool, who);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return failed("delete", err);
  }
}
