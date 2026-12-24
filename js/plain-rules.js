// Runs the agent network without an AI model, for visitors who have no key.
//
// The runtime asks its model client one thing: given these messages and tools, which tools
// do you call next, or what do you answer? This class gives that answer with fixed rules.
// So the same three agents, tools and page actions run as with a real model, and only the
// deciding and the wording differ. The page labels these answers as fixed rules, not AI.
import { Clock } from "./clock.js";
import { categoryById } from "./aqi.js";
import { CITIES, cityById } from "./cities.js";
import { Desk } from "./desk.js";
import { SOURCES } from "./guidance.js";
import { QuestionReader } from "./question-reader.js";

const TRY = "Try: “When is the best time for a walk tomorrow?”, “Should our school keep sports outdoors on Friday from 2 pm to 4 pm?”, “Compare the next few days in Multan” or “Which city has the cleanest air?”";
const CAN_DO = `Without an AI key I answer with fixed rules, so I only understand certain questions. ${TRY}`;
const FORECAST = "This is a computer forecast. A monitor near you may read differently.";
const COVERED = CITIES.map((city) => city.name).join(", ");

/** What to say to questions this desk cannot answer. Each gets the question's reading and the status. */
const NO_ANSWER = {
  medical: () => "If this is an emergency, call Rescue 1122. This desk can’t advise on symptoms, medicines or anyone’s personal health, so please ask a doctor. I can tell you what the air is forecast to be, or what published guidance says about an outdoor plan.",
  place: ({ places }) => `I have no forecast under the name “${places.map(title).join("”, “")}”. This desk covers ${COVERED}. If you mean a part of one of them, ask with that city’s name.`,
  past: (_, status) => `I have no past readings, only the forecast from ${status.todayName} on.`,
  far: (_, status) => `The forecast does not reach that far. It ends on ${status.dates[status.dates.length - 1].name}.`,
  indoors: () => `I can’t advise on masks, air purifiers or windows. What I quote is about outdoor activity. The US EPA’s guide has a short part on keeping particles lower indoors: [Air Quality Guide](${SOURCES.particle_guide.url}).`,
  closures: () => "I have no information on closures, holidays or roads. Those orders come from your provincial government. I can check the air for an outdoor plan if you give me the day and the hours.",
  weather: () => "I only have PM2.5 and PM10, the particles in the air. I have no weather forecast, so nothing on rain, fog, wind or temperature.",
  alerts: () => "I can’t send anything. The plan checker on this page writes a notice that you can copy or open in WhatsApp yourself.",
  causes: () => "I can’t say what causes the smog or how to stop it. I only have the forecast numbers and published guidance for outdoor plans.",
  data: (_, status) => `The numbers are the Copernicus (CAMS) global forecast, through Open-Meteo. This page fetched them on ${status.basis.fetched}.${status.basis.forecastRunStarted ? ` That forecast was started on ${status.basis.forecastRunStarted}.` : ""} It is a computer model on squares about 45 km wide, not a monitor, so real readings near you can be much higher or lower.`,
  about: () => `I am this page’s assistant. No AI model is running: fixed rules read your question, and the numbers come from the forecast on this page. ${TRY}`,
  definition: () => "PM2.5 is the weight of the finest particles in the air, 2.5 micrometres wide or smaller, in each cubic metre. The AQI is the US index that turns it into categories from Good to Hazardous. Ask me “What does Unhealthy mean for school children?” to read the published guidance.",
  one_city: () => "I can compare cities only for the current hour. For another day or certain hours, ask me about one city at a time.",
  crosses: () => "I can only check hours inside one day. Please ask about the hours before midnight and after midnight separately.",
  times: () => "Please ask about one set of hours at a time, written like “from 4 pm to 6 pm”.",
  long: () => "I can look for up to 8 hours in a row. Please ask for a shorter time.",
  language: () => `I can only read questions typed in English letters. ${TRY}`,
  thanks: () => "You are welcome.",
  unknown: () => CAN_DO,
};

