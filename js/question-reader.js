// Reads a plain question with fixed rules: which city, which day, which hours, who it is
// for and what is being asked. There is no AI model here. It handles the questions this
// site can answer, and its main duty is to notice the ones it cannot: another town, a past
// day, the weather, a medicine. Those get their own intent, so nobody is given the air in
// Lahore as an answer to a question about Delhi.
import { CATEGORIES } from "./aqi.js";
import { CITIES } from "./cities.js";
import { Clock } from "./clock.js";
import { ACTIVITIES, AIR_WORDS, AT_RISK, corrected, DAY_WORDS, KNOWN, MONTHS, OTHER_PLACES, REGIONS, ROMAN_URDU, SCHOOL } from "./question-words.js";

const any = (words) => new RegExp(`\\b(?:${words.join("|").replaceAll(".", "\\.")})\\b`);
const ACTIVITY = any(ACTIVITIES);
const AIR = any(AIR_WORDS);
const AT_SCHOOL = any(SCHOOL);
const RISK = any(AT_RISK);

const PARTS_OF_DAY = [
  [/\bmornings?\b/, 6, 12, "am"],
  [/\bafter lunch\b/, 14, 17, "pm"],
  [/\b(?:noon|midday|lunch|lunchtime)\b/, 12, 14, "pm"],
  [/\bafternoons?\b/, 12, 17, "pm"],
  [/\bevenings?\b/, 17, 21, "pm"],
  [/\bmidnight\b/, 23, 24, "pm"],
  [/\b(?:tonight|nights?)\b/, 19, 24, "pm"],
];
const COUNTS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const COUNT = `(\\d{1,2}|${Object.keys(COUNTS).join("|")})`;
const TIME = "(\\d{1,2})(?::(\\d{2}))?(?:\\s*(am|pm|o'clock)\\b)?";
const MONTH = MONTHS.map((month) => `${month}|${month.slice(0, 3)}`).join("|");

// Questions this desk has no answer for. The order matters: the first match wins.
const NOT_HERE = [
  ["medical", /\b(?:medicines?|medication|inhalers?|nebuli[sz]ers?|tablets?|doctors?|hospital|symptoms?|treat|treatment|cure|pains?|hurts?|hurting|ache|headaches?|migraine|cough\w*|breathless\w*|breath|breathing|breathe|suffocat\w*|wheez\w*|chest|dizzy|vomit\w*|nausea|fever|throat|sick|illness|allerg\w*|sinus\w*|burning eyes|eyes|asthma attack|cancer|die|dying)\b/],
  ["indoors", /\b(?:masks?|n95|kn95|purifiers?|filters?|hepa|windows?|humidifiers?|protect\w*)\b/],
  ["closures", /\b(?:clos(?:e|ed|es|ing|ure|ures)|holidays?|lockdown|shut|motorway|highway|traffic|flights?|roads? (?:is |are |be )?(?:open|blocked)|ban|banned|vacations?)\b/],
  ["weather", /\b(?:rain\w*|temperature|hot|cold|warm|weather|humid\w*|winds?|windy|fog\w*|snow\w*|storm|sunny|clouds?|cloudy|degrees)\b/],
  ["alerts", /\b(?:alerts?|notify|notifications?|remind|reminders?|e-?mail|sms|whatsapp|subscribe|send (?:a|an|this|it|me|the|to))\b/],
  ["causes", /\b(?:why|causes?|caused|reasons?|responsible|blame|reduce|solve|solution|stop (?:the )?smog)\b/],
  ["data", /\b(?:source|sources|accura\w*|reliable|trust|how old|updated?|data|sensors?|monitors?)\b|\bnumbers? (?:come|from)\b|\bget (?:your|these|the) numbers?\b/],
  ["about", /^ (?:(?:hello|hi|hey|dear|sir|good (?:morning|afternoon|evening|day)) )+$|\b(?:who|what) are you\b|\bare you (?:an? )?(?:ai|bot|robot|human|real|chatgpt|person)\b|\bwhat can you do\b|^ help\b/],
  ["unknown", /\b(?:won|score|price|cost|buy|sell|tickets?|stocks?|bitcoin|crypto|news|movie|film|song|joke|poem|recipe|code|election|capital|homework|essay|hotel|restaurant|loan|visa)\b/],
];

