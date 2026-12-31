// Canonical mode-specific instructions. Review IDs, applicability and prerequisites remain stable.
// The UI expands event-date tokens from the checklist’s validated academic year.
export const TRANSITION_STEPS = [
  {
    "id": "T01",
    "roles": [
      "president",
      "secretary"
    ],
    "needs": [],
    "title": "Choose your year",
    "productionTitle": "Choose your year",
    "quickStart": "Start this Practice checklist, then sign in with the chapter account and confirm the private Practice workspace.",
    "productionQuickStart": "Start this Real handoff checklist, then use the chapter account and officer workspace.",
    "instructions": [
      "Choose your year and Practice, then Check access. Confirm the chapter account and private Practice folder, then Continue to file setup. Help, notes and saved progress contains other saved attempts. Practice keeps your results separate from the real handoff.",
      "Use the chapter account and separate private Practice folder and copied Control Center shown for this workspace. Record who is running Practice and where its backups will be kept.",
      "Open the approved private workspace with that account. Missing workspace approval or permission stays Blocked; give the President the URL and access problem.",
      "Annual Setup access is checked in Step 2, where its link and account warning appear. Step 2 creates or reopens the practice files; Step 3 checks that the saved links open with the chapter account."
    ],
    "productionInstructions": [
      "Choose your year and Real handoff, then Check access. Confirm the chapter account and officer folder, then Continue to file setup. Help, notes and saved progress contains other saved attempts.",
      "Use asmeohiostate@gmail.com for the chapter-owned Google files and your approved OSU login for Microsoft/shared university resources where needed. Keep the handoff responsibilities and backup locations in the private checklist. Check routine access by signing in with that account and opening the required links.",
      "Open the shared officer workspace using the approved account. Missing workspace approval or permission stays Blocked; give the President the URL and access problem. Annual Setup access is checked in Step 2, where its link and account warning appear.",
      "Step 2 creates or reopens the annual files; Step 3 checks access to them. Keep outgoing officers’ access until the incoming team accepts the handoff."
    ],
    "check": "Record each actual observation and approval separately below. Missing evidence stays unverified; assign its owner in the private checklist.",
    "productionCheck": "Record what you checked and what happened. Sign in with the chapter account for access; errors or missing approvals stay Blocked with the next action recorded."
  },
  {
    "id": "T02",
    "roles": [
      "president",
      "secretary",
      "treasurer"
    ],
    "needs": [
      "T01"
    ],
    "resource": "templates",
    "templateActions": [
      "pointsMaster",
      "attendanceForm",
      "pointsExport",
      "budgetTracker",
      "budgetExport"
    ],
    "title": "Prepare this year’s files",
    "productionTitle": "Prepare this year’s files",
    "quickStart": "Use Sign in with chapter Google account, check the approved workspace and goal, then Create or reopen this year’s files. The Hub saves the seven links automatically. If connected setup is unavailable, use the manual fallback below.",
    "productionQuickStart": "Use Sign in with chapter Google account, check the approved workspace and goal, then Create or reopen this year’s files. The Hub saves the seven links automatically. If connected setup is unavailable, use the manual fallback below.",
    "instructions": [
      "Choose Sign in with chapter Google account below and select the approved chapter account in Google’s sign-in window. Confirm the selected year from Step 1. If sign-in is unavailable, follow the manual fallback instructions below.",
      "Check that Workspace says Practice. Open the approved annual workspace folder and Control Center links; they must be the separate private practice folder and copied settings spreadsheet. Missing approval, permission or a matching workspace stays Blocked for the President.",
      "For a new Practice year, set Member goal for this year with the agreed fictional goal. For an existing year, the original saved goal is preserved; ask the President to review any change.",
      "Choose Create or reopen this year’s files and keep the Hub open. One designated operator handles setup; everyone else reuses the same files. If setup stops or authorization expires, sign in again and reopen the same year and workspace to resume. Preserve existing records.",
      "After a successful connected setup, confirm the Hub reports all seven links saved in this checklist. Open Optional backup and detailed settings for the setup summary. Saving links does not pass any review or verify access, clean sources or readiness.",
      "If connected setup is unavailable or not configured, use the external manual fallback. First choose Chrome’s ASME profile; asmeohiostate@gmail.com must be the only Google account signed in to that profile. Ask the President for help if another account is listed. This profile requirement applies to the external setup page.",
      "Under More help for this step, choose Open Annual Setup — manual fallback. Verify the same year, workspace purpose and goal, then create or reopen the files. Choose Copy setup results there. Return here, expand Manual fallback: open Annual Setup and paste results, paste into the Paste setup results box and choose Save setup results. Downloads are optional.",
      "Open each saved link and check the copy’s year. Use the Step 2 comparison aid below to inspect the actual Form destination and response tab, Points Config, copied Control Center row and Budget dates against the setup summary. Record all four reviews manually from your observations of the actual files.",
      "Inspect the Practice inputs for unexplained old/test records and both exports for unresolved import errors. Keep Points TESTING, Form intake closed and copied settings inactive/noncurrent until Step 3 opens the approved private test window."
    ],
    "productionInstructions": [
      "Choose Sign in with chapter Google account below and select the approved chapter account in Google’s sign-in window. Confirm the selected year from Step 1. If sign-in is unavailable, follow the manual fallback instructions below.",
      "Check that Workspace says Real handoff. Open the approved annual workspace folder and Control Center links. If the workspace says Practice, lacks confirmation or lacks permission, record Blocked and ask the President.",
      "For a new year, set Member goal for this year using the President’s approved goal. The suggested goal needs approval. For an existing year, the original saved goal is preserved; ask the President to review any change.",
      "Choose Create or reopen this year’s files and keep the Hub open. One designated operator handles setup; everyone else reuses the same files. If setup stops or authorization expires, sign in again and reopen the same year and workspace to resume. Preserve existing records.",
      "After a successful connected setup, confirm the Hub reports all seven links saved in this checklist. Open Optional backup and detailed settings for the setup summary. Saving links does not pass any review or verify access, clean sources or readiness.",
      "If connected setup is unavailable or not configured, use the external manual fallback. First choose Chrome’s ASME profile; asmeohiostate@gmail.com must be the only Google account signed in to that profile. Ask the President for help if another account is listed. This profile requirement applies to the external setup page.",
      "Under More help for this step, choose Open Annual Setup — manual fallback. Verify the same year, workspace purpose and goal, then create or reopen the files. Choose Copy setup results there. Return here, expand Manual fallback: open Annual Setup and paste results, paste into the Paste setup results box and choose Save setup results. Downloads are optional.",
      "Open each saved link and check the year. Use the Step 2 comparison aid below to inspect the actual Form destination and response tab, Points Config, Control Center row and Budget dates against the setup summary. Record all four reviews manually from your observations of the actual files.",
      "Keep intake closed and the year inactive/noncurrent until Step 5 approval. Inspect the copied inputs for unexplained old or test records, check both exports for resolved imports, and verify event updates in Step 3. Reopening existing files never authorizes clearing their records."
    ],
    "check": "Record each actual observation and approval separately below. Missing evidence stays unverified; assign its owner in the private checklist.",
    "productionCheck": "Record what you checked and what happened. Sign in with the chapter account for access; errors or missing approvals stay Blocked with the next action recorded."
  },
  {
    "id": "T03",
    "roles": [
      "secretary",
      "treasurer",
      "webmaster"
    ],
    "needs": [
      "T02"
    ],
    "title": "Check attendance and finances",
    "productionTitle": "Check attendance and finances",
    "quickStart": "In the isolated Practice copies, check the five fictional submissions and budget exercise, inspect export suppression, close intake and events, and record actual results.",
    "productionQuickStart": "Review real events, approved finances and both exports. Check the saved links using chapter sign-in and record actual results before launch.",
    "instructions": [
      "Use only the isolated Practice copies. Open copied Points Master → README and edit the yellow inputs. In Events, enter B event_name, C event_date and F event_type: MOCK Fall / {fallEventDate} / General Body Meeting → 5 points; MOCK Spring / {springEventDate} / Technical Workshop → 8 points. Event type determines calculated points.",
      "Preserve Events A event_id, D term, E academic_year and G points. Wait for those automatic values. During the approved private test window, set both events’ H scoring_active and I form_open to TRUE.",
      "In the Hub, choose Check connections, then Connect automatic event updates, and check again. Confirm each MOCK event appears once in the copied Form. Edit a MOCK event name in Google Sheets while retaining MOCK, and confirm the Form choice updates. Check connections again to record observed delivery; Connected alone does not prove an edit was delivered.",
      "In the copied Form, choose Publish. Before confirming, use Manage next to Responders: if anyone with the link can respond, choose Remove Link so only approved testers can. Publish, then enable Accepting responses and verify the respondent link shows the questions. Keep this mock link private.",
      "Submit the five cases below. name.number means the OSU username-style identifier: A = rehearsala.999 and B = rehearsalb.999. Reuse each member’s exact identifier. For “Is this your first submission this academic year?”, choose the table’s Yes or No; complete every required profile field in the Yes cases using fictional details.",
      "Check Point Log, Member Totals and Review Queue. Scores must be 5/0/8/0/8; annual totals A = 13, B = 8; with Fall selected, term totals A = 5, B = 0. Duplicate and missing-profile exceptions remain visible and OPEN. B’s later profile does not by itself prove the earlier exception resolved.",
      "In the response tab named by the summary, find all five fictional submissions by timestamp, identifier and MOCK event. Inspect every other response tab visible in this copied workbook and confirm these submissions are absent; check View → Hidden sheets as well as the bottom tab list for response tabs. Record arrival and other-tab inspection separately.",
      "Close Accepting responses and set both Events I form_open cells FALSE in Google Sheets. Wait for automatic updates, then reopen the Form editor to confirm those choices were removed. Check the respondent link is no longer accepting responses.",
      "Open both copied exports with the approved account and allow only the matching private source connections in the summary. If an import still errors after you allow the matching source and reload, record its error and leave the check Blocked; keep the workbooks private.",
      "In copied Points Master → Config!B5, verify TESTING. Open copied Points Export → Leaderboard_Public: headers may remain, but member rows must be hidden. Set Master Config!B5 to PAUSED and inspect Leaderboard_Public again. Restore B5 to TESTING and confirm it. Other approved aggregate/status tabs may contain data; public-field approval is separate.",
      "For the budget exercise, use a clean isolated copy or inventory prior entries. Open Budget Tracker → Start Here for yellow inputs. In Funding Setup, set B5:D5 = 100,0,0; B6:D6 = 0,0,0; B8 = “None — MOCK rehearsal only”.",
      "In Category Budgets, set B5 = 100 and all other B5:C18 cells to zero. Check B23:C23 = 0,0. Record a fictional funding review in Funding Setup B10; this is not real funding approval. Setup & Lists B7 is Huntington’s opening balance, not an allocation input; preserve existing balances and formulas.",
      "In Transactions, enter three dated MOCK rows within the selected academic year, all for the same OSU Bank Account: Income 100 Approved; Expense 20 Approved; Expense 10 Pending Approval. Preserve calculated Semester and Signed Cash Flow.",
      "With a zero opening baseline, compare Budget Tracker and Budget Export separately: ledger (approved cash balance) 80; projected ledger after pending expense 70; pending expense 10; approved spending-plan remaining 80. Existing opening balances change these expectations. The legacy category-plan table may use a different source; check its source label and do not treat a dash as zero approved allocation.",
      "Choose Check connections in the Hub and save the actual result. It checks annual identities, eight Points structure checks, export connections and the managed update connection. It does not certify all source inputs, scoring, funding or public sharing. Record the five Practice submissions separately."
    ],
    "productionInstructions": [
      "Open Points Master → README. Add this year’s actual events using the approved input cells. Confirm event dates, categories and points.",
      "In the Hub, choose Check connections, then Connect automatic event updates, and check again. This uses the already authorized chapter setup project. After a normal approved event edit in Google Sheets, reopen the Form to compare its choices and check connections again. Connected means installed; observed delivery means a successful edit was recorded. Leave formula tabs alone and keep intake closed if updating errors.",
      "In the Form editor verify the approved event choices and respondent access settings. Keep intake closed until the President approves opening it.",
      "A deliberately staged unpublished Form is acceptable now; have the authorized operator verify publication and respondent access before approved collection. Use Form editor → Responses → View in Sheets to check this year’s destination and compare the summary with Points Config B7/B16. Officers are not required to submit fictional member cases.",
      "Open Budget Tracker → Start Here. Enter approved opening balances, funding and category plans in the indicated input cells.",
      "Record real approvals and reconcile the ledger to the dated bank evidence with the Treasurer. Do not enter fictional 100/20/10 transactions.",
      "Open Points Export and Budget Export. If Google shows an import error, select it and choose Allow access only for the matching annual source, then wait and choose Check connections again. Compare output with the approved source data; record persistent errors. Confirm non-live Points output contains no member rows and obtain approval for the exact public fields separately. The structure report checks current output, not populated scoring or public sharing; never publish private sheets."
    ],
    "check": "Record each actual observation and approval separately below. Missing evidence stays unverified; assign its owner in the private checklist.",
    "productionCheck": "Record what you checked and what happened. Sign in with the chapter account for access; errors or missing approvals stay Blocked with the next action recorded."
  },
  {
    "id": "T04",
    "roles": [
      "president",
      "webmaster",
      "social_chair"
    ],
    "needs": [
      "T02"
    ],
    "title": "Check calendar and messages",
    "productionTitle": "Check calendar and messages",
    "quickStart": "Check and remove the Newsletter Builder’s local fictional preview, inspect the live public calendar, review an unsent MOCK newsletter, and verify three private backups in a separate recovery profile.",
    "productionQuickStart": "Compare approved events, review the editable newsletter and website draft, then save and restore the three private backups.",
    "instructions": [
      "Open Newsletter Builder → Plan → Calendar → More filters & tools. Enter the full academic year selected in this checklist and choose Load fictional Fall/Spring. Confirm both semesters and FICTIONAL REHEARSAL. These events stay local and create no Google events or invitations.",
      "Check the Public Events Calendar on desktop and phone as a live chapter display: inspect its upcoming event cards and embedded Google calendar, and record any missing or mismatched approved events. It has no fictional preview controls. In Newsletter Builder choose Remove fictional events, then Upcoming. That clears the calendar list only: if you imported a fictional event, also open Write → Events and choose Actions → Remove on it. Confirm the fictional label is gone and the real events return; use Refresh events and record any error.",
      "Before changing an existing newsletter, choose gear icon → Saved & layouts → Export Draft .json and preserve it privately. Use a clearly labeled MOCK issue. Use Plan → Subject & dates for Email Subject Line and Preheader Text (preview line in inbox), Write → Quick links, gear icon → Design for the footer and address, and Write → Announcement → Author Attribution for the officer signature. Review Desktop and Mobile previews; keep the draft unsent.",
      "Keep three private backups: newsletter draft, Hub progress, and private links. Use Saved links and backup tools → Progress backup and print for progress; use Saved links for Download private links backup. Compare each downloaded file with the working screens using the recovery guide below.",
      "In a separate browser profile, restore the three backups and compare the restored checklist, seven links and newsletter content. Preserve the original profile and any existing recovery-profile work before imports. Record observed results and limits; downloads alone do not prove restoration."
    ],
    "productionInstructions": [
      "Open the chapter calendar and check actual approved events: title, date, time, time zone and location. Compare the same events in the Hub, public Events Calendar and Newsletter Builder. Refresh chapter data, record the time and resolve mismatches.",
      "Before editing an existing newsletter, choose gear icon → Saved & layouts → Export Draft .json and keep an untouched private backup.",
      "In Newsletter Builder → Plan → Subject & dates, edit Email Subject Line and Preheader Text (preview line in inbox). Use Write → Quick links for annual links, gear icon → Design → Email footer for the organization name and mailing address, and Write → Announcement for the issue text and officer signature. Review Desktop and Mobile previews and save the editable draft for approval.",
      "Ask the President for approved sender, reply-to, complete mailing address and dated public facts. Verify sender/reply-to and the sending-service route with its owner. Missing facts or approval stays Blocked; obtain content-owner approval before sending.",
      "For website changes, the authorized Webmaster opens WordPress login → Pages → Leadership or the intended page. Preserve the current content, apply the approved draft, choose Save Draft, reload and Preview. Follow the page map in More help for annual links on other pages. Obtain content-owner approval before publishing.",
      "Keep three private backups: editable newsletter draft, Hub progress and private links. Use Saved links and backup tools → Progress backup and print for progress; use Saved links for Download private links backup. Compare downloads with the working screens. Follow the recovery guide to restore the files in a separate browser profile and compare year, links, saved notes and newsletter content. Preserve the working profile; downloads alone do not prove restoration."
    ],
    "check": "Record each actual observation and approval separately below. Missing evidence stays unverified; assign its owner in the private checklist.",
    "productionCheck": "Record what you checked and what happened. Sign in with the chapter account for access; errors or missing approvals stay Blocked with the next action recorded."
  },
  {
    "id": "T05",
    "roles": [
      "president",
      "secretary",
      "treasurer",
      "webmaster"
    ],
    "needs": [
      "T01",
      "T02",
      "T03",
      "T04"
    ],
    "launch": true,
    "title": "Close and review your practice run",
    "productionTitle": "Approve and start the year",
    "quickStart": "Close intake and events, keep Points TESTING and settings inactive/noncurrent, record cleanup or private retention and your practice results, then choose Finish practice.",
    "productionQuickStart": "After required reviews, incoming acceptance and recorded launch approval, the authorized settings owner activates the verified new year, sets the previous year’s is_current to FALSE, checks the Hub, sets Points LIVE, rechecks the website, Form and newsletter, then opens check-in.",
    "instructions": [
      "Before cleanup, close Form intake and set every Events form_open checkbox FALSE. For optional Practice cleanup, the copied ASME Tools → Clear Test Data action can request its own Google consent and previews and backs up MOCK attendance before removal; it does not remove event definitions, adjustments or budget entries. Review those separately. If the menu is absent, reload once; older copies may not support this cleanup action. Keep their data and record that limitation. Never clear formula tabs.",
      "Keep copied Points Master Config!B5 TESTING and the copied year is_active=FALSE and is_current=FALSE. Open the private cleanup checklist. Its owner inventories submissions, events, adjustments and budget inputs, records approved retain/remove decisions, and lists checks to repeat. Missing owner or approval stays Blocked; retain isolated evidence.",
      "Account separately for Form responses and raw sheet entries. Match originals by timestamp, fictional identity and event, never proxy source_row alone. Preserve OPEN exception evidence before approved cleanup, then recheck the derived queue and safe settings. Retained test evidence stays private and separate from production.",
      "Export and compare the progress record, separate private-links backup and newsletter draft. Record your practice result, date and limits in the private checklist, including cleanup/retention and recovery results.",
      "Choose Finish practice after all practice steps and checks pass. This records the activation skip with the reason Practice only — no launch; cleanup and practice results still require their own observations. Practice (rehearsal) acceptance does not authorize a real launch."
    ],
    "productionInstructions": [
      "Ask the President to review access, annual settings, attendance, finances and communications. Record unresolved items as Blocked. Preserve prior-year records and approved access; inventory any inherited test data and record its retain/remove decision before launch. If any item is missing, assign its owner and deadline in the shared checklist.",
      "Obtain the coordinator’s dated launch approval and rollback plan, including who restores the previous settings if a consumer fails. The checklist records review; it does not change Google or activate the year.",
      "At the approved time, the authorized settings owner follows Switch on the new year in order: set the new year’s actual Control Center row is_active=TRUE and is_current=TRUE, set the previous year’s is_current to FALSE, and check the Hub. Then set the verified real Points Master Config!B5 to LIVE. Preserve prior-year records. Reopen the Hub, website, Form and newsletter and confirm each uses the correct year and approved public data. Check the approved Form intake state last, opening check-in only when approved; follow the recorded rollback plan if a consumer fails.",
      "Record incoming officer acceptance separately from activation. The team may accept custody with named open tasks and deadlines; that decision does not authorize launch while required reviews remain unfinished. Keep outgoing access until acceptance is recorded, then have the President arrange the approved access changes."
    ],
    "check": "Record each actual observation and approval separately below. Missing evidence stays unverified; assign its owner in the private checklist.",
    "productionCheck": "Record what you checked and what happened. Sign in with the chapter account for access; errors or missing approvals stay Blocked with the next action recorded."
  }
];
// Keep the action fallback aligned with the explicit Practice tasks.
for (const step of TRANSITION_STEPS) step.action = step.instructions.join(" ");

