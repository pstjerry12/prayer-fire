import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  date,
  primaryKey,
  jsonb,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name"),
  email: text("email").unique(),
  phone: text("phone").unique(),
  countryCode: text("country_code"),
  passwordHash: text("password_hash").notNull(),
  provider: text("provider").notNull().default("email"),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Sign-ins made before this moment no longer count (supabase/password-reset.sql).
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
});

// "Forgot password" codes (supabase/password-reset.sql, src/lib/passwordReset.ts).
export const passwordResets = pgTable("password_resets", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  tries: integer("tries").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Prayer requests submitted to the global partner wall.
export const partnerRequests = pgTable("partner_requests", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  location: text("location"),
  request: text("request").notNull(),
  prayers: integer("prayers").notNull().default(0),
  approved: boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Donations recorded when a payment succeeds.
export const donations = pgTable("donations", {
  id: text("id").primaryKey(),
  name: text("name"),
  email: text("email"),
  amount: integer("amount").notNull(), // smallest currency unit (kobo/cents)
  currency: text("currency").notNull().default("NGN"),
  reference: text("reference"),
  status: text("status").notNull().default("success"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Announcements broadcast by an admin to everyone on the home page.
export const announcements = pgTable("announcements", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Testimonials — admin reviews and approves before showing publicly.
export const testimonials = pgTable("testimonials", {
  id: text("id").primaryKey(),
  name: text("name"), // null when isAnonymous
  location: text("location"),
  testimony: text("testimony").notNull(),
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  approved: boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Intercessory prayer points — written once in the Prayer Workshop, then
// displayed/prayed through in the Start-Up Prayer session. Private to the
// user who wrote them (unlike testimonials, which are public once approved).
export const intercessoryPrayers = pgTable("intercessory_prayers", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  details: text("details").notNull().default(""),
  isAnswered: boolean("is_answered").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// In-app feedback from testers/users (Settings → Send Feedback). Private —
// only the admin sees it. `status` + `resolution` let the admin record what
// was done about it (e.g. "Fixed in build 13"), which doubles as the
// feedback log Google Play asks about when applying for production.
export const feedback = pgTable("feedback", {
  id: text("id").primaryKey(),
  userId: text("user_id"),            // null when not signed in
  name: text("name"),
  contact: text("contact"),           // optional email/phone for follow-up
  category: text("category").notNull().default("other"), // bug | idea | praise | other
  message: text("message").notNull(),
  appVersion: text("app_version"),    // e.g. "1.0.12 (13)", or null on web
  platform: text("platform"),         // android | ios | web
  page: text("page"),                 // path the user was on
  status: text("status").notNull().default("new"), // new | planned | done
  resolution: text("resolution"),     // admin note: what we changed and in which build
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One row per signed-in account per day it opened the app (the day is in
// Africa/Lagos time, the owner's timezone). Written from /api/auth/me, which
// the app calls on every launch. Powers Admin → Feedback → Daily activity.
export const userActivity = pgTable(
  "user_activity",
  {
    userId: text("user_id").notNull(),
    day: date("day").notNull(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })]
);

// Testers the admin has listed by hand (name + phone and/or email) so people
// who have NOT created an account yet can still be reminded. Matched to real
// accounts by phone/email, so they drop off this list once they sign up.
export const testers = pgTable("testers", {
  id: text("id").primaryKey(),
  name: text("name"),
  phone: text("phone"),   // digits only, including country code (e.g. 2348012345678)
  email: text("email"),   // lower-cased
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Upcoming global prayer events/programs announced by admin.
export const events = pgTable("events", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  date: text("date").notNull(), // ISO date string e.g. "2026-03-21"
  time: text("time"),           // e.g. "4:00 AM WAT"
  link: text("link"),           // optional zoom/youtube link
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// App settings controlled by admin (Flutterwave keys, pricing, feature flags, etc.)
// Key-value store so admin can change anything from the dashboard.
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),    // e.g. "flutterwave_public_key", "price_partner_monthly"
  value: text("value").notNull(),   // the actual value
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// "My Study" backup: one row per signed-in user holding their bookmarks,
// highlights and sermon notes as a single JSON document (see src/lib/studyMerge.ts).
// The phone keeps its own copy and works offline; this row only lets it follow
// the user to another phone. Private — only ever read/written for the signed-in user.
export const userStudy = pgTable("user_study", {
  userId: text("user_id").primaryKey(),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Optional prayer backup: a row exists only for people who said yes (supabase/prayer-backup.sql, src/lib/prayerBackup.ts).
export const prayerBackup = pgTable("prayer_backup", {
  userId: text("user_id").primaryKey(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Paid subscription state: one row per account per plan (partner / leader). Written ONLY by the
// RevenueCat webhook (/api/revenuecat/webhook) and the sync route (/api/subscription/sync), which
// mirror what Google Play (via RevenueCat) says. The app reads it to unlock features.
// Note: RevenueCat does not hand out Google's purchase token, so we keep Google's order id instead.
export const subscriptions = pgTable(
  "subscriptions",
  {
    userId: text("user_id").notNull(), // = users.id = the RevenueCat app user id
    entitlement: text("entitlement").notNull(), // partner | leader
    productId: text("product_id"), // RevenueCat product id: subscription_id:base_plan_id
    basePlanId: text("base_plan_id"), // e.g. partner-monthly
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | IN_GRACE | CANCELED | ON_HOLD | EXPIRED | REFUNDED
    store: text("store"), // PLAY_STORE | APP_STORE | STRIPE ...
    storeTransactionId: text("store_transaction_id"), // Google order id (GPA....)
    periodType: text("period_type"), // TRIAL | INTRO | NORMAL
    environment: text("environment").notNull().default("PRODUCTION"), // SANDBOX = a licence tester
    expiresAt: timestamp("expires_at", { withTimezone: true }), // access lasts until this moment
    willRenew: boolean("will_renew").notNull().default(true),
    lastEventAt: timestamp("last_event_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.entitlement] })]
);

// Every price edit made from the admin panel: who, when, old price, new price, and whether Google accepted it.
export const priceChanges = pgTable("price_changes", {
  id: text("id").primaryKey(),
  adminUserId: text("admin_user_id"),
  adminEmail: text("admin_email"),
  productId: text("product_id").notNull(), // partner_sub | leader_sub
  basePlanId: text("base_plan_id").notNull(),
  regionCode: text("region_code").notNull(), // NG, US, ... or OTHER
  currencyCode: text("currency_code").notNull(),
  oldPriceMicros: text("old_price_micros"), // price x 1,000,000 (text: can exceed int range)
  newPriceMicros: text("new_price_micros").notNull(),
  appliedToExisting: boolean("applied_to_existing").notNull().default(false),
  result: text("result").notNull(), // success | error
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Other billing actions taken from the admin panel (deferring billing during free mode, free mode switches).
export const billingActions = pgTable("billing_actions", {
  id: text("id").primaryKey(),
  adminUserId: text("admin_user_id"),
  adminEmail: text("admin_email"),
  action: text("action").notNull(), // defer_billing | free_mode
  details: jsonb("details"),
  result: text("result").notNull(), // success | partial | error
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Shared prayer groups ─────────────────────────────────────────────────────
// Created and protected by supabase/groups.sql (Row Level Security + the restricted `app_user` role, see that
// file). They are declared here so `drizzle-kit push` knows they exist and does not drop them. After any push,
// re-run supabase/groups.sql.
export const groups = pgTable("groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  joinMode: text("join_mode").notNull().default("open"), // open | approval
  prayerTime: text("prayer_time"),
  pinnedVerse: text("pinned_verse"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groupInvites = pgTable("group_invites", {
  groupId: text("group_id").primaryKey(),
  code: text("code").notNull().unique(),
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: text("group_id").notNull(),
    userId: text("user_id").notNull(),
    role: text("role").notNull().default("member"), // leader | co_leader | member
    status: text("status").notNull().default("active"), // active | pending | removed | blocked
    displayName: text("display_name").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] })]
);

export const groupPosts = pgTable("group_posts", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull(),
  authorId: text("author_id").notNull(),
  authorName: text("author_name").notNull(),
  kind: text("kind").notNull(), // message | alert | request | testimony
  body: text("body").notNull(),
  pinned: boolean("pinned").notNull().default(false),
  status: text("status").notNull().default("visible"), // visible | hidden
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groupComments = pgTable("group_comments", {
  id: text("id").primaryKey(),
  postId: text("post_id").notNull(),
  groupId: text("group_id").notNull(),
  authorId: text("author_id").notNull(),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("visible"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groupPraying = pgTable(
  "group_praying",
  {
    postId: text("post_id").notNull(),
    groupId: text("group_id").notNull(),
    userId: text("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })]
);

export const groupCheckins = pgTable(
  "group_checkins",
  {
    groupId: text("group_id").notNull(),
    userId: text("user_id").notNull(),
    day: date("day").notNull(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId, t.day] })]
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type PriceChangeRow = typeof priceChanges.$inferSelect;
export type PartnerRequestRow = typeof partnerRequests.$inferSelect;
export type DonationRow = typeof donations.$inferSelect;
export type AnnouncementRow = typeof announcements.$inferSelect;
export type TestimonialRow = typeof testimonials.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type AppSettingRow = typeof appSettings.$inferSelect;
export type IntercessoryPrayerRow = typeof intercessoryPrayers.$inferSelect;
// ── Global Prayer Alerts ─────────────────────────────────────────────────────
// Created by supabase/alerts.sql (only the app's server routes use them). Declared here so `drizzle-kit push` knows they
// exist and does not drop them. After any push, re-run supabase/alerts.sql.
export const globalAlerts = pgTable("global_alerts", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  summary: text("summary").notNull().default(""),
  scriptures: jsonb("scriptures").notNull().default([]),
  points: jsonb("points").notNull().default([]),
  country: text("country"),
  status: text("status").notNull().default("live"), // draft | live | ended
  source: text("source").notNull().default("admin"), // admin | leader
  authorName: text("author_name").notNull().default("Prayer Fire"),
  authorId: text("author_id"),
  pinned: boolean("pinned").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  endsAt: timestamp("ends_at", { withTimezone: true }),
});

export const alertPraying = pgTable(
  "alert_praying",
  {
    alertId: text("alert_id").notNull(),
    userId: text("user_id").notNull(),
    country: text("country").notNull().default("XX"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.alertId, t.userId] })]
);

export const alertUpdates = pgTable("alert_updates", {
  id: text("id").primaryKey(),
  alertId: text("alert_id").notNull(),
  kind: text("kind").notNull(), // update | testimony
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const alertRequests = pgTable("alert_requests", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  authorName: text("author_name").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull().default(""),
  scriptures: jsonb("scriptures").notNull().default([]),
  points: jsonb("points").notNull().default([]),
  country: text("country"),
  status: text("status").notNull().default("pending"), // pending | approved | rejected
  note: text("note"),
  alertId: text("alert_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});

export type FeedbackRow = typeof feedback.$inferSelect;
export type TesterRow = typeof testers.$inferSelect;
