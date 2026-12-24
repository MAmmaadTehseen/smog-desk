// The page itself. The visitor's controls and the assistant's actions call the same
// methods, so both follow one set of rules.
import { AirData } from "./air-data.js";
import { CATEGORIES, categoryById } from "./aqi.js";
import { CITIES, cityById } from "./cities.js";
import { Clock } from "./clock.js";
import { Desk } from "./desk.js";
import { Guidance, GROUPS } from "./guidance.js";
import { SKYLINE } from "./skyline.js";

const $ = (id) => document.getElementById(id);

/** Make an element with a class and text. Text is always set as text, never as HTML. */
function make(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== "") element.textContent = text;
  return element;
}

function option(value, label) {
  const element = make("option", "", label);
  element.value = value;
  return element;
}

export class App {
  /** The one page object, shared with site-actions.js and site.js. */
  static page = null;
  static CITY_KEY = "smog-desk-city";
  static REFRESH_MS = 30 * 60 * 1000;

  constructor({ load = AirData.load, now = Date.now } = {}) {
    this.loadData = load;
    this.now = now;
    this.desk = null;
    this.city = App.rememberedCity();
    this.date = null;
    // Hours the visitor or the assistant asked to mark. Null means the day's best hours.
    this.marked = null;
    this.hour = null;
    this.before = null;
  }

  static rememberedCity() {
    const asked = new URLSearchParams(location.search).get("city");
    if (cityById(asked)) return asked;
    try {
      const kept = localStorage.getItem(App.CITY_KEY);
      if (cityById(kept)) return kept;
    } catch { /* storage is off */ }
    return "lahore";
  }

