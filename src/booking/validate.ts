import { rules } from "../config/rules.js";

const japanTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: rules.timeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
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
