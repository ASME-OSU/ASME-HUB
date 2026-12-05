(function (root) {
  "use strict";
  const hour = 3600000;
  const day = 24 * hour;
  const labels = { feed: "Instagram feed", story: "Instagram story", groupme: "GroupMe" };
  const validDate = value => typeof value === "string" && Number.isFinite(Date.parse(value));
  function calendarUid(occurrenceId) {
    // Hub IDs append the ICS recurrence time with ':', while Social Hub IDs
    // append the UTC start with '::'. Compare the master UID and actual start.
    return typeof occurrenceId === "string" ? occurrenceId.match(/^(.+?)(?:::|:)(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)$/)?.[1] || null : null;
  }
  function sameOccurrence(record, event, start, candidate = false) {
    if (Date.parse(record.start) !== Date.parse(start)) return false;
    const occurrenceId = record.source?.uid || (candidate ? record.id : null);
    if (occurrenceId && occurrenceId === event.id) return true;
    const master = record.source?.calendarUid || calendarUid(occurrenceId);
    return Boolean(master && master === calendarUid(event.id));
  }
  function unavailable(detail) {
    return result([detail]);
  }
  function result(issues, feedback = []) {
    const actionUrl = "https://asme-osu.github.io/ASME-Social-Hub/";
    const schedulingProblem = issues.some(issue => /^Posting dispatcher: (?:scheduled Actions are not running|latest completed Action|Action is stalled)/.test(issue));
    const message = schedulingProblem
      ? "Scheduled social posts aren’t going out. Check Social Hub before re-posting anything."
      : "Check what was published in Social Hub before retrying a post.";
    return {
      health: { label: "Social posting", status: issues.length ? "ACTION" : "LIVE", detail: issues.length ? "Check the Social Hub." : "Social posting is running." },
      operations: issues.length ? [{ severity: "warning", system: "Social posting", title: "Social posting needs attention", detail: message, technicalDetail: [...issues, ...feedback].join("; "), actionLabel: "Open Social Hub", actionUrl }] : [],
      priorities: !issues.length && feedback.length ? [{ severity: "info", system: "Social posting", title: "Social posting follow-up", detail: "Review the upcoming posts and account connections in Social Hub.", technicalDetail: feedback.join("; "), actionLabel: "Open Social Hub", actionUrl }] : [],
      issues,
      feedback,
    };
  }

  function evaluateSnapshot(feed, { year, calendarEvents = [], calendarHealthy = false, calendarUrl = "", now = Date.now() } = {}) {
    const feedback = [];
    const failures = [];
    if (!feed || feed.schemaVersion !== 1 || !Array.isArray(feed.campaigns) || !Array.isArray(feed.calendar?.candidates)) return unavailable("Posting monitor data is unavailable or malformed");
    const fresh = (stamp, max) => validDate(stamp) && now - Date.parse(stamp) >= -5 * 60000 && now - Date.parse(stamp) <= max;
    if (!fresh(feed.generatedAt, 6 * hour)) feedback.push("Social Hub posting monitor is stale or has an invalid timestamp");
    if (!fresh(feed.calendar.generatedAt, 48 * hour)) feedback.push("Social Hub calendar import is stale or unavailable");
    if (!calendarHealthy) feedback.push("Current calendar coverage cannot be verified");
    if (!calendarUrl || feed.calendar.feedUrl !== calendarUrl) feedback.push("Social Hub and this year's calendar are not connected to the same feed");
    const shortYear = /^\d{4}-\d{4}$/.test(year || "") ? `${year.slice(0, 4)}-${year.slice(-2)}` : year;
    if (feed.activeYear !== shortYear) feedback.push("Social Hub is not configured for the selected academic year");
    const campaigns = feed.campaigns.filter(c => c.year === shortYear && !c.demo && !c.cancelled && !c.archived);
    if (campaigns.some(c => !c.id || !c.title || !validDate(c.start) || !validDate(c.end) || !c.channels)) return unavailable("Social Hub campaign data is malformed");
    for (const c of campaigns) {
      if (Date.parse(c.end) < now - 7 * day || Date.parse(c.start) > now + 14 * day) continue;
      for (const channel of Object.keys(labels)) {
        const record = c.channels[channel];
        if (!record || typeof record.enabled !== "boolean") { feedback.push(`${c.title}: ${labels[channel]} monitoring is invalid`); continue; }
        if (!record.enabled) continue;
        const prefix = `${c.title}: ${labels[channel]}`;
        const receipt = channel !== "groupme"
          ? Boolean(record.mediaId && validDate(record.postedAt) && Date.parse(record.postedAt) <= now + 5 * 60000)
          : feed.config?.groupme?.mode === "bot"
            ? validDate(record.botSentAt) && Date.parse(record.botSentAt) <= now + 5 * 60000
            : Boolean(record.eventId && !record.deletedAt && record.syncedRevision === c.revision && (!record.schedule?.announce || (validDate(record.botSentAt) && Date.parse(record.botSentAt) <= now + 5 * 60000)));
        if (record.status === "failed") failures.push(`${prefix} failed or needs reconciliation`);
        else if (receipt) continue;
        else if (record.status === "done") feedback.push(`${prefix} is marked done without a publication receipt`);
        else if (record.publishAttemptedAt || record.createAttemptedAt || record.botAttemptedAt) failures.push(`${prefix} outcome is unconfirmed; reconcile before retrying`);
        else if (!record.immediate && !validDate(record.dueAt)) feedback.push(`${prefix} schedule is invalid`);
        else if (channel === "groupme" && record.schedule?.announce && !record.botSentAt) feedback.push(`${prefix} announcement has no send acknowledgement`);
        else if (record.immediate) feedback.push(`${prefix} needs native event creation or an update receipt`);
        else if (now >= Math.max(Date.parse(record.dueAt) + 2 * hour, validDate(record.windowEndsAt) ? Date.parse(record.windowEndsAt) : 0)) failures.push(`${prefix} is overdue without a publication receipt${record.status === "skipped" ? " (publishing window skipped)" : ""}`);
      }
    }
    // Timed chapter events only. All-day academic notices do not require campaigns.
    for (const event of calendarEvents) {
      const start = event.startAt || event.date;
      if (event.allDay || !validDate(start) || Date.parse(start) < now || Date.parse(start) > now + 14 * day) continue;
      const matches = campaigns.filter(c => sameOccurrence(c, event, start) || (!c.source?.uid && !c.source?.calendarUid && Date.parse(c.start) === Date.parse(start) && c.title.trim().toLowerCase() === String(event.title).trim().toLowerCase()));
      if (matches.length > 1) { feedback.push(`${event.title}: multiple campaigns need review`); continue; }
      if (matches.length === 1) {
        const match = matches[0];
        if (!match.source?.uid && !match.source?.calendarUid && calendarEvents.filter(other => !other.allDay && Date.parse(other.startAt || other.date) === Date.parse(start) && String(other.title).trim().toLowerCase() === String(event.title).trim().toLowerCase()).length > 1) feedback.push(`${event.title}: manual campaign matches multiple calendar events; link the exact occurrence`);
        continue;
      }
      const candidate = feed.calendar.candidates.find(c => sameOccurrence(c, event, start, true));
      if (!candidate) { feedback.push(`${event.title}: calendar event is missing from Social Hub's import`); continue; }
      const due = candidate.dueAt?.feed;
      if (!validDate(due)) feedback.push(`${event.title}: promotion deadline cannot be verified`);
      else if (now >= Date.parse(due) + 2 * hour) feedback.push(`${event.title}: promotion is due but no real campaign or posting receipt is recorded`);
    }
    const token = feed.tokenWarning;
    if (!token || !fresh(token.checkedAt, 48 * hour) || !token.configured || !["healthy", "ok", "valid"].includes(token.status)) feedback.push("Instagram publishing credentials or token expiry need verification in Social Hub");
    const automation = feed.automation;
    if (!automation || automation.schemaVersion !== 1 || !fresh(automation.generatedAt, 6 * hour) || !Array.isArray(automation.workflows) || automation.workflows.length !== 3) failures.push("Social automation monitoring is unavailable or stale");
    else for (const workflow of automation.workflows) {
      const last = workflow.latest, completed = workflow.completed;
      if (!workflow.available || !last || !completed || !validDate(last.startedAt)) { failures.push(`${workflow.label}: workflow activity cannot be verified`); continue; }
      // GitHub often skips the dispatcher's 30-minute cron; the watchdog and the
      // hourly insights catch-up then run it instead. Count any successful live pass.
      const heartbeat = workflow.id === "dispatch.yml" && validDate(feed.dispatcher?.lastSuccessfulLiveRunAt) ? feed.dispatcher.lastSuccessfulLiveRunAt : null;
      const ran = stamp => workflow.maxAgeHours && fresh(stamp, workflow.maxAgeHours * hour);
      if (workflow.maxAgeHours && !ran(last.startedAt) && !ran(heartbeat)) failures.push(`${workflow.label}: scheduled Actions are not running`);
      // Social Hub commits receipts before its GitHub Pages deploy, so a run that
      // failed only while deploying the dashboard still posted. Don't call that an outage.
      const deployOnly = Array.isArray(completed.failedSteps) && completed.failedSteps.length > 0
        && completed.failedSteps.every(step => /\b(?:deploy-pages|upload-pages-artifact|configure-pages)\b/.test(step));
      if (completed.conclusion !== "success" && deployOnly) feedback.push(`${workflow.label}: posting ran, but the Social Hub site update failed; the next run retries it`);
      else if (completed.conclusion !== "success") failures.push(`${workflow.label}: latest completed Action ${completed.conclusion || "failed"}`);
      if (last.status !== "completed" && now - Date.parse(last.startedAt) > 2 * hour) failures.push(`${workflow.label}: Action is stalled`);
    }
    return result([...new Set(failures)], [...new Set(feedback)]);
  }
  function evaluate(feed, options) {
    try { return evaluateSnapshot(feed, options); }
    catch (_) { return unavailable("Social Hub posting monitor data is malformed; publication is unverified"); }
  }
  root.ASME_SOCIAL_HEALTH = { evaluate, unavailable };
})(globalThis);
