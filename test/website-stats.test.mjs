import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const script = vm.createContext({});
vm.runInContext(read("integrations/apps-script/AnalyticsSummary.gs.example"), script);
const hub = { Intl, Date };
vm.runInNewContext(read("assets/js/website-stats.js"), hub);
const { describe } = hub.ASME_WEBSITE_STATS;
const sample = JSON.parse(read("data/website-stats-sample.json"));

const row = (dims, metrics) => ({ dimensionValues: dims.map(value => ({ value })), metricValues: metrics.map(value => ({ value: String(value) })) });

function fakeAnalytics({ fail = () => false } = {}) {
  const calls = [];
  const runReport = (propertyId, request) => {
    calls.push({ propertyId, request: plain(request) });
    const dims = (request.dimensions || []).map(d => d.name).join(",");
    const current = request.dateRanges[0].startDate === "2026-11-15";
    if (fail(propertyId, dims)) throw new Error("Field customEvent:chapter_name is not a valid dimension.");
    if (!dims) return { rows: [row([], current ? [412, 268, 1385] : [367, 241, 1290])] };
    if (dims === "eventName") {
      const gearly = [row(["gearly_answered"], [46]), row(["gearly_unsure"], [5]), row(["gearly_missed"], [7]), row(["gearly_opened"], [80])];
      return { rows: current ? [row(["sign_up"], [19]), row(["join_groupme"], [11]), row(["page_view"], [999]), ...gearly] : [row(["sign_up"], [14])] };
    }
    if (dims === "date") return { rows: [row(["20261018"], [5]), row(["20261212"], [9]), row(["20261213"], [99]), row(["bad"], [1])] };
    if (dims === "pagePath") return { rows: [row(["/asme/"], [402]), row(["/asme/calendar/"], [233])] };
    if (dims === "sessionSourceMedium") return { rows: [row(["google / organic"], [196])] };
    if (dims === "customEvent:chapter_name,eventName") {
      return { rows: [row(["Resume", "view_chapter"], [92]), row(["Resume", "chapter_read"], [38]), row(["Interviews", "view_chapter"], [120]), row(["", "chapter_read"], [2])] };
    }
    if (dims === "customEvent:gearly_topic,eventName") {
      return { rows: [
        row(["events", "gearly_answered"], [12]), row(["events", "gearly_unsure"], [2]), row(["events", "gearly_missed"], [2]), row(["none", "gearly_missed"], [4]),
        row(["(not set)", "gearly_answered"], [30]), row(["Typed Text?", "gearly_missed"], [9]), row(["constructor", "gearly_answered"], [1]), row(["events", "page_view"], [99]),
      ] };
    }
    if (dims === "customEvent:file_name") return { rows: [row(["resume-template.docx"], [24])] };
    return {};
  };
  return { calls, runReport };
}

const build = (analytics, log = () => {}) => plain(script.buildWebsiteStats_(analytics.runReport, { today: "2026-12-13", generatedAt: "2026-12-13T11:00:00.000Z", log }));

test("the report window is the last 28 full days and the 28 days before", () => {
  assert.deepEqual(plain(script.websiteStatsWindow_("2026-12-13", 28)), {
    current: { startDate: "2026-11-15", endDate: "2026-12-12" },
    previous: { startDate: "2026-10-18", endDate: "2026-11-14" },
  });
  assert.deepEqual(plain(script.websiteStatsWindow_("2027-03-01", 28)).current, { startDate: "2027-02-01", endDate: "2027-02-28" });
  assert.throws(() => script.websiteStatsWindow_("12/13/2026", 28));
});

test("daily visitors are asked for across both periods in date order", () => {
  const analytics = fakeAnalytics();
  build(analytics);
  const daily = analytics.calls.find(call => call.request.dimensions?.[0]?.name === "date").request;
  assert.deepEqual(daily.dateRanges, [{ startDate: "2026-10-18", endDate: "2026-12-12" }]);
  assert.deepEqual(daily.metrics, [{ name: "activeUsers" }]);
  assert.deepEqual(daily.orderBys, [{ dimension: { dimensionName: "date" } }]);
});