function title(text) {
  return text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export class PlainRules {
  static LABEL = "Fixed rules, no AI";

  /** The runtime's model interface: one step of one agent. */
  async chat({ messages, tools, signal }) {
    signal?.throwIfAborted?.();
    const names = (tools || []).map((tool) => tool.function.name);
    const lastUser = messages.findLastIndex((message) => message.role === "user");
    const question = String(messages[lastUser]?.content || "");
    // Each tool's newest result, and every analyst answer in order.
    const done = new Map();
    done.analystAnswers = [];
    for (const message of messages.slice(lastUser + 1)) {
      if (message.role !== "tool") continue;
      const result = PlainRules.content(message);
      done.set(message.name, result);
      if (message.name === "air_analyst") done.analystAnswers.push(result.text);
    }
    if (names.includes("air_analyst")) return PlainRules.editor(question, done);
    if (names.includes("website_find_best_hours")) return PlainRules.analyst(question, done);
    if (names.includes("website_check_outdoor_plan")) return PlainRules.officer(question, done);
    return PlainRules.say(CAN_DO);
  }

  // --- the three agents -----------------------------------------------------------------

  static editor(question, done) {
    const status = done.get("website_get_desk_status");
    if (!status) return PlainRules.call("website_get_desk_status", {});
    if (!status.ok) return PlainRules.say(status.reason);
    const asked = PlainRules.read(question, status);
    if (NO_ANSWER[asked.intent]) return PlainRules.say(NO_ANSWER[asked.intent](asked, status));
    const step = PlainRules.answer(question, asked, status, done);
    if (step.toolCalls.length || !asked.unread.length) return step;
    return PlainRules.say(step.content, `I did not understand “${asked.unread.join("”, “")}”, so please check that this answers your question.`);
  }

  static answer(question, asked, status, done) {
    // "Can I go for a walk today?" names no hours, so the useful answer is the best ones.
    // A school day has usual hours, so a school question is checked against those.
    // "Is it safe outside now?" is about this hour.
    const now = asked.isNow && asked.start === null && asked.date === status.today;
    if (now && asked.intent === "plan") Object.assign(asked, { start: PlainRules.hourNow(status), end: PlainRules.hourNow(status) + 1 });
    const plansHours = asked.intent === "plan" && (asked.start !== null || asked.group === "school");
    const wantsBest = asked.intent === "best" || (asked.intent === "plan" && !plansHours);
    const shows = status.pageShows;
    const city = asked.cities[0] || shows?.city || "lahore";
    const place = cityById(city).name;
    const analyst = done.get("air_analyst")?.text;
    const officer = done.get("guidance_officer")?.text;
    const page = done.get("website_highlight_hours") || done.get("website_show_on_page");

    if (asked.intent === "compare_cities") {
      const which = asked.cities.length > 1 ? asked.cities.join(" and ") : "all cities";
      return analyst ? PlainRules.say(analyst, FORECAST) : PlainRules.call("air_analyst", { request: `Air now, compare cities: ${which}.` });
    }
    if (asked.intent === "compare_days") {
      if (asked.days.length && !asked.days.some((date) => status.dates.some((day) => day.date === date))) return PlainRules.say(PlainRules.notCovered(asked, status));
      const which = asked.days.length ? asked.days.join(" and ") : "the next few days";
      if (!analyst) return PlainRules.call("air_analyst", { request: `Compare ${which} in ${city}.` });
      const wantsPage = /\b(?:show|open|switch|display)\b/i.test(question) || city !== shows?.city;
      const date = analyst.match(/\d{4}-\d{2}-\d{2}/)?.[0];
      if (wantsPage && !page && shows) return PlainRules.call("website_show_on_page", { city, ...(date ? { date } : {}) });
      return PlainRules.say(PlainRules.withoutDates(analyst), FORECAST);
    }
    if (asked.intent === "meaning") {
      return officer ? PlainRules.say(officer)
        : PlainRules.call("guidance_officer", { request: `What does ${categoryById(asked.category).name} mean for ${PlainRules.who(asked.group)}?` });
    }
    // Any other question about a day the forecast does not cover.
    if (!status.dates.some((day) => day.date === asked.date)) return PlainRules.say(PlainRules.notCovered(asked, status));
    if (asked.intent === "show" || asked.intent === "day") {
      if (asked.intent === "show" && !page && shows) return PlainRules.call("website_show_on_page", { city, date: asked.date });
      if (!analyst) return PlainRules.call("air_analyst", { request: `Air on ${asked.date} in ${city}.` });
      return PlainRules.say(asked.intent === "show" ? (page?.ok === false ? page.reason : `The page now shows ${place}.`) : "", analyst, FORECAST);
    }
    if (asked.intent === "worst") {
      return analyst ? PlainRules.say(analyst, FORECAST) : PlainRules.call("air_analyst", { request: `Worst hours in ${city} on ${asked.date}.` });
    }
    if (wantsBest) {
      const within = asked.start !== null ? ` between ${Clock.hourLabel(asked.start)} and ${Clock.hourLabel(asked.end)}` : "";
      const request = (date) => `Best ${asked.length || 2} hours in ${city} on ${date}${within}.`;
      if (!analyst) return PlainRules.call("air_analyst", { request: request(asked.date) });
      const hours = PlainRules.hoursIn(analyst, asked.date);
      const tomorrow = Clock.addDays(status.today, 1);
      const late = done.analystAnswers.length > 1;
      // Late in the day no full window is left, so answer for tomorrow and say so.
      if (!hours && !late && asked.date === status.today) return PlainRules.call("air_analyst", { request: request(tomorrow) });
      if (!hours) return PlainRules.say(analyst);
      const date = late ? tomorrow : asked.date;
      if (!officer) return PlainRules.call("guidance_officer", { request: PlainRules.plan(city, date, hours, asked.group) });
      if (!page && shows) return PlainRules.call("website_highlight_hours", { city, date, startHour: hours.start, endHour: hours.end });
      return PlainRules.say(late ? "Not enough hours are left today, so this is for tomorrow." : "", analyst, PlainRules.guidanceOnly(officer), FORECAST);
    }
    if (plansHours) {
      const given = asked.start !== null;
      const hours = given ? asked : { start: 8, end: 14 };
      if (!officer) return PlainRules.call("guidance_officer", { request: PlainRules.plan(city, asked.date, hours, asked.group) });
      // Mark the hours that were checked: some of today's may have passed.
      const checked = PlainRules.hoursIn(officer, asked.date);
      if (checked && !page && shows) return PlainRules.call("website_highlight_hours", { city, date: asked.date, startHour: checked.start, endHour: checked.end });
      return PlainRules.say(
        given ? "" : "You gave no hours, so I checked 8 am to 2 pm.",
        officer,
        asked.attendance ? "This guidance is about being active outdoors. It does not say whether to go to school." : "",
        checked ? FORECAST : "",
      );
    }
    return analyst ? PlainRules.say(analyst, FORECAST) : PlainRules.call("air_analyst", { request: `Air now in ${city}.` });
  }

  static analyst(question, done) {
    const status = done.get("website_get_desk_status");
    if (!status) return PlainRules.call("website_get_desk_status", {});
    const asked = PlainRules.read(question, status);
    const city = asked.cities[0] || "lahore";

    if (asked.intent === "compare_cities" || asked.intent === "now") {
      const result = done.get("website_get_air_now");
      if (!result) return PlainRules.call("website_get_air_now", asked.cities.length ? { cities: asked.cities } : {});
      if (!result.ok) return PlainRules.say(result.reason);
      const rows = result.worstFirst.filter((row) => row.pm25 !== null);
      if (!rows.length) return PlainRules.say("The forecast has no value for this hour.");
      const air = (row) => `${row.category}${row.because ? ` ${row.because}` : ""}, PM2.5 ${row.pm25} µg/m³`;
      if (rows.length === 1) return PlainRules.say(`${rows[0].name} at ${result.hour}: ${air(rows[0])} (US AQI ${rows[0].aqi}).`);
      const cleanest = rows[rows.length - 1];
      return PlainRules.say(`At ${result.hour}, the cleanest is ${cleanest.name}: ${air(cleanest)}. The dirtiest is ${rows[0].name}: ${air(rows[0])}.`);
    }
    if (asked.intent === "compare_days" || asked.intent === "day") {
      const result = done.get("website_compare_days");
      if (!result) return PlainRules.call("website_compare_days", { city });
      if (!result.ok) return PlainRules.say(result.reason);
      const air = (day) => `${day.averagePm25} µg/m³, ${day.categoryName}${day.because ? ` ${day.because}` : ""}`;
      if (asked.intent === "day") {
        const day = result.days.find((entry) => entry.date === asked.date);
        if (!day) return PlainRules.say("The forecast has no complete day for that date.");
        return PlainRules.say(
          `${result.cityName}, ${day.day}: 24-hour average PM2.5 ${air(day)}.`,
          day.cleanest ? `The cleanest hours are ${day.cleanest.label}: ${PlainRules.airIn(day.cleanest)}.` : "",
        );
      }
      const days = asked.days.length ? result.days.filter((day) => asked.days.includes(day.date)) : result.days;
      if (!days.length) return PlainRules.say("The forecast has no complete day for those dates.");
      const best = days.find((day) => day.date === result.cleanestDay) || days.reduce((a, b) => (Desk.cleanerFirst(b, a) < 0 ? b : a));
      const missing = asked.days.filter((date) => !days.some((day) => day.date === date)).map((date) => Clock.longDate(date));
      return PlainRules.say(
        `In ${result.cityName}, ${best.day} (${best.date}) is the ${days.length > 2 ? "cleanest" : "cleaner"} day by its 24-hour average: PM2.5 ${air(best)}.\n${days.map((day) => `- ${day.day}: ${air(day)}`).join("\n")}`,
        missing.length ? `The forecast does not cover ${missing.join(" or ")}.` : "",
      );
    }
    const result = done.get("website_find_best_hours");
    if (!result) {
      const args = { city, date: asked.date, length: asked.length || 2 };
      if (asked.start !== null) Object.assign(args, { fromHour: asked.start, toHour: asked.end, length: Math.min(args.length, asked.end - asked.start) });
      return PlainRules.call("website_find_best_hours", args);
    }
    if (!result.ok) return PlainRules.say(result.reason);
    const { cleanest, dirtiest } = result;
    if (asked.intent === "worst") {
      return PlainRules.say(`Between ${result.searched.replace(" to ", " and ")} in ${result.cityName} on ${result.day}, the worst hours are ${dirtiest.label}: ${PlainRules.airIn(dirtiest)}.`);
    }
    const among = asked.start !== null ? ` between ${Clock.hourLabel(asked.start)} and ${Clock.hourLabel(asked.end)}` : "";
    return PlainRules.say(
      `The cleanest hours${among} in ${result.cityName} on ${result.day} are ${cleanest.label}: ${result.cleanestIsStillUnhealthy ? "still " : ""}${PlainRules.airIn(cleanest)}.`,
    );
  }

  static officer(question, done) {
    const status = done.get("website_get_desk_status");
    if (!status) return PlainRules.call("website_get_desk_status", {});
    const asked = PlainRules.read(question, status);
    if (asked.category && asked.start === null) {
      const result = done.get("website_read_published_guidance");
      if (!result) return PlainRules.call("website_read_published_guidance", { category: asked.category, group: asked.group });
      return PlainRules.say(`When the air is ${categoryById(asked.category).name}: ${PlainRules.quote(result)}`);
    }
    const result = done.get("website_check_outdoor_plan");
    if (!result) {
      return PlainRules.call("website_check_outdoor_plan", {
        city: asked.cities[0] || "lahore", date: asked.date, startHour: asked.start ?? 8, endHour: asked.end ?? 14, group: asked.group,
      });
    }
    if (!result.ok) return PlainRules.say(result.reason);
    const cleaner = result.cleanerHoursSameDay;
    return PlainRules.say(
      `${result.cityName}, ${result.day}, ${result.plan.label}: ${result.plan.categoryName} at its worst hour${result.plan.because ? `, ${result.plan.because}` : ""}. PM2.5 up to ${result.plan.worstHourPm25} µg/m³.`,
      result.passedNote,
      PlainRules.quote(result),
      cleaner ? `Cleaner that day: ${cleaner.label}, ${PlainRules.airIn(cleaner)}.` : "",
    );
  }

  // --- wording ----------------------------------------------------------------------------

  static quote(result) {
    const lines = result.publishedGuidance.map((line) => `“${line}”`).join(" ");
    return `Published guidance for ${result.groupName.toLowerCase()}: ${lines} [${result.source.split(":")[0]}](${result.sourceUrl}).${result.note ? ` ${result.note}` : ""}`;
  }

  static plan(city, date, hours, group) {
    return `Check a plan in ${city} on ${date} from ${Clock.hourLabel(hours.start)} to ${Clock.hourLabel(hours.end)} for ${PlainRules.who(group)}.`;
  }

  static who(group) {
    return { school: "school children", sensitive: "sensitive groups", everyone: "everyone" }[group];
  }

  /** The air in a run of hours. The number is the highest hour, like the category. */
  static airIn(window) {
    return `${window.categoryName}${window.because ? ` ${window.because}` : ""}, PM2.5 up to ${window.worstHourPm25} µg/m³`;
  }

  static read(question, status) {
    return QuestionReader.read(question, status.today, PlainRules.hourNow(status));
  }

  /** The status says "4 pm"; the rules count in hours from 0 to 23. */
  static hourNow(status) {
    const [digits, half] = status.hourNow.split(" ");
    return QuestionReader.toHour(digits, half);
  }

  static notCovered(asked, status) {
    if (asked.date < status.today) return NO_ANSWER.past(asked, status);
    const date = Number.isNaN(Date.parse(asked.date)) ? "that date" : Clock.longDate(asked.date);
    return `There is no forecast for ${date}. It covers ${status.dates[0].name} to ${status.dates[status.dates.length - 1].name}.`;
  }

  /** The hours an answer names, such as "3 pm to 5 pm". */
  static hoursIn(text, today) {
    const named = text.match(/\d{1,2} (?:am|pm) to (?:\d{1,2} (?:am|pm)|midnight)/);
    if (!named) return null;
    const { start, end } = QuestionReader.read(named[0], today);
    return start === null ? null : { start, end };
  }

  static guidanceOnly(text) {
    return text.split("\n\n").find((part) => part.startsWith("Published guidance")) || text;
  }

  static withoutDates(text) {
    return text.replace(/ \(\d{4}-\d{2}-\d{2}\)/g, "");
  }

  // --- the runtime's shapes -----------------------------------------------------------------

  static call(name, args) {
    return {
      content: "",
      finishReason: "tool_calls",
      toolCalls: [{ id: `rule_${name}`, type: "function", function: { name, arguments: JSON.stringify(args) } }],
    };
  }

  static say(...parts) {
    return { content: parts.filter(Boolean).join("\n\n"), toolCalls: [], finishReason: "stop" };
  }

  /**
   * One tool message as an object. An agent's answer becomes { text }. A site action's
   * receipt becomes its result, and a failed one becomes { ok: false, reason }.
   */
  static content(message) {
    let value;
    try { value = JSON.parse(message.content); } catch { value = null; }
    if (!value || typeof value !== "object") {
      return { ok: false, reason: "I could not read the forecast just now.", text: String(message.content || "") };
    }
    if (value.status === "succeeded") return value.result;
    if (value.status) return { ok: false, reason: "I could not read the forecast just now. Please try again in a minute." };
    return value;
  }
}
