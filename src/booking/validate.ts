import { rules } from "../config/rules.js";

const MINUTES_MS = 60_000;

export type BookingError =
  "NOT_ON_SLOT" | "INVALID_LENGTH" | "IN_PAST" | "TOO_FAR_AHEAD" | "CLEANING_TIME";

// YYYY-MM-DD format
const japanDate = new Intl.DateTimeFormat("sv-SE", { timeZone: rules.timeZone });

const japanTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: rules.timeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTES_MS);
}

// Works in UTC too: Japan is a whole number of hours ahead, so :00 and :30 stay the same.
function isOnSlot(date: Date): boolean {
  return date.getTime() % (rules.slotMinutes * MINUTES_MS) === 0;
}

function isValidLength(startAt: Date, endAt: Date): boolean {
  const duration = (endAt.getTime() - startAt.getTime()) / MINUTES_MS;
  return duration >= rules.slotMinutes && duration <= rules.maxDurationMinutes;
}

function isInPast(startAt: Date, now: Date): boolean {
  return startAt < now;
}

function isTooFarAhead(startAt: Date, now: Date): boolean {
  const lastDay = addMinutes(now, rules.maxAheadDays * 24 * 60);
  return japanDate.format(startAt) > japanDate.format(lastDay);
}

export function overlapsCleaning(startAt: Date, endAt: Date): boolean {
  let slotStartAt = startAt;
  while (slotStartAt < endAt) {
    const time = japanTime.format(slotStartAt);
    const isCleaning = rules.cleaningWindows.some(
      (window) => time >= window.start && time < window.end,
    );
    if (isCleaning) return true;
    slotStartAt = addMinutes(slotStartAt, rules.slotMinutes);
  }
  return false;
}

// Returns the first rule the booking breaks, or null if it is valid
export function validateBooking(startAt: Date, endAt: Date, now: Date): BookingError | null {
  // Must come first: overlapsCleaning only works for times on a slot.
  if (!isOnSlot(startAt) || !isOnSlot(endAt)) return "NOT_ON_SLOT";
  if (!isValidLength(startAt, endAt)) return "INVALID_LENGTH";
  if (isInPast(startAt, now)) return "IN_PAST";
  if (isTooFarAhead(startAt, now)) return "TOO_FAR_AHEAD";
  if (overlapsCleaning(startAt, endAt)) return "CLEANING_TIME";

  return null; // everything is fine
}
