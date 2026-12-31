import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  cancelBooking,
  createBooking,
  createBookings,
  getAvailability,
  listUserBookings,
} from "../src/booking/service.js";
import { db } from "../src/db/index.js";
import { bookings, users } from "../src/db/schema.js";
import { at } from "./helpers.js";

let userId: string;
const now = at("08:00");

async function createAnotherUser(): Promise<string> {
  const [user] = await db.insert(users).values({ lineUserId: "another_U_test" }).returning();
  if (!user) throw new Error("Could not create the test user");
  return user.id;
}

beforeEach(async () => {
  await db.delete(bookings);
  await db.delete(users);

  const [user] = await db.insert(users).values({ lineUserId: "U_test" }).returning();
  if (!user) throw new Error("Could not create the test user");
  userId = user.id;
});

describe("createBooking", () => {
  it("saves a valid booking", async () => {
    const result = await createBooking(userId, at("10:00"), at("11:00"), now);

    expect(result.ok).toBe(true);

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId,
      startAt: at("10:00"),
      endAt: at("11:00"),
      status: "confirmed",
    });
    expect(rows[0]?.doorCode).toMatch(/^\d{4}$/);
  });

  it("rejects an overlapping booking", async () => {
    await createBooking(userId, at("10:00"), at("11:00"), now);
    const result = await createBooking(userId, at("10:30"), at("11:30"), now);

    expect(result).toEqual({ ok: false, error: "SLOT_TAKEN" });
    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
  });

  it("allows a booking right after another", async () => {
    await createBooking(userId, at("10:00"), at("11:00"), now);
    const result = await createBooking(userId, at("11:00"), at("12:00"), now);

    expect(result.ok).toBe(true);
    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(2);
  });

  it("saves nothing when the time is invalid", async () => {
    const result = await createBooking(userId, at("10:10"), at("11:00"), now);

    expect(result).toEqual({ ok: false, error: "NOT_ON_SLOT" });
    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(0);
  });

  it("accepts only one of two simultaneous overlapping bookings", async () => {
    const results = await Promise.all([
      createBooking(userId, at("10:00"), at("11:00"), now),
      createBooking(userId, at("10:30"), at("11:30"), now),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: "SLOT_TAKEN" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
  });

  it("rejects a fifth upcoming booking", async () => {
    await Promise.all([
      createBooking(userId, at("10:00"), at("10:30"), now),
      createBooking(userId, at("10:30"), at("11:00"), now),
      createBooking(userId, at("11:00"), at("12:30"), now),
      createBooking(userId, at("12:30"), at("13:00"), now),
    ]);

    const result = await createBooking(userId, at("13:00"), at("14:30"), now);
    expect(result).toEqual({ ok: false, error: "TOO_MANY_BOOKINGS" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(4);
  });

  it("doesn't count cancelled bookings", async () => {
    await Promise.all([
      createBooking(userId, at("10:00"), at("10:30"), now),
      createBooking(userId, at("10:30"), at("11:00"), now),
      createBooking(userId, at("11:00"), at("12:30"), now),
      createBooking(userId, at("12:30"), at("13:00"), now),
    ]);

    await db
      .update(bookings)
      .set({ status: "cancelled" })
      .where(and(eq(bookings.userId, userId), eq(bookings.startAt, at("12:30"))));

    const result = await createBooking(userId, at("13:00"), at("14:30"), now);
    expect(result.ok).toBe(true);
    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(5);
    expect(rows.filter((r) => r.status === "confirmed")).toHaveLength(4);
  });

  it("accepts only one of two simultaneous bookings when the user has 3", async () => {
    await Promise.all([
      createBooking(userId, at("10:00"), at("10:30"), now),
      createBooking(userId, at("10:30"), at("11:00"), now),
      createBooking(userId, at("11:00"), at("12:30"), now),
    ]);
    const results = await Promise.all([
      createBooking(userId, at("12:30"), at("13:00"), now),
      createBooking(userId, at("13:00"), at("13:30"), now),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: "TOO_MANY_BOOKINGS" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(4);
  });

  it("doesn't count bookings that have already started", async () => {
    await Promise.all([
      createBooking(userId, at("10:00"), at("10:30"), now),
      createBooking(userId, at("10:30"), at("11:00"), now),
      createBooking(userId, at("11:00"), at("12:30"), now),
      createBooking(userId, at("12:30"), at("13:00"), now),
    ]);

    const later = at("10:00");
    const result = await createBooking(userId, at("13:00"), at("13:30"), later);

    expect(result.ok).toBe(true);
    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(5);
    expect(rows.filter((r) => r.startAt > later)).toHaveLength(4);
  });

  it("doesn't return the door code", async () => {
    const result = await createBooking(userId, at("10:00"), at("11:00"), now);
    if (!result.ok) throw new Error("Could not create the test booking");

    expect(result.booking).not.toHaveProperty("doorCode");
  });
});

describe("createBookings", () => {
  const slots = [
    { startAt: at("10:00"), endAt: at("11:00") },
    { startAt: at("12:00"), endAt: at("13:00") },
  ];

  it("saves all bookings", async () => {
    const result = await createBookings(userId, slots, now);
    expect(result.ok).toBe(true);

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      userId,
      startAt: at("10:00"),
      endAt: at("11:00"),
      status: "confirmed",
    });
    expect(rows[1]).toMatchObject({
      userId,
      startAt: at("12:00"),
      endAt: at("13:00"),
      status: "confirmed",
    });
  });

  it("saves nothing when one time is already taken", async () => {
    await createBooking(userId, at("12:00"), at("13:00"), now);

    const result = await createBookings(userId, slots, now);
    expect(result).toEqual({ ok: false, error: "SLOT_TAKEN" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
  });

  it("saves nothing when one time is invalid", async () => {
    const slotsWithInvalidTime = [
      { startAt: at("10:00"), endAt: at("11:00") },
      { startAt: at("12:10"), endAt: at("13:00") },
    ];

    const result = await createBookings(userId, slotsWithInvalidTime, now);
    expect(result).toEqual({ ok: false, error: "NOT_ON_SLOT" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(0);
  });

  it("saves nothing when two of the new bookings overlap", async () => {
    const slotsWithOverlap = [
      { startAt: at("10:00"), endAt: at("11:00") },
      { startAt: at("10:30"), endAt: at("11:30") },
    ];

    const result = await createBookings(userId, slotsWithOverlap, now);
    expect(result).toEqual({ ok: false, error: "SLOT_TAKEN" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(0);
  });

  it("allows new bookings up to the limit", async () => {
    await createBookings(userId, slots, now);
    const newSlots = [
      { startAt: at("13:00"), endAt: at("14:00") },
      { startAt: at("14:00"), endAt: at("15:00") },
    ];

    const result = await createBookings(userId, newSlots, now);
    expect(result.ok).toBe(true);

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(4);
  });
  it("saves nothing when the new bookings would exceed the limit", async () => {
    const threeSlots = [...slots, { startAt: at("13:00"), endAt: at("14:00") }];
    await createBookings(userId, threeSlots, now);

    const newSlots = [
      { startAt: at("14:00"), endAt: at("15:00") },
      { startAt: at("15:00"), endAt: at("16:00") },
    ];

    const result = await createBookings(userId, newSlots, now);
    expect(result).toEqual({ ok: false, error: "TOO_MANY_BOOKINGS" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(3);
  });
  it("rejects an empty list", async () => {
    const result = await createBookings(userId, [], now);
    expect(result).toEqual({ ok: false, error: "NO_SLOTS" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(0);
  });
});

describe("cancelBooking", () => {
  let bookingId: string;

  beforeEach(async () => {
    const result = await createBooking(userId, at("10:00"), at("11:00"), now);
    if (!result.ok) throw new Error("Could not create the test booking");
    bookingId = result.booking.id;
  });

  it("cancels only the chosen booking", async () => {
    const other = await createBooking(userId, at("12:00"), at("13:00"), now);
    if (!other.ok) throw new Error("Could not create the second booking");

    const result = await cancelBooking(bookingId, userId, now);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Could not cancel the booking");
    expect(result.booking).not.toHaveProperty("doorCode");

    const rows = await db.select().from(bookings);
    const chosen = rows.find((r) => r.id === bookingId);
    const untouched = rows.find((r) => r.id === other.booking.id);

    expect(chosen).toMatchObject({ status: "cancelled", cancelledAt: now });
    expect(untouched).toMatchObject({ status: "confirmed", cancelledAt: null });
  });

  it("frees the time for a new booking", async () => {
    await cancelBooking(bookingId, userId, now);
    const result = await createBooking(userId, at("10:00"), at("11:00"), now);
    if (!result.ok) throw new Error("Could not create the same booking");

    const rows = await db.select().from(bookings);

    expect(rows).toHaveLength(2);
    const cancelled = rows.find((r) => r.id === bookingId);
    const created = rows.find((r) => r.id === result.booking.id);

    expect(cancelled).toMatchObject({ status: "cancelled", cancelledAt: now });
    expect(created).toMatchObject({ status: "confirmed", cancelledAt: null });
  });

  it("doesn't cancel someone else's booking", async () => {
    const anotherUserId = await createAnotherUser();

    const result = await cancelBooking(bookingId, anotherUserId, now);
    expect(result).toEqual({ ok: false, error: "NOT_FOUND" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("confirmed");
  });

  it("rejects a booking that is already cancelled", async () => {
    await cancelBooking(bookingId, userId, now);
    const result = await cancelBooking(bookingId, userId, now);
    expect(result).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("allows cancelling exactly 60 minutes before the start", async () => {
    const nowOnTime = at("09:00");

    const result = await cancelBooking(bookingId, userId, nowOnTime);
    expect(result.ok).toBe(true);

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "cancelled", cancelledAt: nowOnTime });
  });

  it("rejects cancelling 30 minutes before the start", async () => {
    const nowTooLate = at("09:30");

    const tooLateResult = await cancelBooking(bookingId, userId, nowTooLate);
    expect(tooLateResult).toEqual({ ok: false, error: "TOO_LATE" });

    const rows = await db.select().from(bookings);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("confirmed");
  });
});

describe("listUserBookings", () => {
  beforeEach(async () => {
    await createBooking(userId, at("12:00"), at("13:00"), now);
    await createBooking(userId, at("10:00"), at("11:00"), now);
  });

  it("returns the next booking first", async () => {
    const list = await listUserBookings(userId, now);
    expect(list.map((b) => b.startAt)).toEqual([at("10:00"), at("12:00")]);
  });

  it("includes a booking that is still running", async () => {
    const nowAtTenThirty = at("10:30");
    const list = await listUserBookings(userId, nowAtTenThirty);
    expect(list.map((b) => b.startAt)).toEqual([at("10:00"), at("12:00")]);
  });

  it("leaves out bookings that have ended", async () => {
    const nowAtEleven = at("11:00");
    const list = await listUserBookings(userId, nowAtEleven);
    expect(list.map((b) => b.startAt)).toEqual([at("12:00")]);
  });

  it("leaves out cancelled bookings", async () => {
    const [booking] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(eq(bookings.startAt, at("10:00")));
    if (!booking) throw new Error("Could not find the test booking");

    await cancelBooking(booking.id, userId, now);
    const list = await listUserBookings(userId, now);
    expect(list.map((b) => b.startAt)).toEqual([at("12:00")]);
  });

  it("leaves out other users' bookings", async () => {
    const anotherUserId = await createAnotherUser();

    await createBooking(anotherUserId, at("13:00"), at("14:00"), now);

    const list = await listUserBookings(userId, now);
    expect(list.map((b) => b.startAt)).toEqual([at("10:00"), at("12:00")]);
  });

  it("doesn't return the door code", async () => {
    const list = await listUserBookings(userId, now);
    expect(list).toHaveLength(2);
    for (const booking of list) expect(booking).not.toHaveProperty("doorCode");
  });
});

describe("getAvailability", () => {
  const from = at("08:00");
  const to = at("12:00");
  const nowAtEightTen = at("08:10");
  let bookingId: string;
  beforeEach(async () => {
    const result = await createBooking(userId, at("10:00"), at("11:00"), now);
    if (!result.ok) throw new Error("Could not create the test booking");
    bookingId = result.booking.id;
  });

  it("returns only the free slots", async () => {
    const results = await getAvailability(from, to, nowAtEightTen);
    expect(results).toEqual([at("08:30"), at("09:30"), at("11:00"), at("11:30")]);
  });

  it("ignores cancelled bookings", async () => {
    await cancelBooking(bookingId, userId, now);
    const results = await getAvailability(from, to, nowAtEightTen);
    expect(results).toEqual([
      at("08:30"),
      at("09:30"),
      at("10:00"),
      at("10:30"),
      at("11:00"),
      at("11:30"),
    ]);
  });

  it("blocks slots for a booking that started before the period", async () => {
    const booking = await createBooking(userId, at("07:00"), at("08:30"), at("06:00"));
    expect(booking.ok).toBe(true);

    const results = await getAvailability(from, to, at("07:30"));
    expect(results).toEqual([at("08:30"), at("09:30"), at("11:00"), at("11:30")]);
  });

  it("blocks slots for a booking that ends after the period", async () => {
    const booking = await createBooking(userId, at("11:30"), at("12:30"), now);
    expect(booking.ok).toBe(true);

    const results = await getAvailability(from, to, nowAtEightTen);
    expect(results).toEqual([at("08:30"), at("09:30"), at("11:00")]);
  });

  it("blocks slots booked by another user", async () => {
    const anotherUserId = await createAnotherUser();
    const booking = await createBooking(anotherUserId, at("11:00"), at("12:00"), now);
    expect(booking.ok).toBe(true);

    const results = await getAvailability(from, to, nowAtEightTen);
    expect(results).toEqual([at("08:30"), at("09:30")]);
  });

  it("returns the next slot boundary when the requested period doesn't start on a :00 or :30", async () => {
    const results = await getAvailability(nowAtEightTen, to, nowAtEightTen);
    expect(results).toEqual([at("08:30"), at("09:30"), at("11:00"), at("11:30")]);
  });
});

describe("bookings table", () => {
  it("rejects a booking with no length", async () => {
    // Skips createBooking on purpose, to test the database check itself.
    await expect(
      db
        .insert(bookings)
        .values({ userId, startAt: at("10:00"), endAt: at("10:00"), doorCode: "1234" }),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  });
});