export const TRANSITION_CHECKS = [
  {
    "id": "V01",
    "step": "T02",
    "title": "Are the copied inputs accounted for and their source imports working?",
    "modes": [
      "rehearsal",
      "production"
    ],
    "productionTitle": "Do this year’s copied files contain the intended inputs with no unexplained old/test data or unresolved import errors?"
  },
  {
    "id": "V02",
    "step": "T02",
    "title": "Does the Form send responses to this year’s workbook and actual tab?",
    "modes": [
      "rehearsal",
      "production"
    ]
  },
  {
    "id": "V03",
    "step": "T03",
    "title": "Do the five responses appear only in the configured response tab of the copied workbook?",
    "modes": [
      "rehearsal"
    ]
  },
  {
    "id": "V04",
    "step": "T03",
    "title": "Did tests earn the expected points and totals with visible exceptions?",
    "modes": [
      "rehearsal"
    ]
  },
  {
    "id": "V05",
    "step": "T03",
    "title": "Does the Points Export hide member names until Points is LIVE?",
    "modes": [
      "production"
    ],
    "productionTitle": "Is the Points Export still empty of member names?"
  },
  {
    "id": "V06",
    "step": "T03",
    "title": "Do budget balances and approved funding match the private ledger?",
    "modes": [
      "production"
    ],
    "productionTitle": "Do Budget Tracker and Budget Export match the private ledger and approved funding amounts?"
  },
  {
    "id": "V07",
    "step": "T02",
    "title": "Does a fresh Google read match the inactive/noncurrent draft settings?",
    "modes": [
      "rehearsal",
      "production"
    ],
    "productionTitle": "Does this year’s inactive Control Center row match the setup summary?"
  },
  {
    "id": "V08",
    "step": "T04",
    "title": "Do calendars show correct current events in every tool?",
    "modes": [
      "production"
    ],
    "productionTitle": "Do event names, dates, times and locations match in the Hub, website and newsletter?"
  },
  {
    "id": "V09",
    "step": "T04",
    "title": "Do approved public pages and links work on desktop and phone?",
    "modes": [
      "production"
    ]
  },
  {
    "id": "V10",
    "step": "T03",
    "title": "Can incoming officers open their required tools after chapter sign-in?",
    "rehearsalTitle": "Can you open every copied tool after chapter sign-in?",
    "modes": [
      "rehearsal",
      "production"
    ]
  },
  {
    "id": "V11",
    "step": "T03",
    "title": "Has the owner approved the exact public fields, separately from suppression?",
    "modes": [
      "production"
    ]
  },
  {
    "id": "V12",
    "step": "T03",
    "title": "Is real funding authority approved with dated private evidence?",
    "modes": [
      "production"
    ]
  },
  {
    "id": "V13",
    "step": "T03",
    "title": "Are ledger balances reconciled to dated bank statements?",
    "modes": [
      "production"
    ]
  },
  {
    // Earlier guides used V14 for a second calendar question, now part of V08.
    // Google backups accept V01–V26 only, so this reuses the number; guide 15
    // migration keeps the old answer from counting here.
    "id": "V14",
    "step": "T05",
    "title": "Can the new officers sign in to every chapter account?",
    "modes": [
      "production"
    ]
  },
  {
    "id": "V15",
    "step": "T04",
    "title": "Are sender, reply-to, mailing address and dated public facts approved, with the sending-service route verified?",
    "modes": [
      "production"
    ]
  },
  {
    "id": "V16",
    "step": "T05",
    "title": "Has the cleanup owner accounted for every retained or removed test item and rechecked safe settings?",
    "modes": [
      "rehearsal",
      "production"
    ],
    "productionTitle": "Have prior-year records, inherited test data and approved access changes been accounted for before launch?"
  },
  {
    "id": "V17",
    "step": "T05",
    "title": "Has incoming acceptance been recorded independently of activation?",
    "rehearsalTitle": "Have you recorded the practice result and its limits?",
    "modes": [
      "rehearsal",
      "production"
    ]
  },
  {
    "id": "V18",
    "step": "T05",
    "title": "Has the coordinator approved this production launch and rollback record?",
    "modes": [
      "production"
    ]
  },
  {
    "id": "V19",
    "step": "T03",
    "title": "Has automatic event sync been installed and observed separately from initial/manual sync?",
    "modes": [
      "rehearsal",
      "production"
    ],
    "productionTitle": "Are automatic event updates connected, with the Form choices matching the approved Events?"
  },
  {
    "id": "V20",
    "step": "T01",
    "title": "Does the private checklist record the chapter account, officer folder and handoff responsibilities?",
    "rehearsalTitle": "Does this rehearsal have a current checklist, lead, test account and recovery plan?",
    "modes": [
      "rehearsal",
      "production"
    ],
    "productionTitle": "Does the private checklist record the chapter account, officer folder and handoff responsibilities?"
  },
  {
    "id": "V21",
    "step": "T02",
    "title": "Does this run’s readable setup summary match the actual copies, settings and workbook date locations?",
    "modes": [
      "rehearsal",
      "production"
    ]
  },
  {
    "id": "V22",
    "step": "T04",
    "title": "Have downloaded Hub and newsletter backups been inspected and restored in an isolated recovery roundtrip?",
    "modes": [
      "rehearsal",
      "production"
    ],
    "productionTitle": "Did you restore and compare the Hub progress, private links and editable newsletter in a separate browser profile?"
  },
  {
    "id": "V23",
    "step": "T03",
    "title": "Are member rows suppressed in both TESTING and PAUSED, then restored to TESTING?",
    "modes": [
      "rehearsal"
    ]
  },
  {
    "id": "V24",
    "step": "T03",
    "title": "Do copied budget tracker and export show ledger 80, projected 70, pending 10 and approved plan remaining 80?",
    "modes": [
      "rehearsal"
    ]
  },
  {
    "id": "V25",
    "step": "T04",
    "title": "Did the Newsletter fictional preview work on desktop and phone and return to Upcoming, and did you check the live public calendar?",
    "modes": [
      "rehearsal"
    ]
  },
  {
    "id": "V26",
    "step": "T03",
    "title": "Did the five fictional submissions arrive in the named response tab?",
    "modes": [
      "rehearsal"
    ]
  }
];

