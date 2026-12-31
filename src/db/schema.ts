import { sql } from "drizzle-orm";
import { char, check, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const bookingStatus = pgEnum("booking_status", ["confirmed", "cancelled"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  lineUserId: text("line_user_id").notNull().unique(),
  displayName: text("display_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    status: bookingStatus("status").notNull().default("confirmed"),
    doorCode: char("door_code", { length: 4 }).notNull(),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    codeSentAt: timestamp("code_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (table) => [check("bookings_end_after_start", sql`${table.endAt} > ${table.startAt}`)],
);

export const processedEvents = pgTable("processed_events", {
  webhookEventId: text("webhook_event_id").primaryKey(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});
