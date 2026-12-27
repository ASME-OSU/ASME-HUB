# Website stats — daily Google Analytics summary

The Hub's **Website stats** panel (Operations section) shows the chapter website and Career Packet numbers in plain words: number tiles for visitors, engaged visits, page views, and sign-up and GroupMe clicks (each with its change), a daily-visitors line chart, a "Visitors by date" drop-down that opens to a month calendar with the visitor count on each date, and bar charts for where visits came from, top pages, and Career Packet chapters and downloads. Under the chapter website it also shows how often Gearly, the chat guide, answered a question and which topics people ask about. It compares the last 28 full days with the 28 days before, and links to the full [Looker Studio report](https://datastudio.google.com/u/1/reporting/96276687-ee30-4774-aeba-727ecb845597).

The numbers come from a small Apps Script project owned by the **chapter Google account** (the one that owns Google Analytics), not anyone's personal account:

- A **daily trigger** (around 6 a.m. Eastern) runs `refreshWebsiteStats`, which asks the GA4 Data API for properties `555461601` (WordPress website) and `555245811` (Career Packet) and saves one small JSON summary in the project's Script Properties.
- The project is deployed as a **web app**. Its `doGet` only returns that saved summary. Opening the Hub never triggers an Analytics request.
- Visits from **China and Singapore** are left out of every number. About 60% of raw users came from there and behaved like bots.
- Only the **live sites** count: `org.osu.edu` for the website and `asme-osu.github.io` for the Career Packet. Copies running on someone's own computer (`localhost`, `127.0.0.1`), such as automated test runs, are left out. In December 2026 those test runs were about 99% of the Career Packet's raw traffic.

Until the web app address is pasted into `assets/js/config.js`, the panel says it isn't connected and offers **Preview with sample numbers**, which shows [data/website-stats-sample.json](../../data/website-stats-sample.json).

## What is public

The web app is set to **Anyone** so the Hub (a static GitHub Pages site) can read it without a Google sign-in. Anyone who has the `/exec` address can read the same summary the panel shows: totals, top 5 page paths, top 5 traffic sources, chapter names, file names, and Gearly's answer counts and topic IDs. Topic IDs are fixed names such as `events`; nothing a visitor typed is ever collected. It contains no visitor-level data (no IP addresses, user IDs, cities or devices), and the script can't change anything in Analytics (read-only scope). If that is more than the chapter wants public, don't deploy the web app; read the summary in the Looker Studio report instead.

## One-time setup (about 15 minutes)

Do these steps yourself while signed in to the chapter Google account. Nobody else (and no tool) should type the chapter password for you.

1. **Check the Career Packet custom dimensions.** In Google Analytics, open the Career Packet property → Admin → Custom definitions. Make sure there are two **event-scoped** custom dimensions with the event parameters `chapter_name` and `file_name`. If they are missing, create them (the dimension name can be anything; the **event parameter** must match exactly). Without them, the Career Packet chapters and downloads lists show "Not available right now" while everything else still works. New dimensions only collect data from the day they are created.

   For Gearly's topics, do the same in the **chapter website** property: one event-scoped custom dimension with the event parameter `gearly_topic`. Until it exists, the panel shows Gearly's answer rate and says "Not available right now: Gearly topics".
