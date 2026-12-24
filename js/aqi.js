// The US EPA Air Quality Index for PM2.5 and PM10, from Table 6 and Equation 1 of EPA's
// Technical Assistance Document for the Reporting of Daily Air Quality:
// https://document.airnow.gov/technical-assistance-document-for-the-reporting-of-daily-air-quailty.pdf
//
// EPA defines these ranges for 24-hour averages. This site also uses them to compare
// single forecast hours with each other, and says so on the page.

export const CATEGORIES = [
  { id: "good", name: "Good", aqi: [0, 50], pm25: [0, 9.0], pm10: [0, 54] },
  { id: "moderate", name: "Moderate", aqi: [51, 100], pm25: [9.1, 35.4], pm10: [55, 154] },
  { id: "sensitive", name: "Unhealthy for Sensitive Groups", aqi: [101, 150], pm25: [35.5, 55.4], pm10: [155, 254] },
  { id: "unhealthy", name: "Unhealthy", aqi: [151, 200], pm25: [55.5, 125.4], pm10: [255, 354] },
  { id: "very_unhealthy", name: "Very Unhealthy", aqi: [201, 300], pm25: [125.5, 225.4], pm10: [355, 424] },
  // EPA keeps the same slope above 500, so the top of this range is not a limit.
  { id: "hazardous", name: "Hazardous", aqi: [301, 500], pm25: [225.5, 325.4], pm10: [425, 604] },
];

export const CATEGORY_IDS = CATEGORIES.map((category) => category.id);

export function categoryById(id) {
  return CATEGORIES.find((category) => category.id === id) || null;
}

export function categoryRank(id) {
  return CATEGORY_IDS.indexOf(id);
}

export class Aqi {
  /**
   * The index for one pollutant.
   *
   * :param key: "pm25" or "pm10".
   * :param concentration: Micrograms per cubic metre.
   * :return: { aqi, category }, or null when the value is missing.
   */
  static forPollutant(key, concentration) {
    if (!Number.isFinite(concentration) || concentration < 0) return null;
    // EPA truncates PM2.5 to one decimal and PM10 to a whole number first. The small
    // addition stops 35.4 * 10 from landing on 353.999.
    const value = key === "pm25" ? Math.floor(concentration * 10 + 1e-6) / 10 : Math.floor(concentration);
    const category = CATEGORIES.find((entry) => value <= entry[key][1]) || CATEGORIES[CATEGORIES.length - 1];
    const [low, high] = category[key];
    const [aqiLow, aqiHigh] = category.aqi;
    const aqi = Math.round(((aqiHigh - aqiLow) / (high - low)) * (value - low) + aqiLow);
    return { aqi, category: category.id };
  }

  /** The higher of the PM2.5 and PM10 indexes, which is how EPA reports a mix. */
  static forAir(pm25, pm10) {
    const fine = Aqi.forPollutant("pm25", pm25);
    const coarse = Aqi.forPollutant("pm10", pm10);
    if (!fine) return null;
    if (coarse && coarse.aqi > fine.aqi) return { ...coarse, from: "PM10" };
    return { ...fine, from: "PM2.5" };
  }
}
