# Auto-close past events

Formerly called “nightly tidy-up”. Every night around 2 AM Eastern, Google closes check-in for any event whose date has passed and refreshes the check-in form’s event list. It never changes points or opens new events.

Around 2 AM Eastern, Google checks the event dates in saved draft workbooks. When it’s turned on for Real handoff, it also checks the chapter’s current year. It closes check-in choices only for past events and refreshes the attendance Form. Practice and Real handoff each have their own on/off setting.

## How to install this update

1. In Chrome’s ASME profile, sign in as `asmeohiostate@gmail.com`. Open the chapter’s existing **ASME Annual Setup** project in the Google Apps Script editor. Use the project that already runs Annual Setup. Keep its saved settings.
2. In the editor, add a **Script** file called `NightlyTidyUp` and paste the contents of `NightlyTidyUp.gs`. Replace the contents of `AnnualReadiness.gs`, `EventSync.gs`, `ProvisionerWeb.gs`, `EmbeddedAnnualControls.html`, and `ProvisionerPage.html` with the matching files from the [Annual Setup source folder](../../../../integrations/apps-script/transition-simple). Keep the existing project and save your edits.
3. Choose **Deploy → Manage deployments**. Select the existing **Web app** deployment, choose **Edit** (the pencil), select **New version**, and choose **Deploy**.
4. In **Manage deployments**, repeat that step for the existing **API executable** deployment. Updating the existing deployments keeps the links the Hub already uses.
5. Open the chapter’s existing Google setup link, authorize access if Google asks, then reload the Hub. In a **Practice** checklist that has its annual files, open Step 2, sign in with the chapter account, and choose **Check connections**.
6. Beside **Automatic event updates**, choose **Turn on auto-close past events**. This turns on auto-close past events for saved Practice workbooks. If you’re repeating setup, check connections first. **Set up. Waiting for this workbook’s first run** means Google has already scheduled it.
7. After the next overnight run, choose **Check connections** again in Step 2 or under **Annual connections and event updates** in Step 3. Look for the run time and number of past events closed for the workbook you’re viewing. If Google could not finish, review that workbook’s event dates, checkboxes, and attendance Form before checking again.

When the President is ready to turn it on for Real handoff, open a Real handoff checklist and choose **Check connections → Turn on auto-close past events**.

To turn it off for Practice or Real handoff, open the matching checklist and check connections. Confirm the change for the workbooks named next to the checkbox, then choose **Turn off auto-close past events**.

## Practice screenshots

These use fictional data in Chromium with simulated Google responses.

- [Light](../../nightly-tidy-up/light.png)
- [Dark](../../nightly-tidy-up/dark.png)
- [390px mobile](../../nightly-tidy-up/mobile.png)
