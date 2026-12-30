import { DrizzleQueryError } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db } from "../db/index.js";
import { bookings } from "../db/schema.js";
import { validateBooking, type BookingError } from "./validate.js";

type CreateBookingResult =
  | { ok: true; booking: typeof bookings.$inferSelect }
  | { ok: false; error: BookingError | "SLOT_TAKEN" };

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
    const [booking] = await db
      .insert(bookings)
      .values({ userId, startAt, endAt, doorCode })
      .returning();
    if (!booking) throw new Error("Insert returned no row");
    return { ok: true, booking };
  } catch (error: unknown) {
    if (isOverlapError(error)) return { ok: false, error: "SLOT_TAKEN" };
    throw error;
  }
}