export class QuestionReader {
  /**
   * :param text: What the visitor typed.
   * :param today: Today's date in Pakistan, such as "2026-12-25".
   * :param hourNow: The hour in Pakistan now, for "in 2 hours" and "now".
   * :return: { intent, cities, places, date, dateGiven, days, start, end, open, length,
   *   group, category, attendance, unread }. days are the dates to compare, if it names
   *   more than one. start and end are hours, or null when the question
   *   names none. open means they are limits to search between, as in "after 5 pm". places
   *   are named places not on the desk, and unread are words that nothing here knows.
   */
  static read(text, today, hourNow = 0) {
    if (/[\u0600-\u06ff\u0900-\u097f]/.test(text)) return QuestionReader.nothing("language", today);
    const words = QuestionReader.simplify(text);
    const when = QuestionReader.date(words, today);
    const hours = QuestionReader.hours(when.rest, hourNow);
    const category = QuestionReader.category(words);
    const found = {
      ...QuestionReader.places(words),
      date: hours.nextDay ? Clock.addDays(today, 1) : when.date,
      dateGiven: when.dateGiven || hours.nextDay,
      days: when.days,
      past: when.past,
      ...hours,
      isNow: /\b(?:now|currently|current|at the moment)\b/.test(words),
      group: QuestionReader.group(words, category),
      category,
      attendance: /\bschools?\b/.test(words) && /\b(?:go|going|send|attend)\b/.test(words)
        && !/\b(?:sports?|outdoors?|outside|play\w*|match|practi[cs]e|pe|recess|assembly|trip|picnic|walk)\b/.test(words),
      unread: QuestionReader.unread(words),
    };
    const otherDay = found.dateGiven && found.date !== today;
    return { ...found, intent: QuestionReader.intent(words, found, otherDay) };
  }

  static nothing(intent, today) {
    return { intent, cities: [], places: [], date: today, dateGiven: false, days: [], start: null, end: null, open: false, length: null, group: "everyone", category: null, unread: [] };
  }

