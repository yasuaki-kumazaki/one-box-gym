import { describe, expect, it } from "vitest";
import { overlapsCleaning, validateBooking } from "../src/booking/validate.js";

const at = (time: string, day = "10") => new Date(`2027-01-${day}T${time}:00+09:00`);

const now = at("08:10");

describe("overlapsCleaning", () => {
  it.each([
    ["ends when cleaning starts", at("08:00"), at("09:00"), false],
    ["is exactly the first cleaning window", at("09:00"), at("09:30"), true],
    ["runs through the first cleaning window", at("08:30"), at("10:00"), true],
    ["is right after cleaning ends", at("09:30"), at("10:00"), false],
    ["ends together with the second cleaning window", at("16:00"), at("17:00"), true],
    ["runs past midnight", at("23:30"), at("00:30", "11"), false],
  ])("%s", (_name, start, end, expected) => {
    expect(overlapsCleaning(start, end)).toBe(expected);
  });
});

describe("validateBooking", () => {
  it.each([
    ["is a normal one-hour booking", at("10:00"), at("11:00"), null],
    ["starts between two slots", at("10:10"), at("11:00"), "NOT_ON_SLOT"],
    ["ends between two slots", at("10:00"), at("10:45"), "NOT_ON_SLOT"],
    ["has no length", at("10:00"), at("10:00"), "INVALID_LENGTH"],
    ["is exactly 4 hours", at("10:00"), at("14:00"), null],
    ["is longer than 4 hours", at("10:00"), at("14:30"), "INVALID_LENGTH"],
    ["started before now", at("08:00"), at("09:00"), "IN_PAST"],
    ["starts in the last slot of the 14th day", at("23:30", "24"), at("00:30", "25"), null],
    ["starts on the 15th day", at("00:00", "25"), at("01:00", "25"), "TOO_FAR_AHEAD"],
    ["runs through cleaning", at("08:30"), at("10:00"), "CLEANING_TIME"],
  ])("%s", (_name, start, end, expected) => {
    expect(validateBooking(start, end, now)).toBe(expected);
  });
});