2. **Create the script.** Go to [script.google.com](https://script.google.com/) → **New project**. Name it `ASME Website Stats`.
3. **Paste the code.** Replace everything in `Code.gs` with [AnalyticsSummary.gs.example](AnalyticsSummary.gs.example).
4. **Paste the manifest.** Project Settings (gear icon) → tick **Show "appsscript.json" manifest file in editor**. Back in the Editor, open `appsscript.json` and replace it with [AnalyticsSummary.appsscript.json.example](AnalyticsSummary.appsscript.json.example). This turns on the **Google Analytics Data API** advanced service (`AnalyticsData`, v1beta) and asks only for read-only Analytics access and permission to run on a schedule.
5. **Authorize and install the daily trigger.** Save. In the function menu at the top choose `installDailyTrigger` → **Run**. Google asks you to review permissions; continue as the chapter account and allow:
   - *See and download your Google Analytics data*
   - *Allow this application to run when you are not present*

   If Google shows "Google hasn't verified this app", choose **Advanced → Go to ASME Website Stats** (it is your own script). The run creates the daily trigger and builds the first summary. The Execution log should end with `"status":"saved"`.
6. **Deploy the web app.** **Deploy → New deployment** → type **Web app**. Description `Website stats`; **Execute as: Me**; **Who has access: Anyone**. Deploy and copy the **Web app URL** (it ends in `/exec`).
7. **Connect the Hub.** In this repository, open `assets/js/config.js`, find `websiteStats`, and paste the URL into `url: ""`. Commit and open a pull request as usual. After it merges and GitHub Pages redeploys, the panel shows real numbers.

To check the web app by hand, open the `/exec` URL in a private browser window. You should see JSON beginning `{"schemaVersion":1,"status":"ok"`.

## Changing the script later

- Edit the code in the Apps Script editor, then **Deploy → Manage deployments → (pencil) → Version: New version → Deploy**. Keep the same deployment so the `/exec` URL doesn't change.
- Run `refreshWebsiteStats` by hand any time to update the numbers now.
- Running `installDailyTrigger` again is safe: it removes any old trigger (including the earlier weekly one) before adding the daily one.
- Why not more often than daily: the summary covers full days ending yesterday, and Google needs about a day to finish processing visits, so extra runs would repeat the same numbers. Each run is about 18 small Data API requests, far under the free quota, and never touches the websites themselves.
- To stop the daily updates, open **Triggers** (clock icon) and delete the `refreshWebsiteStats` trigger, or archive the deployment under **Manage deployments**.

## When something looks wrong

| What you see in the Hub | What it means / what to do |
| --- | --- |
| "Website stats aren't connected yet" | `websiteStats.url` in `config.js` is empty. Finish step 7. |
| "The stats script is connected, but its first daily run hasn't finished yet" | The web app works but nothing has been saved yet. Run `refreshWebsiteStats` in the editor. |
| "These numbers are more than three days old" | The daily trigger stopped or failed. Open the script's **Executions** page to see the error. Most often the chapter account lost Analytics access or the authorization expired; run `installDailyTrigger` again and re-authorize. |
| A calendar date with no number under it | There is no data for that date: it is today or later, or it is older than the 56 days in the summary. A real day without visitors shows 0. |
| "Not available right now: chapters, downloads" | Only those sections failed. The reason is in that run's Executions log, usually a missing custom dimension (step 1). |
| "Not available right now: Gearly topics" | The `gearly_topic` custom dimension isn't registered in the chapter website's Analytics property yet (step 1). Topics cover only questions asked after it is registered. |
| A Gearly topic has an odd name | The Hub turns Gearly's topic IDs into plain names with `gearlyTopicNames` in `assets/js/website-stats.js`. Add the new ID there. |
| "Website stats couldn't be loaded right now" | The Hub couldn't reach the web app. Check that the deployment still exists and is set to **Anyone**, and that the URL in `config.js` ends in `/exec`. |

If every section fails in a run (for example the chapter account lost access to Analytics), the script keeps the last good summary instead of saving zeros, and the stale warning appears a few days later.

## What the summary contains

`refreshWebsiteStats` saves one JSON object (schema version 1). [data/website-stats-sample.json](../../data/website-stats-sample.json) shows its exact shape:

- `generatedAt`, `window.current` / `window.previous` (dates), `excludedCountries`, `hostNames` (the live sites counted), `reportUrl`
- For each site: `totals` (`activeUsers`, `engagedSessions`, `views`) and `events` counts for both periods; `dailyVisitors` (56 daily active-user counts, oldest first, starting at `window.previous.startDate`); `topPages` (by views) and `topSources` (session source / medium) for the current period
- Career Packet only: `chapters` (`view_chapter` opens and `chapter_read` reads by `chapter_name`, top 10) and `downloads` (`download_resource` by `file_name`, top 5)
- Chapter website only: `gearly` (`answered`, `unsure` and `missed` question counts from the `gearly_answered`, `gearly_unsure` and `gearly_missed` events) and `gearlyTopics` (`gearly_topic` IDs, up to 40 each so the Hub can add up IDs that mean the same topic before it shows the top five: `asked` for questions Gearly answered or offered choices for, `missed` for the nearest topic when it had no answer). The Hub also accepts a summary without these two.
- `unavailable`: names of sections that failed in that run

Official references: [Analytics Data advanced service](https://developers.google.com/apps-script/advanced/analyticsdata), [runReport](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport), [Apps Script web apps](https://developers.google.com/apps-script/guides/web).
