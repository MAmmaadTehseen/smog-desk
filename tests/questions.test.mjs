// The no-key question reader: what it understands, and what it admits it does not.
import assert from "node:assert/strict";
import test from "node:test";
import { QuestionReader } from "../js/question-reader.js";

const TODAY = "2026-12-24"; // a Thursday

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
];

for (const [question, expected] of CASES) {
  test(question, () => {
    const read = QuestionReader.read(question, TODAY);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(read[key], value, key);
  });
}

test("a date early next year is not read as this year", () => {
  assert.equal(QuestionReader.read("walk on 2 jan", TODAY).date, "2027-01-02");
});
