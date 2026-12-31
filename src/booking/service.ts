import { and, asc, DrizzleQueryError, eq, gt, lt } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { rules } from "../config/rules.js";
import { db } from "../db/index.js";
import { bookings, users } from "../db/schema.js";
import { addMinutes, MINUTES_MS } from "../lib/time.js";
import { validateBooking, type BookingError } from "./validate.js";

// Leaves out doorCode on purpose: only the job that sends it should read it.
const bookingColumns = {
  id: bookings.id,
  startAt: bookings.startAt,
  endAt: bookings.endAt,
  status: bookings.status,
};

export type Booking = Pick<typeof bookings.$inferSelect, keyof typeof bookingColumns>;

type CreateError = BookingError | "SLOT_TAKEN" | "TOO_MANY_BOOKINGS" | "NO_SLOTS";

type CreateBookingResult = { ok: true; booking: Booking } | { ok: false; error: CreateError };

type CreateBookingsResult = { ok: true; bookings: Booking[] } | { ok: false; error: CreateError };

type CancelBookingResult =
  { ok: true; booking: Booking } | { ok: false; error: "NOT_FOUND" | "TOO_LATE" };

// 23P01: the time overlaps another booking.
// 40P01: two requests for overlapping times blocked each other (deadlock).
function isBookingConflict(error: unknown): boolean {
  if (!(error instanceof DrizzleQueryError)) return false;

  const code = (error.cause as { code?: string } | undefined)?.code;
  return code === "23P01" || code === "40P01";
}

export async function createBooking(
  userId: string,
  startAt: Date,
  endAt: Date,
  now: Date,
): Promise<CreateBookingResult> {
  const result = await createBookings(userId, [{ startAt, endAt }], now);
  if (!result.ok) return result;

  const [booking] = result.bookings;
  if (!booking) throw new Error("Insert returned no row");
  return { ok: true, booking };
}

export async function createBookings(
  userId: string,
  slots: { startAt: Date; endAt: Date }[],
  now: Date,
): Promise<CreateBookingsResult> {
  if (slots.length === 0) return { ok: false, error: "NO_SLOTS" };

  for (const slot of slots) {
    const validationError = validateBooking(slot.startAt, slot.endAt, now);
    if (validationError) return { ok: false, error: validationError };
  }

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

      if (upcoming + slots.length > rules.maxUpcomingBookings)
        return { ok: false, error: "TOO_MANY_BOOKINGS" };

      // Same order for everyone, so two requests are less likely to block each other.
      const sorted = [...slots].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
      const rows = sorted.map((slot) => ({
        userId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        doorCode: randomInt(0, 10_000).toString().padStart(4, "0"),
      }));
      const created = await tx.insert(bookings).values(rows).returning(bookingColumns);
      return { ok: true, bookings: created };
    });
  } catch (error: unknown) {
    if (isBookingConflict(error)) return { ok: false, error: "SLOT_TAKEN" };
    throw error;
  }
}

export async function cancelBooking(
  bookingId: string,
  userId: string,
  now: Date,
): Promise<CancelBookingResult> {
  const earliestCancellableStart = addMinutes(now, rules.cancelDeadlineMinutes);
  return await db.transaction(async (tx) => {
    const [booking] = await tx
      .select(bookingColumns)
      .from(bookings)
      .where(
        and(
          eq(bookings.id, bookingId),
          eq(bookings.userId, userId),
          eq(bookings.status, "confirmed"),
        ),
      )
      .for("update");
    if (!booking) return { ok: false, error: "NOT_FOUND" };
    if (booking.startAt < earliestCancellableStart) return { ok: false, error: "TOO_LATE" };

    const [cancelled] = await tx
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: now })
      .where(eq(bookings.id, booking.id))
      .returning(bookingColumns);
    if (!cancelled) throw new Error("Cancel returned no row");
    return { ok: true, booking: cancelled };
  });
}

export async function listUserBookings(userId: string, now: Date) {
  return await db
    .select(bookingColumns)
    .from(bookings)
    .where(
      and(eq(bookings.userId, userId), eq(bookings.status, "confirmed"), gt(bookings.endAt, now)),
    )
    .orderBy(asc(bookings.startAt));
}

export async function getAvailability(from: Date, to: Date, now: Date): Promise<Date[]> {
  const slotMs = rules.slotMinutes * MINUTES_MS;
  // Round up to the next :00 or :30, because only those times can be booked.
  const firstSlot = new Date(Math.ceil(from.getTime() / slotMs) * slotMs);

  const booked = await db
    .select({ startAt: bookings.startAt, endAt: bookings.endAt })
    .from(bookings)
    .where(
      and(lt(bookings.startAt, to), gt(bookings.endAt, from), eq(bookings.status, "confirmed")),
    );

  const freeSlots: Date[] = [];

  for (let slot = firstSlot; slot < to; slot = addMinutes(slot, rules.slotMinutes)) {
    const slotEnd = addMinutes(slot, rules.slotMinutes);
    if (validateBooking(slot, slotEnd, now) !== null) continue;
    if (booked.some((b) => b.startAt < slotEnd && b.endAt > slot)) continue;
    freeSlots.push(slot);
  }

  return freeSlots;
}
