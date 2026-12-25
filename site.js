// Mounts the assistant in the page. The page works without it.
import { SOURCES } from "./js/guidance.js";
import { App } from "./js/page.js";
import { PlainRules } from "./js/plain-rules.js";

/**
 * Boots the agent runtime, and lets visitors with no AI key use the same agents through
 * fixed rules (js/plain-rules.js).
 */
export class AssistantMount {
  static GREETING = "Ask about the air in ten Pakistani cities: the cleanest hours, the next days, or an outdoor plan. I can move the page to show you.";
  static NO_ANSWER = "The AI model sent back no answer. Please ask again, or choose another model under “Use your own AI key”. The forecast on this page still works.";
  static PLACEHOLDER = "Your question";
  static SAMPLES = [
    "When is the best time for a walk tomorrow?",
    "Should our school keep outdoor sports tomorrow from 2 pm to 4 pm?",
    "Which city has the cleanest air right now?",
  ];

  static async start() {
    const status = document.querySelector("#assistant-status");
    const base = new URL("./", import.meta.url).href;
    try {
      // Loaded here, so that a missing runtime is reported and the page goes on.
      const { boot } = await import("./runtime/index.js");
      const { engine, trace } = await boot("#agent-app", {
        originUrl: base,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href,
      });
      const mount = new AssistantMount(engine, trace);
      mount.dress(status);
      return mount;
    } catch (error) {
      status.textContent = "The assistant could not load. Everything else on this page still works.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  constructor(engine, trace) {
    this.engine = engine;
    this.trace = trace;
    this.root = document.querySelector("#agent-app");
    this.input = this.root.querySelector("#ns-input");
    this.messages = this.root.querySelector("#ns-msgs");
    this.busy = false;
  }

  /** The runtime's own test for a missing key (runtime/ui.js, needsByok). */
  needsKey() {
    return !this.engine.mockLLM && !this.engine.publisherFundedLLM
      && (!this.engine.byokKey || this.engine.byokKey === "demo");
  }

  dress(status) {
    const first = this.messages.querySelector(".ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
    this.input.placeholder = AssistantMount.PLACEHOLDER;
    this.input.setAttribute("aria-label", "Your question");
    this.messages.setAttribute("role", "log");
    this.messages.setAttribute("aria-label", "Questions and answers");
    this.messages.tabIndex = 0;
    this.watchCrew();
    this.watchTurnEnd();
    this.rememberFailedTurns();
    this.showSamples();
    if (!this.needsKey()) {
      status.textContent = "Your AI key is in use. Questions, and the forecast the agents read, go to your provider.";
      return;
    }
    status.textContent = "No key needed. Fixed rules, not an AI model, read simple questions. Nothing you type leaves this page.";
    const badge = this.root.querySelector(".ns-llmbadge");
    if (badge) {
      badge.className = "ns-llmbadge plain";
      badge.textContent = PlainRules.LABEL;
      badge.title = "The same agents and tools run, but fixed rules choose the steps and the words.";
    }
    const settings = this.root.querySelector(".own-key");
    if (settings) settings.open = false;
    // With no key, the runtime would stop here and ask for one. Answer with the rules
    // instead. These listeners sit above the runtime's own and stop only sending.
    this.root.addEventListener("click", (event) => {
      if (event.target.closest?.("#ns-send")) this.takeOver(event);
    }, true);
    this.root.addEventListener("keydown", (event) => {
      if (event.target === this.input && event.key === "Enter" && !event.isComposing) this.takeOver(event);
    }, true);
  }

  takeOver(event) {
    if (!this.needsKey()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.answerPlainly(this.input.value);
  }

  /** One turn of the real network, with the rules in the model's place. */
  async answerPlainly(text) {
    const question = text.trim();
    if (!question || this.busy) return;
    this.busy = true;
    this.input.value = "";
    this.bubble("user", question);
    const model = this.engine.top.llm;
    this.engine.top.llm = new PlainRules();
    try {
      const result = await this.engine.runTurn(question);
      AssistantMount.write(this.bubble("bot", ""), result.text);
    } catch (error) {
      console.error("The no-key answer failed", error);
      this.bubble("bot", "I could not finish that. The page above still has the forecast.");
    } finally {
      this.engine.top.llm = model;
      this.busy = false;
    }
  }

  bubble(kind, text) {
    const element = document.createElement("div");
    element.className = `ns-msg ${kind}`;
    element.textContent = text;
    this.messages.append(element);
    this.messages.scrollTop = this.messages.scrollHeight;
    return element;
  }

  /** The rules' answers hold only paragraphs, "- " lists and [text](https://…) links. */
  static write(element, text) {
    element.replaceChildren();
    for (const part of text.split("\n\n")) {
      const lines = part.split("\n");
      const intro = lines.filter((line) => !line.startsWith("- "));
      const items = lines.filter((line) => line.startsWith("- "));
      if (intro.length) {
        const paragraph = document.createElement("p");
        AssistantMount.inline(paragraph, intro.join(" "));
        element.append(paragraph);
      }
      if (items.length) {
        const list = document.createElement("ul");
        for (const item of items) {
          const entry = document.createElement("li");
          AssistantMount.inline(entry, item.slice(2));
          list.append(entry);
        }
        element.append(list);
      }
    }
    AssistantMount.scrollTo(element);
  }

  static scrollTo(element) {
    element.parentElement.scrollTop = element.offsetTop - element.parentElement.offsetTop - 12;
  }

  /** Models often print a source's address as plain text. Make it a link. */
  static linkSources(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest("a")) texts.push(walker.currentNode);
    // A model sometimes repeats a word of the address, so compare the words it is made of.
    const words = (url) => [...new Set(url.toLowerCase().match(/[a-z0-9]+/g))].sort().join(" ");
    for (const { url } of Object.values(SOURCES)) {
      for (const text of texts) {
        const printed = (text.data.match(/https:\/\/[^\s"”<>()\[\]]+/g) || []).map((one) => one.replace(/[.,;:]+$/, "")).find((one) => words(one) === words(url));
        if (!printed) continue;
        const at = text.data.indexOf(printed);
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `${new URL(url).hostname.split(".").slice(-2).join(".")} (PDF)`;
        const rest = text.splitText(at);
        rest.data = rest.data.slice(printed.length);
        rest.before(link);
      }
    }
  }

  static inline(element, text) {
    let from = 0;
    for (const match of text.matchAll(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g)) {
      element.append(text.slice(from, match.index));
      const link = document.createElement("a");
      link.href = match[2];
      link.textContent = match[1];
      element.append(link);
      from = match.index + match[0].length;
    }
    element.append(text.slice(from));
  }

  showSamples() {
    const samples = document.querySelector("#samples");
    for (const question of AssistantMount.SAMPLES) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = question;
      button.addEventListener("click", () => {
        this.input.value = question;
        this.root.querySelector("#ns-send").click();
        // These buttons are about to go. The question box would open a phone's keyboard.
        this.messages.focus({ preventScroll: true });
      });
      samples.append(button);
    }
    // The examples make room for the answers once a question is asked.
    new MutationObserver(() => {
      samples.hidden = !!this.messages.querySelector(".ns-msg.user");
    }).observe(this.messages, { childList: true });
    samples.hidden = false;
  }

  /** What the runtime leaves undone when a model has finished its turn. */
  watchTurnEnd() {
    const bar = this.root.querySelector(".ns-inputbar");
    new MutationObserver(() => {
      if (bar.dataset.turnActive !== "false") return;
      this.input.placeholder = AssistantMount.PLACEHOLDER;
      const last = this.messages.lastElementChild;
      // An empty reply shows nothing, and the visitor would wait for ever. So say it.
      if (last?.matches(".ns-msg.user")) this.bubble("bot", AssistantMount.NO_ANSWER);
      if (!last?.matches(".ns-msg.bot")) return;
      AssistantMount.linkSources(last);
      // The runtime scrolls to the end in the next frame, but the answer comes first.
      setTimeout(() => AssistantMount.scrollTo(last), 60);
    }).observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
  }

  /**
   * The runtime forgets a turn that failed. A follow-up such as "and tomorrow?" would then
   * be answered for the page's city, so keep the question for the next turn.
   */
  rememberFailedTurns() {
    this.trace.addEventListener("event", ({ detail }) => {
      if (detail.kind !== "run" || detail.phase !== "end" || detail.status !== "error") return;
      this.engine.history.push(
        { role: "user", content: detail.input },
        { role: "assistant", content: "(No answer was given: the model failed or ran out of time.)" },
      );
    });
  }

  /** Light up each agent as the runtime's trace says it starts and ends. */
  watchCrew() {
    const crew = new Map();
    for (const item of document.querySelectorAll("#crew li")) crew.set(item.dataset.agent, item);
    this.trace.addEventListener("event", ({ detail }) => {
      if (detail.kind === "run" && detail.phase === "start") {
        for (const item of crew.values()) item.className = "";
      }
      if (detail.kind !== "agent" || !crew.has(detail.agent)) return;
      if (detail.phase === "start") crew.get(detail.agent).className = "busy";
      if (detail.phase === "end") crew.get(detail.agent).className = "done";
    });
  }
}

// Node tests import this file without a page.
if (typeof window !== "undefined" && App.page) {
  AssistantMount.mounted = await AssistantMount.start();
}