  start() {
    this.fillControls();
    this.loading = this.refresh();
    this.loading.catch(() => {});
    setInterval(() => this.tick(), 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.tick(); });
  }

  /** The desk, once the forecast is here. Rejects when there is nothing to show. */
  async ready() {
    if (this.desk) return this.desk;
    try {
      await this.loading;
    } catch {
      // The first load failed. An agent's question is a good moment to try again.
      this.loading = this.refresh();
      await this.loading;
    }
    return this.desk;
  }

  async refresh(force = false) {
    try {
      this.desk = new Desk(await this.loadData({ force }), this.now);
      this.loadedAt = this.now();
      this.keepDateValid();
      this.render();
      // Until there are numbers, the parts that only show numbers stay hidden.
      document.querySelector(".page").classList.remove("waiting");
    } catch (error) {
      if (this.desk) {
        // Nothing newer came and nothing could be saved, so keep these numbers and say so.
        Object.assign(this.desk.data, { saved: true, problem: error.message });
        this.render();
      } else this.showFailure(error);
      throw error;
    }
  }

  /** Follow the clock: a new hour redraws, and half an hour asks for a new forecast. */
  tick() {
    if (!this.desk) return;
    const stamp = `${this.desk.today()} ${this.desk.hourNow()}`;
    if (this.now() - this.loadedAt > App.REFRESH_MS) {
      this.loadedAt = this.now();
      this.refresh(true).catch(() => {});
    } else if (stamp !== this.drawnFor) {
      this.keepDateValid();
      this.render();
    }
  }

  // --- what the visitor and the assistant can do ---------------------------------------------

  view() {
    if (!this.desk) return null;
    const mark = this.currentMark();
    return {
      city: this.city,
      cityName: cityById(this.city).name,
      date: this.date,
      day: Clock.longDate(this.date),
      highlighted: mark ? Clock.rangeLabel(mark.startHour, mark.endHour) : "nothing",
    };
  }

  /** Switch the city, the day or both. byAssistant adds the note with Undo. */
  show({ city = this.city, date }, byAssistant = true) {
    const to = date === undefined ? this.date : this.desk.resolveDate(date);
    if (!to) return this.desk.noDate(date);
    this.change({ city, date: to, marked: null }, byAssistant);
    return { ok: true, pageShows: this.view() };
  }

  highlight({ city, date, startHour, endHour }, byAssistant = true) {
    const to = this.desk.resolveDate(date);
    if (!to) return this.desk.noDate(date);
    if (endHour <= startHour) return { ok: false, field: "endHour", reason: "The end hour must be after the start hour." };
    this.change({ city, date: to, marked: { startHour, endHour } }, byAssistant);
    return { ok: true, pageShows: this.view() };
  }

  change({ city, date, marked }, byAssistant) {
    const before = { city: this.city, date: this.date, marked: this.marked, hour: this.hour };
    this.city = city;
    this.date = date;
    this.marked = marked;
    this.hour = null;
    try { localStorage.setItem(App.CITY_KEY, city); } catch { /* storage is off */ }
    this.before = byAssistant ? before : null;
    this.render();
    this.renderNote();
  }

  undo() {
    if (!this.before) return;
    Object.assign(this, this.before);
    this.before = null;
    this.render();
    this.renderNote(true);
  }

  // --- drawing ---------------------------------------------------------------------------------

  keepDateValid() {
    const dates = this.desk.dates();
    if (this.date && dates.includes(this.date)) return;
    // Late in the evening today has no good hours left to offer, so open on tomorrow.
    const today = this.desk.bestHours(this.city, "today");
    this.date = today.ok || dates.length < 2 ? dates[0] : dates[1];
    this.marked = null;
    this.hour = null;
  }

  currentMark() {
    if (this.marked) return this.marked;
    const best = this.desk.bestHours(this.city, this.date);
    return best.ok ? best.cleanest : null;
  }

  fillControls() {
    $("city").replaceChildren(...CITIES.map((city) => option(city.id, city.name)));
    $("city").value = this.city;
    $("city").addEventListener("change", () => this.desk && this.show({ city: $("city").value }, false));
    $("hour").addEventListener("input", () => { this.hour = Number($("hour").value); this.renderHour(); });
    $("plan-group").replaceChildren(...["school", "sensitive", "everyone"].map((id) => option(id, GROUPS[id])));
    $("plan-start").replaceChildren(...Array.from({ length: 24 }, (_, hour) => option(hour, Clock.hourLabel(hour))));
    $("plan-end").replaceChildren(...Array.from({ length: 24 }, (_, hour) => option(hour + 1, Clock.hourLabel(hour + 1))));
    $("plan-start").value = "14";
    $("plan-end").value = "16";
    $("plan-form").addEventListener("submit", (event) => event.preventDefault());
    $("plan-form").addEventListener("change", (event) => {
      // Moving the start past the end moves the end too, so the form is never wrong.
      if (event.target === $("plan-start") && Number($("plan-end").value) <= Number($("plan-start").value)) {
        $("plan-end").value = String(Math.min(24, Number($("plan-start").value) + 2));
      }
      this.renderPlan();
    });
    $("notice-copy").addEventListener("click", () => this.copyNotice());
  }

  render() {
    this.drawnFor = `${this.desk.today()} ${this.desk.hourNow()}`;
    $("city").value = this.city;
    this.renderAlert();
    this.renderNow();
    this.renderSign();
    this.renderDayPick();
    this.renderScene();
    this.renderPlanDates();
    this.renderPlan();
    this.renderDays();
    this.renderCities();
  }

  renderAlert() {
    const alert = $("data-alert");
    const { saved, fetchedAt, problem, runStartedAt } = this.desk.data;
    let text = "";
    if (saved) {
      text = `The live forecast did not load: ${problem}. You are seeing the copy fetched on ${Clock.stamp(fetchedAt)}.`;
    } else if (this.desk.runIsOld()) {
      text = `This forecast is older than usual. It was started on ${Clock.stamp(runStartedAt)}, and newer ones have not arrived.`;
    }
    this.fillAlert(alert, text);
    const run = runStartedAt ? ` The forecast itself was started on ${Clock.stamp(runStartedAt)}; new ones come twice a day.` : "";
    $("data-age").textContent = `This page fetched it on ${Clock.stamp(fetchedAt)}, Pakistan time.${run}`;
  }

  fillAlert(alert, text) {
    alert.replaceChildren();
    alert.hidden = !text;
    if (!text) return;
    const retry = make("button", "", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      retry.textContent = "Trying…";
      this.loading = this.refresh(true);
      this.loading.catch(() => {});
    });
    alert.append(`${text} `, retry);
  }

  showFailure(error) {
    document.querySelector(".page").classList.add("failed");
    $("now-title").textContent = "The forecast did not load";
    $("now-line").textContent = "There is no saved copy in this browser that covers this hour, so there are no numbers to show.";
    $("now-guidance").textContent = "";
    this.fillAlert($("data-alert"), `No forecast: ${error.message}.`);
  }

  renderNow() {
    const now = this.desk.hour(this.city, this.desk.today(), this.desk.hourNow());
    const name = cityById(this.city).name;
    if (!now.category) {
      $("now-title").textContent = `${name}: no value for this hour`;
      $("now-line").textContent = "";
      $("now-guidance").textContent = "";
      return;
    }
    const title = $("now-title");
    title.replaceChildren(make("span", "now-city", `${name}, ${Clock.hourLabel(now.hour)}`), make("span", "now-word", categoryById(now.category).name));
    const line = $("now-line");
    line.replaceChildren(App.swatch(now.category), make("b", "", `PM2.5 ${now.pm25} µg/m³`), ...App.reason(Desk.because(now)), make("span", "", `US AQI ${now.aqi}`), make("span", "", "forecast, not a monitor"));
    const guidance = Guidance.forCategory(now.category, "everyone");
    const source = make("a", "", "US EPA");
    source.href = guidance.source.url;
    $("now-guidance").replaceChildren(`“${guidance.lines[0]}” `, source);
  }

  /** The PM10 remark, for the few hours that need one. */
  static reason(because) {
    return because ? [make("span", "because", because)] : [];
  }

  static swatch(category) {
    const swatch = make("i", "swatch");
    swatch.dataset.category = category;
    swatch.setAttribute("aria-hidden", "true");
    return swatch;
  }

  renderSign() {
    const best = this.desk.bestHours(this.city, this.date);
    $("sign").hidden = false;
    const day = Clock.dayName(this.date, this.desk.today());
    if (!best.ok) {
      $("sign-label").textContent = `Cleanest 2 hours ${day}`;
      const today = this.date === this.desk.today();
      $("sign-hours").textContent = today ? "None left" : "No forecast";
      $("sign-air").replaceChildren(today ? "Planning hours end at 10 pm. Pick another day." : "Pick another day.");
      return;
    }
    const { cleanest } = best;
    $("sign-label").textContent = `Cleanest 2 hours ${day}`;
    $("sign-hours").textContent = cleanest.label;
    $("sign-air").replaceChildren(
      App.swatch(cleanest.category),
      `${best.cleanestIsStillUnhealthy ? "Still " : ""}${cleanest.categoryName}, ${cleanest.because || `PM2.5 up to ${Math.round(cleanest.worstHourPm25)}`}`,
    );
  }

  renderDayPick() {
    const today = this.desk.today();
    $("day-pick").replaceChildren(...this.desk.dates().map((date) => {
      const button = make("button", "", "");
      button.type = "button";
      button.append(make("b", "", App.sentence(Clock.dayName(date, today))), make("span", "", Clock.shortDate(date)));
      button.setAttribute("aria-pressed", String(date === this.date));
      button.addEventListener("click", () => {
        this.show({ date }, false);
        $("day-pick").querySelector('[aria-pressed="true"]')?.focus();
      });
      return button;
    }));
  }

  static sentence(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  renderScene() {
    $("scene").hidden = false;
    const rows = this.desk.hours(this.city, this.date);
    const today = this.date === this.desk.today();
    $("scene-title").textContent = `${cityById(this.city).name}, ${Clock.longDate(this.date)}`;

    const sky = $("sky");
    sky.setAttribute("viewBox", `0 0 ${SKYLINE.width} ${SKYLINE.height}`);
    const { far, near } = SKYLINE.paths(this.city);
    $("sky-far").setAttribute("d", far);
    $("sky-near").setAttribute("d", near);

    // The scale starts at a fixed height, so a clean day looks clean, and grows for bad ones.
    const highest = Math.max(...rows.map((row) => row.pm25 ?? 0));
    this.scale = Math.max(150, Math.ceil(highest / 50) * 50) * 1.12;
    this.renderSmog(rows);
    this.renderLevels();

    $("passed").style.width = today ? `${(this.desk.hourNow() / 24) * 100}%` : "0";
    const mark = this.currentMark();
    $("mark").hidden = !mark;
    if (mark) {
      $("mark").style.left = `${(mark.startHour / 24) * 100}%`;
      $("mark").style.width = `${((mark.endHour - mark.startHour) / 24) * 100}%`;
      $("mark-label").textContent = this.marked ? Clock.rangeLabel(mark.startHour, mark.endHour) : "Cleanest";
      const middle = (mark.startHour + mark.endHour) / 2;
      $("mark").dataset.side = middle < 4 ? "start" : middle > 20 ? "end" : "middle";
    }

    $("bands").replaceChildren(...rows.map((row) => {
      const band = make("i");
      if (row.category) band.dataset.category = row.category;
      return band;
    }));
    $("hour-rows").replaceChildren(...rows.map((row) => {
      const line = make("tr");
      const hour = make("th", "", Clock.hourLabel(row.hour));
      hour.scope = "row";
      const air = make("td");
      if (row.category) air.append(App.swatch(row.category), categoryById(row.category).name, ...App.reason(Desk.because(row)));
      else air.textContent = "No value";
      line.append(hour, make("td", "", row.pm25 === null ? "–" : String(row.pm25)), air);
      return line;
    }));

    if (this.hour === null) this.hour = mark ? mark.startHour : today ? this.desk.hourNow() : 12;
    this.renderHour();
  }

  /**
   * The smog as a rolling shape. Each hour's value sits in the middle of its column. Hours
   * with no value stay empty, so the shape breaks there.
   */
  renderSmog(rows) {
    $("smog").setAttribute("viewBox", "0 0 240 100");
    const runs = [];
    let run = null;
    for (const row of rows) {
      if (row.pm25 === null) { run = null; continue; }
      if (!run) runs.push(run = []);
      run.push([row.hour * 10 + 5, 100 - (row.pm25 / this.scale) * 100]);
    }
    const shape = (lift) => runs.map((points) => {
      const [first, last] = [points[0], points[points.length - 1]];
      const all = [[first[0] - 5, first[1]], ...points, [last[0] + 5, last[1]]];
      let d = `M${all[0][0]} 100L${all[0][0]} ${all[0][1] - lift}`;
      for (let at = 1; at < all.length; at += 1) {
        const [x0, y0] = all[at - 1];
        const [x1, y1] = all[at];
        const middle = (x0 + x1) / 2;
        d += `C${middle} ${y0 - lift} ${middle} ${y1 - lift} ${x1} ${y1 - lift}`;
      }
      return `${d}L${last[0] + 5} 100Z`;
    }).join("");
    $("smog-front").setAttribute("d", shape(0));
    // A paler edge above the value, for depth only.
    $("smog-back").setAttribute("d", shape(3.5));
  }

  /** Lines where a category starts, with the name of the category above the line. */
  renderLevels() {
    const lines = [];
    let last = -100;
    for (const category of CATEGORIES) {
      const from = category.pm25[0];
      const at = (from / this.scale) * 100;
      if (from === 0 || at > 92) continue;
      const line = make("span", "level");
      line.style.bottom = `${at}%`;
      // Every line is drawn, but a name only where it has room.
      if (at - last >= 9) {
        line.append(make("em", "", category.id === "sensitive" ? "Unhealthy for some" : category.name));
        last = at;
      }
      lines.push(line);
    }
    $("levels").replaceChildren(...lines);
  }

  renderHour() {
    const row = this.desk.hour(this.city, this.date, this.hour);
    $("hour").value = String(this.hour);
    $("cursor").style.left = `${((this.hour + 0.5) / 24) * 100}%`;
    const name = row.category ? categoryById(row.category).name : "no value";
    $("hour").setAttribute("aria-valuetext", row.category
      ? `${Clock.hourLabel(this.hour)}, PM2.5 ${row.pm25}, ${name}${row.from === "PM10" ? `, ${Desk.because(row)}` : ""}` : `${Clock.hourLabel(this.hour)}, no value`);
    const reading = $("reading");
    reading.replaceChildren(make("b", "", Clock.hourLabel(this.hour)));
    if (row.category) {
      const air = make("span");
      air.append(App.swatch(row.category), row.from === "PM10" ? `${name}, PM10 ${Math.round(row.pm10)}` : `${Math.round(row.pm25)}, ${name}`);
      reading.append(air);
    } else reading.append(make("span", "", "No value"));
  }

  /**
   * Say that the assistant moved the page, above the chart. On a phone the chart is far
   * from the chat, so the chat repeats it with a way to get there.
   */
  renderNote(undone = false) {
    const notes = [$("page-note"), $("chat-note")];
    const from = notes.find((note) => note.contains(document.activeElement));
    const view = this.view();
    const mark = this.marked ? `, ${Clock.rangeLabel(this.marked.startHour, this.marked.endHour)} marked` : "";
    for (const note of notes) {
      note.replaceChildren();
      if (undone) note.append(`Undone. The page shows ${view.cityName}, ${view.day} again.`);
      if (!this.before) continue;
      const undo = make("button", "", "Undo");
      undo.type = "button";
      undo.addEventListener("click", () => this.undo());
      note.append(`The assistant moved this page to ${view.cityName}, ${view.day}${mark}. `);
      if (note.id === "chat-note") {
        const see = make("button", "", "See the chart");
        see.type = "button";
        see.addEventListener("click", () => this.goTo("scene-title", "scene"));
        note.append(see, " ");
      }
      note.append(undo);
    }
    // The Undo button is gone, so a keyboard user's place moves to the note itself.
    if (undone && from) from.focus();
  }

  /** Move the view and the keyboard to a part of the page. */
  goTo(focusId, showId = focusId) {
    $(focusId).focus({ preventScroll: true });
    $(showId).scrollIntoView({ block: "start" });
  }

  // --- the plan checker ------------------------------------------------------------------------

  renderPlanDates() {
    const select = $("plan-date");
    const kept = select.value;
    const dates = this.desk.dates();
    const today = this.desk.today();
    select.replaceChildren(...dates.map((date) => option(date, App.sentence(Clock.dayName(date, today)))));
    select.value = dates.includes(kept) ? kept : dates[1] || dates[0];
  }

  renderPlan() {
    if (!this.desk) return;
    const result = this.desk.checkPlan(this.city, $("plan-date").value, Number($("plan-start").value), Number($("plan-end").value), $("plan-group").value);
    const panel = $("plan-result");
    $("notice").hidden = !result.ok;
    $("notice-status").textContent = "";
    if (!result.ok) {
      panel.replaceChildren(make("p", "plan-refused", result.reason));
      return;
    }
    const head = make("p", "plan-air");
    head.append(App.swatch(result.plan.category), make("b", "", result.plan.categoryName), ` at its worst hour in ${result.cityName}${result.plan.because ? `, ${result.plan.because}` : ""}. PM2.5 up to ${result.plan.worstHourPm25} µg/m³.`);
    const quotes = make("ul", "quotes");
    quotes.append(...result.publishedGuidance.map((line) => make("li", "", line)));
    const source = make("p", "quote-source", "Quoted from ");
    const link = make("a", "", result.source);
    link.href = result.sourceUrl;
    source.append(link);
    panel.replaceChildren(head, quotes, source);
    if (result.passedNote) head.after(make("p", "plan-note", result.passedNote));
    if (result.note) panel.append(make("p", "plan-note", result.note));
    if (result.cleanerHoursSameDay) {
      const cleaner = result.cleanerHoursSameDay;
      const tip = make("p", "plan-tip", `Cleaner that day: ${cleaner.label}, ${cleaner.categoryName}. `);
      const use = make("button", "", "Use these hours");
      use.type = "button";
      use.addEventListener("click", () => {
        $("plan-start").value = String(cleaner.startHour);
        $("plan-end").value = String(cleaner.endHour);
        this.renderPlan();
        $("plan-start").focus();
      });
      tip.append(use);
      panel.append(tip);
    }
    const notice = App.notice(result);
    $("notice-text").value = notice;
    $("notice-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(notice)}`;
  }

  static notice(result) {
    return [
      `Air forecast for ${result.cityName}, ${result.day}, ${result.plan.label}: ${result.plan.categoryName} (PM2.5 up to ${result.plan.worstHourPm25} µg/m³${result.plan.because ? `, ${result.plan.because}` : ""}).`,
      "",
      `Published guidance for ${result.groupName.toLowerCase()}:`,
      ...result.publishedGuidance.map((line) => `- ${line}`),
      `Source: ${result.source}`,
      "",
      `Computer forecast (CAMS, through Open-Meteo), fetched ${result.basis.fetched}. Local readings can differ. General information, not medical advice.`,
    ].join("\n");
  }

  async copyNotice() {
    try {
      await navigator.clipboard.writeText($("notice-text").value);
      $("notice-status").textContent = "Copied";
    } catch {
      $("notice-text").select();
      $("notice-status").textContent = "Press Ctrl+C or hold the text to copy it";
    }
  }

  // --- lists ---------------------------------------------------------------------------------------

  renderDays() {
    const result = this.desk.compareDays(this.city);
    if (!result.ok) {
      $("day-rows").replaceChildren(make("li", "", result.reason));
      return;
    }
    const most = Math.max(...result.days.map((day) => day.averagePm25));
    $("day-rows").replaceChildren(...result.days.map((day) => {
      const row = make("li");
      const button = make("button");
      button.type = "button";
      if (day.date === this.date) button.setAttribute("aria-current", "true");
      const name = make("span", "row-name", App.sentence(day.relative));
      name.append(make("small", "", Clock.shortDate(day.date)));
      const bar = make("span", "row-bar");
      const fill = make("i");
      fill.style.width = `${(day.averagePm25 / most) * 100}%`;
      bar.append(fill);
      const air = make("span", "row-air");
      air.append(App.swatch(day.category), make("b", "", String(Math.round(day.averagePm25))), ` ${day.categoryName}`, ...App.reason(day.because));
      button.append(name, bar, air);
      if (day.cleanest) button.append(make("span", "row-best", `Cleanest ${day.cleanest.label}`));
      button.addEventListener("click", () => {
        this.show({ date: day.date }, false);
        // The chart that changed is above, so go there.
        this.goTo("scene-title", "scene");
      });
      row.append(button);
      return row;
    }));
  }

  renderCities() {
    const { worstFirst, hour } = this.desk.airNow();
    $("cities-title").textContent = `Ten cities at ${hour}`;
    $("city-rows").replaceChildren(...worstFirst.map((city) => {
      const row = make("li");
      const button = make("button");
      button.type = "button";
      if (city.city === this.city) button.setAttribute("aria-current", "true");
      const category = CATEGORIES.find((entry) => entry.name === city.category);
      const air = make("span", "row-air");
      if (category) air.append(App.swatch(category.id));
      air.append(make("b", "", city.pm25 === null ? "–" : String(Math.round(city.pm25))), ` ${city.category}`, ...App.reason(city.because));
      button.append(make("span", "row-name", city.name), air);
      button.addEventListener("click", () => {
        this.show({ city: city.city }, false);
        this.goTo("now-title", "air");
      });
      row.append(button);
      return row;
    }));
  }
}

// Node tests import this file without a page.
if (typeof window !== "undefined" && typeof document !== "undefined" && document.getElementById("city")) {
  App.page = new App();
  App.page.start();
}
