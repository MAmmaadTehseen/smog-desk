// Registers this site's operations with the agent runtime. agent-manifest.json names this
// module, and the names in its actions.agentTools become website_* tools.
import { App } from "./js/page.js";
import { DeskTools } from "./js/desk-tools.js";

const { CITY, DATE, START, END } = DeskTools.schemas;

/** Reads come from the shared list. The two writes move the visitor's page, nothing else. */
class SiteActions {
  static registerActions(actions) {
    for (const definition of DeskTools.reads(() => App.page.ready(), () => App.page.view())) {
      actions.register(definition);
    }
    actions.register({
      name: "show_on_page",
      description: "Switch the visitor's page to a city and day. Call it only when the visitor asks to see, open or switch to one, or when your answer is about a city or day the page does not show. The visitor can undo it. Returns what the page shows.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, properties: { city: CITY, date: DATE }, required: ["city"] },
      execute: async (args) => { await App.page.ready(); return App.page.show(DeskTools.withCity(args, App.page.view())); },
    });
    actions.register({
      name: "highlight_hours",
      description: "Mark a run of hours on the page's chart, switching to that city and day. Call it only when the visitor asks for the best time or about certain hours, after you know them. The visitor can undo it. Returns what the page shows.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: { city: CITY, date: DATE, startHour: START, endHour: END },
        required: ["city", "date", "startHour", "endHour"],
      },
      execute: async (args) => { await App.page.ready(); return App.page.highlight(DeskTools.withCity(args, App.page.view())); },
    });
  }
}

export const registerActions = SiteActions.registerActions;
