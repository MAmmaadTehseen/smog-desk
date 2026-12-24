// Gets the forecast for every city in one request, and keeps the last good copy in the
// visitor's browser so the page can still say something honest when the service is down.
//
// Source: Open-Meteo Air Quality API (free for non-commercial use, no key, CC BY 4.0),
// which serves the Copernicus Atmosphere Monitoring Service (CAMS) global forecast.
import { CITIES } from "./cities.js";
import { Clock } from "./clock.js";

const API = "https://air-quality-api.open-meteo.com/v1/air-quality";
// When the current CAMS run started. Open-Meteo publishes this file for each model.
const RUN_INFO = "https://air-quality-api.open-meteo.com/data/cams_global/static/meta.json";
const STORE_KEY = "smog-desk-air-v1";
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export class AirData {
  static FORECAST_DAYS = 5;
  // Runs start every 12 hours and arrive about 10 hours later, so a run older than this
  // means that at least one was missed.
  static STALE_RUN_MS = 30 * HOUR;
  // Reopening the page within this time uses the saved copy and makes no request.
  static REUSE_MS = 20 * MINUTE;
  static TIMEOUT_MS = 15 * 1000;

  static requestUrl() {
    const url = new URL(API);
    url.searchParams.set("latitude", CITIES.map((city) => city.latitude).join(","));
    url.searchParams.set("longitude", CITIES.map((city) => city.longitude).join(","));
    url.searchParams.set("hourly", "pm2_5,pm10");
    url.searchParams.set("timezone", "Asia/Karachi");
    url.searchParams.set("forecast_days", String(AirData.FORECAST_DAYS));
    return url.href;
  }

  /**
   * Load the forecast: a recent saved copy, else the live service, else an older saved
   * copy that still covers the current hour.
   *
   * :param options: fetchImpl, now, storage and force (skip the recent saved copy).
   * :return: { cities, fetchedAt, runStartedAt, saved, problem }. saved is true when the
   *   live service failed and this is an older copy; problem then says why.
   * :raises Error: When there is nothing usable to show.
   */
  static async load({ fetchImpl = globalThis.fetch, now = Date.now(), storage = AirData.browserStorage(), force = false } = {}) {
    const kept = AirData.readStore(storage, now);
    if (kept && !force && now - kept.fetchedAt < AirData.REUSE_MS) {
      return { ...kept, saved: false, problem: "" };
    }
    try {
      const [body, runStartedAt] = await Promise.all([
        AirData.getJson(fetchImpl, AirData.requestUrl()),
        // The page works without this one, so its failure is not the page's failure.
        AirData.runStart(fetchImpl),
      ]);
      const fresh = { cities: AirData.parse(body), fetchedAt: now, runStartedAt };
      if (!AirData.covers(fresh, now)) throw new Error("the forecast has no numbers for this hour. If this device’s date or time is wrong, correct it first");
      try { storage?.setItem(STORE_KEY, JSON.stringify(fresh)); } catch { /* storage is full or off */ }
      return { ...fresh, saved: false, problem: "" };
    } catch (error) {
      if (kept) return { ...kept, saved: true, problem: error.message };
      throw error;
    }
  }

  static async getJson(fetchImpl, url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AirData.TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, { signal: controller.signal, credentials: "omit" });
      if (response.status === 429) throw new Error("the forecast service is limiting requests from this network");
      if (!response.ok) throw new Error(`the forecast service answered with an error (${response.status})`);
      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") throw new Error("the forecast service took too long to answer");
      // A sign-in page of a cafe or office network answers with HTML, not with numbers.
      if (error instanceof SyntaxError) throw new Error("something other than the forecast came back. If this network has a sign-in page, sign in first");
      if (error instanceof TypeError) throw new Error("the forecast service could not be reached");
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  static async runStart(fetchImpl) {
    try {
      const info = await AirData.getJson(fetchImpl, RUN_INFO);
      const seconds = Number(info.last_run_initialisation_time);
      return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
    } catch {
      return null;
    }
  }

  /** Turn the service's answer into days of 24 hours per city. */
  static parse(body) {
    if (!Array.isArray(body) || body.length !== CITIES.length) {
      throw new Error("the forecast service sent an answer this page cannot read");
    }
    const cities = {};
    CITIES.forEach((city, index) => {
      const hourly = body[index]?.hourly;
      const times = hourly?.time;
      if (!Array.isArray(times) || !Array.isArray(hourly.pm2_5) || !Array.isArray(hourly.pm10)) {
        throw new Error("the forecast service sent an answer this page cannot read");
      }
      const days = {};
      times.forEach((time, at) => {
        // Agents read these dates, so nothing but a date and hour may come through.
        if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):00$/.test(time)) throw new Error("the forecast service sent an answer this page cannot read");
        const date = time.slice(0, 10);
        const hour = Number(time.slice(11, 13));
        days[date] ||= Array.from({ length: 24 }, () => ({ pm25: null, pm10: null }));
        days[date][hour] = { pm25: AirData.number(hourly.pm2_5[at]), pm10: AirData.number(hourly.pm10[at]) };
      });
      cities[city.id] = days;
    });
    return cities;
  }

  static number(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  }

  static covers(data, now) {
    const { date, hour } = Clock.pakistan(now);
    return CITIES.some((city) => data.cities?.[city.id]?.[date]?.[hour]?.pm25 != null);
  }

  static readStore(storage, now) {
    try {
      const kept = JSON.parse(storage?.getItem(STORE_KEY) || "null");
      return kept && Number.isFinite(kept.fetchedAt) && AirData.covers(kept, now) ? kept : null;
    } catch {
      return null;
    }
  }

  static browserStorage() {
    try { return globalThis.localStorage || null; } catch { return null; }
  }
}
