# Officer transition maintainer documentation

Use these references if you maintain the Hub or its Google scripts. To run the handoff, see the [President’s quick start](../president-quick-start.md) or the [student walkthrough](../student-walkthrough.md).

## Annual setup and handoff

- [Points, attendance and export setup](annual-points-setup.md)
- [Finance, settings, acceptance and launch](finance-settings-launch.md)
- [Calendar, newsletter and website rollover](communications-rollover.md)
- [Private handoff checklist template](private-run-checklist-template.md)
- [Practice cleanup template](selective-mock-cleanup-template.md)

## Maintenance and recovery

- [Maintenance, private records and recovery](maintenance.md)
- [Script map](script-map.md)
- [System flow and ownership](system-flow.md)
- [Current implementation and verification status](current-implementation.md)
- [Profile recovery repair](profile-recovery-migration.md)
- [Practice restoring the three backups](recovery-practice.md)

## Installation and updates

- [Separate Practice and Real handoff workspaces](separate-workspaces-update.md)
- [Google checklist backups](google-checklist-backups.md)
- [Auto-close past events](nightly-tidy-up/README.md)


## Practice self-test

In the Hub’s Practice checklist, go to Step 3 and choose **Run the automatic check** (use Chrome’s ASME profile, signed in only as the chapter account). The Hub runs it through a hidden Google frame, so no new tab opens. The same button is also on the Annual Setup page under **Practice → Run practice self-test**. It uses the saved Practice folder and settings copy to make a private, temporary 2098–2099 year. It submits five fictional check-ins, compares points and review flags, checks the connections, and tries auto-close on the temporary files. It usually takes about 10 minutes. While it runs, the page shows the current step (1 of 6 through 6 of 6), how long it has been running and each check finished so far; it keeps running if you close the page. If Google returns a temporary error (such as “a server error occurred”), the test waits a minute and retries that step, up to two times. It never resubmits the fictional check-ins. The result lists every check with its detail, the finish time and the total time. When a run you watch finishes with every check passed, the Hub marks “Did all five sample check-ins arrive?” and “Did the sample check-ins earn the expected points?” as done, with a short note. It never overwrites an answer you already gave. For an earlier result, or to replace your own answer, use **Record these results in the checklist**. The panel then shows how many Step 3 questions are left, and **Go to the next question** jumps to the first unanswered one. Other Step 3 checks are still answered by hand, and the Hub never moves to Step 4 on its own.

The live year, Real handoff files, existing Practice files, and Practice’s nightly schedule stay untouched. The test only reads the templates to copy them. It moves its marked folder to Drive Trash and clears its own settings and triggers. If Google interrupts the run, it tries cleanup again. Running the test again also checks for leftovers.

The test checks that both exports point to the right source sheets. It lists export imports separately because someone must choose **Allow access** on new copies. That line is outside the pass count. The results cover the Practice copies.