test("every GA request reads only the live chapter sites and leaves out China and Singapore", () => {
  const analytics = fakeAnalytics();
  build(analytics);
  assert.deepEqual([...new Set(analytics.calls.map(call => call.propertyId))], ["555461601", "555245811"]);
  const exclusion = { notExpression: { filter: { fieldName: "country", inListFilter: { values: ["China", "Singapore"] } } } };
  const hosts = { "555461601": "org.osu.edu", "555245811": "asme-osu.github.io" };
  const flatten = expression => expression.andGroup ? expression.andGroup.expressions.flatMap(flatten) : [expression];
  for (const { propertyId, request } of analytics.calls) {
    const parts = flatten(request.dimensionFilter).map(part => JSON.stringify(part));
    assert.ok(parts.includes(JSON.stringify(exclusion)), JSON.stringify(request.dimensionFilter));
    assert.ok(parts.includes(JSON.stringify({ filter: { fieldName: "hostName", stringFilter: { matchType: "EXACT", value: hosts[propertyId] } } })), "only the live site's traffic counts");
    for (const dimension of request.dimensions || []) {
      assert.match(dimension.name, /^(?:eventName|date|pagePath|sessionSourceMedium|customEvent:chapter_name|customEvent:file_name|customEvent:gearly_topic)$/, "no visitor-level dimensions");
    }
  }
});

test("the summary has plain totals, event counts, top lists and Career Packet chapters", () => {
  const summary = build(fakeAnalytics());
  assert.equal(summary.schemaVersion, 1);
  assert.deepEqual(summary.excludedCountries, ["China", "Singapore"]);
  assert.deepEqual(summary.hostNames, ["org.osu.edu", "asme-osu.github.io"]);
  const [website, packet] = summary.sites;
  assert.deepEqual(website.totals, { current: { activeUsers: 412, engagedSessions: 268, views: 1385 }, previous: { activeUsers: 367, engagedSessions: 241, views: 1290 } });
  assert.deepEqual(website.events, { current: { sign_up: 19, join_groupme: 11 }, previous: { sign_up: 14, join_groupme: 0 } });
  assert.deepEqual(website.topPages[0], { path: "/asme/", views: 402 });
  assert.equal(website.dailyVisitors.length, 56);
  assert.equal(website.dailyVisitors[0], 5, "day 1 is the first day of the earlier period");
  assert.equal(website.dailyVisitors[55], 9, "the last day is yesterday; today is ignored");
  assert.equal(website.dailyVisitors.reduce((a, b) => a + b, 0), 14);
  assert.deepEqual(website.topSources, [{ sourceMedium: "google / organic", sessions: 196 }]);
  assert.equal(website.chapters, undefined);
  assert.deepEqual(website.gearly, { answered: 46, unsure: 5, missed: 7 });
  // Only fixed topic IDs are kept, and each question lands in one of the two lists.
  assert.deepEqual(website.gearlyTopics, {
    asked: [{ topic: "events", count: 14 }, { topic: "constructor", count: 1 }],
    missed: [{ topic: "none", count: 4 }, { topic: "events", count: 2 }],
  });
  assert.equal(packet.gearly, undefined, "Gearly is only on the chapter website");
  assert.equal(packet.gearlyTopics, undefined);
  assert.deepEqual(packet.chapters, [
    { name: "Interviews", views: 120, reads: 0 },
    { name: "Resume", views: 92, reads: 38 },
    { name: "(not set)", views: 0, reads: 2 },
  ]);
  assert.deepEqual(packet.downloads, [{ file: "resume-template.docx", count: 24 }]);
  assert.deepEqual(packet.unavailable, []);
});

test("a failing section is listed as unavailable without hiding the rest or leaking the error", () => {
  const logged = [];
  const analytics = fakeAnalytics({ fail: (_, dims) => dims.startsWith("customEvent:") });
  const summary = build(analytics, message => logged.push(message));
  const packet = summary.sites[1];
  assert.deepEqual(packet.unavailable, ["chapters", "downloads"]);
  assert.equal(packet.chapters, null);
  assert.equal(packet.totals.current.activeUsers, 412);
  assert.deepEqual(summary.sites[0].unavailable, ["gearlyTopics"]);
  assert.equal(logged.length, 3);
  assert.doesNotMatch(JSON.stringify(summary), /not a valid dimension/);
  assert.equal(script.saveWebsiteStats_(summary, null).status, "saved");
});

