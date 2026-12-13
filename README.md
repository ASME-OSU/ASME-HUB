# ASME Officer Hub

A lightweight operations dashboard for the ASME student chapter at The Ohio
State University. It gives officers one place to see aggregate participation
metrics, upcoming events, operational reminders, and links to the chapter's
working tools.

The project is plain HTML, CSS, and JavaScript and is designed to remain easy
to maintain through annual officer transitions. The only deployment-time build
step creates the hourly calendar snapshot; front-end development requires no
bundler or framework.

## What is included

- A polished desktop, tablet, and mobile dashboard
- Official ASME OSU branding and a persistent collapsible desktop navigation rail
- A session-based access screen
- An academic-year selector and no-code Year Settings panel
- Aggregate attendance and event KPIs
- A year-to-date, Fall/Spring, and monthly review selector with prior-period KPI comparisons
- An automatic chapter-health summary for quick officer-meeting discussion
- Attendance, engagement-goal, and event-type visualizations
- Uncluttered turnout trend with tappable numbered points and a full-name event picker; selected event details show date, type, and check-ins
- A participation funnel and selected-period event performance table
- Green/yellow/red engagement-goal pace indicators
- A print-ready meeting snapshot that can be printed or saved as a PDF
- Upcoming events from the hourly synchronized chapter calendar and an operations queue
- A compact system-health view for settings, attendance, event metrics, and calendar connections
- A compact quick-action strip for check-in, event planning, officer tasks, and the Points Master
- A central resource launcher
- Role-aware browser-only links and personal priorities
- A focused on-screen meeting view for officer reviews
- Light and dark color themes
- Installable app support for desktop, Android, iPhone, and iPad
- A documented path from Google Forms/Sheets to a safe aggregate JSON feed

The 2026–27 officer, attendance, member, communications, website, and source
code destinations are preconfigured. The live baseline reads the same
privacy-safe public leaderboard export used by the chapter website. It
calculates unique attendees, total check-ins, events with attendance, average
turnout, repeat attendance, recent-event turnout, and attendance by event type
without reading emails or raw form responses.

Reloading with an unexpired browser session keeps the access screen hidden while
settings and chapter data load. Missing or expired sessions show the access screen
immediately; remote settings refresh does not delay sign-in or steal focus.

The desktop sidebar uses a 216-pixel navigation column and can collapse to a
68-pixel icon rail; that preference is saved in the browser. The academic year
appears as a single line above a compact utility footer, with labeled tooltips
for settings, theme, install (when available), and lock. Both layouts scroll
within the sidebar in short windows so every control remains reachable.
Tablet and mobile widths always use the full slide-out drawer so
navigation labels remain visible. Section links update the URL hash, preserve
one active highlight throughout smooth scrolling, and support browser
back/forward navigation.

Phone headers align navigation, academic year, search, and meeting view in one
row, with the year selector’s chevron kept inside its border. Phone layouts use
safe-area spacing, 16-pixel form controls to prevent iOS
Safari from zooming the page when a selector or settings field receives focus,
larger touch targets, and stacked event-performance cards instead of a wide
desktop table. The mobile drawer keeps its close button, compact role and year controls, and
labeled utility buttons visible. Navigation scrolls independently on short
screens. It locks background scrolling, closes with Escape or its close button,
returns keyboard focus to the menu button, and includes theme control when the
compact top bar hides that button.
The unlock screen is also safe-area aware and vertically scrollable when a
phone keyboard reduces the viewport. Its theme control is available before
sign-in, and the saved theme follows the officer into the dashboard.

## Security boundary

The access screen is a convenience gate, not authentication. GitHub Pages is a
public static host: visitors who know how to inspect the site can download its
HTML, JavaScript, and JSON files. A static site cannot keep an access phrase or
verification secret in browser code. Keep the phrase unique to this Hub and
never reuse it for Microsoft, Google, banking, or any other account.

Do not commit names, emails, attendance rows, passwords with access to other
systems, or any other personally identifiable information. A production data
feed should return aggregate counts only. If officers eventually need
member-level records inside this hub, move that view behind Microsoft or Google
authentication on a platform that performs authorization on a server.

### Browser Content Security Policy

The CSP in `index.html` allows the Hub and these Google and chapter services.

