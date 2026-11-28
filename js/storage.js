import { CLINIC_NAME, CLINIC_CONFIG, TREATMENTS } from "../config.js";

const STORAGE_KEY = "reachmydoc_session_bookings_v1";

/**
 * Returns local calendar date in YYYY-MM-DD format.
 *
 * @param {Date} [dateObj]
 * @returns {string}
 */
export function toIsoDate(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns an ISO YYYY-MM-DD string offset by `days` from today (or a given ISO date).
 *
 * @param {number} daysOffset
 * @param {string} [baseIso]
 * @returns {string}
 */
export function getRelativeIsoDate(daysOffset = 0, baseIso = null) {
  let dt;
  if (baseIso) {
    const [y, m, d] = baseIso.split("-").map(Number);
    dt = new Date(y, m - 1, d);
  } else {
    dt = new Date();
  }
  dt.setDate(dt.getDate() + daysOffset);
  return toIsoDate(dt);
}

/**
 * Formats minutes-from-midnight (e.g., 900) into "3:00 PM".
 *
 * @param {number} totalMinutes
 * @returns {string}
 */
export function formatMinutesTo12h(totalMinutes) {
  const hours24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${period}`;
}

/**
 * Builds a slot label like "3:00 PM – 4:00 PM".
 *
 * @param {number} startMinutes
 * @param {number} endMinutes
 * @returns {string}
 */
export function formatSlotRange(startMinutes, endMinutes) {
  return `${formatMinutesTo12h(startMinutes)} – ${formatMinutesTo12h(endMinutes)}`;
}

/**
 * Generates seeded dummy bookings relative to today's local date so the Admin Dashboard
 * is always populated for live demos regardless of the current calendar date.
 *
 * @returns {Array<object>}
 */
export function getSeededBookings() {
  const year = new Date().getFullYear();
  const today = getRelativeIsoDate(0);
  const tomorrow = getRelativeIsoDate(1);
  const dayAfter = getRelativeIsoDate(2);
  const yesterday = getRelativeIsoDate(-1);

  const rootCanal = TREATMENTS[0];
  const pigmentation = TREATMENTS[1];
  const generalSlot = TREATMENTS[2];

  return [
    // --- TODAY'S BOOKINGS ---
    {
      txnId: `TXN-${year}-4108K`,
      clinicName: CLINIC_NAME,
      patientName: "Priya Nair",
      email: "priya.nair@example.com",
      treatmentId: pigmentation.id,
      treatment: pigmentation.name,
      treatmentShortLabel: pigmentation.shortLabel,
      treatmentOption: pigmentation.optionNumber,
      durationMinutes: pigmentation.durationMinutes,
      date: today,
      startMinutes: 10 * 60 + 30,
      endMinutes: 11 * 60,
      slot: formatSlotRange(10 * 60 + 30, 11 * 60),
      amount: pigmentation.price,
      paymentStatusLabel: pigmentation.paymentStatusLabel,
      paymentMethod: "UPI",
      status: "PAID",
      paidAt: `${today}T08:42:15+05:30`,
      isSeeded: true,
    },
    {
      txnId: `TXN-${year}-7319R`,
      clinicName: CLINIC_NAME,
      patientName: "Alex Jones",
      email: "alex.jones@example.com",
      treatmentId: rootCanal.id,
      treatment: rootCanal.name,
      treatmentShortLabel: rootCanal.shortLabel,
      treatmentOption: rootCanal.optionNumber,
      durationMinutes: rootCanal.durationMinutes,
      date: today,
      startMinutes: 15 * 60,
      endMinutes: 16 * 60,
      slot: formatSlotRange(15 * 60, 16 * 60),
      amount: rootCanal.price,
      paymentStatusLabel: rootCanal.paymentStatusLabel,
      paymentMethod: "Card",
      status: "PAID",
      paidAt: `${today}T09:18:04+05:30`,
      isSeeded: true,
    },
    {
      txnId: `TXN-${year}-5924M`,
      clinicName: CLINIC_NAME,
      patientName: "Raju",
      email: "raju.k@example.com",
      treatmentId: generalSlot.id,
      treatment: generalSlot.shortLabel,
      treatmentShortLabel: generalSlot.shortLabel,
      treatmentOption: generalSlot.optionNumber,
      durationMinutes: generalSlot.durationMinutes,
      date: today,
      startMinutes: 16 * 60 + 30,
      endMinutes: 17 * 60,
      slot: formatSlotRange(16 * 60 + 30, 17 * 60),
      amount: generalSlot.price,
      paymentStatusLabel: generalSlot.paymentStatusLabel,
      paymentMethod: "UPI",
      status: "PAID",
      paidAt: `${today}T10:05:39+05:30`,
      isSeeded: true,
    },

    // --- TOMORROW'S BOOKINGS ---
    {
      txnId: `TXN-${year}-6281P`,
      clinicName: CLINIC_NAME,
      patientName: "Sneha Kulkarni",
      email: "sneha.kulkarni@example.com",
      treatmentId: rootCanal.id,
      treatment: rootCanal.name,
      treatmentShortLabel: rootCanal.shortLabel,
      treatmentOption: rootCanal.optionNumber,
      durationMinutes: rootCanal.durationMinutes,
      date: tomorrow,
      startMinutes: 11 * 60,
      endMinutes: 12 * 60,
      slot: formatSlotRange(11 * 60, 12 * 60),
      amount: rootCanal.price,
      paymentStatusLabel: rootCanal.paymentStatusLabel,
      paymentMethod: "Card",
      status: "PAID",
      paidAt: `${today}T11:20:10+05:30`,
      isSeeded: true,
    },
    {
      txnId: `TXN-${year}-8045D`,
      clinicName: CLINIC_NAME,
      patientName: "Vikram Desai",
      email: "vikram.desai@example.com",
      treatmentId: pigmentation.id,
      treatment: pigmentation.name,
      treatmentShortLabel: pigmentation.shortLabel,
      treatmentOption: pigmentation.optionNumber,
      durationMinutes: pigmentation.durationMinutes,
      date: tomorrow,
      startMinutes: 14 * 60,
      endMinutes: 14 * 60 + 30,
      slot: formatSlotRange(14 * 60, 14 * 60 + 30),
      amount: pigmentation.price,
      paymentStatusLabel: pigmentation.paymentStatusLabel,
      paymentMethod: "UPI",
      status: "PAID",
      paidAt: `${today}T12:14:52+05:30`,
      isSeeded: true,
    },

    // --- DAY AFTER TOMORROW ---
    {
      txnId: `TXN-${year}-3197V`,
      clinicName: CLINIC_NAME,
      patientName: "Meera Joshi",
      email: "meera.joshi@example.com",
      treatmentId: generalSlot.id,
      treatment: generalSlot.shortLabel,
      treatmentShortLabel: generalSlot.shortLabel,
      treatmentOption: generalSlot.optionNumber,
      durationMinutes: generalSlot.durationMinutes,
      date: dayAfter,
      startMinutes: 10 * 60,
      endMinutes: 10 * 60 + 30,
      slot: formatSlotRange(10 * 60, 10 * 60 + 30),
      amount: generalSlot.price,
      paymentStatusLabel: generalSlot.paymentStatusLabel,
      paymentMethod: "UPI",
      status: "PAID",
      paidAt: `${today}T13:02:11+05:30`,
      isSeeded: true,
    },
    {
      txnId: `TXN-${year}-9452C`,
      clinicName: CLINIC_NAME,
      patientName: "Rohan Kapoor",
      email: "rohan.kapoor@example.com",
      treatmentId: rootCanal.id,
      treatment: rootCanal.name,
      treatmentShortLabel: rootCanal.shortLabel,
      treatmentOption: rootCanal.optionNumber,
      durationMinutes: rootCanal.durationMinutes,
      date: dayAfter,
      startMinutes: 15 * 60,
      endMinutes: 16 * 60,
      slot: formatSlotRange(15 * 60, 16 * 60),
      amount: rootCanal.price,
      paymentStatusLabel: rootCanal.paymentStatusLabel,
      paymentMethod: "Card",
      status: "PAID",
      paidAt: `${today}T14:40:00+05:30`,
      isSeeded: true,
    },

    // --- YESTERDAY ---
    {
      txnId: `TXN-${year}-2841S`,
      clinicName: CLINIC_NAME,
      patientName: "Ananya Verma",
      email: "ananya.verma@example.com",
      treatmentId: rootCanal.id,
      treatment: rootCanal.name,
      treatmentShortLabel: rootCanal.shortLabel,
      treatmentOption: rootCanal.optionNumber,
      durationMinutes: rootCanal.durationMinutes,
      date: yesterday,
      startMinutes: 14 * 60,
      endMinutes: 15 * 60,
      slot: formatSlotRange(14 * 60, 15 * 60),
      amount: rootCanal.price,
      paymentStatusLabel: rootCanal.paymentStatusLabel,
      paymentMethod: "UPI",
      status: "PAID",
      paidAt: `${yesterday}T11:15:00+05:30`,
      isSeeded: true,
    },
  ];
}

/**
 * Reads newly created bookings saved in localStorage during this browser session.
 *
 * @returns {Array<object>}
 */
export function getSessionBookings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Saves a newly completed booking into localStorage so it merges into the Admin Dashboard
 * and blocks overlapping slots in the Patient booking calendar.
 *
 * @param {object} booking
 */
export function saveSessionBooking(booking) {
  try {
    const existing = getSessionBookings();
    existing.push({ ...booking, isSeeded: false });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Gracefully ignore storage quota / privacy mode restrictions
  }
}

/**
 * Clears session bookings from localStorage (helpful between live client demos).
 */
export function clearSessionBookings() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns all bookings (seeded dummy data merged with session localStorage bookings),
 * sorted by date then start time.
 *
 * @returns {Array<object>}
 */
export function getAllBookings() {
  const combined = [...getSeededBookings(), ...getSessionBookings()];
  return combined.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.startMinutes || 0) - (b.startMinutes || 0);
  });
}

/**
 * Returns all bookings for a specific YYYY-MM-DD date sorted chronologically.
 *
 * @param {string} dateIso
 * @returns {Array<object>}
 */
export function getBookingsForDate(dateIso) {
  return getAllBookings().filter((b) => b.date === dateIso);
}

/**
 * Returns a map of `{ [dateIso]: count }` for rendering calendar indicators.
 *
 * @returns {Record<string, number>}
 */
export function getBookingCountsByDate() {
  const counts = {};
  for (const booking of getAllBookings()) {
    counts[booking.date] = (counts[booking.date] || 0) + 1;
  }
  return counts;
}

/**
 * Generates all candidate time slots for a given date & treatment duration (30 or 60 min),
 * marking each slot as `available: true | false` based on existing bookings for that date.
 *
 * @param {string} dateIso
 * @param {number} durationMinutes
 * @returns {Array<{ startMinutes: number, endMinutes: number, label: string, period: "Morning" | "Afternoon", available: boolean }>}
 */
export function getSlotsForDateAndDuration(dateIso, durationMinutes) {
  const { openMinutes, closeMinutes, breakStartMinutes, breakEndMinutes } =
    CLINIC_CONFIG.schedule;
  const existing = getBookingsForDate(dateIso);
  const slots = [];

  for (let start = openMinutes; start + durationMinutes <= closeMinutes; start += durationMinutes) {
    const end = start + durationMinutes;

    // Skip slots overlapping the clinic's midday break
    const overlapsBreak = start < breakEndMinutes && end > breakStartMinutes;
    if (overlapsBreak) continue;

    // Check overlap with any booked appointment on this date
    const overlapsBooking = existing.some(
      (b) => start < b.endMinutes && end > b.startMinutes
    );

    slots.push({
      startMinutes: start,
      endMinutes: end,
      label: formatSlotRange(start, end),
      period: start < breakStartMinutes ? "Morning" : "Afternoon",
      available: !overlapsBooking,
    });
  }

  return slots;
}