test("Gearly topics that aren't registered in Analytics yet don't hide the answer counts", () => {
  const summary = build(fakeAnalytics({ fail: (_, dims) => dims.startsWith("customEvent:gearly_topic") }));
  const [website, packet] = summary.sites;
  assert.deepEqual(website.unavailable, ["gearlyTopics"]);
  assert.deepEqual([website.gearly, website.gearlyTopics], [{ answered: 46, unsure: 5, missed: 7 }, null]);
  assert.deepEqual(packet.unavailable, []);
  const view = plain(describe(summary)).sites[0];
  assert.match(view.gearly.headline, /^Gearly answered 46 of 58 questions \(79%\)/);
  assert.deepEqual(view.gearly.charts, []);
  assert.equal(view.note, "Not available right now: Gearly topics.");
});

test("a summary with the longest realistic values still fits in one Script Property", () => {
  const summary = build(fakeAnalytics());
  const long = (text, length) => text.padEnd(length, "x");
  const fill = (size, make) => Array.from({ length: size }, (_, index) => make(index));
  for (const site of summary.sites) {
    site.dailyVisitors = fill(56, () => 1234);
    site.topPages = fill(5, index => ({ path: long(`/asme/page-${index}/`, 80), views: 12345 }));
    site.topSources = fill(5, index => ({ sourceMedium: long(`source-${index} / `, 60), sessions: 12345 }));
  }
  summary.sites[1].chapters = fill(10, index => ({ name: long(`Chapter ${index} `, 60), views: 12345, reads: 12345 }));
  summary.sites[1].downloads = fill(5, index => ({ file: long(`file-${index}-`, 80), count: 12345 }));
  const topics = () => fill(40, index => ({ topic: long(`student-topic-${index}-`, 32), count: 12345 }));
  summary.sites[0].gearlyTopics = { asked: topics(), missed: topics() };
  const saved = script.saveWebsiteStats_(summary, null);
  assert.equal(saved.status, "saved");
  const [website, packet] = JSON.parse(saved.text).sites;
  assert.equal(packet.chapters.length, 10, "every chapter is kept");
  assert.ok(website.gearlyTopics.asked.length >= 10 && website.gearlyTopics.missed.length >= 10, "only the least-asked topics can go");
});

test("a summary with every list at its limit is shortened and still saved", () => {
  const summary = build(fakeAnalytics());
  const long = (text, length) => text.padEnd(length, "x");
  const fill = (size, make) => Array.from({ length: size }, (_, index) => make(index));
  for (const site of summary.sites) {
    site.dailyVisitors = fill(56, () => 1234);
    site.topPages = fill(5, index => ({ path: long(`/asme/page-${index}/`, 120), views: 12345 }));
    site.topSources = fill(5, index => ({ sourceMedium: long(`source-${index} / `, 120), sessions: 12345 }));
  }
  summary.sites[1].chapters = fill(10, index => ({ name: long(`Chapter ${index} `, 120), views: 12345, reads: 12345 }));
  summary.sites[1].downloads = fill(5, index => ({ file: long(`file-${index}-`, 120), count: 12345 }));
  const topics = () => fill(40, index => ({ topic: long(`topic-${index}-`, 60), count: 12345 - index }));
  summary.sites[0].gearlyTopics = { asked: topics(), missed: topics() };
  assert.ok(JSON.stringify(summary).length > 8500, "the test summary really is too long");
  const saved = script.saveWebsiteStats_(summary, null);
  assert.equal(saved.status, "saved");
  assert.ok(saved.text.length <= 8500);
  const [website, packet] = JSON.parse(saved.text).sites;
  assert.deepEqual(website.gearlyTopics, { asked: topics().slice(0, 10), missed: topics().slice(0, 10) }, "the most-asked topics stay");
  assert.equal(packet.chapters.length, 5);
});

