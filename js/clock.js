// Pakistan has one time zone, UTC+5, with no daylight saving time. The forecast's hours
// are in that zone, so the page never depends on the visitor's own clock settings.
const OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export class Clock {
  /** The date ("2026-12-25") and hour (0 to 23) in Pakistan at a given moment. */
  static pakistan(ms) {
    const local = new Date(ms + OFFSET_MS);
    return { date: local.toISOString().slice(0, 10), hour: local.getUTCHours(), minute: local.getUTCMinutes() };
  }

  static addDays(date, days) {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
  }

  static weekday(date) {
    return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  }

  /** "25 Dec" */
  static shortDate(date) {
    const day = new Date(`${date}T00:00:00Z`);
    return `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
  }

  /** "Friday 25 Dec" */
  static longDate(date) {
    return `${Clock.weekday(date)} ${Clock.shortDate(date)}`;
  }

  /** "today", "tomorrow" or "Saturday", relative to the date in Pakistan now. */
  static dayName(date, today) {
    if (date === today) return "today";
    if (date === Clock.addDays(today, 1)) return "tomorrow";
    return Clock.weekday(date);
  }

  /** 0 is "12 am", 13 is "1 pm", 24 is "midnight" (the end of the day). */
  static hourLabel(hour) {
    if (hour === 24) return "midnight";
    const twelve = hour % 12 === 0 ? 12 : hour % 12;
    return `${twelve} ${hour < 12 ? "am" : "pm"}`;
  }

  static rangeLabel(startHour, endHour) {
    return `${Clock.hourLabel(startHour)} to ${Clock.hourLabel(endHour)}`;
  }

  /** "24 Dec, 9:05 pm" in Pakistan time. */
  static stamp(ms) {
    const { date, hour, minute } = Clock.pakistan(ms);
    const twelve = hour % 12 === 0 ? 12 : hour % 12;
    return `${Clock.shortDate(date)}, ${twelve}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
  }
}