export const TRANSITION_TEST_IDENTITIES = "Fictional identities: A = rehearsala.999; B = rehearsalb.999. name.number is the OSU username-style identifier. Reuse the exact identifier for each member. The Yes/No choices answer “Is this your first submission this academic year?”; complete all required fictional profile fields for Yes.";
export const TRANSITION_TEST_CASES = [
  [
    "1",
    "A (rehearsala.999), Yes; complete profile",
    "MOCK Fall",
    "5"
  ],
  [
    "2",
    "A (rehearsala.999), No",
    "Same MOCK Fall event",
    "0; duplicate exception OPEN"
  ],
  [
    "3",
    "A (rehearsala.999), No",
    "MOCK Spring",
    "8"
  ],
  [
    "4",
    "B (rehearsalb.999), No; no existing profile",
    "MOCK Fall",
    "0; missing-profile exception OPEN"
  ],
  [
    "5",
    "B (rehearsalb.999), Yes; complete profile",
    "MOCK Spring",
    "8"
  ]
];

// Short officer-facing copy; detailed procedures and review identities remain above.
export const TRANSITION_OFFICER_COPY = {
  "T01": {
    "intro": "Use the chapter Google account and officer folder. Open your files to check access.",
    "actions": [],
    "practice": [
      "Use the chapter account and separate private Practice folder."
    ]
  },
  "T02": {
    "intro": "Sign in, check the member goal, then create your files. The Hub saves their links for you.",
    "actions": []
  },
  "T03": {
    "intro": "Open this year’s attendance and budget files and check them. Ask the Treasurer for budget figures if needed.",
    "actions": [
      "Add this year\u2019s events in Points Master. Use Check connections, then Connect automatic event updates. Compare the Form choices.",
      "Fill in the approved balances and spending plan in Budget Tracker.",
      "Choose Check connections, resolve the two exports’ Allow access prompts, and compare the actual points and budget output."
    ],
    "practice": [
      "Use the Practice instructions below in separate private copies.",
      "Try the five sample check-ins and budget exercise, then compare the results.",
      "Close the test form when you finish. Keep the Practice files private."
    ]
  },
  "T04": {
    "intro": "Check the calendar, website and newsletter before the new year starts.",
    "actions": [
      "Check the same event in the Hub, website and newsletter.",
      "Update the newsletter draft and approved website changes. Preview both on a phone.",
      "Save your backups. Get approval before sending or publishing."
    ],
    "practice": [
      "Try the fictional calendar preview in Newsletter Builder, then return to Upcoming. Check the public calendar’s live chapter display.",
      "Preview an unsent MOCK newsletter on desktop and phone.",
      "Restore and compare your backups using the guide below."
    ]
  },
  "T05": {
    "intro": "Answer the last questions, then switch on the new year when the agreed time comes.",
    "practiceIntro": "Confirm cleanup and recorded practice results, then finish your practice.",
    "actions": [],
    "practice": []
  }
};
export const TRANSITION_OFFICER_QUESTIONS = {
  "V01": {
    "production": "Are the new files free of old entries and errors?",
    "rehearsal": "Are the Practice copies free of unexplained records and import errors?"
  },
  "V02": "Does the attendance form save to this year\u2019s Points Master?",
  "V03": "Did you check that the test responses went only to the right tab?",
  "V04": {
    "production": "Did the sample check-ins earn the expected points?",
    "rehearsal": "Did the sample check-ins earn the expected points and flag the two exceptions?"
  },
  "V05": "Is the Points Export still empty of member names?",
  "V06": "Do the budget totals match the Treasurer\u2019s records?",
  "V07": "Have you checked this year\u2019s saved settings?",
  "V08": "Do event details match in the Hub, website and newsletter?",
  "V09": "Do the public pages and links work on a phone and computer?",
  "V10": {
    "production": "Does every file on this step open with the chapter account?",
    "rehearsal": "Can you open this checklist’s Practice files with the chapter Google account?"
  },
  "V11": "Has the President approved what the public can see?",
  "V12": "Is this year’s funding approved?",
  "V13": "Does the Budget Tracker match the bank statement?",
  "V14": "Can the new officers sign in to every chapter account?",
  "V15": "Has the President approved the newsletter’s sender, footer and links?",
  "V16": {
    "production": "Are last year’s files safe and leftover test entries dealt with?",
    "rehearsal": "Have you checked the test cleanup and safe settings?"
  },
  "V17": {
    "production": "Has the incoming team accepted the handoff?",
    "rehearsal": "Have you recorded the practice result and its limits?"
  },
  "V18": "Have you written down when you\u2019ll switch on the new year and how to undo it?",
  "V19": {
    "production": "Does the check-in form’s event list update on its own?",
    "rehearsal": "Did editing a MOCK event in your Practice Points Master update the check-in form automatically?"
  },
  "V20": {
    "production": "Do you have the chapter account, officer folder and handoff responsibilities?",
    "rehearsal": "Do you have the chapter account and separate private Practice folder?"
  },
  "V21": "Do the new files and dates match this year?",
  "V22": {
    "production": "Did you restore all three backups and check they match?",
    "rehearsal": "Did you restore and compare all three backups?"
  },
  "V23": {
    "production": "Are member rows hidden in both test modes?",
    "rehearsal": "Does your Practice Points Export hide member rows in TESTING and PAUSED?"
  },
  "V24": {
    "production": "Do the sample budget totals match the expected amounts?",
    "rehearsal": "Does the Budget Tracker show the expected totals for the sample entries?"
  },
  "V25": "Did the sample newsletter events work, and does the public calendar still show the real ones?",
  "V26": "Did all five sample check-ins arrive?"
};

