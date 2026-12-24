// Every number and ranking on this site comes from here. The page, the assistant's tools,
// the no-key answers and other sites' agents all call the same functions, so they cannot
// disagree. Refusals come back as { ok: false, reason }, and change nothing.
import { AirData } from "./air-data.js";
import { Aqi, categoryById, categoryRank } from "./aqi.js";
import { CITIES, cityById } from "./cities.js";
import { Clock } from "./clock.js";
import { Guidance, GROUPS } from "./guidance.js";

const round = (value) => Math.round(value * 10) / 10;

export class Desk {
  // The hours people usually plan for. A question can name any others.
  static DAY_START = 6;
  static DAY_END = 22;

  /**
   * :param data: What AirData.load() returned.
   * :param now: A function that gives the current time in milliseconds.
   */
  constructor(data, now = Date.now) {
    this.data = data;
    this.clock = now;
  }

  today() {
    return Clock.pakistan(this.clock()).date;
  }

  hourNow() {
    return Clock.pakistan(this.clock()).hour;
  }

  /** The dates this forecast covers, from today on. */
  dates() {
    const today = this.today();
    const days = this.data.cities[CITIES[0].id] || {};
    return Object.keys(days).filter((date) => date >= today).sort();
  }

  /** Accepts "today", "tomorrow" or a date. Returns a covered date, or null. */
  resolveDate(value) {
    const today = this.today();
    const date = !value || value === "today" ? today : value === "tomorrow" ? Clock.addDays(today, 1) : value;
    return this.dates().includes(date) ? date : null;
  }

  noDate(value) {
    return {
      ok: false,
      field: "date",
      reason: `There is no forecast for "${value}". It covers ${this.dates().map((date) => Clock.longDate(date)).join(", ")}.`,
      availableDates: this.dates(),
    };
  }

  /** Where the numbers come from and how old they are, for every answer. */
  basis() {
    const { fetchedAt, runStartedAt, saved } = this.data;
    const old = this.runIsOld();
    return {
      kind: "Computer forecast (CAMS, through Open-Meteo), not a ground monitor. Real readings near you can be higher or lower.",
      fetched: `${Clock.stamp(fetchedAt)} Pakistan time`,
      ...(runStartedAt ? { forecastRunStarted: `${Clock.stamp(runStartedAt)} Pakistan time` } : {}),
      ...(saved ? { warning: "The live service did not answer, so this is an older saved copy." } : {}),
      ...(old && !saved ? { warning: "The forecast has not been updated for more than 30 hours." } : {}),
    };
  }

  runIsOld() {
    const { runStartedAt } = this.data;
    return !!runStartedAt && this.clock() - runStartedAt > AirData.STALE_RUN_MS;
  }

  /** One hour, with its index and category. Null values stay null. */
  hour(cityId, date, hour) {
    const value = this.data.cities[cityId]?.[date]?.[hour];
    const index = value ? Aqi.forAir(value.pm25, value.pm10) : null;
    if (!index) return { hour, pm25: null, pm10: null, aqi: null, category: null };
    return { hour, pm25: value.pm25, pm10: value.pm10, aqi: index.aqi, category: index.category };
  }

  hours(cityId, date) {
    return Array.from({ length: 24 }, (_, hour) => this.hour(cityId, date, hour));
  }

  /** The air in one or more cities at the current hour. No cities means all of them. */
  airNow(cityIds = []) {
    const { date, hour } = Clock.pakistan(this.clock());
    const wanted = cityIds.length ? cityIds : CITIES.map((city) => city.id);
    const rows = [];
    for (const id of wanted) {
      const reading = this.hour(id, date, hour);
      rows.push({
        city: id,
        name: cityById(id).name,
        pm25: reading.pm25,
        aqi: reading.aqi,
        category: reading.category ? categoryById(reading.category).name : "No value",
      });
    }
    rows.sort((a, b) => (b.pm25 ?? -1) - (a.pm25 ?? -1));
    return { ok: true, hour: Clock.hourLabel(hour), date, unit: "PM2.5 in µg/m³", worstFirst: rows, basis: this.basis() };
  }

  /** All 24 hours of one day, for the model and for the page's table. */
  hourly(cityId, dateValue) {
    const date = this.resolveDate(dateValue);
    if (!date) return this.noDate(dateValue);
    const rows = this.hours(cityId, date).map((row) => ({
      hour: Clock.hourLabel(row.hour),
      pm25: row.pm25,
      aqi: row.aqi,
      category: row.category ? categoryById(row.category).name : "No value",
    }));
    return { ok: true, city: cityId, date, day: Clock.longDate(date), unit: "PM2.5 in µg/m³", hours: rows, basis: this.basis() };
  }

  /** One run of hours: its average and its worst hour. Null when a value is missing. */
  window(cityId, date, startHour, endHour) {
    let total = 0;
    let worst = null;
    for (let hour = startHour; hour < endHour; hour += 1) {
      const row = this.hour(cityId, date, hour);
      if (row.pm25 === null) return null;
      total += row.pm25;
      if (!worst || row.aqi > worst.aqi) worst = row;
    }
    return {
      startHour,
      endHour,
      label: Clock.rangeLabel(startHour, endHour),
      averagePm25: round(total / (endHour - startHour)),
      worstHourPm25: worst.pm25,
      worstHourAqi: worst.aqi,
      category: worst.category,
    };
  }

