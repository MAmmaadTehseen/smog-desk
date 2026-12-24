// The no-key question reader: what it understands, and what it admits it does not.
import assert from "node:assert/strict";
import test from "node:test";
import { QuestionReader } from "../js/question-reader.js";

const TODAY = "2026-12-24"; // a Thursday
const FOUR_PM = 16;

const CASES = [
  ["when is the best hour for a walk today?", { intent: "best", date: TODAY, start: null }],
  ["best 3 hours on 27 dec afternoon", { intent: "best", date: "2026-12-27", length: 3, start: 12, end: 17 }],
  ["Should our school in Faisalabad keep outdoor sports tomorrow from 2 pm to 4 pm?", { intent: "plan", cities: ["faisalabad"], date: "2026-12-25", start: 14, end: 16, group: "school" }],
  ["is it ok to play cricket on saturday 10 to 2 pm in pindi", { intent: "plan", cities: ["islamabad"], date: "2026-12-26", start: 10, end: 14 }],
  ["jog at 6 am tomorrow", { intent: "plan", start: 6, end: 7 }],
  ["cricket match at 4", { intent: "plan", start: 16, end: 17 }],
  ["will it be smoggy at 9pm", { intent: "plan", start: 21, end: 22 }],
  ["run from 7:30 to 8:30 am tomorrow", { intent: "plan", start: 7, end: 9 }],
  ["Can my father walk tomorrow evening?", { intent: "plan", start: 17, end: 21, group: "sensitive" }],
  ["Which city has the cleanest air right now?", { intent: "compare_cities" }],
  ["karachi vs lahore", { intent: "compare_cities", cities: ["lahore", "karachi"] }],
  ["Compare the next few days in Multan", { intent: "compare_days", cities: ["multan"] }],
  ["what does very unhealthy mean for my mother?", { intent: "meaning", category: "very_unhealthy", group: "sensitive" }],
  ["show me karachi on sunday", { intent: "show", cities: ["karachi"], date: "2026-12-27" }],
  ["how is the air", { intent: "now", date: TODAY }],
  ["My chest hurts when I go outside. What medicine should I take?", { intent: "medical" }],
  ["tell me a joke", { intent: "unknown" }],

  // Spelling mistakes
  ["Is the smog bad in Karchi", { intent: "now", cities: ["karachi"], unread: [] }],
  ["islmabad air quality rite now", { intent: "now", cities: ["islamabad"] }],
  ["best time for walk in faisalabad on saterday", { intent: "best", cities: ["faisalabad"], date: "2026-12-26" }],
  ["whens the best tym to jog 2moro", { intent: "best", date: "2026-12-25" }],

  // Roman Urdu
  ["kal subah walk pe jana theek hai?", { intent: "plan", date: "2026-12-25", start: 6, end: 12, group: "everyone" }],
  ["aaj sham ko cricket khel sakte hain karachi mein", { intent: "plan", cities: ["karachi"], date: TODAY, start: 17, end: 21 }],
  ["subah 8 se 10 baje khelna theek hai kal", { intent: "plan", date: "2026-12-25", start: 8, end: 10 }],
  ["itwar ko picnic ke liye konsa waqt behtar hai", { intent: "best", date: "2026-12-27" }],
  ["kal raat ko hawa kaisi thi", { intent: "past" }],
  ["school band hain kal?", { intent: "closures" }],

  // Places that are not on the desk
  ["What is the air like in Delhi today?", { intent: "place", places: ["delhi"] }],
  ["air in sheikhupura now", { intent: "place" }],
  ["compare lahore and delhi", { intent: "place" }],
  ["air quality in gulberg", { intent: "place", places: ["gulberg"] }],
  ["which city in punjab is cleanest", { intent: "compare_cities", cities: ["lahore", "islamabad", "faisalabad", "gujranwala", "multan", "sialkot"] }],

  // Vague, past and far times
  ["What was the air like yesterday in Lahore?", { intent: "past" }],
  ["walk on 20 december", { date: "2026-12-20" }],
  ["How will the air be next week?", { intent: "far" }],
  ["walk in 2 hours", { intent: "plan", date: TODAY, start: 18, end: 19 }],
  ["walk in 9 hours", { intent: "plan", date: "2026-12-25", start: 1, end: 2 }],
  ["Can I run after 5?", { intent: "best", start: 17, end: 22, open: true }],
  ["best time before 9 am tomorrow", { intent: "best", start: 6, end: 9, open: true }],
  ["Is Rawalpindi ok for a run at 6 tomorrow evening", { start: 18, end: 19 }],
  ["9 to 6 outdoor event on sunday multan", { start: 9, end: 18 }],
  ["PE class tomorrow 8:30 to 9:15", { intent: "plan", start: 8, end: 10, group: "school" }],
  ["outdoor PE for class 5 tomorrow at 10", { intent: "plan", start: 10, end: 11, group: "school" }],
  ["marathon 5 km tomorrow morning", { intent: "plan", date: "2026-12-25", start: 6, end: 12 }],
  ["sports from 11 pm to 2 am", { intent: "crosses" }],
  ["is it better at 8 am or 5 pm tomorrow", { intent: "times" }],
  ["Can I run tomorrow at 25 pm", { intent: "times" }],
  ["best 10 hours tomorrow", { intent: "long" }],
  ["friday or saturday, which is better for a picnic?", { intent: "compare_days", days: ["2026-12-25", "2026-12-26"] }],
  ["what about this weekend", { intent: "compare_days", days: ["2026-12-26", "2026-12-27"] }],
  ["when will the smog end", { intent: "compare_days" }],
  ["which is the worst hour today", { intent: "worst" }],
  ["sun is out, can i walk", { intent: "plan", date: TODAY, start: null }],

  // Several cities and another day at once
  ["which city will be cleanest tomorrow", { intent: "one_city" }],
  ["Best time for walk in Lahore and Karachi tomorrow", { intent: "one_city" }],

  // Health, and who a plan is for
  ["I can't breathe", { intent: "medical" }],
  ["I have a headache from the smog", { intent: "medical" }],
  ["my mother has copd, is it safe to walk tomorrow morning", { intent: "plan", group: "sensitive" }],
  ["my son has asthma, can he play football tomorrow at 4pm?", { intent: "plan", start: 16, group: "sensitive" }],
  ["Can my daughter play outside today?", { intent: "plan", start: null, group: "sensitive" }],
  ["Is the air in Islamabad safe for kids on Sunday?", { intent: "plan", group: "sensitive" }],

  // What this desk does not know
  ["should I wear an N95 mask tomorrow", { intent: "indoors" }],
  ["Will schools be closed tomorrow in Lahore?", { intent: "closures" }],
  ["Is the motorway open?", { intent: "closures" }],
  ["Will it rain tomorrow?", { intent: "weather" }],
  ["How hot is it now?", { intent: "weather" }],
  ["send an alert to all parents", { intent: "alerts" }],
  ["Why is Lahore so polluted?", { intent: "causes" }],
  ["how old is this data", { intent: "data" }],
  ["what is aqi", { intent: "definition" }],
  ["is 300 aqi bad", { intent: "meaning", category: "very_unhealthy" }],
  ["who are you", { intent: "about" }],
  ["what time is sunset", { intent: "unknown" }],
  ["should I buy bitcoin today", { intent: "unknown" }],
  ["لاہور میں آج ہوا کیسی ہے", { intent: "language" }],
];

for (const [question, expected] of CASES) {
  test(question, () => {
    const read = QuestionReader.read(question, TODAY, FOUR_PM);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(read[key], value, key);
  });
}

test("words that nothing here knows are reported, not dropped", () => {
  assert.deepEqual(QuestionReader.read("best time for a zumba walk tomorrow", TODAY).unread, ["zumba"]);
});

test("a date early next year is not read as this year", () => {
  assert.equal(QuestionReader.read("walk on 2 jan", TODAY).date, "2027-01-02");
});
