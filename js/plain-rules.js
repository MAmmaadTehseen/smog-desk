// Runs the agent network without an AI model, for visitors who have no key.
//
// The runtime asks its model client one thing: given these messages and tools, which tools
// do you call next, or what do you answer? This class gives that answer with fixed rules.
// So the same three agents, tools and page actions run as with a real model, and only the
// deciding and the wording differ. The page labels these answers as fixed rules, not AI.
import { Clock } from "./clock.js";
import { categoryById } from "./aqi.js";
import { cityById } from "./cities.js";
import { QuestionReader } from "./question-reader.js";

const CAN_DO = "Without an AI key I answer with fixed rules, so I only understand certain questions. Try: “When is the best time for a walk tomorrow?”, “Should our school keep sports outdoors on Friday from 2 pm to 4 pm?”, “Compare the next few days in Multan” or “Which city has the cleanest air?”";
const NOT_MEDICAL = "This desk can’t advise on symptoms, medicines or anyone’s personal health. Please ask a doctor. In an emergency in Pakistan, call Rescue 1122. I can tell you what the air is forecast to be, or what published guidance says about an outdoor plan.";
const FORECAST = "This is a computer forecast. A monitor near you may read differently.";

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
    const asked = QuestionReader.read(question, status.today);
    if (asked.intent === "medical") return PlainRules.say(NOT_MEDICAL);
    if (asked.intent === "unknown") return PlainRules.say(CAN_DO);
    // "Can I go for a walk today?" names no hours, so the useful answer is the best ones.
    // A school day has usual hours, so a school question is checked against those.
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
      if (!analyst) return PlainRules.call("air_analyst", { request: `Compare the next few days in ${city}.` });
      const wantsPage = /\b(?:show|open|switch|display)\b/i.test(question) || city !== shows?.city;
      const date = analyst.match(/\d{4}-\d{2}-\d{2}/)?.[0];
      if (wantsPage && !page && shows) return PlainRules.call("website_show_on_page", { city, ...(date ? { date } : {}) });
      return PlainRules.say(PlainRules.withoutDates(analyst), FORECAST);
    }
    if (asked.intent === "meaning") {
      return officer ? PlainRules.say(officer)
        : PlainRules.call("guidance_officer", { request: `What does ${categoryById(asked.category).name} mean for ${asked.group}?` });
    }
    if (asked.intent === "show") {
      if (!page && shows) return PlainRules.call("website_show_on_page", { city, date: asked.date });
      if (!analyst) return PlainRules.call("air_analyst", { request: `Best hours in ${city} on ${asked.date}.` });
      return PlainRules.say(page?.ok === false ? page.reason : `The page now shows ${place}.`, analyst, FORECAST);
    }
    if (wantsBest) {
      if (!analyst) {
        const within = asked.start !== null ? ` between ${asked.start}:00 and ${asked.end}:00` : "";
        return PlainRules.call("air_analyst", { request: `Best ${asked.length || 2} hours in ${city} on ${asked.date}${within}.` });
      }
      const hours = PlainRules.hoursIn(analyst, asked.date);
      const tomorrow = Clock.addDays(status.today, 1);
      const late = done.analystAnswers.length > 1;
      // Late in the day no full window is left, so answer for tomorrow and say so.
      if (!hours && !late && asked.date === status.today) {
        return PlainRules.call("air_analyst", { request: `Best ${asked.length || 2} hours in ${city} on ${tomorrow}.` });
      }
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
      const checked = !!PlainRules.hoursIn(officer, asked.date);
      if (checked && !page && shows) return PlainRules.call("website_highlight_hours", { city, date: asked.date, startHour: hours.start, endHour: hours.end });
      return PlainRules.say(given ? "" : "You gave no hours, so I checked 8 am to 2 pm.", officer, checked ? FORECAST : "");
    }
    // The air now, or on a day with no hours named.
    if (!analyst) {
      return PlainRules.call("air_analyst", {
        request: asked.date === status.today ? `Air now in ${city}.` : `Best hours in ${city} on ${asked.date}.`,
      });
    }
    return PlainRules.say(analyst, FORECAST);
  }

  static analyst(question, done) {
    const status = done.get("website_get_desk_status");
    if (!status) return PlainRules.call("website_get_desk_status", {});
    const asked = QuestionReader.read(question, status.today);
    const city = asked.cities[0] || "lahore";

    if (asked.intent === "compare_cities" || asked.intent === "now") {
      const result = done.get("website_get_air_now");
      if (!result) return PlainRules.call("website_get_air_now", asked.cities.length ? { cities: asked.cities } : {});
      if (!result.ok) return PlainRules.say(result.reason);
      const rows = result.worstFirst.filter((row) => row.pm25 !== null);
      if (!rows.length) return PlainRules.say("The forecast has no value for this hour.");
      if (rows.length === 1) return PlainRules.say(`${rows[0].name} at ${result.hour}: ${rows[0].category}, PM2.5 ${rows[0].pm25} µg/m³ (AQI ${rows[0].aqi}).`);
      const cleanest = rows[rows.length - 1];
      return PlainRules.say(
        `At ${result.hour}, the cleanest is ${cleanest.name}: ${cleanest.category}, PM2.5 ${cleanest.pm25} µg/m³. The dirtiest is ${rows[0].name}: ${rows[0].category}, PM2.5 ${rows[0].pm25} µg/m³.`,
      );
    }
    if (asked.intent === "compare_days") {
      const result = done.get("website_compare_days");
      if (!result) return PlainRules.call("website_compare_days", { city });
      if (!result.ok) return PlainRules.say(result.reason);
      const best = result.days.find((day) => day.date === result.cleanestDay);
      const lines = result.days.map((day) => `- ${day.day}: ${day.averagePm25} µg/m³, ${day.categoryName}`);
      return PlainRules.say(
        `In ${result.cityName}, ${best.day} (${best.date}) has the lowest 24-hour average: PM2.5 ${best.averagePm25} µg/m³, ${best.categoryName}.\n${lines.join("\n")}`,
      );
    }
    const result = done.get("website_find_best_hours");
    if (!result) {
      const args = { city, date: asked.date, length: asked.length || 2 };
      if (asked.start !== null) Object.assign(args, { fromHour: asked.start, toHour: asked.end, length: Math.min(args.length, asked.end - asked.start) });
      return PlainRules.call("website_find_best_hours", args);
    }
    if (!result.ok) return PlainRules.say(result.reason);
    const { cleanest } = result;
    return PlainRules.say(
      `The cleanest hours in ${result.cityName} on ${result.day} are ${cleanest.label}, with PM2.5 near ${cleanest.averagePm25} µg/m³. ${result.cleanestIsStillUnhealthy ? `That is still ${cleanest.categoryName}.` : `That is ${cleanest.categoryName}.`}`,
    );
  }

  static officer(question, done) {
    const status = done.get("website_get_desk_status");
    if (!status) return PlainRules.call("website_get_desk_status", {});
    const asked = QuestionReader.read(question, status.today);
    if (asked.category && asked.start === null) {
      const result = done.get("website_read_published_guidance");
      if (!result) return PlainRules.call("website_read_published_guidance", { category: asked.category, group: asked.group });
      return PlainRules.say(`For ${categoryById(asked.category).name} air (${result.groupName.toLowerCase()}): ${PlainRules.quote(result)}`);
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
      `${result.cityName}, ${result.day}, ${result.plan.label}: ${result.plan.categoryName} at its worst hour, PM2.5 ${result.plan.worstHourPm25} µg/m³.`,
      PlainRules.quote(result),
      cleaner ? `Cleaner that day: ${cleaner.label}, PM2.5 near ${cleaner.averagePm25} µg/m³ (${cleaner.categoryName}).` : "",
    );
  }

  // --- wording ----------------------------------------------------------------------------

  static quote(result) {
    const lines = result.publishedGuidance.map((line) => `“${line}”`).join(" ");
    return `Published guidance for ${result.groupName.toLowerCase()}: ${lines} [${result.source.split(":")[0]}](${result.sourceUrl}).${result.note ? ` ${result.note}` : ""}`;
  }

  static plan(city, date, hours, group) {
    const who = { school: "school children", sensitive: "sensitive groups", everyone: "everyone" }[group];
    return `Check a plan in ${city} on ${date} from ${Clock.hourLabel(hours.start)} to ${Clock.hourLabel(hours.end)} for ${who}.`;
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