| Origin or source | Used for |
| --- | --- |
| Hub origin (`'self'`) | App scripts, styles, fonts, icons, manifest, service worker, and published data. |
| `https://docs.google.com` | Sheets GViz JSONP for shared settings, readback, resources, and public aggregate data. |
| `https://accounts.google.com` | Google Identity Services (GIS) client, endpoints, frames, and external stylesheet at the permitted `/gsi/` paths. |
| GIS inline stylesheet hash | Permits the exact stylesheet inserted by the GIS client. The hash covers its UTF-8 `textContent` and matched Chromium's CSP report across four loads in two profiles. |
| `https://script.googleapis.com` | Authorized Apps Script API calls for annual setup and readiness. |
| `https://script.google.com` | Embedded annual controls and optional aggregate JSON web apps. |
| `https://script.googleusercontent.com` | Apps Script web content and Content Service redirects. |
| `https://asme-osu.github.io` | Social Hub posting health, hosted calendar snapshot, and chapter-hosted aggregate feeds. |

If Google changes that inline stylesheet, the old hash will block the changed
styles and Chromium can report the same `style-src-elem` violation. Confirm
the source and exact bytes again, and verify sign-in in Practice before
updating the hash. See [Google's GIS CSP guidance](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy).

## Local preview

From the repository root:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

The officer access phrase is distributed outside this repository. It is
case-sensitive, and successful access lasts for the current browser tab for 12
hours. See [Rotate the access phrase](#rotate-the-access-phrase) for the current
rotation procedure.

## Repository map

The officer transition index links to the five-step handoff guides and maintainer references. [Officer transition documentation](docs/officer-transition/README.md)

For source behavior, dated verification and deployment limits, see [current implementation and verification status](docs/officer-transition/maintainers/current-implementation.md).

| File | Purpose |
| --- | --- |
| `index.html` | Dashboard structure and accessible labels |
| `assets/css/styles.css` | Brand, layout, light/dark themes, and responsive rules |
| `assets/js/config.js` | Shared academic-year defaults, access digest, and resource links |
| `assets/js/app.js` | Password check, settings storage, Google Sheets loading, charts, and interface behavior |
| `data/demo-dashboard.json` | Safe sample aggregate dataset |
| `integrations/apps-script/Code.gs.example` | Optional Google Sheets aggregate-feed starter |
| `integrations/apps-script/SettingsWriter.gs.example` | Disabled legacy writer; see protected-write contract |
| `assets/js/website-stats.js` | Website stats panel: reads the weekly Google Analytics summary |
| `integrations/apps-script/AnalyticsSummary.gs.example` | Weekly GA4 summary for the Website stats panel; see [setup](integrations/apps-script/ANALYTICS_SUMMARY.md) |

## Current tool connections

The launcher combines reviewed Control Center Shared_Resources_Public overrides with bundled `resources` fallbacks and selected-year settings. Its source/native schema is connected; deployed ordinary-browser edit/refresh/restore remains pending. It includes:

- Executive Board SharePoint and shared document library
- Event Operations and Officer Task Tracker SharePoint lists
- The 2026–27 attendance check-in form and Points Master
- The public member points dashboard
- Newsletter Builder and Career Packet
- The public website, event calendar, and ASME OSU GitHub organization

SharePoint and the private Google workbook enforce their own account access
after an officer follows a link from the Hub. The Officer Password Document,
in particular, still requires an authorized Microsoft account; the Hub never
reads or stores its contents.

### Browser-only personalization

Officers can choose **Manage my links** in the resource launcher to add a new
tool, assign it to one or more officer roles, pin it in that role's shortcuts,
reorder it, or export/import a JSON handoff file. These links use `localStorage`
and never enter the public configuration or shared settings sheet. Clearing the
site's browser data removes them unless they were exported first.

The **My priorities** command-center card follows the same browser-only model.
It is intended for short reminders and optional links back to an officer tool,
not as a copy of the private SharePoint task tracker. Do not enter names,
credentials, financial details, member records, or confidential tracker text.

Private SharePoint resources are launcher links only. The static Hub does not
request, cache, index, or display SharePoint list records. Showing task or event
tracker data inside the dashboard in the future would require Microsoft 365
authentication and authorization enforced by a protected backend; it should
not be implemented with a client-side token or a public GitHub Pages script.

## Year Settings

Use the gear button beside the academic-year selector, or choose **Year
settings** in the sidebar. The panel can:

- edit the current academic-year label and engagement goal
- paste a public leaderboard Google Sheet and tab name
- paste an optional full aggregate dashboard JSON URL
- update that year's attendance form, Points Master, and calendar links
- keep the calendar page and Google Calendar iCal subscription URL separate
- add the next academic year without editing code
- preview changes for the current browser tab
- compare intended values with a fresh public Google settings read
- restore a preview to the organization-wide shared values

Organization-wide settings live in the `Hub_Settings_Public` tab of the
[ASME Hub Control Center](https://docs.google.com/spreadsheets/d/156HoZkWmqjUghT3dXHRhepi7QahsqDvDgcQVs705oRM/edit#gid=1830416343).
The Hub reads that tab on load; open viewers and cached consumers may need a refresh. Use one row per academic year and preserve the existing column
headers.

The shared settings row also contains these rollover controls:

- `is_active`: show or hide the year for every viewer
- `is_current`: identify the year the hub should select by default
- `last_updated`: shared-settings freshness timestamp
- `status_note`: short officer-facing status message
- `event_metrics_tab`: privacy-safe event aggregate tab, normally `Event_Metrics_Public`
- `budget_tracker_url`, `budget_export_sheet_url`, and
  `budget_export_sheet_tab`: the annual private tracker link and its separate,
  aggregate-only dashboard feed
- `banking_url` and `fundraising_url`: yearly Finance resource destinations

Changes made in the Hub are temporary tab previews. Shared edits use **Edit shared settings**, which opens Google Sheets and requires Google edit permission. All current officers may edit through their authorized Google account. Preserve the previous row/version, re-read it before changing cells, coordinate concurrent edits, and wait for Google's saved status. Keep a new draft noncurrent and preserve historical years.

Use **Compare with Google** with the form set to your intended values. It compares a fresh public response, including inactive rows, without replacing the form or using tab previews/deployed defaults as evidence. Missing rows, duplicate keys, invalid current-year flags, schema errors, unavailable reads, and differences never claim success. Matching readback is not proof of editor identity or downstream refresh. Check a fresh Hub tab without previews and each independent consumer. Restore only affected cells from version history after reconciling other edits, then repeat readback.

The Control Center is currently public in full. Only intentionally public values belong in it; hidden tabs do not protect private notes, edit references, or audits. Public link visibility does not grant access to a private destination. Confirm the publication boundary before adding fields or resources.

The public-token writer has been removed from the client and its example disabled. This does not revoke any existing deployment. An authorized owner must inspect and retire any insecure live writer separately. Earlier verification of the separate authenticated annual save service covered an inactive 2027–2028 draft; it does not certify the current checklist or a provisioner-owned bundle. That service does not edit current-year rows or activate years. See [the officer save flow](docs/officer-transition/maintainers/system-flow.md), [annual save contract](integrations/apps-script/ANNUAL_SETTINGS_DRAFT.md), and [authorization, conflicts, readback, and recovery contract](integrations/apps-script/SETTINGS_WRITE_CONTRACT.md).

The **Events calendar page** is the human-facing web page. The **Google Calendar
iCal URL** is the public `basic.ics` subscription feed used by Google Calendar,
Apple Calendar, Outlook, and other compatible apps.

The browser's Content Security Policy permits optional aggregate JSON feeds on
the Hub's own origin, chapter GitHub Pages, and Google Apps Script Content
Service. For a feed on another host, review that endpoint and its redirects,
then add their HTTPS origins to `connect-src` in `index.html` before
configuring the URL in Year Settings.

The full dashboard JSON still takes priority when both sources are present.
When an attendance Sheet is configured, the Hub first reads its
`System_Status` and requests member-derived data or dashboard JSON only when
`system_status` is exactly `LIVE`. A missing, failed, TESTING, or PAUSED status
leaves attendance data unavailable. A JSON-only dashboard must explicitly
include `meta.systemStatus: "LIVE"`; existing JSON-only feeds without this field
will remain unavailable until their generator supplies it. This display check
does not make a published JSON file private or prove its freshness. Generators
must separately suppress non-live output and refresh or remove old snapshots.
Without it, the hub combines `Leaderboard_Public`, `System_Status`,
`Event_Metrics_Public`, `Monthly_Metrics_Public`,
`Semester_Metrics_Public`, and the hourly generated calendar snapshot. This
built-in path fills all five KPIs, monthly and semester comparisons,
event-level turnout, participation depth, event-type attendance, upcoming
events, aggregate review reminders, and connection health.

## Check the actual attendance Form destination

For V02, use the [private authorized destination validator](integrations/apps-script/FORM_DESTINATION_VALIDATION.md) or inspect the actual destination in Google Forms. The standalone Apps Script reads Google’s actual linked workbook with read-only scopes and reports match, mismatch, unlinked, inaccessible, or invalid. Installation/execution of this optional standalone validator has not been established. Actual linkage has been inspected through Google Forms and the copied native preflight in private rehearsals; repeat inspection on the intended annual files. Local tests cannot confirm annual linkage. Keep IDs and result evidence private. The Hub does not run this checker or automatically mark V02 passed. Confirm the response tab separately; submission and processing rehearsal remain separate checks.

## Officer meeting view

Choose **Meeting view** in the officer command center for a focused on-screen
layout that removes navigation, launchers, and detailed drill-down panels. Its
print action produces a short briefing with the role summary, headline metrics,
and command center.

Choose **Year to date**, **Fall**, **Spring**, or a month from **Review
period**. The selection updates the KPI cards, attendance chart, event-type
mix, participation funnel, event table, and chapter-pulse sentence together.

The funnel definitions are stable across every period:

- **Participated:** attended at least one event
- **Returned:** attended at least two events
- **Highly engaged:** attended at least four events

The event table ranks configured events by check-ins and labels the top,
above-average, below-average, and zero-check-in rows. Choose **Print / save
PDF** for a condensed meeting snapshot; the navigation, settings, resources,
and operational setup panels are omitted from the printed view.

The annual goal status compares actual unique-attendee progress with the
percentage of the August–July academic year that has elapsed:

- **On pace:** actual progress meets or exceeds elapsed-year pace
- **Watch:** actual progress is up to 10 percentage points behind pace
- **Behind pace:** actual progress is more than 10 percentage points behind

## Connect Google Sheets safely

The included live baseline uses:

```text
private Points Master → sanitized Website Export → Officer Hub aggregates
```

The Website Export contains:

- `Leaderboard_Public`: privacy-safe member totals used by the member-points page; the Hub query excludes the name column
- `System_Status`: point-system status
- `Hub_Settings_Public`: one organization-wide row per academic year
- `Event_Metrics_Public`: event names, dates, types, attendance totals, form state, and aggregate health counts
- `Monthly_Metrics_Public`: one privacy-safe aggregate row per month for participation, turnout, retention, and top-event summaries
- `Semester_Metrics_Public`: Fall and Spring privacy-safe aggregate rows using the same reporting fields

`Event_Metrics_Public` imports from the private Points Master
`Dashboard Staging` tab. That staging tab performs the aggregation; the public
tab must never contain name.# values, emails, notes, or raw submissions.

`Monthly_Metrics_Public` imports from the private
`Monthly Dashboard Staging` tab. The staging tab generates August through July
from the academic year in `Config!B3` and excludes synthetic `test.*` members.
Its monthly contract is:

| Column | Meaning |
| --- | --- |
| `month_key`, `month_label`, `month_start` | Stable month identifiers used by the dashboard filter |
| `unique_attendees`, `total_checkins`, `events_held` | Monthly participation volume |
| `average_turnout` | Check-ins divided by events with attendance |
| `repeat_attendees`, `repeat_rate` | Members who attended at least two events during that month |
| `new_attendees` | Members whose first valid attendance falls in that month |
| `top_event_type` | Event category with the most monthly check-ins |
| `top_event_name`, `top_event_attendance` | Highest-attended event in the month |
| `last_updated` | Aggregate freshness timestamp |
| `highly_engaged_attendees` | Members with four or more valid events in the month |

`Semester_Metrics_Public` imports from the private
`Semester Dashboard Staging` tab. It uses the same 15-column contract as the
monthly feed, with `period_key` values of `fall` and `spring`. Fall covers August
through December; Spring covers January through May. Summer (June–July) is
represented in monthly/year totals; the existing semester feed has only Fall
and Spring rows. The
`highly_engaged_attendees` field always means four or more valid events inside
the selected month or semester.

The current no-code dashboard flow is:

```text
Google Form → private Points Master → Dashboard Staging
+ Monthly Dashboard Staging + Semester Dashboard Staging
→ privacy-safe Website Export → Officer Hub
```

1. Keep form responses, the Point Log, Roster, Review Queue, and Adjustments private.
2. Let `Dashboard Staging` calculate only event totals and aggregate health counts.
3. Let `Monthly Dashboard Staging` calculate August–July aggregate review rows.
4. Let `Semester Dashboard Staging` calculate the Fall and Spring aggregate rows.
5. Let `Event_Metrics_Public`, `Monthly_Metrics_Public`, and
   `Semester_Metrics_Public` import only their approved staging ranges.
6. Keep `event_metrics_tab` set to `Event_Metrics_Public` in shared settings.
7. Verify all public tabs contain no names, emails, notes, or raw submissions.
8. Keep the public `basic.ics` URL current so the upcoming-events panel can refresh.

The Apps Script example remains available if a future officer needs a more
custom aggregate JSON feed.

Because a URL included in static JavaScript is public, a token stored in this
repository would not secure the endpoint. Only publish non-sensitive aggregate
output.

### Budget health feed

The finance cards use a separate, aggregate-only Google Sheet. The budget
tracker stays private; the Hub never reads its transaction tabs directly.

```text
private annual budget tracker → Budget_Public export → Officer Hub cards
```

Each academic-year configuration contains five finance settings:

- `budgetTrackerUrl`: the private native Google Sheet officers open to manage the budget
- `budgetExportSheetUrl`: the separate read-only spreadsheet exposed to the Hub
- `budgetExportSheetTab`: the aggregate tab name, normally `Budget_Public`
- `bankingUrl`: the official bank sign-in page opened from Finance resources
- `fundraisingUrl`: the fundraising platform sign-in page opened from Finance resources

`Budget_Public` contains only approved aggregate budget information: academic
year, approved income and expenses, pending approval total, planned authority
when it is confirmed, remaining authority, budget-used rate, source timestamp,
export timestamp, unresolved-status aggregate, and planned/actual totals by
approved expense category. The category rows use `category_actual_<slug>` and
`category_planned_<slug>` keys so the Hub can build its spending-mix chart and
category-pacing bars. Use a percentage value for `budget_used_rate` (for
example, `1.25` means 125%) and label it with `display_format` `percent`.

Never publish OSU cash balance, Huntington cash balance, combined cash balance,
account numbers, transaction rows, payees, receipt links, reimbursement notes,
or other identifying financial details. The public export must not substitute a
cash balance for budget authority. `source_updated_at` means the time the
underlying ledger was last refreshed; `updated_at` is only the export refresh
time. The current public export has `updated_at` but no `source_updated_at`;
the Hub shows the feed as connected and notes that the ledger update time is
not published. To verify ledger freshness, the export owner must add a
`source_updated_at` metric row sourced from a real private tracker refresh
timestamp. Do not copy `updated_at` or `NOW()` into that row as a substitute.
If funding allocations are not confirmed, export a clear aggregate status
such as `funding_model_status = Needs confirmation`, not a fabricated zero.

At annual handoff:

1. Make the new annual budget tracker a native Google Sheet and keep it private.
2. Copy the prior `ASME Officer Hub Budget Export` spreadsheet.
3. Update its `IMPORTRANGE` source ID and source-cell references. Map only
   approved aggregate authority/actual fields; do not map account balances.
4. Click **Allow access** once from the export spreadsheet.
5. Verify the export contains aggregate values only, that category actuals
   reconcile to approved expenses (or explicitly disclose an uncategorized
   aggregate), then give the export file
   **Anyone with the link · Viewer** access.
6. Open **Year settings → Finance connections** in the Hub, paste the new
   tracker and export links, confirm the export tab, and publish for everyone.
   Bank and fundraising portal links can also be replaced there if they change.
7. Test the Hub in light and dark mode at desktop and mobile widths.

#### Funding authority confirmation workflow

The budget workbook uses a two-account planning model without exposing either
account's balance to the Hub. Follow this sequence whenever the annual funding
plan is set up or changed:

1. In the private tracker, enter only approved manual inputs in the yellow
   cells. `Funding Setup!B5:D6` holds each account's annual allocation,
   reserve and unpaid commitments (OSU row 5; Huntington row 6).
   `Funding Setup!B8` holds OSU restrictions or `None`. `Category Budgets!B5:C18`
   holds the category allocation for each account. Other cells calculate from
   those inputs and should not be overwritten.
2. Reconcile the category allocations to the approved account authority and
   review the calculated totals in the private tracker. Do not use cash
   balances, transactions, or other private ledger details as a substitute for
   authority.
3. Replace every `Enter dollar amount` prompt with a confirmed amount (zero
   for confirmed unused categories). `Category Budgets!B23:C23` must both
   equal zero. After reviewing the plan, check `Funding Setup!B10`.
   `Funding Setup!B12` returns `Confirmed` only when inputs, reconciliation,
   and review pass. Uncheck B10 before revising a plan. Old `Setup & Lists`
   funding cells and the hidden `Budgets` tab are compatibility outputs,
   not manual inputs.
4. In the separate `Budget_Public` export, publish the aggregate
   `funding_model_status` row alongside the existing totals. Its current source
   is the private tracker status cell through `IMPORTRANGE`; grant the import
   once from the export sheet, not from the Hub. The export automatically
   selects confirmed category totals when B12 is `Confirmed`; otherwise it
   retains the explicitly labeled legacy plan. No formula edits are needed
   for the treasurer to finish setup.
5. Verify the export and then the live Hub. Only the exact text `Confirmed`
   permits the Hub to label a plan as account authority and display the
   authority-used percentage. Every other value—including an empty value,
   `Ready for allocation entry`, `Needs confirmation`, or a legacy label—keeps
   the plan visibly marked as legacy and suppresses that percentage.

This guard is intentional: approved transaction totals may still appear in the
Hub while funding authority is awaiting confirmation, but officers must not
mistake a historical planning amount for approved authority.

The public export is intentionally separate from the attendance Website Export
so its access can be audited or revoked without affecting the points system.

## Data contract

Every configured data URL must return this shape:

```json
{
  "meta": {
    "academicYear": "2026–2027",
    "lastUpdated": "2026-07-27T09:30:00-04:00",
    "isDemo": false
  },
  "kpis": {
    "uniqueAttendees": 186,
    "totalCheckIns": 428,
    "eventsHeld": 17,
    "averageTurnout": 25.2,
    "repeatAttendanceRate": 41,
    "repeatAttendees": 76,
    "highlyEngagedAttendees": 29,
    "engagementGoal": 250
  },
  "attendanceTrend": [
    {
      "label": "Welcome Meeting",
      "shortLabel": "Welcome",
      "date": "2026-08-27",
      "attendance": 54,
      "type": "General Body"
    }
  ],
  "eventTypes": [
    {
      "name": "Industry",
      "count": 168,
      "events": 5,
      "color": "#ba0c2f"
    }
  ],
  "upcomingEvents": [
    {
      "title": "Fall Welcome Meeting",
      "date": "2026-08-27",
      "time": "6:30 PM",
      "location": "Hitchcock Hall 131",
      "type": "General Body",
      "status": "Confirmed"
    }
  ],
  "operations": [
    {
      "severity": "warning",
      "title": "One event needs a location",
      "detail": "The member social is still marked TBD.",
      "actionLabel": "Review events",
      "actionUrl": "https://example.com"
    }
  ]
}
```

Optional arrays may be empty. KPI values should be numbers, and
`repeatAttendanceRate` should be a percentage from 0 to 100.

## Start a new academic year

Use **Transition to New Year** and the [officer guide](docs/officer-transition/README.md). The year choice stays above the checklist controls on every step. Choose **Practice** or **Real handoff**, then **Start checklist**, or select a saved checklist for that year and choose **Continue checklist**. A checklist is one attempt for a year, with its own notes and private links. A name is optional; its identifier, reload and step-jump controls are under the collapsed **Checklist details and advanced controls**. Stored mode values remain `rehearsal` and `production` for compatible backups.

The guide has three areas: **Choose checklist** at the top; the current step's **Follow these tasks** and **Record results** in the middle; and **Saved links and backup tools** at the bottom. The bottom tools belong to the checklist selected at the top. **Saved links** is the single editor for copied-tool and record URLs; Step 2's **Edit saved links** button opens it. **Progress backup and print** saves/restores results and notes. **Current Hub reference** is labeled separately because it opens the chapter's current shared settings.

Ask the President through [asme@osu.edu](mailto:asme@osu.edu) for the filled five-step checklist, named technical maintainer, readable setup receipt and private link-bundle JSON for your year and attempt. Include your incoming role, target year and whether this is Practice or Real handoff. A setup receipt is the maintainer's list of copied files and verified settings. Missing materials stay Blocked; an empty public template or an older bundle does not supply them. The current guide has five steps:

1. **T01 — Confirm access and materials:** select the year and checklist purpose above, record the President as lead, and open the current private checklist and required tools. Practice uses the approved test account; Real handoff requires each incoming holder's own access.
2. **T02 — One-Click Annual Setup:** use an existing bundle and receipt when resuming. For a new bundle, the President supplies the workspace folder, Control Center and approved goal, and designates one operator to use Run Annual Provisioner. Everyone opens that same bundle’s seven links. Installed-script checks belong to the technical maintainer. In the Form, use **Responses → View in Sheets** and compare its workbook and tab with the receipt. Compare the copied files' year and settings with the receipt; Practice settings stay TESTING, inactive and noncurrent. Preserve the receipt for this attempt. See [current status](docs/officer-transition/maintainers/current-implementation.md) for installation and verification limits.
3. **T03 — Export Access & Test Check-in:** in Practice only, use the five fictional submissions and expected scores shown in the guide. Real handoff reviews actual records and dated maintainer readiness evidence; any new fictional test uses a separate Practice bundle. Check that all five arrived in the response tab named in the receipt. The technical maintainer separately inspects the other response tabs in that copied workbook and supplies the result; these checks do not establish that every external system is empty. Use the fictional budget inputs and expected totals, verify suppression and close intake. The maintainer confirms automatic sync and import wiring; real funding and bank reconciliation remain additional Real handoff checks.
4. **T04 — Communications & Calendar:** enter the full year, such as **2027-2028**, in Newsletter Builder and the [Public Events Calendar](https://org.osu.edu/asme/calendar/). Use **Upcoming** in the builder and **Upcoming dates** in the public page's generated list. Follow [the three-file recovery practice](docs/officer-transition/maintainers/recovery-practice.md): Hub progress, separate private links and editable newsletter draft, restored in a separate browser profile. Real handoff also requires approved communications facts and live calendar/public-page checks.
5. **T05 — Activation & Go-Live:** for production require production mode, T01–T04 and all 20 applicable reviews passed plus coordinator approval/current private evidence. A rehearsal can report **GO — private rehearsal complete** after its 16 applicable checks pass, T01–T04 are complete and T05 is skipped with a reason. It remains **NO-GO for production**. Imported production completions reopen for confirmation. Cleanup/handoff never activates the year.

Source review on October 9, 2026 passed 261 Hub tests and source checks. Pages deployment and installed Google source must be verified independently. Historical private 2030–2031 provisioning observations and the retained 2031–2032 Practice GO apply to those copies and dated checks only. They do not certify the 2027–2028 attempt, a new provisioner installation or an approved annual launch. The documented production baseline remains 2026–2027 pending separate approval.

Use **Add a note or evidence** for a short observation, for example: “I opened the folder, but could not edit Points Master. Alex will restore access.” Add a screenshot or record link when a setting, result or approval needs to be compared later. Private record fields take full HTTPS document/folder links supplied by the President or maintainer, not names or email addresses. **Import automation links** accepts the maintainer's annual link-handoff JSON and does not run setup. Practice labels include **Reviewer sign-off record link** and **Recovery notes document link**; approved communications and coordinator launch-approval fields appear only for Real handoff. Private links stay separate from progress exports and printing.

Unsaved link edits stay with their checklist while you switch checklists in the same tab. Choose **Save private link list on this device** before closing or reloading, or **Discard link edits** to reload the saved list. Private-link backups require those edits to be saved or discarded first. Progress export and printing likewise ask you to save or discard pending notes so the backup matches your intended record.

The selected year changes browser preparation, not the current Hub year. Old guide versions 2–8 preserve raw originals and reopen confirmations on migration to Guide 9. The older authenticated annual-save route has its own verification contract and journal. It does not adopt provisioner-created rows or verify the proxy/Config B1 architecture; compare provisioner rows directly against their receipts. Preserve historical rows; activate only through the approved separate decision.

For private practice, choose **Practice** and T02’s **Private mock Control Center** field. Enter the seven actual annual links and optional maintainer-reviewed Apps Script project editor link. **Check saved bundle against receipt** saves this checklist's local draft and offers its private Center for comparison against the setup receipt. Record V07 only after fresh direct readback. The chapter's normal **Compare with Google** still targets its production Center. Mock context is excluded from progress exports and printing.

## Rotate the access phrase

Choose a unique passphrase with at least four randomly chosen words. From an
interactive terminal in the repository, run:

```bash
node scripts/hash-access-phrase.mjs
```

Enter the phrase at the hidden prompt. Replace the entire `access` block in
`assets/js/config.js` with the generated block. The script uses PBKDF2-SHA256
with a fresh 16-byte salt and 600,000 iterations. Keep the phrase out of
command-line arguments, repository files, and commit messages. Share it with
officers through the chapter's existing private process.

Bump the `config.js` asset version in the HTML and service worker, and increment
`SHELL_CACHE`. Verify the new phrase in a fresh browser tab after deployment.
The Hub continues to accept the legacy SHA-256 configuration until the next
rotation. The access screen is a convenience gate, not authentication.

## Install as an app

The published Officer Hub is a progressive web app (PWA). It can open in its
own app window and appear on an officer's home screen or app launcher.

- **Chrome, Edge, and Android:** open the published hub and choose **Install
  officer app** when the button appears. The browser's Install option also
  works.
- **iPhone and iPad:** open the hub in Safari, tap **Share**, and choose **Add
  to Home Screen**.

The service worker caches only the public app shell: HTML, CSS, JavaScript,
self-hosted fonts, logos, and install icons. Live attendance, settings, the
generated calendar snapshot, Google, and SharePoint requests are intentionally
not cached, so current dashboard data still requires a network connection.

The calendar is synchronized server-side by
`.github/workflows/pages.yml`. Once per hour, GitHub Actions reads the current
public year settings, downloads each active Google Calendar iCal feed, and
generates `data/calendar.json` inside the Pages artifact. The browser reads
that same-origin snapshot. If the current-year feed fails, the workflow reuses the
last published snapshot with its original generation timestamp, records the new
check time, and marks Calendar health **STALE**. The workflow fails if it
cannot retrieve a usable snapshot. Hourly runs publish when the calendar
contents or stale status change, or when the published check time is older
than four hours. Calendar health uses this heartbeat and calls for action if
no check has been published for more than 26 hours. Main pushes and manual
dispatches always publish when calendar sync succeeds or recovers.

When changing a cached app-shell file, update its version query in
`index.html`, wherever referenced by an ES-module import or the web manifest,
and in `SHELL_ASSETS` in `sw.js`. Then increment `SHELL_CACHE`. The source
check verifies that the versions agree.

## Publish with GitHub Pages

After the dashboard branch is reviewed and merged:

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Merge changes into `main`, or manually run **Sync calendar and deploy
   Pages** from the Actions tab.
4. Wait for the Pages deployment to finish. The scheduled workflow refreshes
   the calendar at minute 17 of every hour.
5. Test the published URL in a private browser window and on a phone.

## Officer handoff checklist

- Confirm the current academic year in Year Settings.
- Confirm that `Event_Metrics_Public` has no member-level data.
- Update the public export, form, Points Master, and calendar links.
- Rotate the convenience password if needed.
- Verify the refreshed timestamp and all five KPI values.
- Clear or document every warning in the operations queue.
- Confirm all four system-health cards are live or intentionally noted.
- Check one desktop width, one tablet width, and one mobile width.
- Keep this README with the repository when ownership changes.

## Shared chapter resource maintenance

**Tools and resources → Maintain shared chapter links** provides authorized direct Google editing and a fresh read-only resource refresh once a reviewed projection is configured. The local source is connected to the reviewed Control Center **Shared_Resources_Public** A:H projection, with native saved/readback/schema evidence. Final deployment and ordinary-browser edit→refresh→fresh browser→restore remain pending. **Manage my links** remains visibly personal browser storage.

See [shared resource contract and migration map](integrations/apps-script/SHARED_RESOURCES_CONTRACT.md) for all 17 stable IDs, exact reviewed A:H schema, public/private review gates, connection and recovery steps. Six annual actions keep their URL authority in Year Settings. Disable shared entries with explicit FALSE tombstones; deleting rows restores defaults. Failed reads show stale successful data or unconfirmed bundled defaults. A refresh checks the public response only; direct officer edit access and clean-browser live propagation require separate rehearsal. Roles influence presentation and never grant access.

The October 12 student walkthrough resolves setup ownership, Google profile selection, receipt format, Form publishing, five-case scoring and cleanup boundaries: see [student walkthrough](docs/officer-transition/student-walkthrough.md).

### Website stats

The Operations section's Website stats panel shows the chapter website and Career Packet Google Analytics numbers in plain words (last 28 days compared with the 28 days before, with China and Singapore bot traffic left out) and links to the full Looker Studio report. A weekly Apps Script owned by the chapter Google account builds the summary; the Hub only reads it. Until `websiteStats.url` is set in `assets/js/config.js`, the panel says it isn't connected and can preview `data/website-stats-sample.json`. See [Website stats setup](integrations/apps-script/ANALYTICS_SUMMARY.md).

### Social posting health

System health reads the Social Hub's public, allowlisted `data/posting-health.json` on each dashboard load, independently of attendance and budget. It checks the selected academic year and exact calendar feed, keeps missing campaigns, coverage concerns, and unverified Instagram token expiry in Role priorities. System health is reserved for actual failed, overdue or uncertain scheduled publishing and failed, stalled or stopped GitHub Actions. The Pages deployment builds a snapshot of actual dispatcher, calendar and deployment workflow runs. Manual dispatcher previews do not count as scheduled automation. The scheduled Pages heartbeat refreshes the published automation snapshot even when the calendar is unchanged. Unavailable runtime monitoring is reported explicitly. Refresh the Hub to fetch current status.

For upcoming timed calendar events within 14 days, a real campaign must exist once the configured default feed deadline plus two hours has passed. All-day academic notices are excluded. Matching uses calendar occurrence identity or an exact title/start match for manually created campaigns; multiple matches require review. Examples, cancelled campaigns, archived campaigns, and other years never supply publication proof.

Enabled campaign steps within that upcoming window, or ending in the last seven days, require saved platform receipts once due. Instagram requires media ID and publication time; GroupMe bot mode requires its successful send acknowledgement, and native event mode requires an event ID at the current campaign revision. Failed or uncertain writes require reconciliation before retry. Disabled channels are respected. Status labels alone cannot prove publication. This verifies the Social Hub's saved receipts, not later deletions or posts made outside its workflow; officers must reconcile those in Social Hub. LinkedIn and Facebook publishing are outside the current Social Hub scheduler.
