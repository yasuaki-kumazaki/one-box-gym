export const rules = {
  timeZone: "Asia/Tokyo",
  slotMinutes: 30,
  maxDurationMinutes: 240,
  cleaningWindows: [
    { start: "09:00", end: "09:30" },
    { start: "16:30", end: "17:00" },
  ],
  maxAheadDays: 14,
  maxUpcomingBookings: 4,
  cancelDeadlineMinutes: 60,
  reminderMinutes: 120,
  doorCodeMinutes: 15,
  pricePerSlotYen: 500,
} as const;