test("two IDs for one Gearly topic are added up before the top five is picked", () => {
  const summary = build(fakeAnalytics());
  const others = ["events", "trips", "sponsors", "attire", "rsvp", "interview", "size", "office"].map(topic => [topic, 11]);
  for (const [event, list] of [["gearly_answered", "asked"], ["gearly_missed", "missed"]]) {
    const rows = [...others, ["join", 6], ["student-join", 6]].map(([topic, count]) => row([topic, event], [count]));
    summary.sites[0].gearlyTopics = plain(script.readGearlyTopics_({ rows }));
    const saved = script.saveWebsiteStats_(summary, null);
    const charts = plain(describe(JSON.parse(saved.text))).sites[0].gearly.charts;
    const { items } = charts[list === "asked" ? 0 : 1];
    assert.equal(items.length, 5, list);
    assert.deepEqual([items[0].label, items[0].value], ["Joining", 12], list);
  }
});

test("a run where every section fails keeps the last good summary", () => {
  const summary = build(fakeAnalytics({ fail: () => true }));
  assert.deepEqual(plain(script.saveWebsiteStats_(summary, '{"schemaVersion":1}')), { status: "kept-previous", store: false });
  assert.deepEqual(plain(script.saveWebsiteStats_(summary, null)), { status: "failed", store: false });
  const saved = script.saveWebsiteStats_(build(fakeAnalytics()), null);
  assert.ok(saved.store && saved.text.length < 8500);
});

test("the web app serves only a stored summary or a not-ready marker", () => {
  const notReady = JSON.stringify({ schemaVersion: 1, status: "not-ready" });
  assert.equal(script.websiteStatsResponse_(null), notReady);
  assert.equal(script.websiteStatsResponse_("not json"), notReady);
  assert.equal(script.websiteStatsResponse_('{"schemaVersion":2}'), notReady);
  const stored = JSON.stringify(build(fakeAnalytics()));
  assert.equal(script.websiteStatsResponse_(stored), stored);
});

test("the manifest uses the read-only Analytics Data service and a chapter-run web app", () => {
  const manifest = JSON.parse(read("integrations/apps-script/AnalyticsSummary.appsscript.json.example"));
  assert.deepEqual(manifest.dependencies.enabledAdvancedServices, [{ userSymbol: "AnalyticsData", serviceId: "analyticsdata", version: "v1beta" }]);
  assert.deepEqual(manifest.oauthScopes, ["https://www.googleapis.com/auth/analytics.readonly", "https://www.googleapis.com/auth/script.scriptapp"]);
  assert.deepEqual(manifest.webapp, { executeAs: "USER_DEPLOYING", access: "ANYONE_ANONYMOUS" });
  const source = read("integrations/apps-script/AnalyticsSummary.gs.example");
  assert.match(source, /function doGet\(\) \{\s*var stored = PropertiesService\.getScriptProperties\(\)\.getProperty\(WEBSITE_STATS\.storageKey\);/);
  assert.doesNotMatch(source, /UrlFetchApp|getOAuthToken|setProperty\((?!WEBSITE_STATS\.storageKey)/);
});

test("the sample JSON matches what the script produces", () => {
  const built = build(fakeAnalytics());
  const shape = value => Array.isArray(value) ? [value.length ? shape(value[0]) : null] : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, shape(value[key])])) : typeof value;
  const { sample: flag, ...rest } = sample;
  assert.equal(flag, true);
  assert.deepEqual(shape(rest), shape(built));
});

