// Made-up air for the tests: every city has the same simple shape, so the right answers
// can be worked out by hand. No real forecast is used here.
import { CITIES } from "../js/cities.js";
import { Clock } from "../js/clock.js";
import { Desk } from "../js/desk.js";

/** Noon on Friday 25 December 2026 in Pakistan. */
export const NOON = Date.parse("2026-12-25T07:00:00Z");
export const TODAY = "2026-12-25";
export const TOMORROW = "2026-12-26";

/** 100 at every hour, 40 from 2 pm to 4 pm, 300 before 6 am. Each later day adds 1. */
export function airAt(hour, day) {
  return (hour < 6 ? 300 : hour === 14 || hour === 15 ? 40 : 100) + day;
}

/** The forecast service's answer, in its own shape. */
export function serviceBody({ days = 5, value = airAt } = {}) {
  return CITIES.map((city, at) => {
    const hourly = { time: [], pm2_5: [], pm10: [] };
    for (let day = 0; day < days; day += 1) {
      for (let hour = 0; hour < 24; hour += 1) {
        hourly.time.push(`${Clock.addDays(TODAY, day)}T${String(hour).padStart(2, "0")}:00`);
        const pm25 = value(hour, day, city.id);
        // Lahore has the worst air, and each next city a little less.
        hourly.pm2_5.push(pm25 === null ? null : pm25 - at);
        hourly.pm10.push(pm25);
      }
    }
    return { latitude: city.latitude, longitude: city.longitude, hourly };
  });
}

export function respond(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

/** Answers both of the site's requests, the way the live service does. */
export function service({ body = serviceBody(), runStartedAt = NOON - 14 * 3600 * 1000 } = {}) {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(String(url));
    return String(url).includes("meta.json") ? respond({ last_run_initialisation_time: runStartedAt / 1000 }) : respond(body);
  };
  return { fetchImpl, asked };
}

export class Storage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.get(key) ?? null; }
  setItem(key, value) { this.items.set(key, value); }
}

export async function desk(now = NOON, options = {}) {
  const { AirData } = await import("../js/air-data.js");
  const data = await AirData.load({ fetchImpl: service(options).fetchImpl, now: NOON, storage: null });
  return new Desk(data, () => now);
}