  /** Lower case, no punctuation, Roman Urdu as English, and near misses corrected. */
  static simplify(text) {
    let words = ` ${text.toLowerCase().replace(/[’‘`]/g, "'")} `
      .replace(/\b([ap])\.\s?m\b\.?/g, "$1m")
      .replace(/\bo'? ?clock\b/g, "o'clock")
      .replace(/(\d)\.(\d\d)(?=\s*[ap]m\b)/g, "$1:$2")
      .replace(/@/g, " at ")
      .replace(/(\d)([ap]m)\b/g, "$1 $2")
      .replace(/\bpm ?(2[.,]?5|10)\b/g, (_, size) => `pm${size.startsWith("2") ? "2.5" : "10"}`)
      // Dots stay only inside numbers.
      .replace(/\.(?!\d)/g, " ")
      .replace(/[?!,;()"“”*#…]/g, " ")
      .replace(/\b(?:2|to?)(?:mo+r+o+w?|mrw|mr|mrow)\b/g, "tomorrow")
      .replace(/\b2day\b/g, "today").replace(/\b2night\b/g, "tonight");
    // Roman Urdu phrases that change meaning word by word.
    if (/\b(?:kal|parson?)\b.*\b(?:tha|thi|thay|gaya|gayi)\b/.test(words)) words = words.replace(/\b(?:kal|parson?)\b/g, "yesterday");
    words = words
      .replace(/\bsab ?se (?:saaf|behtar|acha|achha|achi)\b/g, "cleanest")
      .replace(/\bsab ?se (?:gandi|ganda|kharab|bura|buri|zyada)\b/g, "worst")
      .replace(/\bband (?:hai|hain|hon|ho|hoga|honge|rahenge)\b/g, "closed")
      .replace(/(\d)\s*(?:se)\s*(\d)/g, "$1 to $2");
    return ` ${words.split(/\s+/).filter(Boolean).map((word) => ROMAN_URDU.get(word) ?? corrected(word)).filter(Boolean).join(" ")} `;
  }

  static places(words) {
    const cities = CITIES.filter((city) => any([city.id, ...city.also]).test(words)).map((city) => city.id);
    const places = OTHER_PLACES.filter((place) => any([place]).test(words));
    if (!cities.length && !places.length) {
      // "in gulberg" names a place, even if it is on no list here.
      const unknown = words.match(/\b(?:in|near|around) ([a-z][a-z'-]+)/);
      if (unknown && !KNOWN.has(unknown[1])) places.push(unknown[1]);
      if (!places.length) for (const [name, ids] of REGIONS) if (name.test(words)) return { cities: ids, places };
    }
    return { cities, places };
  }

  /** The date, and the text without it, so "25 Dec" is not read as an hour. */
  static date(words, today) {
    const found = (date, matched = "", days = []) => ({ date, dateGiven: true, days, past: date < today, rest: matched ? words.replace(matched, " ") : words });
    // "Today or tomorrow" and "Friday or Saturday" ask to compare.
    const days = QuestionReader.dayWords(words, today);
    if (/\byesterday\b|\blast (?:night|week|month|year|winter|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b|\b(?:days?|weeks?|months?|years?|hours?) ago\b|\bpast (?:few |\d+ )?(?:days?|weeks?|months?|years?)\b|\bhistor\w+\b|\b(?:how|what) (?:was|were)\b/.test(words)) {
      return { ...found(Clock.addDays(today, -1)), past: true };
    }
    const iso = words.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
    if (iso.length > 1) return { ...found(iso[0], "", iso), rest: words.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ") };
    if (iso.length) return found(iso[0], iso[0]);
    const named = words.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})\\b(?: \\d{4})?`))
      || words.match(new RegExp(`\\b(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?\\b(?!:| ?[ap]m)(?: \\d{4})?`))
      || words.match(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/);
    if (named) {
      const [day, month] = /^[a-z]/.test(named[1]) ? [named[2], named[1]] : [named[1], named[2]];
      const number = /^\d/.test(month) ? Number(month) : MONTHS.findIndex((name) => name.startsWith(month.slice(0, 3))) + 1;
      const inYear = (year) => `${year}-${String(number).padStart(2, "0")}-${day.padStart(2, "0")}`;
      const year = Number(today.slice(0, 4));
      // "2 Jan" asked in December means next year, but "20 Dec" asked on the 24th is past.
      const date = inYear(year);
      return found(date < Clock.addDays(today, -60) ? inYear(year + 1) : date, named[0]);
    }
    if (/\bday after tomorrow\b/.test(words)) return found(Clock.addDays(today, 2));
    const ahead = words.match(new RegExp(`\\bin ${COUNT} days?\\b`));
    if (ahead) return found(Clock.addDays(today, COUNTS[ahead[1]] || Number(ahead[1])), ahead[0]);
    if (days.length > 1) return found(days[0], "", days);
    if (/\btomorrow(?:'?s)?\b/.test(words)) return found(Clock.addDays(today, 1));
    if (/\b(?:today(?:'?s)?|tonight|now)\b/.test(words)) return found(today);
    for (let more = 0; more < 7; more += 1) {
      const date = Clock.addDays(today, more);
      const name = DAY_WORDS[new Date(`${date}T00:00:00Z`).getUTCDay()];
      // "sat" and "sun" are ordinary words too, so they need a hint that a day is meant.
      const short = `(?:on|this|next|by|for|until) ${name.slice(0, 3)}(?:s|rs|r)?\\b|\\b${name.slice(0, 3)}(?:s|rs|r)? (?:morning|afternoon|evening|night|\\d)`;
      if (new RegExp(`\\b${name}s?\\b|\\b${short}`).test(words)) return found(date);
    }
    if (/\bweekends?\b/.test(words)) {
      const day = new Date(`${today}T00:00:00Z`).getUTCDay();
      const saturday = Clock.addDays(today, 6 - day);
      return day === 0 ? found(today) : found(saturday, "", [saturday, Clock.addDays(saturday, 1)]);
    }
    return { date: today, dateGiven: false, days: [], past: false, rest: words };
  }

  /** The dates of every day named in words, in order and once each. */
  static dayWords(words, today) {
    const ahead = { today: 0, tomorrow: 1, overmorrow: 2 };
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    DAY_WORDS.forEach((name, at) => { ahead[name] = (at - weekday + 7) % 7; });
    const named = words.replace("day after tomorrow", "overmorrow").match(new RegExp(`\\b(?:${Object.keys(ahead).join("|")})\\b`, "g")) || [];
    return [...new Set(named.map((name) => Clock.addDays(today, ahead[name])))].sort();
  }

  static hours(words, hourNow) {
    const count = (word) => COUNTS[word] || Number(word);
    const none = { start: null, end: null, open: false, length: null, nextDay: false, trouble: "" };
    let text = words
      // Numbers that are not times: school classes, ages, distances and counts.
      .replace(/\b(?:class|grade|year|aqi|pm2\.5|pm10)(?: (?:of|is|level|at))? \d+(?:\.\d+)?(?:(?: to |-)\d+)?\b/g, " ")
      .replace(/\b\d+(?:(?: to |-)\d+)? ?(?:km|kms|k|years?|yrs?|people|students|kids|children|players|percent|days?)\b/g, " ");
    const soon = text.match(new RegExp(`\\bin (?:about )?${COUNT} (?:more )?(?:hours?|hrs?)\\b`));
    if (soon) {
      const at = hourNow + count(soon[1]);
      return { ...none, start: at % 24, end: (at % 24) + 1, nextDay: at >= 24, trouble: at >= 48 ? "far" : "" };
    }
    const coming = text.match(new RegExp(`\\bnext ${COUNT} (?:hours?|hrs?)\\b`));
    if (coming) return { ...none, start: hourNow, end: Math.min(24, hourNow + count(coming[1])), open: true };

    const long = text.match(new RegExp(`\\b${COUNT}[- ]?(?:hours?|hrs?)\\b`));
    if (long) text = text.replace(long[0], " ");
    const length = long ? count(long[1]) : /\bhalf an hour\b|\b\d+ ?min(?:ute)?s?\b/.test(text) ? 1 : null;
    text = text.replace(/\b\d+ ?min(?:ute)?s?\b/g, " ");
    if (length > 8) return { ...none, trouble: "long" };
    const found = (start, end, more = {}) => ({ ...none, length, start, end, ...more });

    const part = PARTS_OF_DAY.find(([pattern]) => pattern.test(text));
    const half = part?.[3];
    const range = text.match(new RegExp(`\\b${TIME}\\s*(?:to|till|until|-|–)\\s*(?:${TIME}|(midnight|noon))(?![\\d:])`))
      || text.match(new RegExp(`\\bbetween ${TIME} and (?:${TIME}|(midnight|noon))(?![\\d:])`));
    if (range) {
      const [, from, , fromMark, to, toMinutes, toMark, word] = range;
      let end = word ? (word === "noon" ? 12 : 24) : QuestionReader.toHour(to, toMark, half);
      let start = QuestionReader.toHour(from, fromMark || toMark, half);
      // "10 to 2 pm" means 10 am.
      if (!fromMark && toMark && start !== null && start >= end) start = QuestionReader.toHour(from, "am");
      if (end === 0) end = 24;
      // "9 to 6" and "4 pm to 6" end in the afternoon.
      if (!toMark && !word && end <= start && Number(to) <= 12 && end + 12 <= 24) end += 12;
      if (Number(toMinutes || 0) > 0 && end < 24) end += 1;
      if (start === null || end === null) return { ...none, trouble: "times" };
      return end > start ? found(start, end) : { ...none, trouble: "crosses" };
    }

    const times = [];
    for (const match of text.matchAll(new RegExp(`(?:\\b(at|around|about|by|after|before|until|till|from) )?\\b${TIME}(?![\\d:/])`, "g"))) {
      const [, word, digits, minutes, mark] = match;
      if (!word && !mark && !minutes && !half) continue;
      const hour = QuestionReader.toHour(digits, mark, half);
      if (hour === null && mark) return { ...none, trouble: "times" };
      if (hour !== null && hour < 24) times.push({ word, hour });
    }
    if (new Set(times.map((time) => time.hour)).size > 1) return { ...none, trouble: "times" };
    if (times.length) {
      const { word, hour } = times[0];
      if (word === "after") return found(hour, Math.max(22, Math.min(24, hour + 2)), { open: true });
      if (word === "before" || word === "until" || word === "till") {
        return hour < 1 ? { ...none, trouble: "times" } : found(Math.min(6, Math.max(0, hour - 2)), hour, { open: true });
      }
      return found(hour, Math.min(24, hour + (length || 1)));
    }
    // A part of a day is a time to search in, unless the question is about all of it.
    return part ? found(part[1], part[2]) : { ...none, length };
  }

  /** With no am or pm, 1 to 5 is the afternoon and 6 to 12 the morning, as people plan. */
  static toHour(digits, mark, half) {
    const value = Number(digits);
    if (!Number.isInteger(value) || value > 24) return null;
    if (mark === "am" || mark === "pm") {
      if (value < 1 || value > 12) return null;
      return (value % 12) + (mark === "pm" ? 12 : 0);
    }
    if (value > 12 || value === 0) return value;
    if (half) return value === 12 ? 12 : value + (half === "pm" ? 12 : 0);
    return value <= 5 ? value + 12 : value;
  }

  static group(words, category) {
    const name = CATEGORIES.find((entry) => entry.id === category)?.name.toLowerCase();
    const text = name ? words.replace(name, " ") : words;
    if (AT_SCHOOL.test(text) || /\bsports day\b/.test(text)) return "school";
    if (RISK.test(text) || /\bold(?:er)? (?:people|man|woman|age)\b|\boutdoor workers?\b/.test(text)) return "sensitive";
    return "everyone";
  }

  static category(words) {
    const level = words.match(/\baqi (?:of |is |level |at )?(\d{1,3})\b/) || words.match(/\b(\d{1,3}) aqi\b/);
    if (level) return (CATEGORIES.find((entry) => Number(level[1]) <= entry.aqi[1]) || CATEGORIES[CATEGORIES.length - 1]).id;
    // Longest name first, so "very unhealthy" is not read as "unhealthy". "Good" and
    // "moderate" are ordinary words, so they count only in a question about meaning.
    const asksMeaning = /\b(?:mean|means|meaning|explain|define|definition)\b/.test(words);
    for (const category of [...CATEGORIES].sort((a, b) => b.name.length - a.name.length)) {
      if (["good", "moderate"].includes(category.id) && !asksMeaning) continue;
      if (words.includes(` ${category.name.toLowerCase()} `)) return category.id;
    }
    return null;
  }

  static unread(words) {
    return [...new Set(words.trim().split(/[\s/]+/).map((word) => word.replace(/^['-]+|['-]+$/g, "")).filter((word) => word
      && !/\d/.test(word) && /[a-z]/.test(word) && !KNOWN.has(word) && !KNOWN.has(word.replace(/'s$/, ""))))];
  }

  static intent(words, found, otherDay) {
    const { start, end, open, unread, cities, dateGiven, category, group } = found;
    const named = cities.length > 0 || dateGiven;
    const notHere = NOT_HERE.find(([, pattern]) => pattern.test(words))?.[0];
    if (notHere === "medical") return "medical";
    if (found.places.length) return "place";
    if (category && !named && start === null && /\b(?:mean|means|meaning|explain|define|definition|what|what's|whats|is|for)\b/.test(words)) return "meaning";
    if (/\b(?:what is|what's|whats|define|explain|mean|means|meaning)\b/.test(words) && /\b(?:pm2\.5|pm10|aqi|smog)\b/.test(words) && !/\bthe (?:pm2\.5|pm10|aqi|smog)\b/.test(words) && !named && start === null && !/\b(?:level|reading|number|now)\b/.test(words)) return "definition";
    if (found.past) return "past";
    if (/\bnext (?:week|month|year)\b|\bin (?:a |\d+ |two |three )?(?:week|month|year)s?\b/.test(words) || found.trouble === "far"
      || (!dateGiven && new RegExp(`\\bin (?:${MONTH})\\b`).test(words))) return "far";
    if (notHere) return notHere;
    if (found.trouble) return found.trouble;
    if (/^ (?:ok |okay )?(?:thanks|thank you)\b/.test(words)) return "thanks";
    if (unread.length > 2) return "unknown";

    const asksWhen = /\b(?:when|when's|whens|what time|(?:best|cleanest|good|better|safest|ideal|right) (?:\w+ )?(?:time|times|hours?)|cleanest|best|least)\b/.test(words);
    const onlyKnown = unread.length === 0;
    const active = ACTIVITY.test(words) || /\b(?:go|going|get) (?:\w+ )?out\b/.test(words);
    const wantsCities = cities.length > 1 || /\b(?:which|what|cleanest|dirtiest|worst|best|compare|all|every|other)\b.*\b(?:city|cities)\b/.test(words);
    if (wantsCities) {
      return otherDay || start !== null || (cities.length > 1 && asksWhen && active) ? "one_city" : "compare_cities";
    }
    if (found.days.length > 1 || /\b(?:compare|which day|what day|(?:best|cleanest|worst|dirtiest|better) day|next (?:few |\d |two |three |four |five )?days|this week|these days|coming days|day by day|daily)\b/.test(words)) return "compare_days";
    if (/\b(?:show|switch|open|go to|display|highlight)\b/.test(words) && named && start === null && !asksWhen) return "show";
    if (/\b(?:worst|dirtiest) (?:\w+ )?(?:time|hours?)\b/.test(words)) return "worst";
    // "When will the smog end?" is best answered with the days ahead.
    if (!named && AIR.test(words) && /\b(?:end|over|clear|finish|improve|improving|get(?:ting)? (?:better|worse))\b/.test(words)) return "compare_days";
    if (asksWhen && (active || AIR.test(words) || (onlyKnown && (named || start !== null || /\b(?:time|hours?)\b/.test(words))))) return "best";
    const asksPlan = /\b(?:should|safe|unsafe|ok|okay|fine|alright|can|could|good|bad|allowed|cancel|postpone|keep|advice|guidance|plan|idea|recommended)\b/.test(words);
    const aboutPeople = AIR.test(words) && asksPlan && (group !== "everyone" || /\b(?:safe|unsafe)\b/.test(words));
    if (active || aboutPeople || (asksPlan && !AIR.test(words) && onlyKnown && (dateGiven || start !== null || /\b(?:safe|unsafe)\b/.test(words)))) {
      if (open) return "best";
      return asksPlan || start !== null || group === "school" || found.isNow ? "plan" : "best";
    }
    if (AIR.test(words) || (onlyKnown && (named || start !== null))) {
      if (!named && !onlyKnown) return "unknown";
      if (start !== null && end !== null) return open ? "best" : "plan";
      return otherDay ? "day" : "now";
    }
    return "unknown";
  }
}