test("the Hub describes the numbers in plain words", () => {
  const view = plain(describe(sample, { now: Date.parse("2026-12-08T12:00:00Z") }));
  assert.equal(view.state, "ready");
  assert.equal(view.sample, true);
  assert.equal(view.stale, false);
  assert.equal(view.updated, "Updated Dec 7, 2026");
  assert.equal(view.period, "Nov 9, 2026 – Dec 6, 2026, compared with Oct 12, 2026 – Nov 8, 2026");
  assert.match(view.excluded, /China and Singapore are left out/);
  assert.match(view.excluded, /Test copies of the sites .* don’t count\.$/);
  const [website, packet] = view.sites;
  assert.equal(website.headline, "412 people visited the chapter website in the last 28 days — up 12% from the 28 days before.");
  assert.deepEqual(website.tiles.map(t => [t.label, t.value, t.change.short, t.change.direction, t.previous]), [
    ["People who visited", "412", "12%", "up", "367"],
    ["Engaged visits", "268", "11%", "up", "241"],
    ["Page views", "1,385", "7%", "up", "1,290"],
  ]);
  assert.deepEqual(website.actions.map(t => [t.label, t.value, t.change.text]), [
    ["Sign-up clicks", "19", "up 36% from the 28 days before"],
    ["GroupMe join clicks", "11", "about the same as the 28 days before"],
  ]);
  assert.equal(website.daily.points.length, 56);
  assert.equal(website.daily.split, 28);
  assert.deepEqual([website.daily.points[0].date, website.daily.points[0].current, website.daily.points[28].date, website.daily.points[28].current], ["2026-10-12", false, "2026-11-09", true]);
  assert.match(website.daily.summary, /^Daily visitors over the last 56 days\. In the last 28 days the busiest day was \w{3}, \w{3} \d+ with \d+ visitors\.$/);
  const sources = website.charts.find(chart => chart.title === "Where visits came from");
  assert.deepEqual(sources.items.slice(0, 2).map(i => [i.label, i.display, Number(i.share.toFixed(2))]), [["Google search", "196", 1], ["Typed in or bookmarked", "141", 0.72]]);
  assert.match(packet.headline, /^96 people visited the Career Packet .* down 8%/);
  assert.equal(packet.tiles[0].change.direction, "down");
  assert.equal(packet.actions.find(t => t.label === "Chapters opened").change.short, "New");
  const chapters = packet.charts[0];
  assert.deepEqual(chapters.legend, ["Opened", "Read to the end"]);
  assert.deepEqual([chapters.items[0].label, chapters.items[0].display, chapters.items[0].note, Number(chapters.items[0].inner.toFixed(2))], ["Resume", "92", "41% read to the end", 0.41]);
  assert.equal(website.note, "");
});

test("the calendar covers only the months with numbers and never shows a missing day as 0", () => {
  const copy = structuredClone(sample);
  copy.sites[0].dailyVisitors[1] = 0;
  copy.sites[0].dailyVisitors[2] = null;
  copy.sites[0].dailyVisitors[3] = 1;
  const { months, covers, points } = plain(describe(copy)).sites[0].daily;
  assert.equal(covers, "Oct 12 – Dec 6");
  assert.deepEqual(months.map(month => month.label), ["October 2026", "November 2026", "December 2026"]);
  for (const month of months) assert.ok(month.weeks.every(week => week.length === 7));
  const days = months.map(month => month.weeks.flat().filter(Boolean));
  assert.deepEqual(days.map(list => list.length), [31, 30, 31]);
  // October 1, 2026 is a Thursday.
  assert.deepEqual(months[0].weeks[0].map(day => day?.number ?? null), [null, null, null, null, 1, 2, 3]);
  assert.deepEqual(days[0].slice(10, 15).map(day => day.text), [
    "October 11: no number", `October 12: ${points[0].value} visitors`, "October 13: 0 visitors", "October 14: no number", "October 15: 1 visitor",
  ]);
  assert.deepEqual(days[2].slice(5, 7).map(day => day.count), [copy.sites[0].dailyVisitors[55], null]);
  // Every covered day lands on the calendar once, in order.
  assert.deepEqual(days.flat().map(day => day.count).filter(value => value !== null), copy.sites[0].dailyVisitors.filter(value => value !== null));
});

test("a period that crosses New Year keeps its months in order", () => {
  const copy = structuredClone(sample);
  copy.window = { days: 28, previous: { startDate: "2026-12-06", endDate: "2027-01-02" }, current: { startDate: "2027-01-03", endDate: "2027-01-30" } };
  const { months } = plain(describe(copy)).sites[1].daily;
  assert.deepEqual(months.map(month => [month.label, month.weeks.length]), [["December 2026", 5], ["January 2027", 6]]);
});

