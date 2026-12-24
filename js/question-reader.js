// Reads a plain English question with fixed rules: which city, which day, which hours, who
// it is for and what is being asked. There is no AI model here. It only has to handle the
// questions this site can answer, and to notice the ones it cannot.
import { CITIES } from "./cities.js";
import { CATEGORIES } from "./aqi.js";
import { Clock } from "./clock.js";

const PARTS_OF_DAY = [
  [/\bmornings?\b/, 6, 12],
  [/\b(?:noon|midday)\b/, 12, 14],
  [/\bafternoons?\b/, 12, 17],
  [/\bevenings?\b/, 17, 21],
  [/\b(?:tonight|nights?)\b/, 19, 24],
];
const DAY_WORDS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTH_WORDS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const CLOCK_TIME = "(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.|o'?clock)?";

export class QuestionReader {
  /**
   * :param text: What the visitor typed.
   * :param today: Today's date in Pakistan, such as "2026-12-25".
   * :return: { intent, cities, date, dateGiven, start, end, length, group, category }.
   *   start and end are hours, or null when the question names none.
   */
  static read(text, today) {
    const words = ` ${text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim()} `;
    const { date, dateGiven, rest } = QuestionReader.date(words, today);
    const hours = QuestionReader.hours(rest);
    const group = QuestionReader.group(words);
    const found = {
      cities: QuestionReader.cities(words),
      date,
      dateGiven,
      ...hours,
      group,
      category: QuestionReader.category(words),
    };
    return { intent: QuestionReader.intent(words, found), ...found };
  }

  static cities(words) {
    const found = [];
    for (const city of CITIES) {
      const names = [city.id, ...city.also];
      if (names.some((name) => new RegExp(`\\b${name}\\b`).test(words))) found.push(city.id);
    }
    return found;
  }

  /** The date, and the text without it, so "25 Dec" is not read as an hour. */
  static date(words, today) {
    const iso = words.match(/\b\d{4}-\d{2}-\d{2}\b/);
    if (iso) return { date: iso[0], dateGiven: true, rest: words.replace(iso[0], " ") };
    if (/\bday after tomorrow\b/.test(words)) return { date: Clock.addDays(today, 2), dateGiven: true, rest: words };
    if (/\b(?:tomorrow|tomorow|tommorow|tmrw|kal)\b/.test(words)) return { date: Clock.addDays(today, 1), dateGiven: true, rest: words };
    if (/\b(?:today|tonight|now|aaj)\b/.test(words)) return { date: today, dateGiven: true, rest: words };
    const months = MONTH_WORDS.join("|");
    const named = words.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${months})[a-z]*\\b`))
      || words.match(new RegExp(`\\b(${months})[a-z]* (\\d{1,2})(?:st|nd|rd|th)?\\b`));
    if (named) {
      const [day, month] = /^\d/.test(named[1]) ? [named[1], named[2]] : [named[2], named[1]];
      const suffix = `-${String(MONTH_WORDS.indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
      const year = Number(today.slice(0, 4));
      // "2 Jan" asked in December means next year.
      const date = `${year}${suffix}` >= today ? `${year}${suffix}` : `${year + 1}${suffix}`;
      return { date, dateGiven: true, rest: words.replace(named[0], " ") };
    }
    for (let ahead = 0; ahead < 7; ahead += 1) {
      const date = Clock.addDays(today, ahead);
      const name = DAY_WORDS[new Date(`${date}T00:00:00Z`).getUTCDay()];
      if (new RegExp(`\\b(?:${name}|${name.slice(0, 3)})\\b`).test(words)) return { date, dateGiven: true, rest: words };
    }
    return { date: today, dateGiven: false, rest: words };
  }