// One plain sentence per review: where to look and what "done" looks like.
// A string applies to both modes; {production, rehearsal} gives a mode-specific hint.
export const TRANSITION_HOW_TO_CHECK = {
  V20: "Sign in as asmeohiostate@gmail.com and open the officer folder. If anything won’t open, choose Need help and note which link.",
  V21: "Use “Open files for review” above. Check the year in Points Master → Config and both dates in Budget Tracker → Setup & Lists.",
  V01: {
    production: "Open the Points Master and Budget Tracker. Look for leftover rows from last year or test entries, then open both Export files and check no cell shows #REF! or an error.",
    rehearsal: "Open the copied Points Master and Budget Tracker. They should have no member or transaction rows yet, and both Export files should load without #REF! errors."
  },
  V02: "Open the attendance form editor → Responses → View in Sheets. It should open this year’s Points Master, not last year’s.",
  V07: "Open the Control Center → Hub_Settings_Public tab. This year’s row should show the right goal and calendar, with is_active and is_current set to FALSE for now.",
  V10: {
    production: "Open each file button on this step while signed in as the chapter account. Every one should open without asking for access.",
    rehearsal: "Sign in with the chapter account. Open each Attendance file under Check by hand instead, then open the Budget Tracker and Budget Export below. All six links should open without asking you to request file access."
  },
  V26: {
    production: "Open the Points Master’s response tab. You should see all five sample check-ins you submitted.",
    rehearsal: "The automatic check answers this. To check by hand instead, submit five sample check-ins with Open check-in form, then open the Points Master’s response tab. All five should be there."
  },
  V03: {
    production: "In the copied Points Master, only the response tab named in Config B7 should have the five check-ins. Other response tabs should be unchanged.",
    rehearsal: "The automatic check answers this. To check by hand instead, open your Practice Points Master after submitting the sample check-ins. Only the response tab named in Config B7 should have the five check-ins; other response tabs should be unchanged."
  },
  V04: {
    production: "Open Member Totals. Member A should have 13 points and member B should have 8, with the duplicate and missing-profile entries flagged in Review Queue.",
    rehearsal: "The automatic check answers this. To check by hand, open Member Totals after the five sample check-ins. Member A should have 13 points and member B should have 8. In Review Queue, look for the duplicate check-in and the missing profile."
  },
  V19: {
    production: "After connecting event updates, add or rename an event in the Events tab, then open the form. The event list should update on its own.",
    rehearsal: "In your Practice Points Master, rename an open, scored MOCK event in Events. Open the attendance form editor and refresh it. The new name should appear in the Event ID choices within a minute. Restore the original event name afterward."
  },
  V23: {
    production: "Set Config B5 to TESTING, then PAUSED. In both modes the Points Export’s Leaderboard_Public tab should show headers but no member names.",
    rehearsal: "The automatic check doesn’t cover this one. In your Practice copies, submit at least one sample check-in that earns points. Open Leaderboard_Public in the Points Export and choose Allow access if Google asks. With Config B5 in the Points Master set to TESTING, confirm the export shows headers and no member rows. Repeat in PAUSED, then restore TESTING."
  },
  V05: "Open the Points Export. You should see headings but no member names. Names appear only after Points is set to LIVE.",
  V11: "Look at the column headings in the Points Export. Ask the President which ones the public may see, and note who approved it and when.",
  V24: {
    production: "Enter the three sample transactions. The Budget Tracker should show 80 approved, 70 projected and 10 pending.",
    rehearsal: "The automatic check answers this for the Tracker. To check by hand, follow Practice budget check in the walkthrough. The Tracker should show $80 approved cash, $70 projected and $10 pending. Separately, in your own Practice Budget Export, choose Allow access if prompted and confirm Budget_Public shows the approved totals."
  },
  V06: "Compare the Budget Tracker totals with the Treasurer’s figures for this year’s approved budget.",
  V12: "Ask the Treasurer for this year’s approved funding and note who approved it and when.",
  V13: "Compare the Budget Tracker’s balance with the latest bank statement. Note any difference.",
  V25: "In Newsletter Builder → Plan → Calendar → More filters & tools, choose “Load fictional Fall/Spring”. Choose “Import Event” on one and preview it on phone and computer. Then choose “Remove fictional events” and “Upcoming”; the real events should come back. In Write → Events, remove the one you imported. Then open the public calendar and check it shows real chapter events.",
  V08: "Compare the title, date, time and location of two upcoming events in the Hub, public calendar and newsletter. Compare descriptions in Google Calendar and the newsletter before importing.",
  V14: "Have a new officer sign in to each account below on their own device. Don’t write passwords or codes in the Hub.",
  V09: "Open the public website pages and their links on a phone and a computer. Everything should load and look right.",
  V15: "Check the newsletter’s subject, sender, footer address and links are approved before anything is sent.",
  V22: {
    production: "Save the three backups (Hub progress, private links, newsletter draft), restore them in a separate browser profile, and check they match.",
    rehearsal: "Save the three backups, restore them in a separate browser profile, and check they match. Downloading alone doesn’t count."
  },
  V16: {
    production: "Check last year’s files are still in the chapter folder, and any test entries are removed or labelled.",
    rehearsal: "Check the practice form is closed, Points is still TESTING, and the practice settings row is still inactive."
  },
  V17: {
    production: "Ask the new officers to confirm they accept the handoff, and note who replied and when.",
    rehearsal: "Write a short note of what worked and what didn’t in this practice run."
  },
  V18: "Before switching the new year on, write down when you’ll do it and how to switch back to last year if something goes wrong."
};