  /**
   * The cleanest run of hours in a day. For today, only hours that have not started yet
   * and the current hour count.
   */
  bestHours(cityId, dateValue, { length = 2, from = Desk.DAY_START, to = Desk.DAY_END } = {}) {
    const date = this.resolveDate(dateValue);
    if (!date) return this.noDate(dateValue);
    if (to <= from) return { ok: false, field: "to", reason: "The end hour must be after the start hour." };
    const first = date === this.today() ? Math.max(from, this.hourNow()) : from;
    const windows = [];
    for (let start = first; start + length <= to; start += 1) {
      const window = this.window(cityId, date, start, start + length);
      if (window) windows.push(window);
    }
    if (!windows.length) {
      return {
        ok: false,
        field: "date",
        reason: `There are no ${length} hours in a row left on ${Clock.longDate(date)} between ${Clock.hourLabel(from)} and ${Clock.hourLabel(to)}. Try the next day or other hours.`,
      };
    }
    const cleanest = windows.reduce((a, b) => (b.averagePm25 < a.averagePm25 ? b : a));
    const dirtiest = windows.reduce((a, b) => (b.averagePm25 > a.averagePm25 ? b : a));
    return {
      ok: true,
      city: cityId,
      cityName: cityById(cityId).name,
      date,
      day: Clock.longDate(date),
      searched: Clock.rangeLabel(first, to),
      cleanest: Desk.readable(cleanest),
      dirtiest: Desk.readable(dirtiest),
      // "Cleanest" can still be bad air. Every caller has to be able to say so.
      cleanestIsStillUnhealthy: categoryRank(cleanest.category) >= categoryRank("sensitive"),
      basis: this.basis(),
    };
  }

  static readable(window) {
    return { ...window, categoryName: categoryById(window.category).name };
  }

  /** Each forecast day's 24-hour average, which is what EPA's ranges are defined for. */
  compareDays(cityId) {
    const today = this.today();
    const days = [];
    for (const date of this.dates()) {
      const rows = this.hours(cityId, date).filter((row) => row.pm25 !== null);
      // EPA needs at least 18 of 24 hours for a daily value.
      if (rows.length < 18) continue;
      const pm25 = round(rows.reduce((sum, row) => sum + row.pm25, 0) / rows.length);
      const pm10 = round(rows.reduce((sum, row) => sum + row.pm10, 0) / rows.length);
      const index = Aqi.forAir(pm25, pm10);
      const best = this.bestHours(cityId, date);
      days.push({
        date,
        day: Clock.longDate(date),
        relative: Clock.dayName(date, today),
        averagePm25: pm25,
        aqi: index.aqi,
        category: index.category,
        categoryName: categoryById(index.category).name,
        cleanest: best.ok ? best.cleanest : null,
      });
    }
    if (!days.length) return { ok: false, reason: "The forecast has no complete days for this city." };
    const cleanestDay = days.reduce((a, b) => (b.averagePm25 < a.averagePm25 ? b : a)).date;
    const dirtiestDay = days.reduce((a, b) => (b.averagePm25 > a.averagePm25 ? b : a)).date;
    return { ok: true, city: cityId, cityName: cityById(cityId).name, unit: "24-hour average PM2.5 in µg/m³", days, cleanestDay, dirtiestDay, basis: this.basis() };
  }

  /**
   * What published guidance says about an outdoor plan. The category is the worst
   * forecast hour in the plan, which is the cautious choice.
   */
  checkPlan(cityId, dateValue, startHour, endHour, group) {
    const date = this.resolveDate(dateValue);
    if (!date) return this.noDate(dateValue);
    if (endHour <= startHour) return { ok: false, field: "endHour", reason: "The end hour must be after the start hour." };
    if (date === this.today() && endHour <= this.hourNow()) {
      return { ok: false, field: "endHour", reason: "Those hours have already passed today." };
    }
    const plan = this.window(cityId, date, startHour, endHour);
    if (!plan) return { ok: false, reason: "The forecast has no values for some of those hours." };
    const guidance = Guidance.forCategory(plan.category, group);
    const length = Math.min(endHour - startHour, Desk.DAY_END - Desk.DAY_START);
    const best = this.bestHours(cityId, date, { length });
    const cleaner = best.ok && best.cleanest.averagePm25 < plan.averagePm25
      && categoryRank(best.cleanest.category) < categoryRank(plan.category) ? best.cleanest : null;
    return {
      ok: true,
      city: cityId,
      cityName: cityById(cityId).name,
      date,
      day: Clock.longDate(date),
      group,
      groupName: GROUPS[group],
      plan: Desk.readable(plan),
      publishedGuidance: guidance.lines,
      ...(guidance.note ? { note: guidance.note } : {}),
      source: `${guidance.source.publisher}: ${guidance.source.title}`,
      sourceUrl: guidance.source.url,
      cleanerHoursSameDay: cleaner,
      basis: this.basis(),
    };
  }
}