  static hours(words) {
    const lengthMatch = words.match(/\b(\d|one|two|three|four)[- ]?(?:hours?|hrs?)\b/);
    const length = lengthMatch
      ? ({ one: 1, two: 2, three: 3, four: 4 })[lengthMatch[1]] || Number(lengthMatch[1])
      : null;
    const text = lengthMatch ? words.replace(lengthMatch[0], " ") : words;
    const none = { start: null, end: null, length: length >= 1 && length <= 8 ? length : null };

    const range = text.match(new RegExp(`\\b${CLOCK_TIME}\\s*(?:to|till|until|and|-|–)\\s*(?:${CLOCK_TIME}|(midnight))(?![\\d:])`));
    if (range) {
      const endMark = range[7] ? "" : range[6];
      const end = range[7] ? 24 : QuestionReader.toHour(range[4], endMark);
      // "2 to 4 pm" means 2 pm. "10 to 2 pm" means 10 am.
      let start = QuestionReader.toHour(range[1], range[3] || endMark);
      if (!range[3] && start !== null && end !== null && start >= end) start = QuestionReader.toHour(range[1], "am");
      const ended = Number(range[5] || 0) > 0 && end !== null && end < 24 ? end + 1 : end;
      if (start !== null && ended !== null && ended > start) return { ...none, start, end: ended };
    }
    const at = text.match(new RegExp(`\\b(?:at|around|by|after|from)\\s+${CLOCK_TIME}(?![\\d:])`))
      || text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o'?clock)(?![a-z])/);
    if (at) {
      const start = QuestionReader.toHour(at[1], at[3]);
      if (start !== null) return { ...none, start, end: Math.min(24, start + (length || 1)) };
    }
    for (const [pattern, start, end] of PARTS_OF_DAY) {
      if (pattern.test(text)) return { ...none, start, end };
    }
    return none;
  }

  /** With no am or pm, 1 to 5 is the afternoon and 6 to 12 the morning, as people plan. */
  static toHour(digits, mark) {
    const value = Number(digits);
    if (!Number.isInteger(value) || value > 24) return null;
    const half = (mark || "").replace(/\./g, "");
    if (half === "am" || half === "pm") {
      if (value < 1 || value > 12) return null;
      return (value % 12) + (half === "pm" ? 12 : 0);
    }
    return value >= 1 && value <= 5 ? value + 12 : value;
  }

  static group(words) {
    if (/\b(?:schools?|students?|pupils?|class(?:es)?|recess|pe|assembly|teachers?|principal|kids?|child(?:ren)?|son|daughter)\b/.test(words)) return "school";
    if (/\b(?:sensitive|asthma\w*|heart|lungs?|copd|elderly|older|old|parents?|mother|father|grand\w+|pregnan\w+|bab(?:y|ies)|outdoor workers?|labou?rers?)\b/.test(words)) return "sensitive";
    return "everyone";
  }

  static category(words) {
    // Longest name first, so "very unhealthy" is not read as "unhealthy".
    for (const category of [...CATEGORIES].sort((a, b) => b.name.length - a.name.length)) {
      if (words.includes(` ${category.name.toLowerCase()} `) || words.includes(` ${category.name.toLowerCase()}?`)) return category.id;
    }
    return null;
  }

  static intent(words, found) {
    if (/\b(?:medicines?|medication|inhalers?|tablets?|doctors?|symptoms?|treat\w*|cure|pains?|hurts?|cough\w*|breathless|can'?t breathe|chest|dizzy|vomit\w*|fever)\b/.test(words)) return "medical";
    if (/\b(?:mean|means|meaning)\b/.test(words) && found.category) return "meaning";
    if (found.cities.length > 1 || /\b(?:which|what|cleanest|dirtiest|worst|best|compare|all|every|other)\b[^?.]*\b(?:city|cities)\b/.test(words)) return "compare_cities";
    if (/\b(?:compare|which day|what day|best day|cleanest day|worst day|next (?:few|\d|three|four|five) days|this week|these days|coming days|day by day)\b/.test(words)) return "compare_days";
    const asksWhen = /\b(?:when|what time|(?:best|cleanest) (?:\w+ )?(?:time|hours?)|cleanest|good time|least (?:smog|polluted))\b/.test(words);
    if (asksWhen) return "best";
    if (/\b(?:should|safe|ok|okay|alright|can (?:we|i|my|our|the)|is it (?:fine|good|bad)|allowed|cancel|keep|advice|guidance|plan|good idea)\b/.test(words)
      || (found.group === "school" && /\b(?:sports?|match|practice|games?|outdoors?|outside|play|picnic|trip)\b/.test(words))) return "plan";
    if (/\b(?:best|walk|run|jog\w*|cycl\w*|cricket|football|exercise|picnic)\b/.test(words)) return found.start !== null ? "plan" : "best";
    if (/\b(?:show|switch|open|go to|display|highlight)\b/.test(words)) return "show";
    if (/\b(?:air|aqi|smog\w*|pollut\w*|pm ?2\.?5|now|right now|current\w*|haze|how is|how's|how bad)\b/.test(words)) return found.start !== null ? "plan" : "now";
    return found.cities.length || found.dateGiven ? "now" : "unknown";
  }
}
