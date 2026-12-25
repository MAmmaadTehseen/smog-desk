// The read-only tools agents can call. The page registers them for its own assistant
// (site-actions.js) and the bridge shares the same ones with other sites
// (bridge/bridge-actions.js), so both get the same answers from the same code.
import { CATEGORY_IDS } from "./aqi.js";
import { CITIES, CITY_IDS } from "./cities.js";
import { Clock } from "./clock.js";
import { GuidanceMeaning, LANGUAGE_IDS } from "./guidance-urdu.js";
import { Guidance, GROUP_IDS, GROUPS, SENSITIVE_GROUPS } from "./guidance.js";

// Saves a call to the status tool when the visitor names no city.
const PAGE_CITY = "page";
const CITY = { type: "string", enum: [...CITY_IDS, PAGE_CITY], description: "City id. \"page\" is the city the visitor's page shows, for when they name none." };
const DATE = { type: "string", default: "today", maxLength: 40, description: "\"today\", \"tomorrow\", \"day after tomorrow\", a day name such as \"Sunday\", or YYYY-MM-DD. Within the next 5 days." };
const START = { type: "integer", minimum: 0, maximum: 23, description: "First hour, 24-hour clock: 16 is 4 pm." };
const END = { type: "integer", minimum: 1, maximum: 24, description: "Hour it ends, not included: 18 means up to 6 pm." };
const GROUP = { type: "string", enum: GROUP_IDS, description: "school = pupils, sports, PE, recess. sensitive = heart or lung disease, asthma, older adults, children, pregnancy, outdoor workers. Otherwise everyone." };

const REPLY_IN = { type: "string", enum: LANGUAGE_IDS, default: "english", description: "The visitor's language. roman_urdu is Urdu in English letters. For it and for urdu, the result adds meaning: this site's translation of the published lines." };

const object = (properties, required = []) => ({ type: "object", additionalProperties: false, properties, required });

export class DeskTools {
  /**
   * Put the page's city in the place of "page".
   *
   * :return: The arguments, or a refusal with ok false where there is no page.
   */
  static withCity(args, view) {
    const names = [args.city, ...(args.cities || [])];
    if (!names.includes(PAGE_CITY)) return args;
    if (!view) return { ok: false, field: "city", reason: "There is no page here to take the city from. Name the city." };
    const real = (city) => (city === PAGE_CITY ? view.city : city);
    return { ...args, ...(args.city ? { city: real(args.city) } : {}), ...(args.cities ? { cities: args.cities.map(real) } : {}) };
  }

  /**
   * The read tools, ready to register.
   *
   * :param getDesk: A function that gives a promise of the Desk to read from.
   * :param getView: What the visitor's page shows now, or null where there is no page.
   */
  static reads(getDesk, getView = () => null) {
    const read = (name, description, inputSchema, run) => ({
      name, description, inputSchema, effect: "read", timeoutMs: 40000,
      execute: async (args) => {
        const desk = await getDesk();
        const asked = DeskTools.withCity(args, getView());
        return asked.ok === false ? asked : run(desk, asked);
      },
    });
    return [
      read(
        "get_desk_status",
        "Read today's date and hour in Pakistan, the dates and cities the forecast covers, how old it is, and what the page shows now. Call it only for a question about the page, the dates or the source: the other tools know the page's city and day names themselves.",
        object({}),
        (desk) => {
          const view = getView();
          return {
            ok: true,
            today: desk.today(),
            todayName: Clock.longDate(desk.today()),
            hourNow: Clock.hourLabel(desk.hourNow()),
            dates: desk.dates().map((date) => ({ date, name: Clock.longDate(date), relative: Clock.dayName(date, desk.today()) })),
            cities: CITIES.map((city) => ({ id: city.id, name: city.name })),
            ...(view ? { pageShows: view } : {}),
            basis: desk.basis(),
          };
        },
      ),
      read(
        "get_air_now",
        "Read the forecast air for the current hour in one, several or all cities, worst first: PM2.5, AQI and category. Leave cities out for all of them. Use it for \"how is the air now\" and to compare cities.",
        object({ cities: { type: "array", items: CITY, maxItems: CITIES.length, description: "City ids. Leave out for all." } }),
        (desk, args) => desk.airNow([...new Set(args.cities || [])]),
      ),
      read(
        "get_hourly_air",
        "Read the air at some hours of one day in one city, with their average and category in theseHours. Give the hours if the visitor named any; without them you get all 24. For the best time call the best-hours tool instead.",
        object({ city: CITY, date: DATE, startHour: START, endHour: END }, ["city"]),
        (desk, args) => desk.hourly(args.city, args.date, args.startHour, args.endHour),
      ),
      read(
        "find_best_hours",
        "Find the cleanest run of hours in a day, and the dirtiest, between two hours (6 to 22 unless given). For today it looks only at hours still to come. If cleanestIsStillUnhealthy is true, say plainly that even the best hours are bad.",
        object({
          city: CITY,
          date: DATE,
          length: { type: "integer", minimum: 1, maximum: 8, default: 2, description: "How many hours in a row. 2 unless the visitor says." },
          fromHour: { ...START, default: 6 },
          toHour: { ...END, default: 22 },
        }, ["city"]),
        (desk, args) => desk.bestHours(args.city, args.date, { length: args.length ?? 2, from: args.fromHour ?? 6, to: args.toHour ?? 22 }),
      ),
      read(
        "compare_days",
        "Compare the next 5 days in one city: each day's 24-hour average, category and cleanest 2 hours, with the cleanest and dirtiest day.",
        object({ city: CITY }, ["city"]),
        (desk, args) => desk.compareDays(args.city),
      ),
      read(
        "check_outdoor_plan",
        "Check an outdoor plan (city, day, hours, who) against published guidance. Leave out the date and both hours for the current hour. Returns the category of the worst hour in the plan, the published lines word for word, their source, and cleaner hours that day if there are any.",
        object({ city: CITY, date: DATE, startHour: START, endHour: END, group: GROUP, replyIn: REPLY_IN }, ["city", "group"]),
        (desk, args) => {
          // No hours means "now": the current hour.
          const start = args.startHour ?? desk.hourNow();
          const result = desk.checkPlan(args.city, args.date, start, args.endHour ?? start + 1, args.group);
          return result.ok ? { ...result, ...GuidanceMeaning.of(result.publishedGuidance, args.replyIn) } : result;
        },
      ),
      read(
        "read_published_guidance",
        "Read what the US EPA and CDC publish for one air category and one group, word for word, with the source link. Use it for questions about what a category means, not about a certain time.",
        object({ category: { type: "string", enum: CATEGORY_IDS, description: "Air category id." }, group: GROUP, replyIn: REPLY_IN }, ["category", "group"]),
        (desk, args) => {
          const guidance = Guidance.forCategory(args.category, args.group);
          return {
            ok: true,
            category: args.category,
            groupName: GROUPS[args.group],
            ...(args.group === "sensitive" ? { sensitiveGroups: SENSITIVE_GROUPS } : {}),
            publishedGuidance: guidance.lines,
            ...GuidanceMeaning.of(guidance.lines, args.replyIn),
            ...(guidance.note ? { note: guidance.note } : {}),
            source: `${guidance.source.publisher}: ${guidance.source.title}`,
            sourceUrl: guidance.source.url,
          };
        },
      ),
    ];
  }

  static schemas = { CITY, DATE, START, END };
}
