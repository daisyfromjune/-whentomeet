import { EventRecord } from "@/lib/types";

export const MAX_EVENT_SPAN_DAYS = 7;
export const DEFAULT_DAY_START_HOUR = 8;
export const DEFAULT_DAY_END_HOUR = 20;
export const DEFAULT_SLOT_MINUTES = 30;

export function normalizeDateOnly(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function generateDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);

  while (cursor <= end) {
    const year = cursor.getUTCFullYear();
    const month = String(cursor.getUTCMonth() + 1).padStart(2, "0");
    const day = String(cursor.getUTCDate()).padStart(2, "0");
    dates.push(`${year}-${month}-${day}`);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

export function dateDiffInDays(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();

  return Math.floor((end - start) / 86_400_000);
}

export function validateEventInput(input: {
  title?: string;
  startDate?: string;
  endDate?: string;
  timezone?: string;
}) {
  const title = input.title?.trim() ?? "";
  const startDate = input.startDate?.trim() ?? "";
  const endDate = input.endDate?.trim() ?? "";
  const timezone = input.timezone?.trim() ?? "";

  if (!title) {
    return { ok: false as const, message: "Event title is required." };
  }

  if (!startDate || !endDate || !timezone) {
    return { ok: false as const, message: "Start date, end date, and timezone are required." };
  }

  const normalizedStart = normalizeDateOnly(startDate);
  const normalizedEnd = normalizeDateOnly(endDate);

  if (!normalizedStart || !normalizedEnd) {
    return { ok: false as const, message: "Dates must use YYYY-MM-DD format." };
  }

  const diff = dateDiffInDays(normalizedStart, normalizedEnd);
  if (diff < 0) {
    return { ok: false as const, message: "End date must be on or after the start date." };
  }

  if (diff >= MAX_EVENT_SPAN_DAYS) {
    return { ok: false as const, message: "Event date range cannot exceed 7 days." };
  }

  return {
    ok: true as const,
    value: {
      title,
      startDate: normalizedStart,
      endDate: normalizedEnd,
      timezone
    }
  };
}

export function generateSlotKeys(
  startDate: string,
  endDate: string,
  dayStartHour: number,
  dayEndHour: number,
  slotMinutes: number
): string[] {
  const dates = generateDateRange(startDate, endDate);
  const keys: string[] = [];
  const totalMinutes = (dayEndHour - dayStartHour) * 60;

  for (const date of dates) {
    for (let minutes = 0; minutes < totalMinutes; minutes += slotMinutes) {
      const hours = Math.floor(dayStartHour + minutes / 60);
      const remainder = minutes % 60;
      keys.push(
        `${date}T${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
      );
    }
  }

  return keys;
}

export function getValidSlotKeySet(event: EventRecord): Set<string> {
  return new Set(
    generateSlotKeys(
      event.startDate,
      event.endDate,
      event.dayStartHour,
      event.dayEndHour,
      event.slotMinutes
    )
  );
}

export function generateTimeLabels(
  dayStartHour: number,
  dayEndHour: number,
  slotMinutes: number
): string[] {
  const labels: string[] = [];
  const totalMinutes = (dayEndHour - dayStartHour) * 60;

  for (let minutes = 0; minutes < totalMinutes; minutes += slotMinutes) {
    const hours = Math.floor(dayStartHour + minutes / 60);
    const remainder = minutes % 60;
    labels.push(`${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`);
  }

  return labels;
}

export function formatEventDateRange(event: EventRecord): string {
  if (event.startDate === event.endDate) {
    return event.startDate;
  }

  return `${event.startDate} - ${event.endDate}`;
}

export function formatSlotLabel(slotKey: string): string {
  const [date, time] = slotKey.split("T");
  return `${date} ${time}`;
}

export function generateSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "event";
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base}-${suffix}`;
}