test("Gearly's two stats show a plain answer rate and topics in plain names", () => {
  const { gearly } = plain(describe(sample)).sites[0];
  assert.equal(gearly.headline, "Gearly answered 46 of 58 questions (79%) in the last 28 days.");
  assert.deepEqual(gearly.counts.map(item => `${item.value} ${item.label}`), ["46 answered", "5 offered choices", "7 not answered"]);
  assert.deepEqual(gearly.charts.map(chart => chart.title), ["What people ask Gearly about", "Closest topic when Gearly had no answer"]);
  // "join" and "student-join" are one topic to a reader.
  assert.deepEqual(gearly.charts[0].items.map(item => [item.label, item.display]), [["Upcoming events", "14"], ["Joining", "12"], ["Member points", "8"], ["Sponsor cost", "4"], ["Goals and career tools", "4"]]);
  assert.deepEqual(gearly.charts[1].items.map(item => [item.label, item.display]), [["No matching topic", "4"], ["Upcoming events", "2"], ["Parking", "1"]]);
  assert.equal(plain(describe(sample)).sites[1].gearly, null);
});

test("Gearly's rate is never rounded to perfect or zero, and no questions is not 0%", () => {
  const show = (gearly, extra = {}) => {
    const copy = structuredClone(sample);
    Object.assign(copy.sites[0], { gearly }, extra);
    return plain(describe(copy)).sites[0].gearly;
  };
  assert.match(show({ answered: 999, unsure: 0, missed: 1 }).headline, /999 of 1,000 questions \(99%\)/);
  assert.match(show({ answered: 1, unsure: 0, missed: 999 }).headline, /\(1%\)/);
  assert.match(show({ answered: 0, unsure: 1, missed: 1 }).headline, /0 of 2 questions \(0%\)/);
  assert.match(show({ answered: 1, unsure: 0, missed: 0 }).headline, /1 of 1 question \(100%\)/);
  const none = show({ answered: 0, unsure: 0, missed: 0 });
  assert.deepEqual([none.headline, none.counts, none.charts], ["No one has asked Gearly a question in the last 28 days.", [], []]);
  assert.doesNotMatch(JSON.stringify(none), /%/);
  // Questions exist, but the topic was only registered afterwards.
  assert.equal(show({ answered: 2, unsure: 0, missed: 0 }, { gearlyTopics: { asked: [], missed: [] } }).charts.length, 1);
  // A summary from before the script collected Gearly has no such block and no complaint.
  const old = structuredClone(sample);
  delete old.sites[0].gearly;
  delete old.sites[0].gearlyTopics;
  assert.deepEqual([describe(old).sites[0].gearly, describe(old).sites[0].note], [null, ""]);
});

test("Gearly says when counting began only while the period reaches back before it", () => {
  const note = (startDate, endDate) => {
    const copy = structuredClone(sample);
    copy.window.current = { startDate, endDate };
    return describe(copy).sites[0].gearly.note;
  };
  assert.equal(note("2026-11-29", "2026-12-26"), "Counting began Dec 26, 2026.");
  assert.equal(note("2026-12-26", "2027-01-22"), "");
});

test("pages, sources and files get plain names", () => {
  const view = plain(describe(sample));
  const chart = (site, title) => view.sites[site].charts.find(c => c.title === title).items.map(i => i.label);
  assert.deepEqual(chart(0, "Most-viewed pages"), ["Home page", "Calendar page", "Membership page", "Points page", "Sponsors page"]);
  assert.deepEqual(chart(0, "Where visits came from"), ["Google search", "Typed in or bookmarked", "Instagram", "GroupMe", "Bing search"]);
  assert.deepEqual(chart(1, "Most-viewed pages"), ["Home page", "Resume page", "Career fair page", "Interviews page", "Internships page"]);
  assert.deepEqual(chart(1, "Where visits came from"), ["Typed in or bookmarked", "Chapter website", "Google search"]);
  assert.deepEqual(chart(1, "Most-downloaded files"), ["Resume template (Word)", "Cover letter template (Word)", "Career fair checklist (PDF)"]);
  const copy = structuredClone(sample);
  copy.sites[0].topSources = [
    { sourceMedium: "linkedin.com / referral", sessions: 4 }, { sourceMedium: "lnkd.in / referral", sessions: 3 },
    { sourceMedium: "l.facebook.com / referral", sessions: 2 }, { sourceMedium: "(not set) / (not set)", sessions: 1 },
  ];
  copy.sites[0].topPages = [{ path: "/asme/about-us/?ref=x", views: 1 }, { path: "/other/", views: 1 }, { path: "", views: 1 }];
  const site = plain(describe(copy)).sites[0];
  assert.deepEqual(site.charts.find(c => c.title === "Where visits came from").items.map(i => [i.label, i.value]), [["LinkedIn", 7], ["Facebook", 2], ["Unknown", 1]]);
  assert.deepEqual(site.charts.find(c => c.title === "Most-viewed pages").items.map(i => i.label), ["About us page", "Other page", "(not set)"]);
});

