# Google checklist backups

Your answers and notes save on the laptop as you go. Open **Google backups** at the top of the transition guide and sign in with **asmeohiostate@gmail.com** to have Google keep a copy too. The top of the guide shows when it last backed up your answers. If a backup fails, use **Try backup again** under **Google backups**. Sign in again if Google asks.

On a new laptop, choose the same year and **Real handoff** or **Practice**, then choose **Restore from Google** and sign in. The Hub shows the latest backup with its date and number of completed steps. If Google and the laptop have different answers for the same checklist, compare the date and step count before choosing which copy to keep.

To begin again, open **Google backups → Start fresh checklist**. Confirm to start a new attempt with blank results and notes. Your earlier Google copies are under **Google backups → Earlier attempts**. You can restore an earlier copy there. To remove one from Google, choose **Delete backup** next to its name, then confirm the named backup. Any copy already saved on a laptop remains there.

Google keeps these backups in the chapter’s private Drive folder for the selected year and purpose. The backup contains checklist answers and notes. Use **Saved links and backup tools** for your separate private links download, and keep a separate editable newsletter draft. After restoring on a new laptop, you can also open Step 2 to reopen the year's Google files and save the links there.

## How to install this update

1. Sign in to Google as **asmeohiostate@gmail.com**. Open the chapter’s existing **Annual Provisioner** project in the Apps Script editor.
2. Next to **Files**, choose **+ → Script** and name the file **TransitionBackups**. Paste all the text from [TransitionBackups.gs](../../../integrations/apps-script/transition-simple/TransitionBackups.gs) into that file, then save.
3. Choose **Deploy → Manage deployments**. Open the existing **API Executable** deployment used by the Hub and choose the pencil icon to edit it.
4. Under **Version**, choose **New version**. Enter a description such as **Google checklist backups** and select **Deploy**. If prompted, choose **Authorize access**, select the chapter account and approve the requested Google permissions. Keep access set to **Only myself**. [Google’s guide to updating an existing deployment](https://developers.google.com/apps-script/concepts/deployments#edit_a_versioned_deployment)
5. In the Hub, choose a **Practice** checklist with an approved private Practice folder. Open **Google backups**, sign in and save one fictional answer. Confirm that the guide shows a Google backup time. Open the folder in Drive and confirm the backup is under **Hub checklist backups → [year] → rehearsal** and only the chapter account can open it.
6. In a separate browser profile, open the same year and **Practice**, choose **Restore from Google** and compare the restored answer. Use **Start fresh checklist** and confirm that the earlier copy is still available under **Earlier attempts**.

If Google says a workspace is missing, open the chapter’s **Google Annual Setup** page and save the approved private folder for that checklist’s purpose. Keep Real handoff and Practice in separate folders.

## Browser practice screenshots

[Light](../screenshots/google-backups-light.png) · [Dark](../screenshots/google-backups-dark.png) · [390px](../screenshots/google-backups-390px.png)

The screenshots use fictional checklist answers and simulated Google responses.
