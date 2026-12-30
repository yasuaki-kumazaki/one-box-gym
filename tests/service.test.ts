import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createBooking } from "../src/booking/service.js";
import { db } from "../src/db/index.js";
import { bookings, users } from "../src/db/schema.js";
import { at } from "./helpers.js";

describe("createBooking", () => {
  let userId: string;
  const now = at("08:00");

  beforeEach(async () => {
    await db.delete(bookings);
    await db.delete(users);

    const [user] = await db.insert(users).values({ lineUserId: "U_test" }).returning();
    if (!user) throw new Error("Could not create the test user");
    userId = user.id;
  });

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

  it("doesn't count past bookings", async () => {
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
});