test("a missing or wrong-length daily series simply leaves the chart out", () => {
  for (const dailyVisitors of [undefined, [1, 2, 3], "x"]) {
    const copy = structuredClone(sample);
    copy.sites[0].dailyVisitors = dailyVisitors;
    assert.equal(describe(copy).sites[0].daily, null);
  }
});

test("the Hub flags old, partial, not-ready and malformed summaries", () => {
  // Daily updates: three days without one is flagged.
  assert.equal(describe(sample, { now: Date.parse("2026-12-10T10:00:00Z") }).stale, false);
  assert.equal(describe(sample, { now: Date.parse("2026-12-10T12:00:00Z") }).stale, true);
  const partial = structuredClone(sample);
  Object.assign(partial.sites[1], { chapters: null, downloads: null, totals: null, unavailable: ["totals", "dailyVisitors", "chapters", "downloads"] });
  const packet = describe(partial).sites[1];
  assert.equal(packet.note, "Not available right now: visitor totals, daily visitors, chapters, downloads.");
  assert.match(packet.headline, /could not be read/);
  assert.equal(describe({ schemaVersion: 1, status: "not-ready" }).state, "empty");
  for (const bad of [null, [], {}, { schemaVersion: 2 }, { schemaVersion: 1, status: "ok", sites: [] }]) {
    assert.equal(describe(bad).state, "error");
  }
});

test("the installer replaces any old trigger with one daily run at 6 a.m.", () => {
  const removed = [];
  const created = [];
  const builder = { schedule: {} };
  const chain = {
    timeBased() { return chain; },
    everyDays(days) { builder.schedule.days = days; return chain; },
    everyWeeks() { throw new Error("weekly schedule"); },
    onWeekDay() { throw new Error("weekly schedule"); },
    atHour(hour) { builder.schedule.hour = hour; return chain; },
    create() { created.push({ ...builder.schedule }); },
  };
  const context = vm.createContext({
    ScriptApp: {
      getProjectTriggers: () => [{ getHandlerFunction: () => "refreshWebsiteStats" }, { getHandlerFunction: () => "somethingElse" }],
      deleteTrigger: (trigger) => removed.push(trigger.getHandlerFunction()),
      newTrigger: (name) => { builder.schedule = { name }; return chain; },
    },
  });
  vm.runInContext(read("integrations/apps-script/AnalyticsSummary.gs.example"), context);
  context.refreshWebsiteStats = () => "saved";
  assert.equal(typeof context.installWeeklyTrigger, "undefined");
  assert.equal(context.installDailyTrigger(), "saved");
  assert.deepEqual(removed, ["refreshWebsiteStats"]);
  assert.deepEqual(created, [{ name: "refreshWebsiteStats", days: 1, hour: 6 }]);
});

test("a single action reads as singular and newsletter tracking hosts get a plain name", () => {
  const summary = structuredClone(sample);
  const site = summary.sites[0];
  site.events.current.sign_up = 1;
  site.topSources = [{ sourceMedium: "n9zki.r.sp1-brevo.net / referral", sessions: 4 }];
  const described = describe(summary).sites[0];
  assert.equal(described.actions.find(({ label }) => /sign-up/i.test(label)).label, "Sign-up click");
  assert.equal(described.charts.find(({ title }) => title === "Where visits came from").items[0].label, "Newsletter email");
});
