(function (root) {
  "use strict";
  const day = 86400000;
  const staleAfterDays = 3; // daily refresh plus two days of slack
  const serviceUrlPattern = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  const svgNs = "http://www.w3.org/2000/svg";
  const numberFormat = new Intl.NumberFormat("en-US");
  const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const longDate = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const weekdayDate = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const eventLabels = {
    sign_up: "Sign-up clicks",
    join_groupme: "GroupMe join clicks",
    view_chapter: "Chapters opened",
    chapter_read: "Chapters read to the end",
    download_resource: "Files downloaded",
  };
  const singularEventLabels = {
    sign_up: "Sign-up click",
    join_groupme: "GroupMe join click",
    view_chapter: "Chapter opened",
    chapter_read: "Chapter read to the end",
    download_resource: "File downloaded",
  };
  const siteNames = { website: "the chapter website", careerPacket: "the Career Packet" };
  // Plain names for what GA reports as paths, "source / medium" pairs and file names.
  const siteRoots = /^\/(?:asme|ASME-Career-Packet)(?=\/|$)/;
  const pageNames = { "member-points-page": "Points page", aboutus: "About us page" };
  const sourceNames = {
    "(direct)": "Typed in or bookmarked",
    "org.osu.edu": "Chapter website",
    "asme-osu.github.io": "Career Packet",
    "groupme": "GroupMe",
    "linkedin.com": "LinkedIn",
    "lnkd.in": "LinkedIn",
    "chatgpt.com": "ChatGPT",
    "duckduckgo": "DuckDuckGo",
  };
  // Gearly's topic IDs come from assets/gearly/ in the website repository. "student-" is dropped
  // first, so "student-join" and "join" count as one topic. IDs that already read well as words
  // ("sponsor-cost", "point-values") aren't listed; a new ID works here without a change.
  const gearlyCountsBegan = "2026-12-26";
  const gearlyTopicNames = {
    none: "No matching topic",
    join: "Joining", "join-anytime": "Joining any time", "new-here": "New to ASME", newcomer: "First event", "next-steps": "What to do after joining",
    dues: "Cost to join", fees: "Cost to join", eligibility: "Who can join", everyone: "Who can join", volunteer: "Getting involved",
    about: "What ASME does", size: "Chapter size", comparison: "ASME or another club", office: "Chapter office",
    events: "Upcoming events", "event-clarification": "Which event they meant", "event-cost": "Event costs", "social-events": "Socials",
    attendance: "Attending meetings", commitment: "Time commitment", "bring-friend": "Bringing a friend", attire: "What to wear", rsvp: "RSVPs",
    study: "Study help", trips: "Trips and conferences", "company-visit": "Company visits", "calendar-subscribe": "Adding the calendar", "mae-events": "MAE events",
    "member-points": "Member points", "my-points": "Member points", "check-points": "Member points", "point-value": "Point values",
    "point-help": "Earning points", "points-purpose": "What points are for", "points-contact": "Help with points", "check-in": "Checking in", "missed-check-in": "Missed check-in",
    goals: "Goals and career tools", careers: "Career help", career: "Career help", interview: "Interviews", "wage-data": "Internship pay", guarantee: "Job guarantees",
    "career-packet": "Career Packet", resources: "Member Resources", "resource-overview": "Member Resources",
    sponsors: "Current sponsors", sponsorship: "Sponsoring ASME", "sponsor-start": "Sponsoring ASME", "sponsor-tier": "Sponsor tiers",
    contact: "Contacting ASME", officer: "Officers", "officer-role": "Officer roles", "vice-president": "Vice President", "social-chair": "Social Chair", ecouncil: "E-Council Representative",
    groupme: "GroupMe", linkedin: "LinkedIn", gallery: "Photos", "other-chat": "Other chat apps", unsubscribe: "Leaving the newsletter", "scott-lab": "Scott Lab",
    faq: "Other common questions", identity: "Who Gearly is", tour: "Website tour",
  };
  const fileTypes = { pdf: "PDF", docx: "Word", doc: "Word", xlsx: "Excel", pptx: "PowerPoint" };
  const sentence = text => (text ? text[0].toUpperCase() + text.slice(1) : text);
  const words = text => text.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

  function pageName(path) {
    const value = String(path || "").split(/[?#]/)[0];
    if (!value.startsWith("/")) return value || "(not set)";
    const segments = value.replace(siteRoots, "").split("/").filter(Boolean);
    if (!segments.length) return "Home page";
    const last = segments[segments.length - 1];
    if (pageNames[last]) return pageNames[last];
    return `${sentence(words(last).replace(/ page$/, ""))} page`;
  }

  function sourceName(sourceMedium) {
    const [source = "", medium = ""] = String(sourceMedium || "").split(" / ").map(part => part.trim());
    if (!source || source === "(not set)") return "Unknown";
    if (sourceNames[source]) return sourceNames[source];
    // Brevo sends the newsletter; its link-tracking hosts look like "n9zki.r.sp1-brevo.net".
    if (/(?:^|[.-])(?:brevo|sendinblue)(?:\.|$)/i.test(source)) return "Newsletter email";
    const name = source.replace(/^(?:www|m|l|lm)\./, "").replace(/\.(?:com|org|net|edu|io|gov|co)$/, "");
    const label = name.includes(".") ? name : sentence(name);
    return medium === "organic" ? `${label} search` : label;
  }

  function fileName(file) {
    const value = String(file || "").split("/").pop();
    const match = value.match(/^(.*)\.([A-Za-z0-9]{2,5})$/);
    if (!match) return value || "(not set)";
    const type = fileTypes[match[2].toLowerCase()] || match[2].toUpperCase();
    return `${sentence(words(match[1]))} (${type})`;
  }

  function gearlyTopicName(id) {
    const value = String(id || "").replace(/^student-/, "");
    if (Object.hasOwn(gearlyTopicNames, value)) return gearlyTopicNames[value];
    return value.startsWith("contact-") ? "Contacting officers" : sentence(words(value)) || "Unknown";
  }

  const count = value => (Number.isFinite(value) && value >= 0 ? Math.round(value) : null);
  const formatCount = value => (count(value) === null ? "—" : numberFormat.format(count(value)));
  const plural = (value, one, many) => `${formatCount(value)} ${count(value) === 1 ? one : many}`;
  const validDay = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
  const dayValue = value => new Date(`${value}T00:00:00Z`);
  const formatDay = value => dateFormat.format(dayValue(value));

  function change(current, previous) {
    const now = count(current), before = count(previous);
    if (now === null || before === null) return { text: "", short: "", direction: "none" };
    if (before === 0) {
      return now === 0
        ? { text: "none in either period", short: "None either period", direction: "same" }
        : { text: "none in the 28 days before", short: "New", direction: "up" };
    }
    const percent = Math.round(((now - before) / before) * 100);
    if (percent === 0) return { text: "about the same as the 28 days before", short: "No change", direction: "same" };
    return percent > 0
      ? { text: `up ${percent}% from the 28 days before`, short: `${percent}%`, direction: "up" }
      : { text: `down ${Math.abs(percent)}% from the 28 days before`, short: `${Math.abs(percent)}%`, direction: "down" };
  }

  function stat(label, current, previous) {
    return { label, value: formatCount(current), change: change(current, previous), previous: formatCount(previous) };
  }

  function bars(title, items, empty, extra = {}) {
    const max = Math.max(0, ...items.map(item => count(item.value) || 0));
    return { title, empty, ...extra, items: items.map(item => ({ ...item, share: max ? (count(item.value) || 0) / max : 0 })) };
  }

  // Month grids for the visitors calendar, from the first day the numbers cover to the last.
  // A day's count is null when there is no number for it, which is different from 0 visitors.
  function calendarMonths(points) {
    const counts = new Map(points.map(point => [point.date, point.count]));
    const end = dayValue(points[points.length - 1].date);
    const months = [];
    for (let cursor = new Date(`${points[0].date.slice(0, 7)}-01T00:00:00Z`); cursor <= end; cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))) {
      const year = cursor.getUTCFullYear(), month = cursor.getUTCMonth();
      const cells = Array(cursor.getUTCDay()).fill(null);
      const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      for (let number = 1; number <= length; number += 1) {
        const date = new Date(Date.UTC(year, month, number));
        const value = counts.get(date.toISOString().slice(0, 10)) ?? null;
        cells.push({ number, count: value, text: `${longDate.format(date)}: ${value === null ? "no number" : plural(value, "visitor", "visitors")}` });
      }
      while (cells.length % 7) cells.push(null);
      months.push({ label: monthName.format(cursor), weeks: Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7)) });
    }
    return months;
  }

  function daily(site, window) {
    const values = site.dailyVisitors;
    const start = window?.previous?.startDate;
    const days = Number.isInteger(window?.days) ? window.days : 28;
    if (!Array.isArray(values) || values.length !== days * 2 || !validDay(start)) return null;
    const first = dayValue(start).getTime();
    const points = values.map((value, index) => {
      const date = new Date(first + index * day);
      return { date: date.toISOString().slice(0, 10), label: weekdayDate.format(date), value: count(value) ?? 0, count: count(value), current: index >= days };
    });
    const current = points.slice(days);
    const busiest = current.reduce((best, point) => (point.value > best.value ? point : best), current[0]);
    return {
      points,
      split: days,
      max: Math.max(0, ...points.map(point => point.value)),
      months: calendarMonths(points),
      covers: `${shortDate.format(dayValue(points[0].date))} – ${shortDate.format(dayValue(points[points.length - 1].date))}`,
      summary: `Daily visitors over the last 56 days. In the last 28 days the busiest day was ${busiest.label} with ${plural(busiest.value, "visitor", "visitors")}.`,
    };
  }

  // Adds up items that share a plain name, biggest first.
  function mergeByName(items, name, value) {
    const merged = new Map();
    for (const item of items) merged.set(name(item), (merged.get(name(item)) || 0) + (count(value(item)) || 0));
    return [...merged].sort((a, b) => b[1] - a[1]).map(([label, total]) => ({ label, value: total, display: formatCount(total) }));
  }

  // Null when the summary has no Gearly numbers, such as one from before the script collected them.
  function gearly(site, window) {
    const totals = site.gearly;
    if (!totals || typeof totals !== "object") return null;
    const [answered, unsure, missed] = [totals.answered, totals.unsure, totals.missed].map(value => count(value) ?? 0);
    const asked = answered + unsure + missed;
    const { startDate, endDate } = window?.current || {};
    const partial = validDay(startDate) && startDate < gearlyCountsBegan && (!asked || endDate >= gearlyCountsBegan);
    const note = partial ? `Counting began ${formatDay(gearlyCountsBegan)}.` : "";
    if (!asked) return { headline: "No one has asked Gearly a question in the last 28 days.", counts: [], charts: [], note };
    // Rounding never claims a perfect or a zero rate that isn't one.
    const rate = answered === asked ? 100 : answered === 0 ? 0 : Math.min(99, Math.max(1, Math.round((answered / asked) * 100)));
    const topics = site.gearlyTopics && typeof site.gearlyTopics === "object" ? site.gearlyTopics : null;
    const list = items => mergeByName(Array.isArray(items) ? items : [], item => gearlyTopicName(item?.topic), item => item?.count).slice(0, 5);
    const charts = topics ? [bars("What people ask Gearly about", list(topics.asked), "No topics recorded yet.", { unit: "questions" })] : [];
    const misses = topics ? list(topics.missed) : [];
    if (misses.length) charts.push(bars("Closest topic when Gearly had no answer", misses, "", { unit: "questions" }));
    return {
      headline: `Gearly answered ${formatCount(answered)} of ${plural(asked, "question", "questions")} (${rate}%) in the last 28 days.`,
      counts: [["answered", answered], ["offered choices", unsure], ["not answered", missed]].map(([label, value]) => ({ label, value: formatCount(value), change: { short: "" } })),
      charts,
      note,
    };
  }

  function describeSite(site, window) {
    const unavailable = new Set(Array.isArray(site.unavailable) ? site.unavailable : []);
    const totals = site.totals && typeof site.totals === "object" ? site.totals : null;
    const name = siteNames[site.id] || String(site.label || "this site");
    const tiles = [];
    let headline = `Visitor numbers for ${name} could not be read in the latest update.`;
    if (totals?.current) {
      const visitors = totals.current.activeUsers;
      const trend = change(visitors, totals.previous?.activeUsers);
      headline = `${plural(visitors, "person", "people")} visited ${name} in the last 28 days${trend.text ? ` — ${trend.text}` : ""}.`;
      tiles.push(
        stat("People who visited", visitors, totals.previous?.activeUsers),
        stat("Engaged visits", totals.current.engagedSessions, totals.previous?.engagedSessions),
        stat("Page views", totals.current.views, totals.previous?.views),
      );
    }
    const actions = [];
    const events = site.events?.current;
    if (events && typeof events === "object") {
      for (const [key, value] of Object.entries(events)) actions.push(stat((count(value) === 1 && singularEventLabels[key]) || eventLabels[key] || key, value, site.events.previous?.[key]));
    }
    const charts = [];
    if (Array.isArray(site.chapters)) {
      charts.push(bars("Career Packet chapters", site.chapters.map(item => {
        const opened = count(item.views) || 0, read = count(item.reads) || 0;
        return {
          label: String(item.name || "(not set)"),
          value: opened,
          display: formatCount(opened),
          inner: opened ? Math.min(1, read / opened) : 0,
          note: opened ? `${Math.round(Math.min(1, read / opened) * 100)}% read to the end` : "",
        };
      }), "No chapter activity recorded yet.", { legend: ["Opened", "Read to the end"] }));
    }
    if (Array.isArray(site.downloads)) {
      charts.push(bars("Most-downloaded files", site.downloads.map(item => ({
        label: fileName(item.file), value: count(item.count) || 0, display: formatCount(item.count),
      })), "No downloads recorded yet."));
    }
    if (Array.isArray(site.topSources)) {
      charts.push(bars("Where visits came from", mergeByName(site.topSources, item => sourceName(item.sourceMedium), item => item.sessions), "No visits recorded.", { unit: "visits" }));
    }
    if (Array.isArray(site.topPages)) {
      charts.push(bars("Most-viewed pages", site.topPages.map(item => ({
        label: pageName(item.path), value: count(item.views) || 0, display: formatCount(item.views),
      })), "No page views recorded.", { unit: "views" }));
    }
    const missingNames = { totals: "visitor totals", events: "button clicks", dailyVisitors: "daily visitors", topPages: "top pages", topSources: "visit sources", chapters: "chapters", downloads: "downloads", gearly: "Gearly answers", gearlyTopics: "Gearly topics" };
    const missing = [...unavailable].map(key => missingNames[key] || key);
    return {
      id: String(site.id || ""),
      label: String(site.label || "Site"),
      headline,
      tiles,
      actions,
      daily: daily(site, window),
      charts,
      gearly: gearly(site, window),
      note: missing.length ? `Not available right now: ${missing.join(", ")}.` : "",
    };
  }

  function describe(summary, { now = Date.now() } = {}) {
    if (!summary || typeof summary !== "object" || summary.schemaVersion !== 1) {
      return { state: "error", message: "The website stats response wasn’t in the expected format." };
    }
    if (summary.status === "not-ready") {
      return { state: "empty", message: "The stats script is connected, but its first daily run hasn’t finished yet." };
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
      excluded: `${countries.length ? `Visits from ${countries.join(" and ")} are left out because they are almost all bots. ` : ""}${Array.isArray(summary.hostNames) && summary.hostNames.length ? "Test copies of the sites (on someone’s own computer) don’t count." : ""}`.trim(),
      sites: summary.sites.filter(site => site && typeof site === "object").map(site => describeSite(site, summary.window)),
    };
  }

  // ---- Rendering --------------------------------------------------------

  function element(doc, tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svg(doc, tag, attributes = {}) {
    const node = doc.createElementNS(svgNs, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    return node;
  }

  function renderDelta(doc, change) {
    const delta = element(doc, "span", `website-stats-delta is-${change.direction}`);
    const arrow = { up: "▲", down: "▼" }[change.direction];
    if (arrow) delta.append(element(doc, "span", "website-stats-delta-arrow", arrow));
    delta.append(doc.createTextNode(change.short));
    delta.setAttribute("aria-label", change.text);
    return delta;
  }

  function renderTile(doc, tile) {
    const node = element(doc, "div", "website-stats-tile");
    node.append(element(doc, "span", "website-stats-tile-label", tile.label), element(doc, "strong", "website-stats-tile-value", tile.value));
    if (tile.change.short) node.append(renderDelta(doc, tile.change));
    return node;
  }

  function renderActions(doc, actions) {
    const list = element(doc, "ul", "website-stats-actions");
    for (const action of actions) {
      const item = element(doc, "li");
      item.append(element(doc, "strong", "", action.value), doc.createTextNode(` ${/^[A-Z][a-z]/.test(action.label) && !/^GroupMe/.test(action.label) ? action.label[0].toLowerCase() + action.label.slice(1) : action.label}`));
      if (action.change.short) item.append(doc.createTextNode(" "), renderDelta(doc, action.change));
      list.append(item);
    }
    return list;
  }

  function niceMax(value) {
    if (value <= 4) return 4;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const step = [1, 2, 2.5, 5, 10].map(n => n * magnitude).find(n => value <= n * 2) || magnitude * 10;
    return step * 2;
  }

  function renderDaily(doc, chart, id) {
    const height = 128, left = 26, right = 8, top = 20, bottom = 20;
    const plotH = height - top - bottom;
    const max = niceMax(chart.max);
    const last = chart.points.length - 1;
    const y = value => top + plotH - (value / max) * plotH;
    const figure = element(doc, "figure", "website-stats-daily");
    const caption = element(doc, "figcaption", "website-stats-chart-title", "Daily visitors");
    const frame = element(doc, "div", "website-stats-daily-frame");
    frame.tabIndex = 0;
    frame.setAttribute("role", "img");
    frame.setAttribute("aria-label", `${chart.summary} Use the left and right arrow keys to read each day.`);
    const tooltip = element(doc, "div", "website-stats-tooltip");
    tooltip.hidden = true;
    // Drawn at the frame's real width so the 10px labels stay 10px on a phone.
    let width = 0, plot = null, crosshair = null, marker = null, x = () => 0, active = null;
    const draw = nextWidth => {
      width = nextWidth;
      const plotW = width - left - right;
      x = index => left + (index / last) * plotW;
      const next = svg(doc, "svg", { viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true", focusable: "false" });
      const splitX = (x(chart.split - 1) + x(chart.split)) / 2;
      next.append(svg(doc, "rect", { class: "website-stats-band", x: left, y: top, width: splitX - left, height: plotH }));
      for (const tick of [0, max / 2, max]) {
        next.append(svg(doc, "line", { class: "website-stats-grid", x1: left, x2: width - right, y1: y(tick), y2: y(tick) }));
        const label = svg(doc, "text", { class: "website-stats-axis", x: left - 6, y: y(tick) + 3, "text-anchor": "end" });
        label.textContent = numberFormat.format(tick);
        next.append(label);
      }
      const region = (text, at, anchor) => {
        const node = svg(doc, "text", { class: "website-stats-region", x: at, y: top - 8, "text-anchor": anchor });
        node.textContent = text;
        next.append(node);
      };
      region("28 days before", left + 2, "start");
      region("Last 28 days", width - right, "end");
      const path = chart.points.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join("");
      next.append(svg(doc, "path", { class: "website-stats-area", d: `${path}L${x(last).toFixed(1)},${y(0)}L${left},${y(0)}Z` }));
      next.append(svg(doc, "path", { class: "website-stats-line", d: path }));
      for (const index of [0, chart.split, last]) {
        const label = svg(doc, "text", { class: "website-stats-axis", x: x(index), y: height - 6, "text-anchor": index === 0 ? "start" : index === last ? "end" : "middle" });
        label.textContent = shortDate.format(dayValue(chart.points[index].date));
        next.append(label);
      }
      crosshair = svg(doc, "line", { class: "website-stats-crosshair", y1: top, y2: top + plotH, visibility: "hidden" });
      marker = svg(doc, "circle", { class: "website-stats-marker", r: 4, cx: x(last), cy: y(chart.points[last].value) });
      next.append(crosshair, marker);
      if (plot) plot.replaceWith(next);
      plot = next;
      if (active !== null) show(active);
    };
    const show = index => {
      active = Math.max(0, Math.min(last, index));
      const point = chart.points[active];
      crosshair.setAttribute("x1", x(active));
      crosshair.setAttribute("x2", x(active));
      crosshair.setAttribute("visibility", "visible");
      marker.setAttribute("cx", x(active));
      marker.setAttribute("cy", y(point.value));
      tooltip.replaceChildren(element(doc, "strong", "", plural(point.value, "visitor", "visitors")), element(doc, "span", "", `${point.label} · ${point.current ? "last 28 days" : "28 days before"}`));
      tooltip.hidden = false;
      const share = x(active) / width;
      tooltip.style.left = `${share * 100}%`;
      tooltip.style.transform = `translateX(${share > 0.7 ? "-100%" : share < 0.3 ? "0" : "-50%"})`;
    };
    const hide = () => {
      active = null;
      tooltip.hidden = true;
      crosshair.setAttribute("visibility", "hidden");
      marker.setAttribute("cx", x(last));
      marker.setAttribute("cy", y(chart.points[last].value));
    };
    draw(400);
    frame.addEventListener("pointermove", event => {
      const box = plot.getBoundingClientRect();
      if (!box.width) return;
      const vx = ((event.clientX - box.left) / box.width) * width;
      show(Math.round(((vx - left) / (width - left - right)) * last));
    });
    frame.addEventListener("pointerleave", hide);
    frame.addEventListener("blur", hide);
    frame.addEventListener("keydown", event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      show(step === -Infinity ? 0 : step === Infinity ? last : (active ?? last + (step < 0 ? 1 : -1)) + step);
    });
    if (typeof root.ResizeObserver === "function") {
      new root.ResizeObserver(([entry]) => {
        const measured = Math.round(entry.contentRect.width);
        if (measured >= 200 && Math.abs(measured - width) > 8) draw(measured);
      }).observe(frame);
    }
    frame.append(plot, tooltip);
    frame.id = `${id}-daily`;
    figure.append(caption, frame);
    return figure;
  }

  function renderCalendar(doc, chart, id) {
    const months = chart.months;
    // Every month gets as many rows as the longest one, so the card keeps its height.
    const rows = Math.max(...months.map(month => month.weeks.length));
    const calendar = element(doc, "details", "website-stats-calendar");
    calendar.id = `${id}-calendar`;
    const title = element(doc, "summary", "", "Visitors by date");
    title.id = `${id}-calendar-title`;
    const month = element(doc, "div");
    month.setAttribute("role", "group");
    month.setAttribute("aria-labelledby", title.id);

    const nav = element(doc, "div", "website-stats-calendar-nav");
    const label = element(doc, "strong");
    label.id = `${id}-calendar-month`;
    label.setAttribute("aria-live", "polite");
    const step = (name, path, amount) => {
      const button = element(doc, "button", "website-stats-calendar-step");
      button.type = "button";
      button.setAttribute("aria-label", name);
      const icon = svg(doc, "svg", { class: "ui-icon", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" });
      icon.append(svg(doc, "path", { d: path }));
      button.append(icon);
      button.addEventListener("click", () => { if (months[shown + amount]) show(shown + amount); });
      return button;
    };
    const previous = step("Previous month", "M15 5l-7 7 7 7", -1);
    const next = step("Next month", "M9 5l7 7-7 7", 1);
    nav.append(previous, label, next);

    const table = element(doc, "table");
    table.setAttribute("aria-labelledby", `${title.id} ${label.id}`);
    // The whole panel is a live region; only the month name should be read out on a change.
    table.setAttribute("aria-live", "off");
    const head = element(doc, "thead"), headRow = element(doc, "tr"), body = element(doc, "tbody");
    for (const name of weekdayNames) {
      const cell = element(doc, "th", "", name.slice(0, 3));
      cell.scope = "col";
      cell.abbr = name;
      headRow.append(cell);
    }
    head.append(headRow);
    table.append(head, body);

    const renderDay = day => {
      if (!day) return element(doc, "td");
      const cell = element(doc, "td", day.count === null ? "is-missing" : day.count === 0 ? "is-zero" : "has-visitors");
      const box = element(doc, "span", "website-stats-calendar-day");
      box.setAttribute("aria-hidden", "true");
      box.append(element(doc, "span", "", String(day.number)));
      if (day.count !== null) box.append(element(doc, "strong", day.count > 999 ? "is-long" : "", formatCount(day.count)));
      cell.append(box, element(doc, "span", "sr-only", day.text));
      return cell;
    };
    let shown = months.length - 1;
    function show(index) {
      shown = index;
      label.textContent = months[index].label;
      body.replaceChildren(...Array.from({ length: rows }, (_, week) => {
        const row = element(doc, "tr");
        const days = months[index].weeks[week];
        if (!days) row.setAttribute("aria-hidden", "true");
        row.append(...(days || Array(7).fill(null)).map(renderDay));
        return row;
      }));
      // aria-disabled instead of disabled, so the button keeps keyboard focus at either end.
      previous.setAttribute("aria-disabled", String(index === 0));
      next.setAttribute("aria-disabled", String(index === months.length - 1));
    }
    show(shown);
    month.append(nav, table, element(doc, "p", "website-stats-calendar-note", `Numbers cover ${chart.covers}. Each new day is added the next morning.`));
    calendar.append(title, month);
    return calendar;
  }

  function renderBars(doc, chart) {
    const group = element(doc, "figure", "website-stats-bars");
    group.append(element(doc, "figcaption", "website-stats-chart-title", chart.title));
    if (chart.legend) {
      const legend = element(doc, "div", "website-stats-legend");
      chart.legend.forEach((name, index) => {
        const item = element(doc, "span");
        item.append(element(doc, "span", `website-stats-swatch${index ? " is-inner" : ""}`), doc.createTextNode(name));
        legend.append(item);
      });
      group.append(legend);
    }
    if (!chart.items.length) {
      group.append(element(doc, "p", "website-stats-empty", chart.empty));
      return group;
    }
    const list = element(doc, "ol", "website-stats-bar-list");
    for (const item of chart.items) {
      const row = element(doc, "li", "website-stats-bar-row");
      const label = element(doc, "span", "website-stats-bar-label", item.label);
      if (item.note) label.append(element(doc, "small", "", item.note));
      const track = element(doc, "span", "website-stats-bar-track");
      track.setAttribute("aria-hidden", "true");
      const bar = element(doc, "span", `website-stats-bar${item.inner !== undefined ? " is-outer" : ""}`);
      bar.style.width = `${Math.max(item.value ? 1.5 : 0, item.share * 100)}%`;
      if (item.inner !== undefined && item.inner > 0) {
        const inner = element(doc, "span", "website-stats-bar-inner");
        inner.style.width = `${item.inner * 100}%`;
        bar.append(inner);
      }
      track.append(bar);
      const value = element(doc, "span", "website-stats-bar-value", item.display);
      if (chart.unit) value.setAttribute("aria-label", `${item.display} ${chart.unit}`);
      row.append(label, track, value);
      list.append(row);
    }
    group.append(list);
    return group;
  }

  function renderGearly(doc, gearly, id) {
    const block = element(doc, "div", "website-stats-gearly");
    const title = element(doc, "h4", "", "Gearly, the chat guide");
    title.id = `${id}-gearly-title`;
    block.setAttribute("role", "group");
    block.setAttribute("aria-labelledby", title.id);
    block.append(title, element(doc, "p", "website-stats-headline", gearly.headline));
    if (gearly.counts.length) block.append(renderActions(doc, gearly.counts));
    for (const chart of gearly.charts) block.append(renderBars(doc, chart));
    if (gearly.note) block.append(element(doc, "p", "website-stats-note", gearly.note));
    return block;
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
        container.append(element(doc, "p", "website-stats-warning", "These numbers are more than three days old. The daily update may have stopped; check the script’s Executions log."));
      }
      const grid = element(doc, "div", "website-stats-sites");
      for (const site of view.sites) {
        const card = element(doc, "section", "website-stats-site");
        const headingId = `website-stats-${site.id || "site"}-title`;
        card.setAttribute("aria-labelledby", headingId);
        const heading = element(doc, "h3", "", site.label);
        heading.id = headingId;
        card.append(heading, element(doc, "p", "website-stats-headline", site.headline));
        if (site.tiles.length) {
          const tiles = element(doc, "div", "website-stats-tiles");
          tiles.append(...site.tiles.map(tile => renderTile(doc, tile)));
          card.append(tiles);
        }
        if (site.actions.length) card.append(renderActions(doc, site.actions));
        // Phones show the highlights only; the charts open with one tap.
        const expand = element(doc, "details", "website-stats-expand");
        expand.append(element(doc, "summary", "", "Show charts"));
        const phone = typeof root.matchMedia === "function" ? root.matchMedia("(max-width: 720px)") : null;
        expand.open = !phone?.matches;
        phone?.addEventListener?.("change", event => { expand.open = !event.matches; });
        expand.addEventListener("toggle", () => { expand.firstChild.textContent = expand.open ? "Hide charts" : "Show charts"; });
        if (site.daily) {
          const dailyId = `website-stats-${site.id || "site"}`;
          expand.append(renderDaily(doc, site.daily, dailyId), renderCalendar(doc, site.daily, dailyId));
        }
        // The Career Packet's chapter chart is tall, so it shows one chart up front and the
        // website shows two; the rest wait behind "More details" and the cards stay level.
        // Gearly's charts make the website card longer, so the Career Packet then shows two more.
        const shown = !site.charts.some(chart => chart.legend) ? 2 : view.sites.some(other => other.gearly?.charts.length) ? 3 : 1;
        const more = site.charts.slice(shown);
        site.charts.slice(0, shown).forEach((chart, index) => {
          const figure = renderBars(doc, chart);
          if (shown === 3 && index > 0) figure.classList.add("is-extra");
          expand.append(figure);
        });
        if (more.length) {
          const details = element(doc, "details", "website-stats-more");
          details.append(element(doc, "summary", "", `More details (${more.length} more ${more.length === 1 ? "chart" : "charts"})`));
          for (const chart of more) details.append(renderBars(doc, chart));
          expand.append(details);
        }
        if (site.gearly) expand.append(renderGearly(doc, site.gearly, `website-stats-${site.id || "site"}`));
        card.append(expand);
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
      render(container, { state: "empty", message: "Website stats aren’t connected yet. Follow integrations/apps-script/ANALYTICS_SUMMARY.md to set up the daily script." }, { reportUrl, onSample: showSample });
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
