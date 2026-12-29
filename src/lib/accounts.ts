import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, type User } from "@/db/schema";

/** What a person types to say who they are: an email address, or a phone number with only its digits kept. */
export function normalizeIdentifier(identifier: string): string {
  const typed = identifier.trim();
  return typed.includes("@") ? typed.toLowerCase() : typed.replace(/\D/g, "");
}

export async function findAccount(normalized: string): Promise<User | null> {
  if (!normalized) return null;
  const rows = await db
    .select()
    .from(users)
    .where(normalized.includes("@") ? eq(users.email, normalized) : eq(users.phone, normalized))
    .limit(1);
  return rows[0] ?? null;
}
