# ASME annual setup

The standalone provisioner creates six folders and five annual template copies, observes the actual Form response tab, configures export pointers and budget dates, and appends exactly one inactive/noncurrent settings row. Repeating a year in the same workspace and Control Center resumes the interrupted run or verifies its existing draft. Practice and production roots keep separate saved runs. A completed retry refuses changed bindings, open intake or LIVE state instead of resetting them.

## Install once before handoff

1. Sign in as `asmeohiostate@gmail.com`. In a separate standalone Apps Script project, install `AnnualProvisioner.gs`, `AnnualReadiness.gs`, `EventSync.gs`, `NightlyTidyUp.gs`, `SanityCheck.gs`, `PracticeSelfTest.gs`, `PracticeRemoval.gs` and `ProvisionerWeb.gs`. Create an HTML file named **ProvisionerPage** with `ProvisionerPage.html`. Use the supplied `appsscript.json.example` manifest. Keep this project separate from the older settings service, which has another `doGet`.
2. Deploy as a web app with **execute as the user accessing the app**, **access only myself**. Open it as the chapter account and authorize the Google services. Use a browser profile signed in only to the chapter account; Google documents that multiple simultaneous Google sign-ins are unsupported for Apps Script web apps (https://developers.google.com/apps-script/guides/support/troubleshooting).
3. In Annual Setup, choose **Real handoff** or **Practice**, then open **Change saved workspace — President**. Enter the private folder, settings sheet, approved member goal and optional calendar feed. Choose **Save workspace**. Set up the other purpose separately with its own folder and settings sheet. Practice uses a copy of the settings sheet.
4. Put the app's verified `/exec` URL in `ASME_HUB_CONFIG.annualProvisioner.url`, separate from `annualSettingsSave.url`. Step 2 then offers **Open Annual Setup — manual fallback** under its help. Enable the connected sign-in route separately with [HUB_API_SETUP.md](HUB_API_SETUP.md).
5. For optional Practice cleanup and legacy menu compatibility, install `EventSync.gs`, `SanityCheck.gs` and **TestCleanup.gs** in the Points template's bound project before handoff. Routine new-year connection checks and automatic event updates run from the standalone project and do not require copied-menu consent. Preserve existing scoring handlers and reconcile any existing `onOpen` into one menu handler. The bound project needs the supplied OAuth scopes; only the standalone project needs the `webapp` manifest entry. Annual copies inherit the bound files. Reload a copy to see **ASME Tools**.

For an already installed project, follow [How to install this update](../../../docs/officer-transition/maintainers/separate-workspaces-update.md#how-to-install-this-update).

The editor routes `provisionReviewedAnnualYear('2027-2028')` and `provision2027_2028()` work when only one workspace is saved. With both saved, use Annual Setup or supply the purpose explicitly, for example `provisionReviewedAnnualYear('2027-2028', 'rehearsal')`.

For checklist backups, also add **TransitionBackups.gs** to the same project. See [How to install Google checklist backups](../../../docs/officer-transition/maintainers/google-checklist-backups.md#how-to-install-this-update).

## Five officer steps

Use the [student walkthrough](../../../docs/officer-transition/student-walkthrough.md) as the primary officer guide. **Real handoff has 20 reviews; Practice has 16.** Complete source cleanup, configuration, authorization and deployment before handoff. Routine officers use the connected Hub actions; they do not install scripts in each annual copy.

1. **Choose your year:** select year/purpose and confirm shared workspace, approved account and help contact. Annual Setup access is checked in Step 2.
2. **Prepare this year’s files:** choose **Sign in with chapter Google account**, confirm the approved goal and separate Real/Practice workspace purpose, then **Create or reopen this year’s files**. The Hub saves all seven links automatically; teammates reuse those files. Main file buttons are under **Open files for review**, with the full list under **Help and recovery → All saved files and reference links**. If connected setup is unavailable, the external **Manual fallback** requires the approved single-account ASME profile and **Copy setup results → Paste setup results → Save setup results**. Downloads and detailed settings are optional backup/comparison tools. Compare actual destinations/settings with the summary and the Hub connection results; saving links does not pass reviews.
3. **Check attendance and finances:** Real handoff reviews actual data, approvals, reconciliation and readiness evidence. Practice uses isolated copies for the guide’s five fictional cases and budget inputs; never enter these in Real files.
4. **Check calendar and messages:** Real handoff reviews approved events/drafts. Practice uses fictional previews and an unsent MOCK issue. Keep progress, private links and editable newsletter as separate backups; verify assigned recovery with the three-file guide.
5. **Real — Approve and start the year:** only after required reviews, incoming acceptance and launch approval, the authorized owner sets verified new-row active/current TRUE and Points Config!B5 LIVE at the approved time; sets the previous year’s is_current FALSE preserving records; rechecks Hub, website, Form and newsletter. **Practice — Close and review your practice run:** keep TESTING, closed intake/events and inactive/noncurrent settings; record activation Skipped — Rehearsal only, reviewed retention/cleanup and the recorded practice result.

## Managed annual connections and event updates

[Google documents](https://developers.google.com/apps-script/api/how-tos/execute#limitations) that the execution API cannot create triggers. The Hub checks through the read-only API; its Connect and confirmed Stop buttons use a minimal embedded Google page, where `google.script.run` performs trigger changes. The chapter-only full setup page remains a fallback.

After create/reopen, choose Hub **Check connections**, then **Connect automatic event updates** in the Hub. A matching fresh report binds the action to the checked year, purpose, run key and configuration revision. A nonce-bound, origin-checked embedded Google page performs the trigger change through `google.script.run` and returns a validated report to the Hub. It never changes triggers on URL load. **Google sign-in or connection help → Open Google setup** remains available if Google blocks embedded sign-in. The Hub API cannot create triggers. Open the two exports and choose Google’s **Allow access** only for their matching annual source when requested, wait for calculation, then check connections again. Routine Real handoff does not require fictional scoring inputs or an expert certificate.

`checkAnnualReadiness` reads the saved annual identities, eight nonmanual Points structure checks, the reviewed six/35 import-cell map and matching Config pointers, error-free output headers, and the recorded managed trigger. On the Google-hosted page only, `enableAnnualEventUpdates` performs initial sync and installs one standalone `asmeAnnualEventsEdited` trigger for this workbook. Its **installed** state is separate from **observed** delivery after an actual Google Sheets Events edit. Neither operation opens intake, changes scoring inputs, publishes or launches the year. The report’s `ready` result is limited to connections/structure; it does not certify every source input, scoring formula, financial balance, public fields or officer approval.

The read-only API check and the Google-hosted connection/update actions accept the saved `{year, mode, expectedConfigRevision, expectedRunKey}` identity. Before stopping, the Hub first requests a read-only check with `action: "stop"`; its `readScope: "retirement"` is distinct from normal `readScope: "staging"`, allowing historical LIVE output while requiring the closed noncurrent identity. The server checks chapter ownership, private sharing, saved file identities and the matching annual run. Keep saved properties and run records intact when deploying an update. Step 5 offers retirement checks and an explicit stop confirmation in the Hub. The Google-hosted `stopAnnualEventUpdates` action additionally requires `confirmStop: true`, a closed Form and a noncurrent year; it removes only that run’s recorded trigger UID. A quota error asks officers to retire an eligible old connection explicitly; it never deletes arbitrary triggers. Other bound projects’ and other accounts’ triggers remain outside this report’s visibility.

The chapter can also set up auto-close past events next to **Connect automatic event updates** in the Hub. See the [President’s install and use instructions](../../../docs/officer-transition/maintainers/nightly-tidy-up/README.md).

## Clear Test Data

The menu previews the sheet-row and Form-response counts and asks the operator to confirm removal. If both counts are zero, it instead reports that there is no test attendance to clear, without a removal confirmation or a new backup. All safety checks still run first. It requires TESTING, closed intake, closed event checkboxes and the exact annual Form/destination/response-tab binding. Every nonempty source row and every Form response must reference an event whose ID or name starts with `MOCK`. Mixed real/unmarked attendance, unknown events, formulas in raw input, wrong destinations and changed previews stop cleanup before removal.

The action archives raw rows, Form response IDs/timestamps/email/answers and metadata in `_Test_Backup_…`, verifies the backup by reading it back, and rechecks the unchanged source before clearing. It deletes only the reviewed Form response IDs, rechecks the sheet and closed TESTING state, then clears only A:L beneath the response header. An unexpected response or changed sheet stops cleanup; the verified backup remains available. Roster, Point Log and proxy formulas are preserved. Event definitions, adjustments and budget inputs retain their own review/cleanup procedure. Intake remains closed and Points TESTING.

Archived JSON dates use `{ "type": "date", "value": "…ISO timestamp…" }` for spreadsheet reconstruction. The archive preserves evidence; **original Google Form response IDs cannot be restored**. Keep the backup private until its retention decision. If cleanup stops after backup, inspect both stores and the archive before retrying. Repeating cleanup after all test attendance has been removed creates no additional archive.

## Template architecture

The canonical Points template requires a protected `_Raw_Ingest` query reading Config B7, with Roster/Point Log using stable proxy references. All six Points and 35 Budget import formulas read Config B1. The chapter Budget template's actual Huntington opening balance is **Setup & Lists B7**, and its ledger columns differ from the illustrative specification. Preserve the previously verified chapter formula rather than applying the example's B6/column mapping.

Source delivery, Google installation and web deployment are separate. Verify installed source, provision an isolated set of annual files, retry without duplicates, resolve imports, observe an automatic event edit, run pre-flight and exercise cleanup before intended production use.

## Student rehearsal instructions

Use [the student walkthrough](../../../docs/officer-transition/student-walkthrough.md) for the exact order, five cases, expected results and stop conditions. Connected setup saves all seven links automatically; the manual fallback uses **Copy setup results**, then **Paste setup results → Save setup results** in Step 2. The readable detailed summary supplies expected comparisons; it does not certify fresh Google values. **Download private links backup** is an optional later backup. Google Form copies may need **Publish** before testing; restrict responders to approved testers first. Publishing and accepting responses are separate controls. After testing, close acceptance even if the Form remains published.

## Saved workspace and annual questions

The private setup app receives only year and purpose in its URL. It reads the previous-year goal from its configured settings sheet, or the saved setup for an existing year. The annual goal is used for that year without changing the chapter default. It checks the loaded configuration identity and revision before writes and again under its script lock; another tab’s changes require reloading.

The saved Practice and Real handoff configurations are private project settings. The update copies a previously labeled workspace into the corresponding setting and keeps its saved runs. If the old workspace had no purpose, the President can save the Practice settings explicitly or configure a separate reviewed Real handoff workspace. Practice files keep their original purpose.


### Run setup inside Hub Step 2

The Hub can call these existing guarded functions directly through Google OAuth and an API executable deployment. See [HUB_API_SETUP.md](HUB_API_SETUP.md) for the one-time chapter configuration and acceptance checks. Until that configuration is completed, the private setup page remains the manual fallback.

### Embedded control deployment

Deploy `EmbeddedAnnualControls.html` and the updated `ProvisionerWeb.gs` together before releasing the Hub bridge. Only the minimal `embed=hub` page permits framing; the full setup/configuration page retains its default frame protection. The bridge requires the live Hub origin, a new 256-bit nonce, the actual embedded frame ancestry, and matching annual bindings before sending a single explicit action. Tokens are not passed to the frame or saved. Google authentication or Sheets import approvals can still require Google UI; blocked framing fails with a manual fallback, never a claimed success. Saving source alone does not update the web deployment. Test the live frame path in the chapter browser profile before claiming native Google integration passed.

### Practice self-test

Deploy `PracticeSelfTest.gs` and `EmbeddedSelfTest.html` with the transition script. The Practice-only page (`embed=selftest`) reads the saved Practice workspace and the current status on load. The live Hub sends a nonce-bound request for each start. Only one launch request can be in flight per frame. The Hub remembers the public run ID for that checklist attempt on the device, including across a reload. After all 15 checks and cleanup pass, it fills unanswered V03, V04, V24 and V26 once. The internal job token stays in Apps Script.

The budget phase uses the marked copy of the Budget Tracker in the test folder. It writes reviewed input ranges in Setup & Lists, Funding Setup, Category Budgets and Transactions, leaving the calculated Semester and Signed Cash Flow columns intact. Fixed MOCK descriptions let a retry recognize partially written rows. In a later execution, it reads Dashboard E5/G5/I5 for approved cash, projected cash and pending expenses, Funding Setup B12/B14/B15 for review status, plan and remaining amount, and Category Budgets B23:C23 for unallocated funds. The readiness phase checks the export source pointers. Officers check the export results in their own Practice files after granting import access.

Cleanup runs in its own scheduled execution and verifies the marked test folder in Trash. The watchdog covers interrupted executions. The launcher requires three free trigger slots and refuses to start with more than 17 project triggers.

## Remove a practice run

Install `PracticeRemoval.gs` together with the matching `EmbeddedAnnualControls.html`, `PracticeSelfTest.gs` and `AnnualProvisioner.gs`, then deploy a new Web app version before releasing the Hub button. The frame reports that removal is available; an older deployment makes the Hub stop without sending anything.

`removePracticeRun` holds the script lock and checks the saved run, every file, the settings row and the protected chapter files before its first change. It matches files by saved ID and stops if the folder holds anything setup did not create. It also accepts a folder that is already in Trash or permanently deleted. The run record is deleted last, so an interrupted removal can be repeated. Do not add `removePracticeRun` to the Hub API allowlist: like other trigger changes, it runs only through the Google-hosted frame.
