import { describe, expect, it } from "vitest";
import { overlapsCleaning } from "../src/booking/validate.js";

const at = (time: string, day = "10") => new Date(`2027-01-${day}T${time}:00+09:00`);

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
