import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { users, userActivity, feedback, subscriptions, intercessoryPrayers, userStudy } from "@/db/schema";
import { verifyToken, AUTH_COOKIE } from "@/lib/auth";

export async function DELETE(request: Request) {
  try {
    const cookieStore = await cookies();
    // The header first: it is the account the person sees on the screen. (After Google sign-in in the Android app there is
    // no cookie at all, and an old cookie could belong to somebody else.)
    const authHeader = request.headers.get("authorization");
    const token = (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : "") || (cookieStore.get(AUTH_COOKIE)?.value ?? null);
    const who = token ? await verifyToken(token) : null;
    // Never say "deleted" when we do not know whose account it is.
    if (typeof who?.sub !== "string") {
      return NextResponse.json({ error: "Please sign in again to delete your account." }, { status: 401 });
    }

    const id = who.sub;
    // Remove the data we keep about this account's usage, and strip the
    // personal details from any feedback they sent (the message itself stays
    // as anonymous product feedback).
    await db.delete(userActivity).where(eq(userActivity.userId, id));
    // Only our copy goes. A Google Play subscription keeps billing until it is cancelled in Play.
    await db.delete(subscriptions).where(eq(subscriptions.userId, id));
    // Prayer groups: groups this person created go with them (members lose the group); everywhere else
    // their posts, comments, "I'm praying" marks, check-ins and memberships are removed.
    await db.execute(sql`delete from groups where created_by = ${id}`);
    await db.execute(sql`delete from group_posts where author_id = ${id}`);
    await db.execute(sql`delete from group_comments where author_id = ${id}`);
    await db.execute(sql`delete from group_praying where user_id = ${id}`);
    await db.execute(sql`delete from group_checkins where user_id = ${id}`);
    await db.execute(sql`delete from group_members where user_id = ${id}`);
    await db.execute(sql`delete from group_reports where reporter_id = ${id}`);
    await db.execute(sql`delete from group_feature_requests where requested_by = ${id}`);
    // Server copies of this person's private writing (the Privacy Policy promises these go too).
    await db.delete(intercessoryPrayers).where(eq(intercessoryPrayers.userId, id));
    await db.delete(userStudy).where(eq(userStudy.userId, id));
    // Tables that exist only once their feature has been set up on this database (prayer backup, Global Prayer Alerts).
    for (const [table, run] of [
      ["prayer_backup", () => db.execute(sql`delete from prayer_backup where user_id = ${id}`)],
      ["alert_praying", () => db.execute(sql`delete from alert_praying where user_id = ${id}`)],
      ["alert_requests", () => db.execute(sql`delete from alert_requests where user_id = ${id}`)],
    ] as const) {
      const exists = await db.execute(sql`select to_regclass(${"public." + table}) as t`);
      if (exists.rows[0]?.t) await run();
    }
    await db
      .update(feedback)
      .set({ userId: null, name: null, contact: null })
      .where(eq(feedback.userId, id));
    await db.delete(users).where(eq(users.id, id));

    cookieStore.set(AUTH_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete account error", err);
    return NextResponse.json(
      { error: "Unable to delete account." },
      { status: 500 }
    );
  }
}