// Real handoff only: who usually has the answer. The President can record it for them.
export const TRANSITION_CHECK_OWNERS = {
  V05: "secretary", V19: "secretary",
  V06: "treasurer", V12: "treasurer", V13: "treasurer",
  V08: "webmaster", V09: "webmaster",
  V10: "president", V11: "president", V14: "president", V15: "president",
  V16: "president", V17: "president", V18: "president", V22: "president"
};

export const TRANSITION_ACCOUNTS = [
  "Chapter Google account: password, recovery phone and recovery email. Sign-in codes must not go to a graduating officer’s phone.",
  "SharePoint, including the Master Password Document",
  "GitHub: at least two current officers are owners of ASME-OSU",
  "WordPress, for the chapter website",
  "Brevo, for sending the newsletter",
  "Social media accounts",
  "Huntington and Zeffy, with the Treasurer",
  "OSU student organization management",
  "Set a date to remove outgoing officers’ access, after the new officers are in"
];

// Order follows the launch plan in maintainers/finance-settings-launch.md:
// settings first, points next, check-in last.
// {year} and {previous} are filled in from the checklist’s own year.
export const TRANSITION_SWITCH_STEPS = [
  { id: "new-year", text: "Make {year} current. In the Control Center’s Hub_Settings_Public tab, find the {year} row (it may be far down, below blank rows) and set is_active and is_current to TRUE.", link: "controlCenterUrl", label: "Open Control Center" },
  { id: "old-year", text: "In the same tab, set is_current to FALSE on the {previous} row. Keep is_active TRUE so officers can still select {previous}." },
  { id: "share-points", text: "Share the {year} Points Export so the Hub and website can read it: choose Share, then under General access choose Anyone with the link and Viewer. Share only the export. Keep the Points Master private.", link: "pointsExport", label: "Open Points Export" },
  { id: "share-budget", text: "Share the {year} Budget Export the same way: Anyone with the link, Viewer. Keep the Budget Tracker private.", link: "budgetExport", label: "Open Budget Export" },
  { id: "hub", text: "Reload the Hub in a new window and check it opens on {year}. Budget totals should appear. Attendance waits for the next step, and upcoming events can take an hour or two." },
  { id: "points", text: "In the Points Master’s Config tab, set cell B5 to LIVE.", link: "pointsMaster", label: "Open Points Master" },
  { id: "check", text: "Check that the Hub, website, check-in form and newsletter show {year}. The website updates about once an hour." },
  { id: "history", text: "In the Hub, choose {previous} under Academic year. In Chapter pulse → Review period, select a month with known check-ins. Verify the totals, Points Master and Budget Tracker for {previous}. Switch back to {year} and check its totals and links again." },
  { id: "check-in", text: "Last, turn on Accepting responses in the attendance form, then open the check-in link to confirm it works.", link: "attendanceFormEditor", label: "Open attendance form editor" }
];
export const TRANSITION_SWITCH_UNDO = "To undo: turn off Accepting responses and set Points Config B5 back to TESTING. Then set {year} is_active and is_current to FALSE, and {previous} is_current to TRUE. Set both {year} exports back to Restricted under Share. Don’t delete any files, rows or responses.";
