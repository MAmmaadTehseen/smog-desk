# Smog Desk

**Open it:** https://mammaadtehseen.github.io/smog-desk/

Smog Desk tells people in ten Pakistani cities when the air is least bad, and what published guidance says about an outdoor plan. It starts with Lahore, where winter is smog season.

The page shows an hourly PM2.5 forecast for five days, marks the cleanest two hours, checks a plan such as school sports from 2 pm to 4 pm, and writes a notice to send to parents. A small network of agents answers questions and moves the page itself: it switches city, marks hours and compares days. The network follows the [agentic web spec](https://github.com/cognizant-ai-labs/agentic-web), so agents on other sites can ask it too.

There is no server, no build step for visitors, no tracking and no key of ours in the site.

## What works without an AI key

| Without a key | With your own key |
| --- | --- |
| The forecast, best hours, day and city comparisons | The same |
| The plan checker and the notice | The same |
| The three agents, their tools and the page actions, steered by fixed rules (`js/plain-rules.js`). The chat is labelled "Fixed rules, no AI". It understands simple questions in English, with some spelling mistakes and common Roman Urdu words, and says so when it cannot answer. | An AI model steers the same agents and tools, so people can ask in their own words. |

A key stays in the visitor's browser and goes only to the provider they pick.

The no-key reader is `js/question-reader.js`, with its words in `js/question-words.js`. A wrong answer is worse there than no answer. A question about another town, a past day, the weather, a closure, a mask or an illness is refused by name, and any word the reader does not know is reported back to the visitor.

## The network

| Agent | Work | Tools |
| --- | --- | --- |
| `desk_editor` (front) | Understands the question, asks the other two, writes the answer, moves the page | `get_desk_status`, `show_on_page`, `highlight_hours` |
| `air_analyst` | Numbers only | `get_desk_status`, `get_air_now`, `get_hourly_air`, `find_best_hours`, `compare_days` |
| `guidance_officer` | Published advice only, always with its source | `get_desk_status`, `check_outdoor_plan`, `read_published_guidance` |

The split keeps the agent that quotes advice away from the raw numbers, and the agent that reads numbers away from advice. All numbers, categories and quotes come from code (`js/desk.js`, `js/aqi.js`, `js/guidance.js`), never from a model. For questions in Urdu or Roman Urdu, `js/guidance-urdu.js` holds this site's own translation of every published line, because a model garbled the advice when it translated by itself.

The two page actions change only what the visitor sees, and each leaves a note with an Undo button. Nothing is irreversible, so nothing opens a dialog.

Published files: `agent-manifest.json`, `smog_desk.network.json`, `links.json`. The network is written in `smog_desk.hocon`.

### Calling it from another agent site

Add the site's origin to `allowed_peers` in your manifest and `https://<this site>/smog_desk` to an agent's `tools`. The bridge in `bridge/` shares the seven read-only actions with every origin. The two page actions are not shared.

## Run it

You need Node.js 22 or newer. From a clone of the agentic-web repository next to this folder:

```shell
node agentic-web/skills/agentify-website/scripts/serve_site.mjs smog-desk --port 5103
node agentic-web/conformance/check_site.mjs http://127.0.0.1:5103/ --local-site
```

After a change to `smog_desk.hocon`, rebuild the published files:

```shell
node agentic-web/skills/agentify-website/scripts/build_network.mjs smog-desk/smog_desk.hocon --manifest smog-desk/agent-manifest.json
```

Tests, from this folder. They use made-up air and a scripted stand-in for the model, and make no requests:

```shell
node --test "tests/*.test.mjs"
```

## Limits

- The numbers are a computer forecast on a grid about 45 km wide, not readings from a monitor. They can be far from what a street really has.
- The US EPA made its category ranges for 24-hour averages. This site also uses them for single hours, to compare them, and says so. PM10 decides the category when it is worse, as in a dust storm, and the page then says so. Ozone and other gases are not included.
- Punjab's EPA uses its own index and averaging time, so its number will differ.
- The forecast ends part-way through its last day, so between midnight and the next update the site offers four days, not five.
- The guidance is general information, not medical advice, and closures are announced by the provincial government.
- [Open-Meteo's free service](https://open-meteo.com/en/terms) is for non-commercial use and limits requests per address. Do not add ads or subscriptions to a copy of this site without their paid plan.

## How it was built

No AI-generated images are used. The skylines are simple drawings made in code.

## Sources and licences

- This project's own code is under the [MIT licence](LICENSE).
- `runtime/` is the reference runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), copied unchanged, under Apache-2.0. See `runtime/LICENSE.txt` and `runtime/README.md`. `tests/scripted_model.mjs` is from the same repository and licence.
- Forecast: Copernicus Atmosphere Monitoring Service (CAMS) global forecast through [Open-Meteo](https://open-meteo.com/en/docs/air-quality-api), CC BY 4.0. Categories, averages and best hours are worked out here.
- Guidance: US EPA, [Air Quality Guide for Particle Pollution](https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf); US EPA and CDC, [Air Quality and Outdoor Activity Guidance for Schools](https://document.airnow.gov/air-quality-and-outdoor-guidance-for-schools.pdf). Neither agency is connected with this site.
- Font: [Overpass](https://github.com/RedHatOfficial/Overpass), SIL Open Font License 1.1. See `fonts/Overpass-OFL.txt`.
