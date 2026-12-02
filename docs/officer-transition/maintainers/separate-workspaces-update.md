# Separate Practice and Real handoff workspaces

The Hub opens the saved workspace for the purpose you choose in Step 1. If a workspace is missing, Step 2 tells the President how to set it up. Annual Setup remembers a separate Drive folder, settings sheet, member goal and optional calendar feed for each purpose.

## How to install this update

1. In Chrome’s **ASME** profile, sign in to Google as `asmeohiostate@gmail.com`. Open the chapter’s existing **Annual Setup** Apps Script project in the editor.
2. Open each file below in the editor and replace its contents with the matching file from this update. Click **Save project**. Keep the existing project so it can find the chapter’s saved workspaces and annual runs.

   - [AnnualProvisioner.gs](../../../integrations/apps-script/transition-simple/AnnualProvisioner.gs)
   - [ProvisionerWeb.gs](../../../integrations/apps-script/transition-simple/ProvisionerWeb.gs)
   - [AnnualReadiness.gs](../../../integrations/apps-script/transition-simple/AnnualReadiness.gs)
   - [ProvisionerPage.html](../../../integrations/apps-script/transition-simple/ProvisionerPage.html)
   - [EmbeddedAnnualControls.html](../../../integrations/apps-script/transition-simple/EmbeddedAnnualControls.html)

3. In Apps Script, choose **Deploy → Manage deployments**. Select the existing **Web app**, click **Edit**, choose **New version**, then click **Deploy**. Repeat for the existing **API executable**, the connection the Hub uses. Updating these two entries keeps their links and access settings. [Google’s new version instructions](https://developers.google.com/apps-script/guides/versions#create_a_version)
4. Open **Annual Setup**. If Google asks for permission, select the chapter account, review the permissions and choose **Allow**. A previously saved workspace with a purpose appears under **Real handoff** or **Practice**. Its existing years can still be reopened. If your old workspace had no purpose and held practice files, save it under **Practice**.
5. To set up a missing workspace, choose its purpose and open **Change saved workspace — President**. Paste the private chapter Drive folder and the matching settings sheet, enter the member goal and choose **Save workspace**. Give Practice its own private folder and a copy of the settings sheet. The Control Center is public. Keep checklist progress, notes and private links in the checklist or chapter Drive.
6. Return to Hub Step 2 in a Practice checklist. Choose **Sign in with chapter Google account** or **Sign in again**, approve the Google prompt if it appears, and check **Workspace settings** for the Practice folder and settings sheet. Switch to the Real handoff checklist and confirm it shows the approved Real handoff folder and settings sheet.

## Chromium rehearsal

These captures use simulated Google sign-in and sample files.

- [Light theme, Real handoff workspace loaded](../screenshots/separate-workspaces-light.png)
- [Dark theme, Practice workspace loaded for the same year](../screenshots/separate-workspaces-dark.png)
- [390 px, Practice workspace setup instructions](../screenshots/separate-workspaces-mobile.png)
