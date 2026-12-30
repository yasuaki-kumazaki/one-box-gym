import { and, DrizzleQueryError, eq, gt } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { rules } from "../config/rules.js";
import { db } from "../db/index.js";
import { bookings, users } from "../db/schema.js";
import { validateBooking, type BookingError } from "./validate.js";

type CreateBookingResult =
  | { ok: true; booking: typeof bookings.$inferSelect }
  | { ok: false; error: BookingError | "SLOT_TAKEN" | "TOO_MANY_BOOKINGS" };

function isOverlapError(error: unknown): boolean {
  return (
    error instanceof DrizzleQueryError &&
    (error.cause as { code?: string } | undefined)?.code === "23P01"
  );
}

export async function createBooking(
  userId: string,
  startAt: Date,
  endAt: Date,
  now: Date,
): Promise<CreateBookingResult> {
  const validationError = validateBooking(startAt, endAt, now);
  if (validationError) return { ok: false, error: validationError };

  const doorCode = randomInt(0, 10_000).toString().padStart(4, "0");

  try {
    return await db.transaction(async (tx) => {
      // Requests from the same user wait here, so the count below stays correct.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");

      const upcoming = await tx.$count(
        bookings,
        and(
          eq(bookings.userId, userId),
          eq(bookings.status, "confirmed"),
          gt(bookings.startAt, now),
        ),
      );

      if (upcoming >= rules.maxUpcomingBookings) return { ok: false, error: "TOO_MANY_BOOKINGS" };

      const [booking] = await tx
        .insert(bookings)
        .values({ userId, startAt, endAt, doorCode })
        .returning();
      if (!booking) throw new Error("Insert returned no row");
      return { ok: true, booking };
    });
  } catch (error: unknown) {
    if (isOverlapError(error)) return { ok: false, error: "SLOT_TAKEN" };
    throw error;
  }
}
