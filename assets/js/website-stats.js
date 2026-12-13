(function (root) {
  "use strict";
  const day = 86400000;
  const staleAfterDays = 9; // weekly refresh plus two days of slack
  const serviceUrlPattern = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  const numberFormat = new Intl.NumberFormat("en-US");
  const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const eventLabels = {
    sign_up: "Sign-up clicks",
    join_groupme: "GroupMe join clicks",
    view_chapter: "Chapters opened",
    chapter_read: "Chapters read to the end",
    download_resource: "Files downloaded",
  };
  const siteNames = { website: "the chapter website", careerPacket: "the Career Packet" };
  const sourceNames = {
    "(direct) / (none)": "Direct (typed in or bookmarked)",
    "google / organic": "Google search",
    "bing / organic": "Bing search",
    "duckduckgo / organic": "DuckDuckGo search",
  };

  const count = value => (Number.isFinite(value) && value >= 0 ? Math.round(value) : null);
  const formatCount = value => (count(value) === null ? "—" : numberFormat.format(count(value)));
  const plural = (value, one, many) => `${formatCount(value)} ${count(value) === 1 ? one : many}`;
  const validDay = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
  const formatDay = value => dateFormat.format(new Date(`${value}T00:00:00Z`));

  function change(current, previous) {
    const now = count(current), before = count(previous);
    if (now === null || before === null) return { text: "", direction: "none" };
    if (before === 0) return now === 0 ? { text: "none in either period", direction: "same" } : { text: "none in the 28 days before", direction: "up" };
    const percent = Math.round(((now - before) / before) * 100);
    if (percent === 0) return { text: "about the same as the 28 days before", direction: "same" };
    return percent > 0
      ? { text: `up ${percent}% from the 28 days before`, direction: "up" }
      : { text: `down ${Math.abs(percent)}% from the 28 days before`, direction: "down" };
  }

  function line(label, current, previous) {
    return { label, value: formatCount(current), change: change(current, previous) };
  }

  function list(title, items, empty) {
    return { title, items, empty };
  }

  function describeSite(site) {
    const unavailable = new Set(Array.isArray(site.unavailable) ? site.unavailable : []);
    const totals = site.totals && typeof site.totals === "object" ? site.totals : null;
    const name = siteNames[site.id] || String(site.label || "this site");
    const lines = [];
    let headline = `Visitor numbers for ${name} could not be read this week.`;
    if (totals?.current) {
      const visitors = totals.current.activeUsers;
      const trend = change(visitors, totals.previous?.activeUsers);
      headline = `${plural(visitors, "person", "people")} visited ${name} in the last 28 days${trend.text ? ` — ${trend.text}` : ""}.`;
      lines.push(
        line("People who visited", visitors, totals.previous?.activeUsers),
        line("Visits where people engaged", totals.current.engagedSessions, totals.previous?.engagedSessions),
        line("Page views", totals.current.views, totals.previous?.views),
      );
    }
    const events = site.events?.current;
    if (events && typeof events === "object") {
      for (const [key, value] of Object.entries(events)) {
        lines.push(line(eventLabels[key] || key, value, site.events.previous?.[key]));
      }
    }
    const lists = [];
    if (Array.isArray(site.chapters)) {
      lists.push(list("Career Packet chapters", site.chapters.map(item => ({
        label: String(item.name || "(not set)"),
        value: `${plural(item.views, "open", "opens")} · ${formatCount(item.reads)} read`,
      })), "No chapter activity recorded yet."));
    }
    if (Array.isArray(site.downloads)) {
      lists.push(list("Most-downloaded files", site.downloads.map(item => ({
        label: String(item.file || "(not set)"), value: plural(item.count, "download", "downloads"),
      })), "No downloads recorded yet."));
    }
    if (Array.isArray(site.topPages)) {
      lists.push(list("Most-viewed pages", site.topPages.map(item => ({
        label: String(item.path || "(not set)"), value: plural(item.views, "view", "views"),
      })), "No page views recorded."));
    }
    if (Array.isArray(site.topSources)) {
      lists.push(list("Where visits came from", site.topSources.map(item => ({
        label: sourceNames[item.sourceMedium] || String(item.sourceMedium || "(not set)"),
        value: plural(item.sessions, "visit", "visits"),
      })), "No visits recorded."));
    }
    const missingNames = { totals: "visitor totals", events: "button clicks", topPages: "top pages", topSources: "visit sources", chapters: "chapters", downloads: "downloads" };
    const missing = [...unavailable].map(key => missingNames[key] || key);
    return {
      id: String(site.id || ""),
      label: String(site.label || "Site"),
      headline,
      lines,
      lists,
      note: missing.length ? `Not available this week: ${missing.join(", ")}.` : "",
    };
  }

  function describe(summary, { now = Date.now() } = {}) {
    if (!summary || typeof summary !== "object" || summary.schemaVersion !== 1) {
      return { state: "error", message: "The website stats response wasn’t in the expected format." };
    }
    if (summary.status === "not-ready") {
      return { state: "empty", message: "The stats script is connected, but its first weekly run hasn’t finished yet." };
    }
    if (!Array.isArray(summary.sites) || !summary.sites.length) {
      return { state: "error", message: "The website stats response had no sites in it." };
    }
    const generated = Date.parse(summary.generatedAt);
    const ageDays = Number.isFinite(generated) ? (now - generated) / day : Infinity;
    const current = summary.window?.current, previous = summary.window?.previous;
    const countries = Array.isArray(summary.excludedCountries) ? summary.excludedCountries.filter(Boolean).map(String) : [];
    return {
      state: "ready",
      sample: summary.sample === true,
      updated: Number.isFinite(generated) ? `Updated ${dateFormat.format(new Date(generated))}` : "Update time not provided",
      stale: ageDays > staleAfterDays,
      period: validDay(current?.startDate) && validDay(current?.endDate)
        ? `${formatDay(current.startDate)} – ${formatDay(current.endDate)}${validDay(previous?.startDate) && validDay(previous?.endDate) ? `, compared with ${formatDay(previous.startDate)} – ${formatDay(previous.endDate)}` : ""}`
        : "Last 28 days",
      excluded: countries.length ? `Visits from ${countries.join(" and ")} are left out because they are almost all bots.` : "",
      sites: summary.sites.filter(site => site && typeof site === "object").map(describeSite),
    };
  }

  function element(doc, tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function render(container, view, { reportUrl = "", onSample = null } = {}) {
    const doc = container.ownerDocument;
    container.replaceChildren();
    container.dataset.state = view.state;
    if (view.state !== "ready") {
      container.append(element(doc, "p", "website-stats-message", view.message));
      if (onSample) {
        const button = element(doc, "button", "secondary-button website-stats-sample-button", "Preview with sample numbers");
        button.type = "button";
        button.addEventListener("click", onSample);
        container.append(button);
      }
    } else {
      const meta = element(doc, "p", "website-stats-meta");
      meta.append(element(doc, "strong", "", view.sample ? "Sample numbers, not real data" : view.updated), doc.createTextNode(` · ${view.period}`));
      container.append(meta);
      if (view.stale && !view.sample) {
        container.append(element(doc, "p", "website-stats-warning", "These numbers are more than a week old. The weekly update may have stopped; check the script’s Executions log."));
      }
      const grid = element(doc, "div", "website-stats-sites");
      for (const site of view.sites) {
        const card = element(doc, "section", "website-stats-site");
        const headingId = `website-stats-${site.id || "site"}-title`;
        card.setAttribute("aria-labelledby", headingId);
        const heading = element(doc, "h3", "", site.label);
        heading.id = headingId;
        card.append(heading, element(doc, "p", "website-stats-headline", site.headline));
        if (site.lines.length) {
          const stats = element(doc, "dl", "website-stats-lines");
          for (const item of site.lines) {
            const row = element(doc, "div", `website-stats-line is-${item.change.direction}`);
            const value = element(doc, "dd");
            value.append(element(doc, "strong", "", item.value));
            if (item.change.text) value.append(element(doc, "span", "", item.change.text));
            row.append(element(doc, "dt", "", item.label), value);
            stats.append(row);
          }
          card.append(stats);
        }
        for (const group of site.lists) {
          const details = element(doc, "details", "website-stats-list");
          details.append(element(doc, "summary", "", group.title));
          if (group.items.length) {
            const ol = element(doc, "ol");
            for (const item of group.items) {
              const li = element(doc, "li");
              li.append(element(doc, "span", "website-stats-item-label", item.label), element(doc, "span", "website-stats-item-value", item.value));
              ol.append(li);
            }
            details.append(ol);
          } else {
            details.append(element(doc, "p", "", group.empty));
          }
          card.append(details);
        }
        if (site.note) card.append(element(doc, "p", "website-stats-note", site.note));
        grid.append(card);
      }
      container.append(grid);
      if (view.excluded) container.append(element(doc, "p", "panel-footnote", view.excluded));
    }
    if (/^https:\/\/(?:datastudio|lookerstudio)\.google\.com\//.test(reportUrl)) {
      const link = element(doc, "a", "text-link website-stats-report-link", "Open the full Looker Studio report");
      link.href = reportUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      container.append(link);
    }
  }

  async function fetchJson(url, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error(`Website stats request failed with status ${response.status}.`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function load(container, settings = {}) {
    const reportUrl = settings.reportUrl || "";
    const sampleUrl = settings.sampleUrl || "data/website-stats-sample.json";
    const showSample = async () => {
      try {
        render(container, describe(await fetchJson(sampleUrl)), { reportUrl });
      } catch (_) {
        render(container, { state: "error", message: "The sample numbers couldn’t be loaded." }, { reportUrl });
      }
    };
    const url = typeof settings.url === "string" ? settings.url.trim() : "";
    if (!url) {
      render(container, { state: "empty", message: "Website stats aren’t connected yet. Follow integrations/apps-script/ANALYTICS_SUMMARY.md to set up the weekly script." }, { reportUrl, onSample: showSample });
      return;
    }
    if (!serviceUrlPattern.test(url)) {
      render(container, { state: "error", message: "The website stats address in config.js isn’t an Apps Script web app address." }, { reportUrl });
      return;
    }
    container.dataset.state = "loading";
    try {
      const summary = await fetchJson(url);
      render(container, describe(summary), { reportUrl: summary.reportUrl || reportUrl });
    } catch (_) {
      render(container, { state: "error", message: "Website stats couldn’t be loaded right now. Try again later, or open the full report." }, { reportUrl });
    }
  }

  root.ASME_WEBSITE_STATS = { describe, render, load };

  const doc = root.document;
  if (doc) {
    const start = () => {
      const container = doc.getElementById("website-stats-body");
      if (container) load(container, root.ASME_HUB_CONFIG?.websiteStats || {});
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
})(globalThis);
