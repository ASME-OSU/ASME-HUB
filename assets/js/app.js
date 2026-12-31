(function () {
  "use strict";

  const config = window.ASME_HUB_CONFIG;
  const unlockStorageKey = "asmeHubUnlockedUntil";
  const accessAttemptsKey = "asmeHubAccessAttempts";
  const themeStorageKey = "asmeHubTheme";
  const sidebarStorageKey = "asmeHubSidebarCollapsed";
  const roleStorageKey = "asmeHubOfficerRoleV1";
  const customLinksStorageKey = "asmeHubCustomLinksV1";
  const personalPrioritiesStorageKey = "asmeHubPersonalPrioritiesV1";
  const yearSettingsStorageKey = "asmeHubYearSettingsPreviewV2";
  const calendarCacheKeyPrefix = "asmeHubCalendarCacheV2:";
  const calendarDisplayTimeZone = "America/New_York";
  const calendarSnapshotUrl =
    window.location.protocol === "file:" && config.calendarSnapshotUrl
      ? config.calendarSnapshotUrl
      : "./data/calendar.json";
  const academicCalendarTitles = new Map(
    Object.entries(config.academicCalendarTitles || {}).flatMap(([label, titles]) =>
      [label, ...titles].map((title) => [title.trim().toLowerCase(), label]),
    ),
  );
  const calendarLiveMaxAgeMs = 6 * 60 * 60 * 1000;
  const calendarNoticeMaxAgeMs = 26 * 60 * 60 * 1000;
  const calendarFallbackMaxAgeMs = 24 * 60 * 60 * 1000;
  const calendarLocationReviewLimit = 6;
  // A device clock a few minutes slow must not make fresh data look like it is from the future.
  const clockSlackMs = 10 * 60 * 1000;
  const checkInSetupWindowMs = 7 * 24 * 60 * 60 * 1000;
  // Returning to a tab that has been open this long refreshes its numbers in place.
  const dashboardRefreshAfterMs = 30 * 60 * 1000;
  let dashboardLoadedAt = 0;
  const defaultDocumentTitle = document.title;
  const numberFormatter = new Intl.NumberFormat("en-US");
  const currencyFormatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const chartPalette = [
    "var(--chart-series-1)",
    "var(--chart-series-2)",
    "var(--chart-series-3)",
    "var(--chart-series-4)",
    "var(--chart-series-5)",
    "var(--chart-series-6)",
    "var(--chart-series-7)",
  ];
  const eventTypeColumns = [
    { column: 2, name: "General Body" },
    { column: 3, name: "Social" },
    { column: 4, name: "Company Info Sessions" },
    { column: 5, name: "Technical Workshops" },
    { column: 6, name: "Build Nights / Projects" },
    { column: 7, name: "Volunteering / Outreach" },
    { column: 8, name: "Committee Work" },
  ];
  const minimumReliableSample = 5;
  const officerRoles = {
    all: {
      label: "All officers",
      viewLabel: "All-officer view",
      focusSelector: ".dashboard-band-overview",
      resourceTitles: [
        "Event Operations",
        "Officer Task Tracker",
        "Attendance Check-In",
        "Points Master",
      ],
      resourceCategories: ["Operations", "Attendance"],
      priorityTerms: [],
      commandOrder: ["upcoming", "personal", "role"],
    },
    president: {
      label: "President",
      viewLabel: "President view",
      focusSelector: ".dashboard-band-overview",
      resourceTitles: [
        "Officer Task Tracker",
        "Executive Board SharePoint",
        "Event Operations",
        "Budget Tracker",
      ],
      resourceCategories: ["Operations", "Finance"],
      priorityTerms: ["approval", "owner", "deadline", "chapter", "system"],
      commandOrder: ["role", "personal", "upcoming"],
    },
    vice_president: {
      label: "Vice President",
      viewLabel: "Vice president view",
      focusSelector: ".dashboard-band-analytics",
      resourceTitles: [
        "Event Operations",
        "Officer Task Tracker",
        "Activity Report",
        "Events Calendar",
      ],
      resourceCategories: ["Events", "Operations", "Attendance"],
      priorityTerms: ["event", "calendar", "location", "owner", "approval"],
      commandOrder: ["readiness", "upcoming", "personal", "role"],
      showEventReadiness: true,
    },
    treasurer: {
      label: "Treasurer",
      viewLabel: "Treasurer view",
      focusSelector: ".dashboard-band-finance",
      resourceTitles: [
        "Budget Tracker",
        "Huntington Online Banking",
        "Zeffy",
        "Officer Task Tracker",
      ],
      resourceCategories: ["Finance", "Operations"],
      priorityTerms: ["budget", "finance", "spending", "approval", "expense"],
      commandOrder: ["role", "personal", "upcoming"],
    },
    secretary: {
      label: "Secretary",
      viewLabel: "Secretary view",
      focusSelector: ".dashboard-band-operations",
      resourceTitles: [
        "Officer Task Tracker",
        "Shared Documents",
        "Attendance Check-In",
        "Activity Report",
      ],
      resourceCategories: ["Operations", "Attendance", "Officer Access"],
      priorityTerms: ["task", "record", "attendance", "calendar", "settings"],
      commandOrder: ["personal", "role", "upcoming"],
    },
    social_chair: {
      label: "Social Chair",
      viewLabel: "Social chair view",
      focusSelector: ".dashboard-band-analytics",
      resourceTitles: [
        "Event Operations",
        "Events Calendar",
        "Attendance Check-In",
        "Social Hub",
      ],
      resourceCategories: ["Events", "Attendance", "Communications"],
      priorityTerms: ["event", "calendar", "location", "social", "attendance"],
      commandOrder: ["readiness", "upcoming", "personal", "role"],
      showEventReadiness: true,
    },
    webmaster: {
      label: "Webmaster",
      viewLabel: "Webmaster view",
      focusSelector: ".resources-section",
      resourceTitles: [
        "ASME OSU Website",
        "ASME OSU GitHub",
        "Newsletter Builder",
        "Events Calendar",
      ],
      resourceCategories: ["Technology", "Public", "Communications"],
      priorityTerms: ["website", "system", "source", "feed", "calendar"],
      commandOrder: ["role", "personal", "upcoming"],
    },
    ecouncil: {
      label: "E-Council Representative",
      viewLabel: "E-Council view",
      focusSelector: ".dashboard-band-operations",
      resourceTitles: [
        "Activity Report",
        "Officer Task Tracker",
        "Budget Tracker",
        "Shared Documents",
      ],
      resourceCategories: ["Operations", "Finance"],
      priorityTerms: ["council", "funding", "approval", "activity", "deadline"],
      commandOrder: ["role", "personal", "upcoming"],
    },
    advisor: {
      label: "Advisor",
      viewLabel: "Advisor view",
      focusSelector: ".dashboard-band-overview",
      resourceTitles: [
        "Executive Board SharePoint",
        "Officer Task Tracker",
        "Activity Report",
        "Budget Tracker",
      ],
      resourceCategories: ["Operations", "Finance", "Attendance"],
      priorityTerms: ["approval", "chapter", "attendance", "budget", "system"],
      commandOrder: ["role", "personal", "upcoming"],
    },
  };
  let sharedYearSources = cloneConfiguredSources();
  let yearSources = loadYearSources();
  let sharedSettingsReady = Promise.resolve();
  let activeDashboardData = null;
  let selectedPeriod = "ytd";
  let refreshNavigation = () => {};
  let setActiveMobileSection = () => {};
  let activeHubSearchItems = [];
  let activeResources = [];
  let sharedResourceRecords = [];
  let sharedResourceLoadGeneration = 0;
  let sharedResourceSnapshot = null;
  const sharedResourcesCacheKey = "asmeHubSharedResourcesV1";
  let activeUpcomingEvents = [];
  let activeOperations = [];
  let activeRolePriorities = [];
  let activeBudget = {};
  let activeHealth = [];
  let selectedOfficerRole = "all";
  let roleBeforeMeeting = null;
  let dashboardLoadGeneration = 0;
  let dashboardLoadController = null;
  let settingsProvenance = "deployed defaults";

  const elements = {
    gate: document.getElementById("access-gate"),
    accessForm: document.getElementById("access-form"),
    password: document.getElementById("hub-password"),
    passwordToggle: document.getElementById("password-toggle"),
    accessError: document.getElementById("access-error"),
    appShell: document.getElementById("app-shell"),
    heroRoleLabel: document.getElementById("hero-role-label"),
    heroBriefingTitle: document.getElementById("hero-briefing-title"),
    heroBriefingCopy: document.getElementById("hero-briefing-copy"),
    heroActions: document.getElementById("hero-action-list"),
    officerRole: document.getElementById("officer-role"),
    sidebarOfficerRole: document.getElementById("sidebar-officer-role"),
    commandCenterRole: document.getElementById("command-center-role"),
    briefingRoleCard: document.getElementById("briefing-role-card"),
    briefingRoleTitle: document.getElementById("briefing-role-title"),
    briefingRoleMetrics: document.getElementById("briefing-role-metrics"),
    briefingUpcomingEvents: document.getElementById("briefing-upcoming-events"),
    briefingPriorities: document.getElementById("briefing-priorities"),
    briefingPriorityCount: document.getElementById("briefing-priority-count"),
    personalPriorityList: document.getElementById("personal-priority-list"),
    managePriorities: document.getElementById("manage-priorities"),
    prioritiesDialog: document.getElementById("priorities-dialog"),
    prioritiesClose: document.getElementById("priorities-close"),
    priorityForm: document.getElementById("priority-form"),
    priorityId: document.getElementById("priority-id"),
    priorityTitle: document.getElementById("priority-title"),
    priorityDue: document.getElementById("priority-due"),
    priorityRole: document.getElementById("priority-role"),
    priorityResource: document.getElementById("priority-resource"),
    priorityCancel: document.getElementById("priority-cancel"),
    priorityItems: document.getElementById("priority-items"),
    eventReadinessCard: document.querySelector(".command-card-readiness"),
    eventReadinessLink: document.getElementById("event-readiness-link"),
    meetingModeButton: document.getElementById("meeting-mode-button"),
    meetingModeToolbar: document.getElementById("meeting-mode-toolbar"),
    meetingExit: document.getElementById("meeting-exit"),
    meetingPrint: document.getElementById("meeting-print"),
    loadingLayer: document.getElementById("loading-layer"),
    lockDashboard: document.getElementById("lock-dashboard"),
    academicYear: document.getElementById("academic-year"),
    periodFilter: document.getElementById("period-filter"),
    sidebarYear: document.getElementById("sidebar-year-label"),
    themeToggle: document.getElementById("theme-toggle"),
    mobileMenuButton: document.getElementById("mobile-menu-button"),
    sidebarCollapse: document.getElementById("sidebar-collapse"),
    sidebarThemeToggle: document.getElementById("sidebar-theme-toggle"),
    gateThemeToggle: document.getElementById("gate-theme-toggle"),
    sidebarSettings: document.getElementById("sidebar-settings"),
    settingsDialog: document.getElementById("year-settings-dialog"),
    settingsForm: document.getElementById("year-settings-form"),
    settingsClose: document.getElementById("settings-close"),
    settingsCancel: document.getElementById("settings-cancel"),
    settingsNewYear: document.getElementById("settings-new-year"),
    settingsDiscard: document.getElementById("settings-discard-preview"),
    settingsStatus: document.getElementById("settings-status"),
    settingsYearKey: document.getElementById("settings-year-key"),
    settingsYearLabel: document.getElementById("settings-year-label"),
    settingsEngagementGoal: document.getElementById("settings-engagement-goal"),
    settingsIsActive: document.getElementById("settings-is-active"),
    settingsIsCurrent: document.getElementById("settings-is-current"),
    settingsAttendanceSheet: document.getElementById(
      "settings-attendance-sheet",
    ),
    settingsAttendanceTab: document.getElementById("settings-attendance-tab"),
    settingsDashboardUrl: document.getElementById("settings-dashboard-url"),
    settingsAttendanceForm: document.getElementById(
      "settings-attendance-form",
    ),
    settingsPointsMaster: document.getElementById("settings-points-master"),
    settingsCalendar: document.getElementById("settings-calendar"),
    settingsCalendarIcal: document.getElementById("settings-calendar-ical"),
    settingsBudgetTracker: document.getElementById("settings-budget-tracker"),
    settingsBudgetExport: document.getElementById("settings-budget-export"),
    settingsBudgetTab: document.getElementById("settings-budget-tab"),
    settingsBanking: document.getElementById("settings-banking"),
    settingsFundraising: document.getElementById("settings-fundraising"),
    settingsSharedLink: document.getElementById("settings-shared-link"),
    settingsSharedAction: document.getElementById("settings-shared-action"),
    settingsVerify: document.getElementById("settings-verify"),
    searchButton: document.getElementById("search-button"),
    searchDialog: document.getElementById("hub-search-dialog"),
    searchClose: document.getElementById("hub-search-close"),
    searchInput: document.getElementById("hub-search-input"),
    searchResults: document.getElementById("hub-search-results"),
    resourceFilter: document.getElementById("resource-filter"),
    resourceSearch: document.getElementById("resource-search"),
    resourceCount: document.getElementById("resource-count"),
    frequentResources: document.getElementById("frequent-resources"),
    frequentResourceGrid: document.getElementById("frequent-resource-grid"),
    frequentResourcesTitle: document.getElementById("frequent-resources-title"),
    manageCustomLinks: document.getElementById("manage-custom-links"),
    customLinksDialog: document.getElementById("custom-links-dialog"),
    customLinksClose: document.getElementById("custom-links-close"),
    customLinkForm: document.getElementById("custom-link-form"),
    customLinkId: document.getElementById("custom-link-id"),
    customLinkTitle: document.getElementById("custom-link-title"),
    customLinkUrl: document.getElementById("custom-link-url"),
    customLinkCategory: document.getElementById("custom-link-category"),
    customLinkDescription: document.getElementById("custom-link-description"),
    customLinkRoles: document.getElementById("custom-link-roles"),
    customLinkPin: document.getElementById("custom-link-pin"),
    customLinkError: document.getElementById("custom-link-error"),
    customLinkCancel: document.getElementById("custom-link-cancel"),
    customLinkItems: document.getElementById("custom-link-items"),
    customLinksExport: document.getElementById("custom-links-export"),
    customLinksImport: document.getElementById("custom-links-import"),
    customLinksReset: document.getElementById("custom-links-reset"),
    printHubButton: document.getElementById("print-hub-button"),
    printReportMeta: document.getElementById("print-report-meta"),
    healthySystems: document.getElementById("healthy-systems"),
  };

  function readBrowserList(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.warn(`Browser data for ${key} could not be read.`, error);
      return [];
    }
  }

  function newBrowserId(prefix) {
    return `${prefix}-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  }

  function normalizeCustomLink(item, index = 0) {
    if (!item || typeof item !== "object") return null;
    let parsedUrl;
    try {
      parsedUrl = new URL(String(item.url || ""));
      if (!["http:", "https:"].includes(parsedUrl.protocol)) return null;
    } catch (_error) {
      return null;
    }
    const title = String(item.title || "").trim().slice(0, 80);
    if (!title) return null;
    const validRoles = Array.isArray(item.roles)
      ? item.roles.filter((role) => officerRoles[role])
      : [];
    return {
      id: String(item.id || newBrowserId("link")),
      title,
      url: parsedUrl.href,
      description: String(item.description || "Personal officer shortcut").trim().slice(0, 140),
      label: `Open ${title}`,
      category: String(item.category || "Operations").trim().slice(0, 40),
      icon: String(item.icon || "link"),
      roles: validRoles.length ? validRoles : ["all"],
      featured: Boolean(item.pinned),
      pinned: Boolean(item.pinned),
      browserOnly: true,
      custom: true,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
    };
  }

  function loadCustomLinks() {
    return readBrowserList(customLinksStorageKey)
      .map(normalizeCustomLink)
      .filter(Boolean)
      .sort((a, b) => a.order - b.order);
  }

  function saveCustomLinks(links) {
    localStorage.setItem(
      customLinksStorageKey,
      JSON.stringify(links.map((link, index) => ({ ...link, order: index }))),
    );
  }

  function loadPersonalPriorities() {
    return readBrowserList(personalPrioritiesStorageKey)
      .filter((item) => item && typeof item === "object" && String(item.title || "").trim())
      .map((item) => ({
        id: String(item.id || newBrowserId("priority")),
        title: String(item.title).trim().slice(0, 100),
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate || "")) ? item.dueDate : "",
        role: officerRoles[item.role] ? item.role : "all",
        resourceUrl: safeLinkUrl(item.resourceUrl),
        resourceTitle: String(item.resourceTitle || ""),
        completed: Boolean(item.completed),
        createdAt: String(item.createdAt || new Date().toISOString()),
      }));
  }

  function savePersonalPriorities(items) {
    localStorage.setItem(personalPrioritiesStorageKey, JSON.stringify(items));
  }

  function refreshPersonalizedResources() {
    const source = getYearSource(elements.academicYear?.value);
    if (!source) return;
    const resources = [...resolveYearResources(source), ...loadCustomLinks()];
    renderResources(resources);
    renderQuickActions(resources);
    configureHubSearch(resources);
    populatePriorityResources();
    renderEventReadiness();
    updateResourceActions(resources);
  }

  function openDialog(dialog, focusTarget) {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    window.setTimeout(() => focusTarget?.focus(), 30);
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
  }

  function populatePersonalRoleControls() {
    if (elements.priorityRole) {
      elements.priorityRole.replaceChildren(
        ...Object.entries(officerRoles).map(([value, role]) => new Option(role.label, value)),
      );
    }
    if (elements.customLinkRoles) {
      elements.customLinkRoles.replaceChildren(
        ...Object.entries(officerRoles).map(([value, role]) => {
          const label = document.createElement("label");
          const input = document.createElement("input");
          input.type = "checkbox";
          input.value = value;
          input.name = "customLinkRole";
          const span = document.createElement("span");
          span.textContent = role.label;
          label.append(input, span);
          return label;
        }),
      );
    }
  }

  function populatePriorityResources() {
    if (!elements.priorityResource) return;
    const current = elements.priorityResource.value;
    elements.priorityResource.replaceChildren(
      new Option("No linked tool", ""),
      ...activeResources
        .filter((resource) => resource.url)
        .map((resource) => new Option(resource.title, resource.url)),
    );
    if ([...elements.priorityResource.options].some((option) => option.value === current)) {
      elements.priorityResource.value = current;
    }
  }

  function formatLocalDueDate(value) {
    if (!value) return "No due date";
    const parsed = new Date(`${value}T12:00:00`);
    return Number.isNaN(parsed.getTime())
      ? "No due date"
      : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(parsed);
  }

  function renderPersonalPrioritySummary() {
    if (!elements.personalPriorityList) return;
    const items = loadPersonalPriorities()
      .filter((item) => !item.completed && (selectedOfficerRole === "all" || item.role === "all" || item.role === selectedOfficerRole))
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const empty = items.length === 0;
    document.getElementById("personal-priorities-card")?.classList.toggle("is-empty", empty);
    elements.personalPriorityList.hidden = empty;
    if (empty) {
      elements.personalPriorityList.replaceChildren();
      return;
    }
    elements.personalPriorityList.replaceChildren(
      ...items.slice(0, 3).map((item) => {
        const row = document.createElement("article");
        row.className = "personal-priority-summary";
        const check = document.createElement("button");
        check.type = "button";
        check.setAttribute("aria-label", `Complete ${item.title}`);
        check.append(createHubIcon("check-square"));
        check.addEventListener("click", () => {
          const all = loadPersonalPriorities();
          const target = all.find((priority) => priority.id === item.id);
          if (target) target.completed = true;
          savePersonalPriorities(all);
          renderPersonalPrioritySummary();
          renderPriorityManager();
        });
        const copy = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = item.title;
        const detail = document.createElement("small");
        detail.textContent = `${formatLocalDueDate(item.dueDate)} · ${officerRoles[item.role].label}`;
        copy.append(title, detail);
        row.append(check, copy);
        if (item.resourceUrl) {
          const link = document.createElement("a");
          if (!setSafeHref(link, item.resourceUrl)) return row;
          link.target = "_blank";
          link.rel = "noopener";
          link.setAttribute("aria-label", `Open ${item.resourceTitle || "related tool"}`);
          link.append(createHubIcon("arrow-right"));
          row.append(link);
        }
        return row;
      }),
    );
  }

  function resetPriorityForm() {
    elements.priorityForm?.reset();
    if (elements.priorityId) elements.priorityId.value = "";
    if (elements.priorityRole) elements.priorityRole.value = selectedOfficerRole;
    if (elements.priorityCancel) elements.priorityCancel.hidden = true;
  }

  function renderPriorityManager() {
    if (!elements.priorityItems) return;
    const items = loadPersonalPriorities();
    if (!items.length) {
      elements.priorityItems.innerHTML = '<p class="personal-items-empty">No personal priorities saved yet.</p>';
      return;
    }
    elements.priorityItems.replaceChildren(
      ...items.map((item) => {
        const row = document.createElement("article");
        row.className = `personal-item${item.completed ? " is-complete" : ""}`;
        const copy = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = item.title;
        const detail = document.createElement("small");
        detail.textContent = `${formatLocalDueDate(item.dueDate)} · ${officerRoles[item.role].label}${item.resourceTitle ? ` · ${item.resourceTitle}` : ""}`;
        copy.append(title, detail);
        const actions = document.createElement("div");
        const complete = document.createElement("button");
        complete.type = "button";
        complete.className = "text-button";
        complete.textContent = item.completed ? "Reopen" : "Complete";
        complete.addEventListener("click", () => {
          item.completed = !item.completed;
          savePersonalPriorities(items);
          renderPriorityManager();
          renderPersonalPrioritySummary();
        });
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "text-button";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => {
          elements.priorityId.value = item.id;
          elements.priorityTitle.value = item.title;
          elements.priorityDue.value = item.dueDate;
          elements.priorityRole.value = item.role;
          elements.priorityResource.value = item.resourceUrl;
          elements.priorityCancel.hidden = false;
          elements.priorityTitle.focus();
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "text-button danger-button";
        remove.textContent = "Delete";
        remove.addEventListener("click", () => {
          savePersonalPriorities(items.filter((priority) => priority.id !== item.id));
          renderPriorityManager();
          renderPersonalPrioritySummary();
        });
        actions.append(complete, edit, remove);
        row.append(copy, actions);
        return row;
      }),
    );
  }

  function resetCustomLinkForm() {
    elements.customLinkForm?.reset();
    if (elements.customLinkId) elements.customLinkId.value = "";
    if (elements.customLinkPin) elements.customLinkPin.checked = true;
    if (elements.customLinkError) elements.customLinkError.textContent = "";
    if (elements.customLinkCancel) elements.customLinkCancel.hidden = true;
    const roleCheckbox = elements.customLinkRoles?.querySelector(`input[value="${selectedOfficerRole}"]`);
    if (roleCheckbox) roleCheckbox.checked = true;
  }

  function renderCustomLinkManager() {
    if (!elements.customLinkItems) return;
    const links = loadCustomLinks();
    elements.customLinksExport.disabled = !links.length;
    elements.customLinksReset.disabled = !links.length;
    if (!links.length) {
      elements.customLinkItems.innerHTML = '<p class="personal-items-empty">No browser-only officer links saved yet.</p>';
      return;
    }
    elements.customLinkItems.replaceChildren(
      ...links.map((link, index) => {
        const row = document.createElement("article");
        row.className = "personal-item custom-link-item";
        const copy = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = link.title;
        const detail = document.createElement("small");
        detail.textContent = `${link.category} · ${link.roles.map((role) => officerRoles[role].label).join(", ")}${link.pinned ? " · Pinned" : ""}`;
        copy.append(title, detail);
        const actions = document.createElement("div");
        const moveUp = document.createElement("button");
        moveUp.type = "button";
        moveUp.className = "text-button";
        moveUp.textContent = "↑";
        moveUp.title = "Move up";
        moveUp.disabled = index === 0;
        moveUp.addEventListener("click", () => {
          [links[index - 1], links[index]] = [links[index], links[index - 1]];
          saveCustomLinks(links);
          renderCustomLinkManager();
          refreshPersonalizedResources();
        });
        const moveDown = document.createElement("button");
        moveDown.type = "button";
        moveDown.className = "text-button";
        moveDown.textContent = "↓";
        moveDown.title = "Move down";
        moveDown.disabled = index === links.length - 1;
        moveDown.addEventListener("click", () => {
          [links[index + 1], links[index]] = [links[index], links[index + 1]];
          saveCustomLinks(links);
          renderCustomLinkManager();
          refreshPersonalizedResources();
        });
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "text-button";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => {
          elements.customLinkId.value = link.id;
          elements.customLinkTitle.value = link.title;
          elements.customLinkUrl.value = link.url;
          elements.customLinkCategory.value = link.category;
          elements.customLinkDescription.value = link.description;
          elements.customLinkPin.checked = link.pinned;
          elements.customLinkRoles.querySelectorAll("input").forEach((input) => {
            input.checked = link.roles.includes(input.value);
          });
          elements.customLinkCancel.hidden = false;
          elements.customLinkTitle.focus();
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "text-button danger-button";
        remove.textContent = "Delete";
        remove.addEventListener("click", () => {
          saveCustomLinks(links.filter((item) => item.id !== link.id));
          renderCustomLinkManager();
          refreshPersonalizedResources();
        });
        actions.append(moveUp, moveDown, edit, remove);
        row.append(copy, actions);
        return row;
      }),
    );
  }

  function renderEventReadiness() {
    if (!elements.eventReadinessCard) return;
    const show = Boolean(officerRole().showEventReadiness);
    elements.eventReadinessCard.hidden = !show;
    const tracker = activeResources.find((resource) => resource.id === "event-operations");
    const hasTracker = setSafeHref(elements.eventReadinessLink, tracker?.url);
    if (!hasTracker) setSafeHref(elements.eventReadinessLink, "#resources");
    elements.eventReadinessLink.target = hasTracker ? "_blank" : "_self";
    elements.eventReadinessLink.rel = hasTracker ? "noopener" : "";
    renderUpcomingPlanLink();
  }

  function setMeetingMode(enabled) {
    const alreadyEnabled = document.body.classList.contains("meeting-mode");
    if (enabled === alreadyEnabled) return;
    if (enabled) roleBeforeMeeting = selectedOfficerRole;
    document.body.classList.toggle("meeting-mode", enabled);
    elements.meetingModeToolbar.hidden = !enabled;
    if (enabled) syncMeetingDataTime();
    elements.meetingModeButton?.setAttribute("aria-pressed", String(enabled));
    const topbarMeetingButton = document.getElementById("topbar-meeting-button");
    if (topbarMeetingButton) {
      topbarMeetingButton.setAttribute("aria-pressed", String(enabled));
      topbarMeetingButton.setAttribute(
        "aria-label",
        enabled ? "Meeting view active" : "Open meeting view",
      );
      topbarMeetingButton.title = enabled ? "Meeting view active" : "Open meeting view";
    }
    if (enabled) {
      applyOfficerRole("all", { persist: false });
      setMobileNavigation(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (roleBeforeMeeting !== null) {
      applyOfficerRole(roleBeforeMeeting, { persist: false });
      roleBeforeMeeting = null;
    }
  }

  // The meeting toolbar repeats the hero's "Data refreshed …" line, which meeting view hides.
  function syncMeetingDataTime() {
    const value = document.getElementById("last-updated");
    const label = document.getElementById("freshness-label");
    const target = document.getElementById("meeting-data-time");
    if (!value || !target) return;
    const time = String(value.textContent || "").trim();
    target.textContent = !time || /^Loading/i.test(time)
      ? "Your chapter, at a glance"
      : `${String(label?.textContent || "").trim() || "Data refreshed"}: ${time}`;
  }
  if (typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(syncMeetingDataTime);
    ["last-updated", "freshness-label"].forEach((id) => {
      const node = document.getElementById(id);
      if (node) observer.observe(node, { childList: true, characterData: true, subtree: true });
    });
  }

  function getUnlockedUntil() {
    return Number(sessionStorage.getItem(unlockStorageKey) || 0);
  }

  function isUnlocked() {
    return getUnlockedUntil() > Date.now();
  }

  function populateOfficerRoles() {
    const options = Object.entries(officerRoles).map(([value, role]) =>
      new Option(role.label, value),
    );
    [elements.officerRole, elements.sidebarOfficerRole].forEach((select) => {
      if (!select) return;
      select.replaceChildren(...options.map((option) => option.cloneNode(true)));
    });
    const councilOption = elements.officerRole?.querySelector('option[value="ecouncil"]');
    if (councilOption) councilOption.textContent = "E-Council rep.";
  }

  function officerRole() {
    return officerRoles[selectedOfficerRole] || officerRoles.all;
  }

  function roleResourceScore(resource, role = officerRole()) {
    const bundledTitle = config.resources?.find(item => item.id === resource.id)?.title;
    const title = String(bundledTitle || resource.title || "").toLowerCase();
    const preferredIndex = role.resourceTitles.findIndex((preferred) =>
      title.includes(preferred.toLowerCase()),
    );
    const categoryIndex = role.resourceCategories.indexOf(resource.category);
    let score = 0;
    const assignedRoles = Array.isArray(resource.roles) ? resource.roles : [];
    const roleMatch =
      selectedOfficerRole === "all" ||
      assignedRoles.includes("all") ||
      assignedRoles.includes(selectedOfficerRole);
    if (resource.custom) return -3000;
    if (roleMatch && assignedRoles.length) score += 40;
    if (resource.custom && !roleMatch) score -= 2000;
    if (preferredIndex >= 0) score += 1000 - preferredIndex * 100;
    if (categoryIndex >= 0) score += 30 - categoryIndex;
    if (resource.featured) score += 8;
    if (resource.quickAction) score += 4;
    return score;
  }

  function resourcesForRole(resources) {
    const role = officerRole();
    return resources
      .filter(
        (resource) =>
          !resource.custom ||
          selectedOfficerRole === "all" ||
          resource.roles?.includes("all") ||
          resource.roles?.includes(selectedOfficerRole),
      )
      .map((resource, index) => ({
        resource,
        index,
        score: roleResourceScore(resource, role),
      }))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ resource }) => resource);
  }

  function priorityScore(item, role = officerRole()) {
    const haystack = `${item.title || ""} ${item.detail || ""}`.toLowerCase();
    const termScore = role.priorityTerms.reduce(
      (score, term) => score + (haystack.includes(term) ? 10 : 0),
      0,
    );
    const severityScore = item.severity === "warning" ? 3 : 1;
    return termScore + severityScore;
  }

  function actionableOperations(items) {
    return items.filter((item) => item.severity !== "success");
  }

  function prioritizedOperations(items = [...activeOperations, ...activeRolePriorities]) {
    const role = officerRole();
    return items
      .filter((item) => item.severity !== "success")
      .map((item, index) => ({
        item,
        index,
        score: priorityScore(item, role),
      }))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ item }) => item);
  }

  function chapterCalendarEvents(events) {
    return events.filter((event) => !event.allDay || !academicCalendarTitles.has(event.title?.trim().toLowerCase()));
  }

  function academicCalendarSummary(events) {
    const dates = [];
    for (const event of events) {
      const label = event.allDay && academicCalendarTitles.get(event.title?.trim().toLowerCase());
      if (!label) continue;
      const start = event.startDate || (typeof event.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(event.date) ? event.date : calendarDayKey(new Date(event.date)));
      const end = event.endDate || new Date(Date.parse(start) + 86400000).toISOString().slice(0, 10);
      const adjacent = dates.findLast((item) => item.label === label && item.end >= start);
      if (adjacent) {
        if (end > adjacent.end) adjacent.end = end;
      } else {
        dates.push({ label, start, end });
      }
    }
    if (!dates.length) return null;
    const formatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    const entries = dates.slice(0, 3).map(({ label, start, end }) => {
      const first = new Date(start);
      const last = new Date(Date.parse(end) - 86400000);
      return `${label} ${first < last ? formatter.formatRange(first, last) : formatter.format(first)}`;
    });
    if (dates.length > entries.length) entries.push(`${dates.length - entries.length} more university dates`);
    const summary = document.createElement("p");
    summary.className = "academic-calendar-summary";
    summary.textContent = `Also: ${entries.join(" · ")}`;
    return summary;
  }

  function formatBriefingDate(value, withWeekday = false) {
    return new Intl.DateTimeFormat("en-US", {
      ...(withWeekday ? { weekday: "short" } : {}),
      month: "short",
      day: "numeric",
      timeZone: calendarDisplayTimeZone,
    }).format(parseDate(value));
  }

  function renderHeroCalendar() {
    const nextEvent = chapterCalendarEvents(activeUpcomingEvents)[0];
    const container = document.getElementById("hero-next-event");
    if (!container) return;
    container.hidden = !nextEvent;
    if (!nextEvent) return;

    const eventDay = nextEvent.startDate || calendarDayKey(parseDate(nextEvent.date));
    const today = calendarDayKey(new Date());
    const days = Math.max(0, (Date.parse(eventDay) - Date.parse(today)) / 86400000);
    const countdown = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" }).format(days, "day");
    setText("hero-next-event-title", nextEvent.title);
    setText("hero-next-event-meta", [formatBriefingDate(nextEvent.date, true), calendarEventMetadata(nextEvent), countdown].join(" · "));
  }

  function renderRoleSnapshot() {
    const { briefingRoleCard, briefingRoleTitle, briefingRoleMetrics } = elements;
    if (!briefingRoleCard || !briefingRoleMetrics) return;
    const budget = activeBudget;
    const eventMissingLocation = activeUpcomingEvents.find((event) => !event.allDay && !event.location);
    const openItems = actionableOperations(activeOperations);
    const pendingApproval = hasMetric(budget.pendingApproval) ? currencyFormatter.format(Number(budget.pendingApproval)) : null;
    const now = new Date();
    const semester = activeDashboardData?.semesterMetrics?.find((item) => {
      const start = new Date(item.start);
      const end = new Date(start.getFullYear() + (item.semesterKey === "fall" ? 1 : 0), item.semesterKey === "fall" ? 0 : 7, 1);
      return !item.unavailable && now >= start && now < end;
    });
    const metricByRole = {
      president: ["Leadership", "Awaiting budget approval", pendingApproval],
      vice_president: ["Event planning", "Next event missing a location", eventMissingLocation?.title],
      treasurer: ["Chapter budget", budgetFundingIsConfirmed(budget) ? "Left to spend" : "Planned balance", hasMetric(budget.remainingBudget) ? currencyFormatter.format(Number(budget.remainingBudget)) : null],
      social_chair: ["Social posting", "Posting items to review", activeHealth.some((item) => item.label === "Social posting") ? openItems.filter((item) => item.system === "Social posting").length : null],
      webmaster: ["Website and tools", "Systems to check", activeHealth.length ? activeHealth.filter((item) => item.status !== "LIVE").length : null],
      ecouncil: ["Council coordination", "Awaiting budget approval", pendingApproval],
      advisor: ["Participation reporting", "Unique attendees this semester", metricNumber(semester?.uniqueAttendees)],
    };
    const [title, label, value] = metricByRole[selectedOfficerRole] || [];
    briefingRoleCard.hidden = value == null;
    if (briefingRoleCard.hidden) {
      briefingRoleMetrics.replaceChildren();
      return;
    }
    if (briefingRoleTitle) briefingRoleTitle.textContent = title;
    const tile = document.createElement("span");
    const caption = document.createElement("small");
    caption.textContent = label;
    const metric = document.createElement("strong");
    metric.textContent = typeof value === "number" ? formatNumber(value) : value;
    tile.append(caption, metric);
    briefingRoleMetrics.replaceChildren(tile);
  }

  function applyCommandCardOrder() {
    const grid = elements.briefingRoleCard?.closest(".command-center-grid") || elements.briefingRoleCard?.parentElement;
    if (!grid) return;
    const cards = {
      role: elements.briefingRoleCard,
      upcoming: grid.querySelector(".command-card-upcoming"),
      personal: grid.querySelector(".command-card-personal"),
      readiness: grid.querySelector(".command-card-readiness"),
    };
    const order = officerRole().commandOrder;
    order.forEach((key, index) => {
      if (cards[key]) cards[key].style.order = String(index);
    });
  }

  function renderOfficerCommandCenter() {
    if (!elements.briefingUpcomingEvents || !elements.briefingPriorities) return;
    renderRoleSnapshot();
    applyCommandCardOrder();
    renderPersonalPrioritySummary();
    renderEventReadiness();
    const events = chapterCalendarEvents(activeUpcomingEvents).slice(0, 2);
    const academic = academicCalendarSummary(activeUpcomingEvents);
    if (!events.length) {
      const empty = document.createElement("p");
      empty.className = "briefing-empty";
      empty.textContent = "No upcoming chapter events are listed.";
      elements.briefingUpcomingEvents.replaceChildren(empty);
    } else {
      elements.briefingUpcomingEvents.replaceChildren(
        ...events.map((item) => {
          const article = document.createElement("article");
          article.className = "briefing-event";
          const date = document.createElement("span");
          date.textContent = formatBriefingDate(item.date);
          const copy = document.createElement("div");
          const title = document.createElement("strong");
          title.textContent = item.title || "Upcoming event";
          const detail = document.createElement("small");
          detail.textContent = calendarEventMetadata(item);
          copy.append(title, detail);
          const status = document.createElement("em");
          status.textContent = item.status || "Planning";
          article.append(date, copy, status);
          return article;
        }),
      );
    }

    if (academic) elements.briefingUpcomingEvents.append(academic);

    const priorities = prioritizedOperations();
    const count = priorities.length;
    if (elements.briefingPriorityCount) {
      const openCount = actionableOperations(activeOperations).length;
      const noteCount = actionableOperations(activeRolePriorities).length;
      elements.briefingPriorityCount.textContent = count
        ? [`${openCount} open`, noteCount ? countLabel(noteCount, "note") : ""].filter(Boolean).join(" · ")
        : "All clear";
      elements.briefingPriorityCount.classList.toggle(
        "panel-chip-alert",
        openCount > 0,
      );
    }
    if (!count) {
      const empty = document.createElement("p");
      empty.className = "briefing-empty is-clear";
      empty.textContent = "There are no open items.";
      elements.briefingPriorities.replaceChildren(empty);
      return;
    }
    elements.briefingPriorities.replaceChildren(
      ...priorities.map((item) => {
        const article = document.createElement("article");
        article.className = `briefing-priority is-${item.severity || "info"}`;
        const marker = document.createElement("span");
        marker.setAttribute("aria-hidden", "true");
        const copy = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = item.title;
        const detail = document.createElement("small");
        detail.textContent = item.detail || "Review this item with the officer team.";
        copy.append(title, detail);
        if (item.technicalDetail) {
          const technical = document.createElement("details");
          technical.className = "technical-details";
          const summary = document.createElement("summary");
          summary.textContent = "Technical details";
          const description = document.createElement("p");
          description.textContent = item.technicalDetail;
          technical.append(summary, description);
          copy.append(technical);
        }
        article.append(marker, copy);
        const action = createPriorityAction(item.actionUrl);
        if (action) {
          action.setAttribute("aria-label", item.actionLabel || item.title);
          action.append(createHubIcon("arrow-right"));
          article.append(action);
        }
        if (item.retryDashboard) article.append(createDashboardRetry());
        return article;
      }),
    );
  }

  function createPriorityAction(url) {
    const action = createResourceAction(url);
    if (action.tagName !== "A") return null;
    if (url === "#year-settings") {
      action.addEventListener("click", (event) => {
        event.preventDefault();
        openSettings();
      });
    }
    return action;
  }

  function renderRoleBriefing() {
    renderHeroCalendar();
    const role = officerRole();
    const priorities = prioritizedOperations(actionableOperations(activeOperations)).slice(0, 3);
    if (elements.heroRoleLabel) {
      elements.heroRoleLabel.textContent = document.body.classList.contains("meeting-mode")
        ? "All officers"
        : role.label;
    }
    if (elements.heroBriefingTitle) elements.heroBriefingTitle.textContent = "Chapter briefing";
    if (elements.heroBriefingCopy) {
      elements.heroBriefingCopy.textContent = "There are no open items.";
      elements.heroBriefingCopy.hidden = priorities.length > 0;
    }
    if (elements.heroActions) {
      elements.heroActions.hidden = priorities.length === 0;
      elements.heroActions.replaceChildren(...priorities.map((item) => {
        const row = document.createElement("li");
        const action = createPriorityAction(item.actionUrl) || createPriorityAction("#role-priorities");
        const title = document.createElement("span");
        title.textContent = item.title;
        action.append(title, createHubIcon("arrow-right"));
        row.append(action);
        return row;
      }));
    }
    if (elements.commandCenterRole) {
      elements.commandCenterRole.textContent = document.body.classList.contains("meeting-mode")
        ? "All-officer view"
        : role.viewLabel;
    }
    if (elements.frequentResourcesTitle) {
      elements.frequentResourcesTitle.textContent = `${role.label} toolkit`;
    }
  }

  function renderRoleExperience() {
    document.querySelectorAll(".is-role-priority").forEach((section) =>
      section.classList.remove("is-role-priority"),
    );
    document.querySelector(officerRole().focusSelector)?.classList.add(
      "is-role-priority",
    );
    renderRoleBriefing();
    renderOfficerCommandCenter();
  }

  function applyOfficerRole(roleKey, { persist = true } = {}) {
    selectedOfficerRole = officerRoles[roleKey] ? roleKey : "all";
    document.body.dataset.officerRole = selectedOfficerRole;
    [elements.officerRole, elements.sidebarOfficerRole].forEach((select) => {
      if (select) {
        select.value = selectedOfficerRole;
        select.title = officerRole().label;
      }
    });
    if (persist) localStorage.setItem(roleStorageKey, selectedOfficerRole);
    if (activeResources.length) {
      renderFrequentResources(activeResources);
      renderQuickActions(activeResources);
    }
    renderRoleExperience();
  }

  async function verifyAccessPhrase(value, access) {
    const subtle = window.crypto?.subtle;
    if (!subtle) throw new Error("Secure password checking is unavailable in this browser.");

    const bytes = new TextEncoder().encode(value);
    if (access.kdf === undefined) {
      const digest = await subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("") === access.passwordSha256;
    }

    if (access.kdf !== "PBKDF2-SHA256" || !Number.isSafeInteger(access.iterations) || access.iterations < 1 ||
        ![undefined, "SHA-256"].includes(access.prehash)) {
      throw new Error("The access phrase configuration is invalid.");
    }
    const decode = (value) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
    let salt, expected;
    try {
      salt = decode(access.salt);
      expected = decode(access.hash);
    } catch {
      throw new Error("The access phrase configuration is invalid.");
    }
    if (salt.length < 16 || expected.length !== 32) {
      throw new Error("The access phrase configuration is invalid.");
    }

    const secret = access.prehash ? await subtle.digest(access.prehash, bytes) : bytes;
    const key = await subtle.importKey("raw", secret, "PBKDF2", false, ["deriveBits"]);
    const actual = new Uint8Array(await subtle.deriveBits({
      name: "PBKDF2", hash: "SHA-256", salt, iterations: access.iterations,
    }, key, 256));
    let difference = 0;
    for (let index = 0; index < expected.length; index += 1) {
      difference |= actual[index] ^ expected[index];
    }
    return difference === 0;
  }

  function readAccessAttempts() {
    try {
      const { failures, retryAt } = JSON.parse(sessionStorage.getItem(accessAttemptsKey) || "{}");
      if (Number.isSafeInteger(failures) && failures >= 0 && Number.isFinite(retryAt)) {
        return { failures, retryAt };
      }
    } catch {
      // A malformed tab record can be reset.
    }
    return { failures: 0, retryAt: 0 };
  }

  function recordAccessFailure(previousFailures) {
    const failures = previousFailures + 1;
    const delay = failures < 5 ? 0 : Math.min(30, 2 ** (failures - 5));
    sessionStorage.setItem(accessAttemptsKey, JSON.stringify({ failures, retryAt: Date.now() + delay * 1000 }));
    return delay;
  }

  function cloneConfiguredSources() {
    return Object.fromEntries(
      Object.entries(config.dataSources || {}).map(([year, source]) => [
        year,
        { ...source },
      ]),
    );
  }

  function loadYearSources() {
    const defaults = Object.fromEntries(
      Object.entries(sharedYearSources || {}).map(([year, source]) => [
        year,
        { ...source },
      ]),
    );

    try {
      const stored = JSON.parse(
        sessionStorage.getItem(yearSettingsStorageKey) || "{}",
      );
      if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
        return defaults;
      }

      Object.entries(stored).forEach(([year, source]) => {
        if (!source || typeof source !== "object" || Array.isArray(source)) {
          return;
        }
        if (source.isActive === false) {
          delete defaults[year];
          return;
        }
        defaults[year] = { ...(defaults[year] || {}), ...source, settingsProvenance: "tab preview" };
      });
    } catch (error) {
      console.warn("Academic-year settings could not be read.", error);
    }

    return defaults;
  }

  function saveYearSources(sources) {
    const previews = {};
    Object.entries(sources).forEach(([year, source]) => {
      const shared = sharedYearSources[year];
      if (!shared || JSON.stringify(source) !== JSON.stringify(shared)) {
        previews[year] = source;
      }
    });
    sessionStorage.setItem(yearSettingsStorageKey, JSON.stringify(previews));
  }

  function getYearSource(year = elements.academicYear.value) {
    return yearSources[year] || null;
  }

  function normalizeYearKey(value) {
    return String(value || "")
      .trim()
      .replace(/[–—]/g, "-")
      .replace(/\s+/g, "");
  }

  function displayLabelForYear(year) {
    return normalizeYearKey(year).replace("-", "–");
  }

  function nextAcademicYear(year) {
    const match = normalizeYearKey(year).match(/^(\d{4})-(\d{4})$/);
    if (!match) return "";
    return `${Number(match[1]) + 1}-${Number(match[2]) + 1}`;
  }

  function normalizeRemoteUrl(value, { allowSheetId = false } = {}) {
    const clean = String(value ?? "").trim();
    if (!clean) return "";
    if (allowSheetId && (
      /^[\w-]{20,}$/.test(clean) ||
      /^(?:\/\/)?docs\.google\.com\/spreadsheets\/d\/[\w-]+(?:[/?#]|$)/i.test(clean)
    )) return clean;
    return window.ASME_SHARED_RESOURCES.safeUrl(clean) ? clean : "";
  }

  function safeLinkUrl(value) {
    const clean = String(value ?? "").trim();
    return /^#[a-z][\w-]*$/i.test(clean) ? clean : normalizeRemoteUrl(clean);
  }

  function setSafeHref(anchor, url) {
    const safe = safeLinkUrl(url);
    if (!safe) {
      anchor.removeAttribute("href");
      return false;
    }
    anchor.href = safe;
    return true;
  }

  function isUsableUrl(value, options = {}) {
    return !String(value ?? "").trim() || Boolean(normalizeRemoteUrl(value, options));
  }

  let annualSaveHandoff = null;
  let buildAnnualSettingsInput = null;
  let buildAnnualTransferUrl = null;
  function fillSettingsForm(yearKey, source = {}, isNew = false) {
    annualSaveHandoff = null;
    document.getElementById("settings-annual-save").hidden = true;
    invalidateSettingsReadback();
    elements.settingsForm.dataset.originalYear = isNew ? "" : yearKey;
    elements.settingsYearKey.value = yearKey || "";
    elements.settingsYearLabel.value =
      source.label || displayLabelForYear(yearKey);
    elements.settingsEngagementGoal.value =
      source.engagementGoal || source.goal || "";
    elements.settingsEngagementGoal.setCustomValidity("");
    elements.settingsAttendanceSheet.value =
      source.attendanceSheetUrl || "";
    elements.settingsAttendanceTab.value =
      source.attendanceSheetTab || "Leaderboard_Public";
    elements.settingsDashboardUrl.value = source.dashboardUrl || "";
    elements.settingsAttendanceForm.value = source.attendanceFormUrl || "";
    elements.settingsPointsMaster.value = source.pointsMasterUrl || "";
    elements.settingsCalendar.value = source.calendarUrl || "";
    elements.settingsCalendarIcal.value = source.calendarIcalUrl || "";
    elements.settingsBudgetTracker.value = source.budgetTrackerUrl || "";
    elements.settingsBudgetExport.value = source.budgetExportSheetUrl || "";
    elements.settingsBudgetTab.value =
      source.budgetExportSheetTab || "Budget_Public";
    elements.settingsBanking.value = source.bankingUrl || "";
    elements.settingsFundraising.value = source.fundraisingUrl || "";
    elements.settingsIsActive.checked = source.isActive !== false;
    elements.settingsIsCurrent.checked = source.isCurrent === true;
    elements.settingsStatus.textContent = "";
    elements.settingsDiscard.hidden = isNew || getYearSource(yearKey)?.settingsProvenance !== "tab preview";
  }

  function openSettings(year = elements.academicYear.value) {
    const selectedYear = year || config.currentAcademicYear;
    fillSettingsForm(
      selectedYear,
      getYearSource(selectedYear) || {},
      !getYearSource(selectedYear),
    );
    setMobileNavigation(false);

    if (typeof elements.settingsDialog.showModal === "function") {
      elements.settingsDialog.showModal();
    } else {
      elements.settingsDialog.setAttribute("open", "");
    }
    window.setTimeout(() => {
      elements.settingsForm.scrollTop = 0;
      elements.settingsYearLabel.focus({ preventScroll: true });
    }, 50);
  }

  function closeSettings() {
    invalidateSettingsReadback();
    if (typeof elements.settingsDialog.close === "function") {
      elements.settingsDialog.close();
    } else {
      elements.settingsDialog.removeAttribute("open");
    }
  }

  function readSettingsForm() {
    return {
      yearKey: normalizeYearKey(elements.settingsYearKey.value),
      label: elements.settingsYearLabel.value.trim(),
      engagementGoal: Number(elements.settingsEngagementGoal.value),
      attendanceSheetUrl: elements.settingsAttendanceSheet.value.trim(),
      attendanceSheetTab:
        elements.settingsAttendanceTab.value.trim() || "Leaderboard_Public",
      dashboardUrl: elements.settingsDashboardUrl.value.trim(),
      attendanceFormUrl: elements.settingsAttendanceForm.value.trim(),
      pointsMasterUrl: elements.settingsPointsMaster.value.trim(),
      calendarUrl: elements.settingsCalendar.value.trim(),
      calendarIcalUrl: elements.settingsCalendarIcal.value.trim(),
      budgetTrackerUrl: elements.settingsBudgetTracker.value.trim(),
      budgetExportSheetUrl: elements.settingsBudgetExport.value.trim(),
      budgetExportSheetTab:
        elements.settingsBudgetTab.value.trim() || "Budget_Public",
      bankingUrl: elements.settingsBanking.value.trim(),
      fundraisingUrl: elements.settingsFundraising.value.trim(),
      eventMetricsSheetTab:
        getYearSource(normalizeYearKey(elements.settingsYearKey.value))
          ?.eventMetricsSheetTab || "Event_Metrics_Public",
      isActive: elements.settingsIsActive.checked,
      isCurrent: elements.settingsIsCurrent.checked,
      settingsStatus: "Tab preview only",
    };
  }

  function validateSettings(settings) {
    if (!/^\d{4}-\d{4}$/.test(settings.yearKey)) {
      return "Use an academic year in the format 2026-2027.";
    }
    if (!settings.label) return "Add a display label for this year.";
    if (!Number.isInteger(settings.engagementGoal) || settings.engagementGoal <= 0) return "Enter a positive whole-number engagement goal.";
    if (!settings.dashboardUrl && !settings.attendanceSheetUrl) {
      return "Add either a public leaderboard Sheet or a full dashboard JSON URL.";
    }

    const urls = [
      ["public leaderboard Sheet", settings.attendanceSheetUrl, true],
      ["dashboard JSON", settings.dashboardUrl, false],
      ["attendance form", settings.attendanceFormUrl, false],
      ["Points Master", settings.pointsMasterUrl, false],
      ["events calendar page", settings.calendarUrl, false],
      ["Google Calendar iCal", settings.calendarIcalUrl, false],
      ["budget tracker", settings.budgetTrackerUrl, true],
      ["sanitized budget export", settings.budgetExportSheetUrl, true],
      ["banking portal", settings.bankingUrl, false],
      ["fundraising portal", settings.fundraisingUrl, false],
    ];
    const invalid = urls.find(
      ([, value, allowSheetId]) =>
        !isUsableUrl(value, { allowSheetId: Boolean(allowSheetId) }),
    );
    return invalid ? `Check the ${invalid[0]} link.` : "";
  }

  // Readback is deliberately separate from loadSharedYearSources: fallbacks and
  // tab previews must never be evidence that a Google edit reached the public row.
  let settingsReadbackGeneration = 0;
  async function verifySharedSettings() {
    const expected = readSettingsForm();
    if (!document.getElementById("settings-annual-save").hidden) {
      expected.statusNote = document.getElementById("settings-annual-status").value.trim();
      expected.eventMetricsSheetTab = document.getElementById("settings-annual-event-tab").value.trim();
      expected.engagementGoal = Number(elements.settingsEngagementGoal.value);
      expected.attendanceSheetTab = elements.settingsAttendanceTab.value.trim();
      expected.budgetExportSheetTab = elements.settingsBudgetTab.value.trim();
    } else {
      // The ordinary settings form does not expose this annual-only field.
      delete expected.eventMetricsSheetTab;
    }
    const generation = ++settingsReadbackGeneration;
    const validationMessage = validateSettings(expected);
    if (validationMessage) {
      elements.settingsStatus.textContent = validationMessage;
      return;
    }
    elements.settingsVerify.disabled = true;
    elements.settingsStatus.textContent = "Reading Google settings to compare with this form…";
    try {
      const shared = config.sharedSettings || {};
      const id = spreadsheetIdFrom(shared.spreadsheetUrl);
      if (!id || !shared.sheetTab) throw new Error("Settings source is not configured.");
      const table = await queryPublicSheet(id, shared.sheetTab,
        "select A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T where A is not null");
      if (generation !== settingsReadbackGeneration) return;
      const result = window.ASME_SETTINGS_READBACK.compare(table, expected);
      elements.settingsStatus.textContent = result.message;
    } catch (error) {
      if (generation !== settingsReadbackGeneration) return;
      elements.settingsStatus.textContent =
        "Readback unavailable. No shared save is confirmed. Your form and tab preview are unchanged. Check Google's saved status and access, then retry. " + error.message;
    } finally {
      if (generation === settingsReadbackGeneration) elements.settingsVerify.disabled = false;
    }
  }

  function invalidateSettingsReadback() {
    settingsReadbackGeneration += 1;
    elements.settingsVerify.disabled = false;
    elements.settingsStatus.textContent = "Form changed. Compare with Google again after editing the Sheet; no shared save is confirmed here.";
  }

  function showGate() {
    dashboardLoadController?.abort();
    dashboardLoadController = null;
    dashboardLoadGeneration += 1;
    sessionStorage.removeItem(unlockStorageKey);
    elements.appShell.hidden = true;
    elements.gate.hidden = false;
    showLoading(false);
    setMobileNavigation(false);
    window.setTimeout(() => elements.password.focus(), 50);
  }

  function clearDashboardState(label = "Loading dashboard…", source = {}) {
    const isLoading = label.startsWith("Loading ");
    activeDashboardData = null;
    activeUpcomingEvents = [];
    activeOperations = [];
    activeRolePriorities = [];
    activeBudget = {};
    activeHealth = [];
    attendanceChartItems = [];
    attendanceChartPeriodLabel = "";
    selectedPeriod = "ytd";
    ["kpi-unique-attendees", "kpi-total-checkins", "kpi-events-held", "kpi-average-turnout", "kpi-repeat-rate"].forEach((id) => setText(id, "—"));
    ["kpi-unique-attendees-context", "kpi-total-checkins-context", "kpi-events-held-context", "kpi-average-turnout-context", "kpi-repeat-rate-context"].forEach((id) => setText(id, label));
    setText("last-updated", label);
    setText("freshness-label", "Data status");
    document.getElementById("freshness-dot")?.classList.remove("is-stale");
    document.getElementById("freshness-dot")?.classList.add("is-unavailable");
    setText("period-summary", isLoading ? "Loading" : "Data unavailable");
    setText("period-detail", label);
    const periodDetail = document.getElementById("period-detail");
    if (periodDetail) periodDetail.hidden = false;
    setText("goal-percent", "—");
    setText("goal-current", "—");
    setText("goal-target", "—");
    setText("goal-note", label);
    document.getElementById("goal-note").hidden = false;
    setText("goal-status", isLoading ? "Loading" : "Unavailable");
    const goalStatus = document.getElementById("goal-status");
    if (goalStatus) goalStatus.className = "pace-chip is-neutral";
    setText("donut-total", "—");
    setText("trend-summary", label);
    setText("funnel-period", "—");
    ["funnel-participated", "funnel-returned", "funnel-engaged"].forEach((id) => setText(id, "—"));
    ["funnel-returned-share", "funnel-engaged-share"].forEach((id) => setText(id, ""));
    ["funnel-participated-bar", "funnel-returned-bar", "funnel-engaged-bar"].forEach((id) => {
      const bar = document.getElementById(id); if (bar) bar.style.width = "0%";
    });
    setText("performance-summary", label);
    setText("health-insight-status", "Data unavailable");
    setText("health-insight-copy", label);
    setText("operations-count", "—");
    document.getElementById("nav-alert-count").hidden = true;
    setText("healthy-systems-count", "—");
    if (elements.heroBriefingTitle) elements.heroBriefingTitle.textContent = isLoading ? "Dashboard loading" : "Attendance data unavailable";
    if (elements.heroBriefingCopy) {
      elements.heroBriefingCopy.textContent = label;
      elements.heroBriefingCopy.hidden = false;
    }
    if (elements.heroActions) {
      elements.heroActions.replaceChildren();
      elements.heroActions.hidden = true;
    }
    const healthPriorities = document.getElementById("health-priorities-link");
    if (healthPriorities) healthPriorities.hidden = true;
    if (elements.briefingRoleTitle) elements.briefingRoleTitle.textContent = isLoading ? "Dashboard loading" : "Attendance data unavailable";
    if (elements.briefingPriorityCount) elements.briefingPriorityCount.textContent = "—";
    const emptyGuide = document.getElementById("attendance-empty-guide");
    if (emptyGuide) emptyGuide.hidden = true;
    document.body.classList.add("attendance-data-empty");
    clearAttendanceChartDetails();
    document.getElementById("attendance-chart")?.replaceChildren();
    document.getElementById("attendance-chart-legend")?.replaceChildren();
    document.getElementById("event-type-list")?.replaceChildren();
    document.getElementById("upcoming-events")?.replaceChildren();
    document.getElementById("event-performance-body")?.replaceChildren();
    document.getElementById("briefing-role-metrics")?.replaceChildren();
    document.getElementById("briefing-upcoming-events")?.replaceChildren();
    document.getElementById("briefing-priorities")?.replaceChildren();
    document.getElementById("health-grid")?.replaceChildren();
    document.getElementById("health-attention-grid")?.replaceChildren();
    setText("attendance-chart-desc", label);
    ["attendance-chart", "event-type-donut", "goal-ring"].forEach((id) => {
      document.getElementById(id)?.setAttribute("aria-label", label);
    });
    const donut = document.getElementById("event-type-donut");
    if (donut) donut.style.background = "var(--border)";
    const goalRing = document.getElementById("goal-ring");
    if (goalRing) {
      goalRing.style.setProperty("--goal-progress", "0%");
      goalRing.style.setProperty("--goal-overflow-progress", "0%");
      goalRing.classList.remove("is-over-goal");
    }
    document.getElementById("goal-early-prompt").hidden = true;
    document.getElementById("event-performance-toggle").hidden = true;
    document.getElementById("hero-next-event").hidden = true;
    renderBudget({ available: false, error: label }, source);
    elements.periodFilter.disabled = true;
    setReportControlsDisabled(true);
    document.getElementById("main-content")?.setAttribute("aria-busy", "true");
  }

  function setReportControlsDisabled(disabled) {
    [elements.printHubButton, elements.meetingPrint].forEach((button) => {
      if (button) button.disabled = disabled;
    });
  }

  async function unlockDashboard() {
    await sharedSettingsReady;
    void refreshSharedResources();
    const expiresAt =
      Date.now() + Number(config.access.sessionHours || 12) * 60 * 60 * 1000;
    sessionStorage.setItem(unlockStorageKey, String(expiresAt));
    elements.gate.hidden = true;
    elements.appShell.hidden = false;
    await loadDashboard(elements.academicYear.value);
    await new Promise((resolve) => window.requestAnimationFrame(resolve));
    const hashTarget = window.location.hash
      ? document.getElementById(window.location.hash.slice(1))
      : null;
    if (hashTarget) {
      setActiveMobileSection(hashTarget.id);
      hashTarget.scrollIntoView({ behavior: "auto", block: "start" });
    }
    refreshNavigation();
  }

  function populateYears(preferredYear) {
    const years = Object.entries(yearSources).filter(([, source]) => source?.isActive !== false).sort(([a], [b]) =>
      b.localeCompare(a),
    );
    const selectedYear = [preferredYear, elements.academicYear.value, config.currentAcademicYear]
      .find((candidate) => years.some(([year]) => year === candidate)) || years[0]?.[0] || "";

    elements.academicYear.replaceChildren(
      ...years.map(([value, source]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = source.label || value;
        return option;
      }),
    );
    elements.academicYear.value = selectedYear;
    updateYearLabel();
  }

  function updateYearLabel() {
    const source = getYearSource();
    const label = source?.label || elements.academicYear.value || "No active year configured";
    elements.sidebarYear.textContent = label;
  }

  function showLoading(isLoading) {
    elements.loadingLayer.hidden = !isLoading;
  }

  function spreadsheetIdFrom(value) {
    const clean = String(value ?? "").trim();
    const urlMatch = clean.match(/\/spreadsheets\/d\/([\w-]+)/i);
    if (urlMatch) return urlMatch[1];
    return /^[\w-]{20,}$/.test(clean) ? clean : "";
  }

  function publicSheetLink(value) {
    const id = spreadsheetIdFrom(value);
    return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : normalizeRemoteUrl(value);
  }

  function queryPublicSheet(spreadsheetId, sheet, query, { signal } = {}) {
    return new Promise((resolve, reject) => {
      const callback = `__asmeHubSheet_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2)}`;
      const script = document.createElement("script");
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error("The Google Sheet request timed out."));
      }, 15000);
      const cleanup = () => {
        window.clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        delete window[callback];
        script.remove();
      };
      const abort = () => {
        cleanup();
        reject(new DOMException("The request was cancelled.", "AbortError"));
      };
      if (signal?.aborted) {
        abort();
        return;
      }
      signal?.addEventListener("abort", abort, { once: true });

      window[callback] = (data) => {
        cleanup();
        if (!data || data.status === "error" || !Array.isArray(data.table?.cols) || !Array.isArray(data.table?.rows)) {
          reject(new Error("The Google Sheet returned an unexpected response."));
          return;
        }
        resolve(data.table);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error("The public Google Sheet could not be loaded."));
      };

      const base = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq`;
      const params = new URLSearchParams({
        sheet,
        headers: "1",
        tqx: `out:json;responseHandler:${callback}`,
        tq: query,
        _: String(Date.now()),
      });
      script.src = `${base}?${params.toString()}`;
      document.head.appendChild(script);
    });
  }

  function sheetCell(row, index, formatted = false) {
    const cell = row && row.c && row.c[index];
    if (!cell) return "";
    if (formatted && cell.f !== null && cell.f !== undefined) return cell.f;
    return cell.v !== null && cell.v !== undefined ? cell.v : "";
  }

  async function loadBudgetSummary(source, { signal } = {}) {
    const spreadsheetId = spreadsheetIdFrom(source.budgetExportSheetUrl);
    if (!spreadsheetId) {
      return {
        available: false,
        error: "No sanitized budget feed is configured for this academic year.",
      };
    }

    try {
      const table = await queryPublicSheet(
        spreadsheetId,
        source.budgetExportSheetTab || "Budget_Public",
        "select A,B,C,D,E,F where A is not null", { signal },
      );
      const metrics = {};
      (table.rows || []).forEach((row) => {
        const key = String(sheetCell(row, 0) || "").trim();
        if (!key) return;
        metrics[key] = {
          label: String(sheetCell(row, 1) || "").trim(),
          value: sheetCell(row, 2),
          formatted: String(sheetCell(row, 2, true) || "").trim(),
          format: String(sheetCell(row, 3) || "").trim(),
          description: String(sheetCell(row, 4) || "").trim(),
          textValue: String(sheetCell(row, 5) || "").trim(),
        };
      });

      const numberValue = (key) => metricNumber(metrics[key]?.value);
      const textValue = (key) => {
        const metric = metrics[key];
        if (!metric) return "";
        const value = metric.textValue || metric.formatted || metric.value;
        return value === null || value === undefined ? "" : String(value).trim();
      };
      const requiredKeys = [
        "academic_year",
        "approved_income",
        "approved_expenses",
        "pending_approval",
        "planned_budget",
        "remaining_budget",
        "budget_used_rate",
      ];
      const missingKeys = requiredKeys.filter((key) => !metrics[key]);
      if (missingKeys.length) {
        return {
          available: false,
          error: `The budget export is missing required metric${
            missingKeys.length === 1 ? "" : "s"
          }: ${missingKeys.join(", ")}.`,
        };
      }
      const requiredNumericKeys = requiredKeys.filter(
        (key) => key !== "academic_year",
      );
      const invalidNumericKeys = requiredNumericKeys.filter(
        (key) => numberValue(key) === null,
      );
      const academicYear = textValue("academic_year");
      if (!academicYear || invalidNumericKeys.length) {
        const invalidFields = [
          ...(!academicYear ? ["academic_year"] : []),
          ...invalidNumericKeys,
        ];
        return {
          available: false,
          error: `The budget export has invalid required metric${
            invalidFields.length === 1 ? "" : "s"
          }: ${invalidFields.join(", ")}.`,
        };
      }

      // `Budget_Public` stores rates as spreadsheet percentages (fractions).
      // Do not use a <= 1 heuristic: 1.5 in a percent-formatted metric is 150%.
      const rateFormat = String(metrics.budget_used_rate?.format || "")
        .trim()
        .toLowerCase();
      const rawBudgetUsedRate = numberValue("budget_used_rate");
      const budgetUsedPercent = Number.isFinite(rawBudgetUsedRate)
        ? rateFormat === "percent"
          ? rawBudgetUsedRate * 100
          : rawBudgetUsedRate
        : null;
      const sourceUpdatedAt = sheetUpdatedAt(metrics.source_updated_at?.value);
      const exportUpdatedAt = sheetUpdatedAt(metrics.updated_at?.value);
      const updatedAt = sourceUpdatedAt || exportUpdatedAt;
      const categories = new Map();
      Object.entries(metrics).forEach(([key, metric]) => {
        const match = key.match(/^category_(actual|planned)_(.+)$/);
        if (!match) return;
        const [, measure, slug] = match;
        const category = categories.get(slug) || {
          slug,
          label: metric.label || slug.replace(/_/g, " "),
          actual: null,
          planned: null,
        };
        category[measure] = metricNumber(metric.value);
        if (metric.label) {
          category.label = String(metric.label)
            .replace(/\s*[—–-]\s*(actual|planned)$/i, "")
            .trim();
        }
        categories.set(slug, category);
      });

      const approvedExpenses = numberValue("approved_expenses");
      const categoryActuals = Array.from(categories.values())
        .map((category) => category.actual)
        .filter(Number.isFinite);
      const categorizedExpenses = categoryActuals.reduce(
        (sum, value) => sum + value,
        0,
      );
      const incompleteCategories = Array.from(categories.values()).filter(
        (category) =>
          metricNumber(category.actual) === null ||
          metricNumber(category.planned) === null,
      );
      const reconciliationDifference =
        Number.isFinite(approvedExpenses) && !incompleteCategories.length
        ? approvedExpenses - categorizedExpenses
        : null;
      // Treat every value except the explicit final approval as unconfirmed.
      // A populated export can otherwise make a historic planning figure look
      // like approved account authority.
      const fundingModelStatus = textValue("funding_model_status");
      const qualityMessages = [];
      // A working export is not a broken feed merely because its private
      // ledger does not publish a source timestamp. Keep that limitation
      // visible without turning otherwise valid totals into an action item.
      const freshnessNotice = !sourceUpdatedAt && exportUpdatedAt
        ? "Source ledger update time is not published"
        : "";
      if (!sourceUpdatedAt && !exportUpdatedAt) {
        qualityMessages.push(
          "No source or export timestamp is available",
        );
      }
      if (
        Number.isFinite(reconciliationDifference) &&
        reconciliationDifference < -0.005
      ) {
        qualityMessages.push(
          "Category actuals exceed the approved-expense total; reconcile the export",
        );
      } else if (
        Number.isFinite(reconciliationDifference) &&
        reconciliationDifference > 0.005
      ) {
        qualityMessages.push(
          "Some approved expenses are uncategorized in the export",
        );
      }
      if (!categories.size) {
        qualityMessages.push("Category data is absent from the public export");
      }
      if (incompleteCategories.length) {
        qualityMessages.push(
          `Category data is incomplete for ${incompleteCategories.length} export row${
            incompleteCategories.length === 1 ? "" : "s"
          }`,
        );
      }
      if (!/^confirmed$/i.test(fundingModelStatus)) {
        qualityMessages.push(
          fundingModelStatus ||
            "Funding authority status is absent; the export may show a legacy plan only",
        );
      }

      return {
        available: true,
        academicYear: academicYear || source.label || "Current year",
        approvedIncome: numberValue("approved_income"),
        approvedExpenses,
        pendingApproval: numberValue("pending_approval"),
        plannedBudget: numberValue("planned_budget"),
        remainingBudget: numberValue("remaining_budget"),
        budgetUsedPercent,
        rateFormat,
        updatedAt: updatedAt ? updatedAt.toISOString() : "",
        updatedAtKind: sourceUpdatedAt ? "source" : exportUpdatedAt ? "export" : "",
        freshnessNotice,
        fundingModelStatus,
        reconciliationDifference,
        qualityMessages,
        categories: Array.from(categories.values()),
      };
    } catch (error) {
      console.warn("The sanitized budget feed could not be loaded.", error);
      return {
        available: false,
        error: error.message || "The sanitized budget feed could not be loaded.",
      };
    }
  }

  function sheetTimestamp(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return null;
      const serialDate = new Date(
        Date.UTC(1899, 11, 30) + value * 86400000,
      );
      if (Number.isNaN(serialDate.getTime())) return null;
      return new Date(
        serialDate.getUTCFullYear(),
        serialDate.getUTCMonth(),
        serialDate.getUTCDate(),
        serialDate.getUTCHours(),
        serialDate.getUTCMinutes(),
        serialDate.getUTCSeconds(),
      );
    }

    const dateConstructor = String(value || "").match(
      /^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)$/,
    );
    if (dateConstructor) {
      const parts = dateConstructor.slice(1).map((part) => Number(part || 0));
      const [year, month, day, hour, minute, second] = parts;
      if (month > 11 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
      const parsed = new Date(year, month, day, hour, minute, second);
      // JS normalizes February 30 / April 31; a Sheet date must retain its
      // exact Gregorian fields, including leap years and native 0-based month.
      if (parsed.getFullYear() !== year || parsed.getMonth() !== month || parsed.getDate() !== day ||
          parsed.getHours() !== hour || parsed.getMinutes() !== minute || parsed.getSeconds() !== second) return null;
      return parsed;
    }

    const clean = String(value || "").trim();
    const parsed = new Date(clean);
    if (!Number.isNaN(parsed.getTime())) return parsed;
    const isoLike = new Date(clean.replace(" ", "T"));
    return Number.isNaN(isoLike.getTime()) ? null : isoLike;
  }

  // Sheets write times as Eastern wall-clock text with no zone. Officers may be
  // anywhere, so read those fields as Eastern rather than as the device's zone.
  function easternWallTime(year, month, day, hour = 0, minute = 0, second = 0) {
    const wall = Date.UTC(year, month, day, hour, minute, second);
    const offsetAt = (instant) => {
      const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
        timeZone: calendarDisplayTimeZone, hourCycle: "h23", year: "numeric", month: "numeric",
        day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
      }).formatToParts(instant).map((part) => [part.type, Number(part.value)]));
      return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - instant;
    };
    const guess = wall - offsetAt(wall);
    return new Date(wall - offsetAt(guess));
  }

  function sheetUpdatedAt(value) {
    if (value instanceof Date) return sheetTimestamp(value);
    if (/(?:Z|[+-]\d{2}:?\d{2}|\b(?:GMT|UTC|E[SD]T))\s*$/i.test(String(value ?? "").trim()) &&
        /\d:\d{2}/.test(String(value))) return sheetTimestamp(value);
    const isoDay = String(value ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDay) return easternWallTime(Number(isoDay[1]), Number(isoDay[2]) - 1, Number(isoDay[3]));
    const local = sheetTimestamp(value);
    return local && easternWallTime(local.getFullYear(), local.getMonth(), local.getDate(),
      local.getHours(), local.getMinutes(), local.getSeconds());
  }

  function sheetBoolean(value, fallback = false) {
    if (value === true || value === false) return value;
    const clean = String(value ?? "").trim().toLowerCase();
    if (!clean) return fallback;
    return ["true", "yes", "1"].includes(clean);
  }

  async function loadSharedYearSources() {
    const settings = config.sharedSettings || {};
    const spreadsheetId = spreadsheetIdFrom(settings.spreadsheetUrl);
    if (!spreadsheetId || !settings.sheetTab) return;

    try {
      const table = await queryPublicSheet(
        spreadsheetId,
        settings.sheetTab,
        "select A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T where A is not null",
      );
      const remoteSources = {};
      const inactiveYears = new Set();
      let currentYear = "";

      (table.rows || []).forEach((row) => {
        const yearKey = normalizeYearKey(sheetCell(row, 0));
        if (!/^\d{4}-\d{4}$/.test(yearKey)) return;
        const isActive = sheetBoolean(sheetCell(row, 10), true);
        if (!isActive) { inactiveYears.add(yearKey); return; }
        const isCurrent = sheetBoolean(sheetCell(row, 11), false);
        if (isCurrent) currentYear = yearKey;
        const rawAttendanceSheetUrl = String(sheetCell(row, 3) ?? "").trim();
        const attendanceSheetUrl = normalizeRemoteUrl(rawAttendanceSheetUrl, { allowSheetId: true });
        remoteSources[yearKey] = {
          ...(sharedYearSources[yearKey] || {}),
          label: String(sheetCell(row, 1) || displayLabelForYear(yearKey)),
          engagementGoal: Number(sheetCell(row, 2)) || 250,
          attendanceSheetUrl,
          invalidAttendanceSheetUrl: Boolean(rawAttendanceSheetUrl && !attendanceSheetUrl),
          attendanceSheetTab:
            String(sheetCell(row, 4) || "").trim() || "Leaderboard_Public",
          dashboardUrl: normalizeRemoteUrl(sheetCell(row, 5)),
          attendanceFormUrl: normalizeRemoteUrl(sheetCell(row, 6)),
          pointsMasterUrl: normalizeRemoteUrl(sheetCell(row, 7)),
          calendarUrl: normalizeRemoteUrl(sheetCell(row, 8)),
          calendarIcalUrl: normalizeRemoteUrl(sheetCell(row, 9)),
          isActive,
          isCurrent,
          settingsUpdated: sheetUpdatedAt(
            sheetCell(row, 12, true) || sheetCell(row, 12),
          ),
          settingsStatus: String(sheetCell(row, 13) || "").trim(),
          eventMetricsSheetTab:
            String(sheetCell(row, 14) || "").trim() ||
            "Event_Metrics_Public",
          budgetTrackerUrl: normalizeRemoteUrl(sheetCell(row, 15), { allowSheetId: true }),
          budgetExportSheetUrl: normalizeRemoteUrl(sheetCell(row, 16), { allowSheetId: true }),
          budgetExportSheetTab:
            String(sheetCell(row, 17) || "").trim() || "Budget_Public",
          bankingUrl: normalizeRemoteUrl(sheetCell(row, 18)),
          fundraisingUrl: normalizeRemoteUrl(sheetCell(row, 19)),
          settingsProvenance: "shared settings",
        };
      });

      config.registeredTransitionYears = [...new Set([
        ...Object.keys(config.dataSources), ...Object.keys(remoteSources), ...inactiveYears,
      ])];
      if (Object.keys(remoteSources).length || inactiveYears.size) {
        const nextSources = { ...sharedYearSources, ...remoteSources };
        inactiveYears.forEach((year) => delete nextSources[year]);
        sharedYearSources = nextSources;
        settingsProvenance = "shared settings";
        if (currentYear) config.currentAcademicYear = currentYear;
        yearSources = loadYearSources();
      }
    } catch (error) {
      console.warn(
        "Shared academic-year settings could not be loaded; using the deployed defaults.",
        error,
      );
    }
  }

  async function readPublicPointStatus(source, { signal } = {}) {
    const spreadsheetId = spreadsheetIdFrom(source.attendanceSheetUrl);
    if (!spreadsheetId) {
      throw new Error("The public leaderboard Google Sheet link is not valid.");
    }
    // Check the public status before reading any member-derived export. A stale
    // leaderboard can still contain rows after the point system is paused.
    const statusTable = await queryPublicSheet(
      spreadsheetId,
      "System_Status",
      "select A,B where A is not null", { signal },
    );
    const systemStatus =
      (statusTable.rows || [])
        .map((row) => [
          String(sheetCell(row, 0) || "").trim().toLowerCase(),
          String(sheetCell(row, 1) || "").trim().toUpperCase(),
        ])
        .find(([key]) => key === "system_status")?.[1] || "UNKNOWN";
    if (systemStatus !== "LIVE") {
      throw new Error("The public point system is not LIVE; attendance data is hidden.");
    }
    return spreadsheetId;
  }

  async function loadDashboardJson(source, { signal } = {}) {
    // A configured JSON feed takes precedence over the Sheet reader. Gate it
    // against the same public status when a Sheet is configured.
    if (source.attendanceSheetUrl) await readPublicPointStatus(source, { signal });
    const data = await fetchJsonWithTimeout(source.dashboardUrl, { signal });
    if (!source.attendanceSheetUrl &&
        String(data.meta?.systemStatus || "").trim().toUpperCase() !== "LIVE") {
      throw new Error("The public point system is not LIVE; attendance data is hidden.");
    }
    return data;
  }

  function selectedYearPeriods(year) {
    const match = String(year || "").match(/(\d{4})\s*[–—-]\s*(\d{4})/);
    if (!match || Number(match[2]) !== Number(match[1]) + 1) return { months: [], semesters: [] };
    const startYear = Number(match[1]);
    const months = Array.from({ length: 12 }, (_, index) => {
      const start = new Date(startYear, 7 + index, 1);
      const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
      return { periodKey: key, monthKey: key, label: new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(start), start, unavailable: true };
    });
    const semesters = [
      { periodKey: "fall", semesterKey: "fall", label: `Fall ${startYear}`, start: new Date(startYear, 7, 1), unavailable: true },
      { periodKey: "spring", semesterKey: "spring", label: `Spring ${startYear + 1}`, start: new Date(startYear + 1, 0, 1), unavailable: true },
    ];
    return { months, semesters };
  }

  function validateMetricResult(result, headers) {
    if (result.error) return;
    const table = result.table;
    if (!Array.isArray(table?.rows) || !Array.isArray(table?.cols) || table.cols.length !== headers.length ||
        headers.some((header, index) => header && String(table.cols[index]?.label || "").trim() !== header)) {
      result.error = new Error("The export has missing or unexpected headers.");
    }
  }

  function readPeriodMetrics(result, keyName, presets) {
    const prefix = keyName === "monthKey" ? ["month_key", "month_label", "month_start"] : ["period_key", "period_label", "period_start"];
    validateMetricResult(result, [...prefix, "unique_attendees", "total_checkins", "events_held", "average_turnout", "repeat_attendees", "repeat_rate", "new_attendees", "top_event_type", "top_event_name", "top_event_attendance", "last_updated", "highly_engaged_attendees"]);
    const fallback = () => presets.map((period) => ({ ...period }));
    if (result.error) return fallback();
    const periods = [];
    for (const row of result.table.rows) {
      if (!row.c?.some((cell) => cell?.v !== null && cell?.v !== undefined && cell.v !== "")) continue;
      const key = String(sheetCell(row, 0) || "").trim();
      const start = sheetTimestamp(sheetCell(row, 2));
      const preset = presets.find((period) => period.periodKey === key);
      const numeric = [3, 4, 5, 6, 7, 8, 9, 12, 14].map((index) => metricNumber(sheetCell(row, index)));
      if (!key || !start || numeric.some((value) => value === null || value < 0) ||
          periods.some((period) => period.periodKey === key) ||
          (presets.length && (!preset || start.getFullYear() !== preset.start.getFullYear() || start.getMonth() !== preset.start.getMonth() || start.getDate() !== 1))) {
        result.error = new Error("Reporting periods contain invalid or wrong-year data.");
        return fallback();
      }
      periods.push({ periodKey: key, [keyName]: key, label: preset?.label || String(sheetCell(row, 1)), start,
        uniqueAttendees: numeric[0], totalCheckIns: numeric[1], eventsHeld: numeric[2], averageTurnout: numeric[3],
        repeatAttendees: numeric[4], repeatAttendanceRate: numeric[5] <= 1 ? numeric[5] * 100 : numeric[5],
        newAttendees: numeric[6], topEventType: normalizeEventType(sheetCell(row, 10)), topEventName: String(sheetCell(row, 11)),
        topEventAttendance: numeric[7], highlyEngagedAttendees: numeric[8], updated: sheetUpdatedAt(sheetCell(row, 13, true) || sheetCell(row, 13)) });
    }
    if (presets.length && periods.length !== presets.length) {
      result.error = new Error("The export is missing selected-year reporting periods.");
      return fallback();
    }
    return periods;
  }

  async function loadLeaderboardDashboard(source, { signal } = {}) {
    const spreadsheetId = await readPublicPointStatus(source, { signal });
    const leaderboardTab =
      source.attendanceSheetTab || "Leaderboard_Public";
    const eventMetricsTab =
      source.eventMetricsSheetTab || "Event_Metrics_Public";
    const monthlyMetricsTab =
      source.monthlyMetricsSheetTab || "Monthly_Metrics_Public";
    const semesterMetricsTab =
      source.semesterMetricsSheetTab || "Semester_Metrics_Public";
    const systemStatus = "LIVE";

    const [leaderboard, metricsResult, monthlyResult, semesterResult] =
      await Promise.all([
      queryPublicSheet(
        spreadsheetId,
        leaderboardTab,
        "select E,G,H,I,J,K,L,M,N where B is not null", { signal },
      ),
      queryPublicSheet(
        spreadsheetId,
        eventMetricsTab,
        "select A,B,C,D,E,F,G,H,I,J,K,L", { signal },
      )
        .then((table) => ({ table, error: null }))
        .catch((error) => ({ table: { rows: [] }, error })),
      queryPublicSheet(
        spreadsheetId,
        monthlyMetricsTab,
        "select A,B,C,D,E,F,G,H,I,J,K,L,M,N,O where A is not null", { signal },
      )
        .then((table) => ({ table, error: null }))
        .catch((error) => ({ table: { rows: [] }, error })),
      queryPublicSheet(
        spreadsheetId,
        semesterMetricsTab,
        "select A,B,C,D,E,F,G,H,I,J,K,L,M,N,O where A is not null", { signal },
      )
        .then((table) => ({ table, error: null }))
        .catch((error) => ({ table: { rows: [] }, error })),
      ]);

    const members = (leaderboard.rows || [])
      .map((row) => ({
        events: Number(sheetCell(row, 0)) || 0,
        updated: sheetUpdatedAt(
          sheetCell(row, 1, true) || sheetCell(row, 1),
        ),
        eventTypes: eventTypeColumns.map((type) => ({
          ...type,
          count: Number(sheetCell(row, type.column)) || 0,
        })),
      }));

    // The roster can list people who have not attended anything yet.
    const attendeeCount = members.filter((member) => member.events > 0).length;
    const totalCheckIns = members.reduce(
      (sum, member) => sum + member.events,
      0,
    );
    const repeatAttendees = members.filter(
      (member) => member.events >= 2,
    ).length;
    const highlyEngagedAttendees = members.filter(
      (member) => member.events >= 4,
    ).length;
    const latestUpdate = members
      .map((member) => member.updated)
      .filter(Boolean)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    const eventHeaders = ["event_id", "event_name", "event_date", "event_type", "attendance", "form_status", "event_status", "", "metric", "value", "status", "detail"];
    validateMetricResult(metricsResult, eventHeaders);
    const metricRows = metricsResult.error ? [] : metricsResult.table.rows;
    const healthMetrics = {};
    const eventRows = [];
    for (const row of metricRows) {
      const id = String(sheetCell(row, 0) || "").trim();
      const name = String(sheetCell(row, 1) || "").trim();
      const key = String(sheetCell(row, 8) || "").trim();
      if (key) {
        const value = sheetCell(row, 9);
        const counter = metricNumber(value);
        if ((["open_review_items", "past_forms_open"].includes(key) &&
            (counter === null || counter < 0 || !Number.isInteger(counter))) || healthMetrics[key]) {
          metricsResult.error = new Error("Event health counters are malformed.");
          break;
        }
        healthMetrics[key] = { value, status: String(sheetCell(row, 10) || "").toUpperCase(), detail: String(sheetCell(row, 11) || "").trim() };
      }
      if (!id && !name) {
        if (row.c?.slice(0, 7).some((cell) => cell?.v !== null && cell?.v !== undefined && cell.v !== "")) {
          metricsResult.error = new Error("An event record is missing its identifier or name.");
          break;
        }
        continue;
      }
      const dateValue = sheetCell(row, 2);
      const localDay = dateValue === "" ? null : sheetTimestamp(dateValue);
      // A date with no time becomes noon Eastern, so it stays on its own calendar
      // day for officers in other time zones.
      const hasTime = localDay && (localDay.getHours() || localDay.getMinutes() || localDay.getSeconds());
      const date = localDay && easternWallTime(localDay.getFullYear(), localDay.getMonth(), localDay.getDate(),
        hasTime ? localDay.getHours() : 12, localDay.getMinutes(), localDay.getSeconds());
      const attendance = metricNumber(sheetCell(row, 4));
      if (!id || !name || attendance === null || attendance < 0 || !Number.isInteger(attendance) || (dateValue !== "" && !date) || eventRows.some((event) => event.id === id)) {
        metricsResult.error = new Error("An event record has invalid or duplicate fields.");
        break;
      }
      eventRows.push({ id, name, date, type: normalizeEventType(sheetCell(row, 3)), attendance,
        formStatus: String(sheetCell(row, 5) || "").trim(), status: String(sheetCell(row, 6) || "").trim() });
    }
    const metricsAvailable = !metricsResult.error;
    // An unavailable or malformed table never contributes partial/fabricated event totals.
    if (!metricsAvailable) eventRows.length = 0;
    const attendedEvents = eventRows.filter((event) => event.attendance > 0);
    const presets = selectedYearPeriods(source.academicYearKey || source.label);
    const monthlyMetrics = readPeriodMetrics(monthlyResult, "monthKey", presets.months);
    const semesterMetrics = readPeriodMetrics(semesterResult, "semesterKey", presets.semesters);
    const aggregateUpdated = sheetUpdatedAt(
      healthMetrics.last_updated?.value,
    );
    const eventTypes = eventTypeColumns
      .map((type) => ({
        name: type.name,
        count: members.reduce(
          (sum, member) =>
            sum +
            (member.eventTypes.find((item) => item.column === type.column)
              ?.count || 0),
          0,
        ),
        events: metricsAvailable
          ? eventRows.filter((event) => event.type === type.name).length
          : null,
      }))
      .filter((type) => type.count > 0 || Number(type.events) > 0);
    const attendanceTrend = attendedEvents
      .filter((event) => event.date)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(-8)
      .map((event) => ({
        label: event.name,
        shortLabel:
          event.name.length > 13
            ? `${event.name.slice(0, 12).trim()}…`
            : event.name,
        date: event.date.toISOString(),
        attendance: event.attendance,
        type: event.type,
      }));
    const operations = [];
    const reviewCount = Number(healthMetrics.open_review_items?.value) || 0;
    const pastFormsOpen = Number(healthMetrics.past_forms_open?.value) || 0;

    if (reviewCount > 0) {
      operations.push({
        severity: "warning",
        title: `${formatNumber(reviewCount)} attendance review item${
          reviewCount === 1 ? "" : "s"
        } open`,
        detail:
          "Review duplicate, unmatched, or otherwise flagged submissions before the next website refresh.",
        actionLabel: "Open review queue",
        actionUrl: source.pointsMasterUrl ? `${source.pointsMasterUrl}#gid=635067478` : "",
      });
    }
    if (pastFormsOpen > 0) {
      operations.push({
        severity: "warning",
        title: `${formatNumber(pastFormsOpen)} past event form${
          pastFormsOpen === 1 ? "" : "s"
        } still open`,
        detail:
          "Close attendance choices for completed events so members cannot select an old event.",
        actionLabel: "Open events sheet",
        actionUrl: source.pointsMasterUrl ? `${source.pointsMasterUrl}#gid=1941217076` : "",
      });
    }
    if (!metricsAvailable) {
      operations.push({
        severity: "warning",
        system: "Event metrics",
        title: "Event attendance needs attention",
        detail: "Check the public attendance summary and try again.",
        technicalDetail:
          `The ${eventMetricsTab} feed is unavailable: ${metricsResult.error?.message || "unexpected response"} Check export sharing, headers and import authorization, then Retry.`,
        actionLabel: "Open public export",
        actionUrl: publicSheetLink(source.attendanceSheetUrl),
      });
    }
    operations.push({
      severity: systemStatus === "LIVE" ? "success" : "warning",
      title:
        systemStatus === "LIVE"
          ? "Public attendance totals are connected"
          : `Point system status: ${systemStatus.toLowerCase()}`,
      detail: "Member totals and event aggregates are loading from the privacy-safe website export.",
      actionLabel: "Open public export",
      actionUrl: publicSheetLink(source.attendanceSheetUrl),
    });

    return {
      meta: {
        academicYear: source.label,
        lastUpdated: aggregateUpdated
          ? aggregateUpdated.toISOString()
          : latestUpdate
            ? latestUpdate.toISOString()
          : "",
        isDemo: false,
        isPartial: !metricsAvailable,
        eventMetricsAvailable: metricsAvailable,
        sourceLabel: metricsAvailable
          ? "Public aggregate exports"
          : "Public leaderboard export",
      },
      kpis: {
        uniqueAttendees: attendeeCount,
        totalCheckIns,
        eventsHeld: metricsAvailable ? attendedEvents.length : null,
        averageTurnout:
          metricsAvailable && attendedEvents.length
            ? totalCheckIns / attendedEvents.length
            : metricsAvailable
              ? 0
              : null,
        repeatAttendanceRate: attendeeCount
          ? (repeatAttendees / attendeeCount) * 100
          : 0,
        repeatAttendees,
        highlyEngagedAttendees,
        engagementGoal: Number(source.engagementGoal) || 250,
      },
      attendanceTrend,
      eventTypes,
      allEvents: eventRows,
      monthlyMetrics,
      semesterMetrics,
      upcomingEvents: [],
      operations,
      health: [
        {
          label: "Year settings",
          status: (source.settingsProvenance || settingsProvenance) === "shared settings" ? "LIVE" : "NOTICE",
          detail:
            source.settingsStatus ||
            (source.settingsUpdated
              ? `Updated ${formatCompactDate(source.settingsUpdated)}`
              : source.settingsProvenance || settingsProvenance),
        },
        {
          label: "Attendance",
          status: systemStatus === "LIVE" ? "LIVE" : systemStatus === "UNKNOWN" ? "NOTICE" : "ACTION",
          detail: `${formatNumber(members.length)} member totals available`,
        },
        {
          label: "Event metrics",
          status: metricsAvailable ? "LIVE" : "ACTION",
          detail: metricsAvailable
            ? `${formatNumber(eventRows.length)} configured event${eventRows.length === 1 ? "" : "s"}`
            : "Aggregate event feed unavailable",
        },
        {
          label: "Monthly reporting",
          status: monthlyResult.error ? "ACTION" : "LIVE",
          detail: monthlyResult.error
            ? "Monthly aggregate feed unavailable"
            : `${formatNumber(monthlyMetrics.length)} review periods ready`,
        },
        {
          label: "Semester reporting",
          status: semesterResult.error ? "ACTION" : "LIVE",
          detail: semesterResult.error
            ? "Semester aggregate feed unavailable"
            : `${formatNumber(semesterMetrics.length)} semester presets ready`,
        },
      ],
    };
  }

  function normalizeEventType(value) {
    const clean = String(value || "").trim().toLowerCase();
    const match = [
      ["general body", "General Body"],
      ["social", "Social"],
      ["tabling", "Social"],
      ["company", "Company Info Sessions"],
      ["sponsor", "Company Info Sessions"],
      ["technical", "Technical Workshops"],
      ["workshop", "Technical Workshops"],
      ["build", "Build Nights / Projects"],
      ["project", "Build Nights / Projects"],
      ["volunteer", "Volunteering / Outreach"],
      ["outreach", "Volunteering / Outreach"],
      ["committee", "Committee Work"],
    ].find(([needle]) => clean.includes(needle));
    return match ? match[1] : String(value || "Other").trim();
  }

  function unescapeIcalText(value) {
    return String(value || "")
      .replace(/\\n/gi, " · ")
      .replace(/\\,/g, ",")
      .replace(/\\;/g, ";")
      .replace(/\\\\/g, "\\")
      .trim();
  }

  function parseIcalDate(value) {
    const clean = String(value || "").trim();
    const match = clean.match(
      /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/,
    );
    if (!match) return null;
    const parts = match.slice(1, 7).map((part) => Number(part || 0));
    return match[7]
      ? new Date(
          Date.UTC(
            parts[0],
            parts[1] - 1,
            parts[2],
            parts[3],
            parts[4],
            parts[5],
          ),
        )
      : new Date(
          parts[0],
          parts[1] - 1,
          parts[2],
          parts[3],
          parts[4],
          parts[5],
        );
  }

  function icalDateKey(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function parseIcalEvents(text) {
    const unfolded = String(text || "").replace(/\r?\n[ \t]/g, "");
    const blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    const now = new Date();
    const horizon = new Date(now.getTime() + 180 * 86400000);
    const results = [];

    const records = blocks
      .map((block, index) => {
        const lines = block.split(/\r?\n/);
        const properties = (name) =>
          lines
            .filter((entry) => {
              const field = entry.slice(0, entry.indexOf(":")).split(";")[0];
              return field.toUpperCase() === name;
            })
            .map((entry) => entry.slice(entry.indexOf(":") + 1));
        const property = (name) => properties(name)[0] || "";
        const rawRecurrenceId = property("RECURRENCE-ID");
        const rawStart = property("DTSTART") || rawRecurrenceId;
        const start = parseIcalDate(rawStart);
        if (!start) return null;
        return {
          uid: property("UID") || `event-${index}`,
          start,
          isAllDay: /^\d{8}$/.test(rawStart),
          recurrence: property("RRULE"),
          recurrenceId: parseIcalDate(rawRecurrenceId),
          exdates: properties("EXDATE")
            .flatMap((value) => value.split(","))
            .map(parseIcalDate)
            .filter(Boolean),
          status: property("STATUS").trim().toUpperCase(),
          base: {
            title: unescapeIcalText(property("SUMMARY")) || "ASME event",
            location: unescapeIcalText(property("LOCATION")),
            type: "Chapter event",
          },
        };
      })
      .filter(Boolean);

    const excludedOccurrences = new Map();
    const exclude = (uid, date) => {
      if (!date) return;
      if (!excludedOccurrences.has(uid)) excludedOccurrences.set(uid, new Set());
      const keys = excludedOccurrences.get(uid);
      keys.add(`time:${date.getTime()}`);
      keys.add(`day:${icalDateKey(date)}`);
    };

    records.forEach((record) => {
      record.exdates.forEach((date) => exclude(record.uid, date));
      if (record.recurrenceId) {
        exclude(record.uid, record.recurrenceId);
        // Google occasionally publishes an invalid RECURRENCE-ID when an
        // all-day placeholder is converted to a timed event. The override's
        // DTSTART is still authoritative for the day that must be replaced.
        exclude(record.uid, record.start);
      }
    });

    const isExcluded = (uid, date) => {
      const keys = excludedOccurrences.get(uid);
      return Boolean(
        keys?.has(`time:${date.getTime()}`) ||
          keys?.has(`day:${icalDateKey(date)}`),
      );
    };
    const pushEvent = (record, date) => {
      if (record.status === "CANCELLED") return;
      if (date > horizon) return;
      if (date.getTime() < now.getTime() - 2 * 60 * 60 * 1000) return;
      results.push({
        ...record.base,
        uid: record.uid,
        allDay: record.isAllDay,
        date: date.toISOString(),
        time: record.isAllDay
          ? "All day"
          : new Intl.DateTimeFormat("en-US", {
              hour: "numeric",
              minute: "2-digit",
            }).format(date),
        status: record.base.location ? "Confirmed" : record.isAllDay ? "All-day item" : "Needs location",
      });
    };

    records.forEach((record) => {
      if (record.recurrenceId) {
        pushEvent(record, record.start);
        return;
      }
      const countMatch = record.recurrence.match(/(?:^|;)COUNT=(\d+)/);
      const untilMatch = record.recurrence.match(/(?:^|;)UNTIL=([^;]+)/);
      const until = untilMatch ? parseIcalDate(untilMatch[1]) : horizon;
      const maxOccurrences = Math.min(Number(countMatch?.[1]) || 30, 60);
      const occurrences = record.recurrence.includes("FREQ=WEEKLY")
        ? maxOccurrences
        : 1;

      for (let index = 0; index < occurrences; index += 1) {
        const date = new Date(record.start.getTime() + index * 7 * 86400000);
        if (date > horizon || (until && date > until)) break;
        if (isExcluded(record.uid, date)) continue;
        pushEvent(record, date);
      }
    });

    return results
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .filter(
        (event, index, all) =>
          index ===
          all.findIndex(
            (candidate) =>
              candidate.title === event.title && candidate.date === event.date,
          ),
      )
      .map(({ uid: _uid, ...event }) => event)
      .slice(0, 5);
  }

  async function fetchTextWithTimeout(url, timeoutMs = 6000, signal) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Calendar request: ${response.status}`);
      return await response.text();
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  async function loadSocialSnapshot({ signal } = {}) {
    const feedUrl = normalizeRemoteUrl(config.socialPosting?.feedUrl || "https://asme-osu.github.io/ASME-Social-Hub/data/posting-health.json");
    if (!feedUrl) throw new Error("Posting monitor URL is invalid.");
    const url = new URL(feedUrl);
    url.searchParams.set("refresh", String(Date.now()));
    const [posting, automation] = await Promise.allSettled([
      fetchJsonWithTimeout(url.href, { signal, timeoutMs: 6000 }),
      fetchJsonWithTimeout(new URL(`data/social-automation.json?refresh=${Date.now()}`, window.location.href).href, { signal, timeoutMs: 6000 }),
    ]);
    if (posting.status !== "fulfilled") throw new Error("Posting monitor unavailable");
    return {...posting.value, automation: automation.status === "fulfilled" ? automation.value : null};
  }

  function socialPostingResult(outcome, calendar, source, year) {
    const monitor = window.ASME_SOCIAL_HEALTH;
    if (!monitor) return { health: { label: "Social posting", status: "ACTION", detail: "Posting monitor could not initialize. Reload the Hub." }, operations: [] };
    if (outcome.status !== "fulfilled") return monitor.unavailable("Social Hub posting monitor could not refresh; publication is unverified");
    const feed = outcome.value;
    const normalizedFeed = feed.calendar ? {
      ...feed, calendar: { ...feed.calendar, feedUrl: normalizeRemoteUrl(feed.calendar.feedUrl) },
    } : feed;
    return monitor.evaluate(normalizedFeed, { year, calendarEvents: calendar.events, calendarHealthy: calendar.health.status === "LIVE", calendarUrl: normalizeRemoteUrl(source.calendarIcalUrl) });
  }

  function calendarSnapshotRequestUrl() {
    const url = new URL(calendarSnapshotUrl, window.location.href);
    // The snapshot changes without a new commit during scheduled Pages runs.
    // A unique query prevents browser and CDN edges from retaining an older run.
    url.searchParams.set("refresh", String(Date.now()));
    return url.href;
  }

  async function fetchJsonWithTimeout(url, { signal, timeoutMs = 15000, allowRelative = false } = {}) {
    const safeUrl = normalizeRemoteUrl(allowRelative ? new URL(url, window.location.href).href : url);
    if (!safeUrl) throw new Error("Data source URL is invalid.");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const response = await fetch(safeUrl, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error(`Data request failed with status ${response.status}.`);
      const data = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Dashboard returned an invalid response.");
      return data;
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  function calendarDayKey(date) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
      timeZone: calendarDisplayTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  function normalizedCalendarEvents(occurrences) {
    if (!Array.isArray(occurrences)) throw new Error("The calendar occurrence data is invalid.");
    const now = new Date();
    const todayKey = calendarDayKey(now);
    return occurrences
      .map((item) => {
        if (!item || typeof item.id !== "string" || typeof item.title !== "string" || typeof item.allDay !== "boolean") {
          throw new Error("The calendar occurrence data is malformed.");
        }
        if (item.allDay) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(item.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(item.endDate) || item.endDate <= item.startDate) {
            throw new Error("The calendar all-day occurrence data is malformed.");
          }
          return { id: item.id, title: item.title, location: item.location || "", allDay: true, startDate: item.startDate, endDate: item.endDate, date: `${item.startDate}T12:00:00-04:00`, time: "All day", status: item.location ? "Confirmed" : "All-day item" };
        }
        const start = new Date(item.startAt);
        const end = item.endAt ? new Date(item.endAt) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
          throw new Error("The calendar timed occurrence data is malformed.");
        }
        return { id: item.id, title: item.title, location: item.location || "", allDay: false, startAt: start.toISOString(), endAt: item.endAt || null, date: start.toISOString(), time: new Intl.DateTimeFormat("en-US", { timeZone: calendarDisplayTimeZone, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(start), status: item.location ? "Confirmed" : "Needs location", _end: end };
      })
      .filter((item) => item.allDay ? item.endDate > todayKey : item._end > now)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .map(({ _end, ...item }) => item);
  }

  async function loadCalendarEvents(source, year, { signal } = {}) {
    const feed = normalizeRemoteUrl(source.calendarIcalUrl);
    if (!feed) {
      return {
        events: [],
        health: {
          label: "Calendar",
          status: "ACTION",
          detail: "No iCal feed configured",
        },
        operations: [
          {
            severity: "warning",
            system: "Calendar",
            title: "Calendar connection needs setup",
            detail: "Add the chapter calendar in Year settings.",
            technicalDetail: "Use the public Google Calendar basic.ics URL.",
            actionLabel: "Open year settings",
            actionUrl: "#year-settings",
          },
        ],
      };
    }

    const cacheKey = `${calendarCacheKeyPrefix}${feed}`;
    try {
      const text = await fetchTextWithTimeout(calendarSnapshotRequestUrl(), 6000, signal);
      const snapshot = JSON.parse(text);
      if (snapshot?.schemaVersion !== 1) {
        throw new Error("The hourly calendar snapshot version is not supported.");
      }
      const checkedAt = new Date(snapshot.checkedAt ?? snapshot.generatedAt);
      const ageMs = Date.now() - checkedAt.getTime();
      if (Number.isNaN(ageMs) || ageMs < -clockSlackMs) {
        throw new Error("The hourly calendar snapshot has an invalid check timestamp.");
      }
      const overdueDetail = ageMs > calendarNoticeMaxAgeMs
        ? `Calendar sync has not run since ${formatCompactDate(checkedAt)}`
        : "";
      const entry = snapshot?.calendars?.[normalizeYearKey(year)];
      const hasOccurrences = entry?.occurrenceSchemaVersion === 1;
      const matchesFeed = normalizeRemoteUrl(entry?.feedUrl) === feed;
      if ((!hasOccurrences || !matchesFeed) && (snapshot.stale === true || overdueDetail)) {
        return calendarResult(
          [],
          overdueDetail ? "ACTION" : "STALE",
          overdueDetail || "Calendar refresh failed. The last published snapshot does not contain this year's configured feed",
        );
      }
      if (!hasOccurrences) {
        throw new Error("The hourly calendar snapshot does not include this year.");
      }
      if (!matchesFeed) {
        throw new Error("The calendar feed is waiting for the next hourly sync.");
      }

      const generatedAt = new Date(entry.generatedAt || snapshot.generatedAt);
      if (Number.isNaN(generatedAt.getTime()) || generatedAt.getTime() > Date.now() + clockSlackMs) {
        throw new Error("The hourly calendar snapshot has an invalid generation timestamp.");
      }
      // Preserve the complete normalized window in browser storage; the UI
      // intentionally presents only the next five cards.
      const events = normalizedCalendarEvents(entry.occurrences);
      try { localStorage.setItem(cacheKey, JSON.stringify({ savedAt: generatedAt.getTime(), events })); } catch (error) { console.warn("Calendar cache could not be saved.", error); }
      if (overdueDetail) return calendarResult(events, "ACTION", overdueDetail);
      if (snapshot.stale === true) {
        return calendarResult(
          events,
          "STALE",
          `Calendar refresh failed. Showing the last published schedule from ${formatCompactDate(generatedAt)}`,
        );
      }
      return calendarResult(
        events,
        ageMs <= calendarLiveMaxAgeMs ? "LIVE" : "NOTICE",
        ageMs <= calendarLiveMaxAgeMs
          ? "Hourly calendar sync connected"
          : `Last calendar sync ${formatCompactDate(checkedAt)}`,
      );
    } catch (error) {
      console.warn("Generated calendar snapshot could not be loaded.", error);
    }

    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "{}");
      const savedAt = new Date(cached.savedAt);
      const ageMs = Date.now() - savedAt.getTime();
      if (
        Array.isArray(cached.events) &&
        !Number.isNaN(ageMs) &&
        ageMs >= -clockSlackMs &&
        ageMs <= calendarFallbackMaxAgeMs
      ) {
        return calendarResult(
          normalizedCalendarEvents(cached.events),
          "NOTICE",
          `Using browser fallback from ${formatCompactDate(savedAt)}`,
        );
      }
    } catch (error) {
      console.warn("Calendar cache could not be read.", error);
    }
    return calendarResult([], "ACTION", "The public iCal feed and cached events are unavailable");
  }

  function calendarResult(events, status, detail) {
    const allMissingLocation = events.filter(
      (event) => !event.allDay && (!event.location || event.status === "Needs location"),
    );
    const missingLocation = allMissingLocation.slice(0, calendarLocationReviewLimit);
    const unlistedCount = allMissingLocation.length - missingLocation.length;
    const operations = [];
    if (missingLocation.length) {
      const issueLabels = missingLocation.map((event) => {
        const date = new Date(event.date);
        const dateLabel = Number.isNaN(date.getTime())
          ? "Date TBD"
          : new Intl.DateTimeFormat("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              timeZone: calendarDisplayTimeZone,
            }).format(date);
        return `${dateLabel} — ${event.title || "Untitled event"}`;
      });
      const firstEvent = missingLocation[0];
      operations.push({
        severity: "warning",
        title:
          missingLocation.length === 1
            ? `${firstEvent.title || "Upcoming event"} needs a location`
            : `${allMissingLocation.length} upcoming events need locations`,
        detail: `${issueLabels.join("; ")}${unlistedCount ? `; and ${unlistedCount} more` : ""}. Add ${
          missingLocation.length === 1 ? "its location" : "their locations"
        } in Google Calendar.`,
        actionLabel: "Open calendar",
        actionUrl: "#calendar",
      });
    }
    if (status === "ACTION") {
      operations.push({
        severity: "warning",
        system: "Calendar",
        title: "Upcoming calendar could not refresh",
        detail,
        actionLabel: "Open calendar",
        actionUrl: "#calendar",
      });
    }
    return {
      events,
      health: { label: "Calendar", status, detail },
      operations,
    };
  }

  // A note, not an open item: some calendar events never take attendance.
  function checkInSetupNotes(calendarEvents, data, source) {
    if (data.meta?.eventMetricsAvailable !== true || !source.pointsMasterUrl) return [];
    const now = Date.now();
    const configuredDays = new Set((data.allEvents || [])
      .filter((event) => event.date)
      .map((event) => calendarDayKey(new Date(event.date))));
    const missing = chapterCalendarEvents(calendarEvents).filter((event) => {
      const start = event.allDay ? NaN : Date.parse(event.startAt);
      return start > now && start - now <= checkInSetupWindowMs && !configuredDays.has(calendarDayKey(new Date(start)));
    });
    if (!missing.length) return [];
    const names = missing.map((event) => `${event.title} (${formatBriefingDate(event.date, true)})`).join("; ");
    return [{
      severity: "info",
      system: "Check-in setup",
      title: missing.length === 1 ? `${missing[0].title} has no check-in yet` : `${missing.length} events in the next week have no check-in yet`,
      detail: `${names}. If members will earn points, add ${missing.length === 1 ? "it" : "them"} to the Points Master before the event.`,
      actionLabel: "Open events sheet",
      actionUrl: `${source.pointsMasterUrl}#gid=1941217076`,
    }];
  }

  function updateResourceActions(resources) {
    const eventOperations = resources.find(
      (resource) => resource.id === "event-operations",
    );
    const attendanceCheckIn = resources.find((resource) =>
      resource.settingKey === "attendanceFormUrl",
    );
    const emptyPlanLink = document.getElementById("empty-plan-event");
    const emptyCheckInLink = document.getElementById("empty-open-checkin");
    [
      [emptyPlanLink, eventOperations?.url],
      [emptyCheckInLink, attendanceCheckIn?.url],
    ].forEach(([link, url]) => {
      if (!link) return;
      if (!setSafeHref(link, url)) { link.removeAttribute("target"); link.setAttribute("aria-disabled", "true"); return; }
      link.removeAttribute("aria-disabled");
      link.target = url.startsWith("#") ? "_self" : "_blank";
      link.rel = url.startsWith("#") ? "" : "noopener";
    });
  }

  function resolveYearResources(source) {
    const year = elements.academicYear?.value || config.currentAcademicYear;
    const label = source?.label || displayLabelForYear(year);
    const resourceSource = { ...source, budgetTrackerUrl: publicSheetLink(source?.budgetTrackerUrl) };
    return window.ASME_SHARED_RESOURCES.resolve(config.resources || [], sharedResourceRecords, year, resourceSource, config.sharedResources?.descriptions)
      .map((item) => {
        if (!["attendanceFormUrl", "pointsMasterUrl", "budgetTrackerUrl"].includes(item.settingKey)) return item;
        // Shared labels remain descriptive; the selected year is always explicit.
        const title = String(item.title).replace(label, "").replace(/\d{4}\s*[–—-]\s*\d{2,4}\s*/g, "").trim();
        return { ...item, title: `${label} ${title}`, quickAction: item.quickAction ? {
          ...item.quickAction, detail: `${label} ${item.settingKey === "budgetTrackerUrl" ? "workbook" : item.settingKey === "pointsMasterUrl" ? "Points Master" : "attendance form"}`,
        } : undefined };
      });
  }

  async function refreshSharedResources() {
    const generation = ++sharedResourceLoadGeneration;
    const settings = config.sharedResources || {};
    const status = document.getElementById("shared-resources-status");
    const reportStatus = (message, technical) => {
      status.textContent = message;
      setText("shared-resources-technical", technical);
    };
    const editLink = document.getElementById("shared-resources-edit");
    const button = document.getElementById("shared-resources-refresh");
    const spreadsheetId = spreadsheetIdFrom(settings.spreadsheetUrl);
    const connected = !!spreadsheetId && !!settings.sheetTab;
    editLink.hidden = !setSafeHref(editLink, connected ? settings.editUrl : "");
    button.disabled = !connected;
    if (!connected) {
      sharedResourceRecords = [];
      reportStatus("Using default chapter links.", "The shared Google sheet is not configured. Annual links come from Year Settings. My links are stored only in this browser.");
      return;
    }
    const sourceKey = `${spreadsheetId}:${settings.sheetTab}`;
    let cache = null;
    try { cache = window.ASME_SHARED_RESOURCES.readCache(localStorage.getItem(sharedResourcesCacheKey), sourceKey); } catch (_) { /* Storage may be unavailable. */ }
    if (sharedResourceSnapshot?.sourceKey === sourceKey) cache = sharedResourceSnapshot;
    sharedResourceRecords = cache?.records || [];
    reportStatus("Checking shared links…", cache ? `Showing links last checked ${formatCompactDate(cache.checkedAt)}.` : "Showing bundled defaults until Google responds.");
    refreshPersonalizedResources();
    try {
      const table = await queryPublicSheet(spreadsheetId, settings.sheetTab, "select A,B,C,D,E,F,G,H");
      const records = window.ASME_SHARED_RESOURCES.parse(table);
      if (generation !== sharedResourceLoadGeneration) return;
      sharedResourceRecords = records;
      const checkedAt = Date.now();
      sharedResourceSnapshot = { version: 1, sourceKey, checkedAt, records };
      let stored = true;
      try { localStorage.setItem(sharedResourcesCacheKey, JSON.stringify({ version: 1, sourceKey, checkedAt, records })); } catch (_) { stored = false; }
      const checkedTime = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(checkedAt);
      reportStatus(`Links updated ${checkedTime}.`, `Shared Google response checked ${formatCompactDate(checkedAt)}. ${countLabel(records.length, "record")}. Missing IDs use bundled defaults. Roles guide presentation only.${stored ? "" : " Browser cache unavailable."} This read does not confirm a Google save or other consumers.`);
    } catch (_) {
      if (generation !== sharedResourceLoadGeneration) return;
      reportStatus(cache ? "Couldn’t refresh links. Showing the last checked list." : "Couldn’t refresh links. Showing default chapter links.",
        cache ? `The Google response was unavailable or invalid. Links last checked ${formatCompactDate(cache.checkedAt)} remain, including disabled records.` : "The Google response was unavailable or invalid. Bundled defaults are shown. Shared updates and disabled links cannot be confirmed.");
    }
    refreshPersonalizedResources();
  }

  function configureHubSearch(resources = []) {
    const sections = [
      {
        type: "section",
        sectionId: "overview",
        title: "Overview",
        description: "Chapter snapshot, attendance KPIs, and meeting pulse",
        icon: "home",
        keywords: "dashboard health attendance kpi summary",
      },
      {
        type: "section",
        sectionId: "events",
        title: "Events",
        description: "Turnout trends, engagement goal, and event review",
        icon: "calendar",
        keywords: "calendar turnout performance event types",
      },
      {
        type: "section",
        sectionId: "members",
        title: "Members",
        description: "Participation mix, retention, and engagement depth",
        icon: "users",
        keywords: "members attendance repeat participation",
      },
      {
        type: "section",
        sectionId: "finances",
        title: "Finances",
        description: "Budget totals, pending approval, and remaining funds",
        icon: "wallet",
        keywords: "budget income expenses finance money",
      },
      {
        type: "section",
        sectionId: "operations",
        title: "Operations",
        description: "Items that need officer attention",
        icon: "check-square",
        keywords: "tasks actions review queue",
      },
      {
        type: "section",
        sectionId: "resources",
        title: "Resources",
        description: "Officer tools, workspaces, and chapter links",
        icon: "link",
        keywords: "tools links sharepoint sheets forms",
      },
      {
        type: "section",
        sectionId: "transition",
        title: "Transition to New Year",
        description: "Annual setup, officer handoff and practice guide",
        icon: "check-square",
        keywords: "transition handoff annual setup practice checklist new year guide",
      },
    ];
    const resourceItems = resources.map((resource) => ({
      type: "resource",
      title: resource.title,
      description: resource.description,
      category: resource.custom ? "Personal link" : resource.category || "Resource",
      url: resource.url || "",
      icon: resource.icon || resource.quickAction?.icon || "link",
      keywords: `${resource.label || ""} ${resource.category || ""}`,
    }));
    activeHubSearchItems = [...sections, ...resourceItems];
    renderHubSearchResults(elements.searchInput?.value || "");
  }

  function closeHubSearch() {
    if (!elements.searchDialog) return;
    if (typeof elements.searchDialog.close === "function") {
      if (elements.searchDialog.open) elements.searchDialog.close();
    } else {
      elements.searchDialog.removeAttribute("open");
    }
  }

  function openHubSearch() {
    if (!elements.searchDialog) return;
    setMobileNavigation(false);
    elements.searchInput.value = "";
    renderHubSearchResults("");
    if (typeof elements.searchDialog.showModal === "function") {
      elements.searchDialog.showModal();
    } else {
      elements.searchDialog.setAttribute("open", "");
    }
    window.setTimeout(() => elements.searchInput.focus(), 30);
  }

  function renderHubSearchResults(value) {
    if (!elements.searchResults) return;
    const query = String(value || "").trim().toLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    const matches = activeHubSearchItems
      .filter((item) => {
        if (!terms.length) return true;
        const haystack = `${item.title} ${item.description} ${item.category || ""} ${item.keywords || ""}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, terms.length ? 12 : 9);

    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "hub-search-empty";
      empty.textContent = `No Hub results found for “${value.trim()}”.`;
      elements.searchResults.replaceChildren(empty);
      return;
    }

    elements.searchResults.replaceChildren(
      ...matches.map((item) => {
        const url = item.type === "resource" ? safeLinkUrl(item.url) : "";
        const result = url
          ? document.createElement("a")
          : document.createElement("button");
        result.className = "hub-search-result";
        if (result.tagName === "BUTTON") result.type = "button";
        if (url) {
          setSafeHref(result, url);
          result.target = url.startsWith("#") ? "_self" : "_blank";
          result.rel = url.startsWith("#") ? "" : "noopener";
          result.addEventListener("click", closeHubSearch);
        } else if (item.sectionId) {
          result.addEventListener("click", () => {
            closeHubSearch();
            const navLink = document.querySelector(
              `.nav-link[href="#${item.sectionId}"]`,
            );
            if (navLink) navLink.click();
          });
        }

        const icon = document.createElement("span");
        icon.className = "hub-search-result-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.append(createHubIcon(item.icon || "link"));
        const copy = document.createElement("span");
        copy.className = "hub-search-result-copy";
        const title = document.createElement("strong");
        title.textContent = item.title;
        const description = document.createElement("small");
        description.textContent = item.description;
        copy.append(title, description);
        const kind = document.createElement("span");
        kind.className = "hub-search-result-kind";
        kind.textContent = item.type === "section" ? "Section" : item.category;
        result.append(icon, copy, kind);
        return result;
      }),
    );
  }

  // A quiet load keeps the current numbers on screen until new ones arrive,
  // and leaves them alone if the refresh fails.
  async function loadDashboard(year, { quiet = false } = {}) {
    dashboardLoadController?.abort();
    const controller = new AbortController();
    dashboardLoadController = controller;
    const generation = ++dashboardLoadGeneration;
    const configuredSource = getYearSource(year);
    const source = configuredSource ? { ...configuredSource, academicYearKey: year } : null;
    const isCurrent = () => generation === dashboardLoadGeneration && !controller.signal.aborted;
    if (!source) {
      clearDashboardState("No active academic year is configured.");
      showDataError("No data source is configured for this academic year.");
      document.getElementById("main-content")?.setAttribute("aria-busy", "false");
      return;
    }

    const sourceLabel = source.label || year;
    dashboardLoadedAt = Date.now();
    if (!quiet) {
      updateYearLabel();
      clearDashboardState(`Loading ${sourceLabel}…`, source);
      const presets = selectedYearPeriods(year);
      populatePeriodFilter(presets.semesters, presets.months);
      elements.periodFilter.disabled = true;

      const resources = [...resolveYearResources(source), ...loadCustomLinks()];
      renderResources(resources);
      renderQuickActions(resources);
      configureHubSearch(resources);
      populatePriorityResources();
      renderEventReadiness();
      updateResourceActions(resources);
      const calendarLink = document.querySelector(".upcoming-panel .text-link");
      if (calendarLink) calendarLink.hidden = !setSafeHref(calendarLink, source.calendarUrl);
      showLoading(true);
    }

    try {
      const attendanceTask = source.invalidAttendanceSheetUrl
        ? Promise.reject(new Error("The public leaderboard Google Sheet link is not valid."))
        : source.dashboardUrl
          ? loadDashboardJson(source, { signal: controller.signal })
          : source.attendanceSheetUrl
            ? loadLeaderboardDashboard(source, { signal: controller.signal })
            : source.url
              ? fetchJsonWithTimeout(source.url, { signal: controller.signal, allowRelative: true })
              : Promise.reject(new Error("No attendance data source is configured."));
      // These sources deliberately begin together.  Attendance failures must
      // not suppress the current year's calendar or aggregate budget display.
      const [attendanceResult, calendarOutcome, budgetResult, socialOutcome] = await Promise.allSettled([
        attendanceTask,
        loadCalendarEvents(source, year, { signal: controller.signal }),
        loadBudgetSummary(source, { signal: controller.signal }),
        loadSocialSnapshot({ signal: controller.signal }),
      ]);
      if (!isCurrent()) return;
      if (quiet && attendanceResult.status !== "fulfilled") {
        console.warn("The background refresh failed; the last loaded numbers stay on screen.", attendanceResult.reason);
        return;
      }
      const calendar = calendarOutcome.status === "fulfilled"
        ? calendarOutcome.value
        : calendarResult([], "ACTION", "Calendar request unavailable");
      const social = socialPostingResult(socialOutcome, calendar, source, year);
      const budget = budgetResult.status === "fulfilled"
        ? budgetResult.value
        : { available: false, error: "The sanitized budget feed could not be loaded." };
      const budgetNeedsAttention = !budget.available ||
        (Array.isArray(budget.qualityMessages) && budget.qualityMessages.length > 0);
      const budgetHealth = {
        label: "Budget feed",
        status: budgetNeedsAttention ? "ACTION" : "LIVE",
        detail: !budget.available ? "Budget totals aren’t available."
          : budgetNeedsAttention ? "Ask the Treasurer to check these totals." : "Budget totals are available.",
        technicalDetail: budget.available ? budget.qualityMessages?.join(" ") || budget.freshnessNotice : budget.error,
      };
      if (attendanceResult.status !== "fulfilled") {
        const message = attendanceResult.reason?.message ===
          "The public point system is not LIVE; attendance data is hidden."
          ? attendanceResult.reason.message
          : `Attendance data unavailable for ${sourceLabel}.`;
        showDataError(message);
        activeUpcomingEvents = calendar.events;
        activeBudget = budget;
        renderUpcomingEvents(calendar.events);
        renderBudget(budget, source);
        activeHealth = [{ label: "Dashboard data", status: "ACTION", detail: message }, calendar.health, social.health, budgetHealth];
        activeRolePriorities = social.priorities || [];
        renderOperations([{
          severity: "warning", system: "Dashboard data", title: "Attendance data unavailable",
          detail: `${message} Try again, or ask the attendance lead to check the connection.`,
          technicalDetail: "Check export sharing, System_Status, and import authorization.",
          actionLabel: "Open attendance summary", actionUrl: publicSheetLink(source.attendanceSheetUrl),
          retryDashboard: true,
        }, ...calendar.operations, ...social.operations]);
        renderHealth(activeHealth);
        renderRoleExperience();
        return;
      }
      const data = attendanceResult.value;
      data.rolePriorities = [...checkInSetupNotes(calendar.events, data, source), ...(social.priorities || [])];
      data.upcomingEvents = calendar.events;
      data.budget = budget;
      data.health = [
        ...(data.health || []),
        calendar.health,
        social.health,
        budgetHealth,
      ];
      data.operations = [
        ...(data.operations || []).map((item) => ({
          ...item,
          actionUrl: safeLinkUrl(item.actionUrl),
        })),
        ...social.operations,
        ...calendar.operations.map((item) => ({
          ...item,
          actionUrl:
            item.actionUrl === "#calendar"
              ? source.calendarUrl || source.calendarIcalUrl || item.actionUrl
              : item.actionUrl,
        })),
      ];
      if (budgetNeedsAttention && source.budgetExportSheetUrl) {
        data.operations.push({
          severity: "warning",
          system: "Budget feed",
          title: "Budget summary needs attention",
          detail: "Open the budget tracker to check the totals, or ask the Treasurer to review the connection.",
          technicalDetail: budgetHealth.technicalDetail,
          actionLabel: "Open budget tracker",
          actionUrl: publicSheetLink(source.budgetTrackerUrl) || "#resources",
        });
      }
      renderDashboard(data, source, { period: quiet ? selectedPeriod : "ytd" });
      updateYearLabel();
    } catch (error) {
      if (!isCurrent()) return;
      console.error(error);
      if (quiet) return;
      showDataError(`Attendance data unavailable for ${sourceLabel}.`);
    } finally {
      if (isCurrent()) {
        showLoading(false);
        document.getElementById("main-content")?.setAttribute("aria-busy", "false");
        if (dashboardLoadController === controller) dashboardLoadController = null;
      }
    }
  }

  function createDashboardRetry() {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "text-button";
    retry.textContent = "Retry";
    retry.addEventListener("click", () => loadDashboard(elements.academicYear.value));
    return retry;
  }

  function showDataError(message) {
    // Replace every loading description together; no cached chart may reappear on resize.
    clearDashboardState(message, getYearSource() || {});
    document.getElementById("last-updated").textContent = "Data unavailable";
    renderOperations([{ severity: "warning", system: "Dashboard data", title: "Attendance data unavailable", detail: message, retryDashboard: true }]);
    activeHealth = [{ label: "Dashboard data", status: "ACTION", detail: message }];
    renderHealth(activeHealth);
    renderRoleExperience();
    elements.periodFilter.disabled = true;
    setReportControlsDisabled(true);
  }

  function renderDashboard(data, source = {}, { period = "ytd" } = {}) {
    data.monthlyMetrics = (data.monthlyMetrics || []).map((item) => ({
      ...item,
      periodKey: item.periodKey || item.monthKey,
    }));
    data.semesterMetrics = (data.semesterMetrics || []).map((item) => ({
      ...item,
      periodKey: item.periodKey || item.semesterKey,
    }));
    activeDashboardData = data;
    activeUpcomingEvents = data.upcomingEvents || [];
    activeOperations = data.operations || [];
    activeRolePriorities = data.rolePriorities || [];
    activeBudget = data.budget || {};
    activeHealth = data.health || [];
    elements.periodFilter.disabled = false;
    setReportControlsDisabled(false);
    selectedPeriod = [...data.monthlyMetrics, ...data.semesterMetrics]
      .some((item) => item.periodKey === period && !item.unavailable) ? period : "ytd";
    populatePeriodFilter(
      data.semesterMetrics || [],
      data.monthlyMetrics || [],
    );
    renderSelectedPeriod();
    renderBudget(data.budget || {}, source);
    renderUpcomingEvents(activeUpcomingEvents);
    renderOperations(data.operations || []);
    renderHealth(data.health || []);
    renderRoleExperience();
  }

  function populatePeriodFilter(semesters, months) {
    if (!elements.periodFilter) return;
    const yearOption = document.createElement("option");
    yearOption.value = "ytd";
    yearOption.textContent = "Year to date";
    const semesterGroup = document.createElement("optgroup");
    semesterGroup.label = "Semesters";
    semesterGroup.append(
      ...semesters.map((semester) => {
        const option = document.createElement("option");
        option.value = semester.semesterKey;
        option.textContent = semester.label || semester.semesterKey;
        option.disabled = semester.unavailable === true;
        return option;
      }),
    );
    const monthGroup = document.createElement("optgroup");
    monthGroup.label = "Months";
    monthGroup.append(
      ...months.map((month) => {
        const option = document.createElement("option");
        option.value = month.monthKey;
        option.textContent = month.label || month.monthKey;
        option.disabled = month.unavailable === true;
        return option;
      }),
    );
    const children = [yearOption];
    if (semesters.length) children.push(semesterGroup);
    if (months.length) children.push(monthGroup);
    elements.periodFilter.replaceChildren(...children);
    elements.periodFilter.value = selectedPeriod;
    elements.periodFilter.disabled =
      ![...months, ...semesters].some((period) => !period.unavailable);
  }

  function eventTrendFromRows(events) {
    return events
      .filter((event) => event.date && event.attendance > 0)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(-8)
      .map((event) => ({
        label: event.name,
        shortLabel:
          event.name.length > 13
            ? `${event.name.slice(0, 12).trim()}…`
            : event.name,
        date: new Date(event.date).toISOString(),
        attendance: event.attendance,
        type: event.type,
      }));
  }

  function eventTypesFromRows(events) {
    return eventTypeColumns
      .map((type) => {
        const matching = events.filter((event) => event.type === type.name);
        return {
          name: type.name,
          count: matching.reduce(
            (sum, event) => sum + (Number(event.attendance) || 0),
            0,
          ),
          events: matching.length,
        };
      })
      .filter((type) => type.count > 0 || type.events > 0);
  }

  function priorPeriodFor(period, periods) {
    const index = periods.findIndex(
      (candidate) => candidate.periodKey === period.periodKey,
    );
    return index > 0 ? periods[index - 1] : null;
  }

  function deltaFromPrior(current, previous, precision = 0, unit = "period") {
    if (previous === null || previous === undefined) {
      return `First ${unit} in this academic year`;
    }
    const difference = Number(current || 0) - Number(previous || 0);
    if (Math.abs(difference) < 0.0001) return `No change vs prior ${unit}`;
    const formatted = Math.abs(difference).toFixed(precision);
    return `${difference > 0 ? "+" : "−"}${formatted} vs prior ${unit}`;
  }

  function eventFallsInPeriod(event, period) {
    if (!event.date || !period?.start) return false;
    const start = new Date(period.start);
    const end = new Date(start);
    end.setMonth(end.getMonth() + (period.kind === "semester" ? 5 : 1));
    const date = new Date(event.date);
    return date >= start && date < end;
  }

  function periodTiming(period, kind) {
    const start = new Date(period?.start ?? NaN);
    if (Number.isNaN(start.getTime())) return "complete";
    const end = new Date(start);
    // Fall runs August–December and spring runs January–May.
    end.setMonth(end.getMonth() + (kind === "semester" ? 5 : 1));
    const now = new Date();
    return now < start ? "upcoming" : now < end ? "current" : "complete";
  }

  function periodView(data) {
    const months = data.monthlyMetrics || [];
    const semesters = data.semesterMetrics || [];
    const month = months.find((item) => item.monthKey === selectedPeriod);
    const semester = semesters.find(
      (item) => item.semesterKey === selectedPeriod,
    );
    const period = month || semester;
    if (!period) {
      return {
        period: null,
        previous: null,
        kind: "year",
        unit: "period",
        label: "Year to date",
        events: data.allEvents || [],
      };
    }
    const kind = month ? "month" : "semester";
    period.kind = kind;
    return {
      period,
      previous: priorPeriodFor(period, month ? months : semesters),
      kind,
      unit: kind,
      label: period.label,
      events: (data.allEvents || []).filter((event) =>
        eventFallsInPeriod(event, period),
      ),
    };
  }

  function renderSelectedPeriod() {
    const data = activeDashboardData;
    if (!data) return;
    const months = data.monthlyMetrics || [];
    const view = periodView(data);
    const { period, previous, kind, unit, label, events } = view;

    renderAttendanceEmptyState(data);
    if (!period) {
      renderFreshness(data.meta || {});
      renderKpis(data.kpis || {}, data.meta || {});
      renderAttendanceChart(data.attendanceTrend || [], "", data.kpis?.averageTurnout);
      renderGoal(data.kpis || {}, data.meta || {});
      renderEventTypes(data.eventTypes || []);
      renderParticipationFunnel(data.kpis || {}, label);
      renderEventPerformance(events, label);
      if (data.meta?.eventMetricsAvailable === false) renderEventMetricsUnavailable();
      const latestActive = [...months]
        .reverse()
        .find((month) => !month.unavailable && month.totalCheckIns > 0);
      renderHealthInsight(
        latestActive || data.kpis || {},
        latestActive ? priorPeriodFor(latestActive, months) : null,
        latestActive ? "month" : "year",
      );
      setText("period-summary", "All available activity");
      const anyPeriodAvailable = [...months, ...(data.semesterMetrics || [])].some((item) => !item.unavailable);
      setText("period-detail", anyPeriodAvailable ? "" : "Month and semester totals aren’t available.");
      const detail = document.getElementById("period-detail");
      if (detail) detail.hidden = anyPeriodAvailable;
      return;
    }

    const periodKpis = {
      uniqueAttendees: period.uniqueAttendees,
      totalCheckIns: period.totalCheckIns,
      eventsHeld: period.eventsHeld,
      averageTurnout: period.averageTurnout,
      repeatAttendanceRate: period.repeatAttendanceRate,
      repeatAttendees: period.repeatAttendees,
      highlyEngagedAttendees: period.highlyEngagedAttendees,
      engagementGoal: data.kpis?.engagementGoal,
    };
    const periodMeta = {
      ...(data.meta || {}),
      lastUpdated: period.updated
        ? sheetUpdatedAt(period.updated)?.toISOString() ||
          data.meta?.lastUpdated
        : data.meta?.lastUpdated,
      isPartial: data.meta?.eventMetricsAvailable === false,
    };

    renderFreshness(periodMeta);
    renderKpis(periodKpis, periodMeta, {
      period,
      previous,
      unit,
    });
    renderAttendanceChart(eventTrendFromRows(events), label, period.averageTurnout);
    renderGoal(data.kpis || {}, data.meta || {}, period);
    renderEventTypes(eventTypesFromRows(events));
    renderParticipationFunnel(periodKpis, label);
    renderEventPerformance(events, label);
    if (data.meta?.eventMetricsAvailable === false) renderEventMetricsUnavailable();
    renderHealthInsight(period, previous, kind);
    setText("period-summary", label);
    const detail = document.getElementById("period-detail");
    if (detail) detail.hidden = false;
    setText(
      "period-detail",
      period.eventsHeld
        ? `Top event: ${period.topEventName} · ${formatNumber(
            period.topEventAttendance,
          )} check-in${
            period.topEventAttendance === 1 ? "" : "s"
          } · Leading type: ${period.topEventType}`
        : periodTiming(period, kind) === "upcoming"
          ? `This ${kind} hasn’t started yet.`
          : `No recorded attendance for this ${kind} yet.`,
    );
  }

  function renderEventMetricsUnavailable() {
    attendanceChartItems = [];
    clearAttendanceChartDetails();
    document.getElementById("attendance-chart")?.replaceChildren();
    document.getElementById("attendance-chart-legend")?.replaceChildren();
    const message = "Event metrics unavailable. Check the public export and retry.";
    setText("attendance-chart-desc", message);
    document.getElementById("attendance-chart")?.setAttribute("aria-label", message);
    document.getElementById("event-type-donut")?.setAttribute("aria-label", message);
    setText("trend-summary", "Event metrics unavailable");
    setText("performance-summary", "Configured events unavailable");
    document.getElementById("event-performance-toggle").hidden = true;
    document.getElementById("event-performance-body")?.replaceChildren();
  }

  function renderAttendanceEmptyState({ kpis = {}, meta }) {
    const hasAttendance =
      Number(kpis.totalCheckIns || 0) > 0 ||
      Number(kpis.uniqueAttendees || 0) > 0 ||
      Number(kpis.eventsHeld || 0) > 0;
    const guide = document.getElementById("attendance-empty-guide");
    if (guide) {
      guide.hidden = hasAttendance || metricNumber(kpis.totalCheckIns) !== 0 || meta?.eventMetricsAvailable === false;
    }
    document.body.classList.toggle("attendance-data-empty", !hasAttendance);
  }

  function renderFreshness(meta) {
    const target = document.getElementById("last-updated");
    const label = document.getElementById("freshness-label");
    const dot = document.getElementById("freshness-dot");
    const updated = meta.lastUpdated ? new Date(meta.lastUpdated) : null;
    dot?.classList.remove("is-stale", "is-unavailable");

    if (!updated || Number.isNaN(updated.getTime())) {
      target.textContent = meta.isDemo ? "Demo data" : "Update time not provided.";
      if (label) label.textContent = "Data status";
      dot?.classList.add("is-unavailable");
      return;
    }

    const formatted = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(updated);

    const ageHours = (Date.now() - updated.getTime()) / 3600000;
    const isFuture = ageHours * 3600000 < -clockSlackMs;
    const isStale = ageHours > 24 || isFuture;
    if (label) {
      label.textContent = isFuture ? "Source timestamp needs attention" : isStale ? "Data may be stale" : "Data refreshed";
    }
    dot?.classList.toggle("is-stale", isStale);
    target.textContent = isFuture ? "Source timestamp is in the future." : `${formatted}${meta.isDemo ? " · Demo" : ""}`;
  }

  function renderKpis(kpis, meta, period = null) {
    const participantCount = Number(kpis.uniqueAttendees) || 0;
    const reliableRepeatRate = participantCount >= minimumReliableSample;
    setText("kpi-unique-attendees", formatNumber(kpis.uniqueAttendees));
    setText("kpi-total-checkins", formatNumber(kpis.totalCheckIns));
    setText("kpi-events-held", formatNumber(kpis.eventsHeld));
    setText(
      "kpi-average-turnout",
      hasMetric(kpis.averageTurnout)
        ? Number(kpis.eventsHeld) === 0 ? "No check-ins" : Number(kpis.averageTurnout).toFixed(1)
        : "—",
    );
    setText(
      "kpi-repeat-rate",
      reliableRepeatRate && hasMetric(kpis.repeatAttendanceRate)
        ? `${Math.round(Number(kpis.repeatAttendanceRate))}%`
        : "—",
    );

    if (period?.period) {
      const selected = period.period;
      const previous = period.previous;
      const unit = period.unit || "period";
      setText(
        "kpi-unique-attendees-context",
        `${formatNumber(selected.newAttendees)} new participant${
          selected.newAttendees === 1 ? "" : "s"
        }`,
      );
      setText(
        "kpi-total-checkins-context",
        deltaFromPrior(
          selected.totalCheckIns,
          previous?.totalCheckIns,
          0,
          unit,
        ),
      );
      setText(
        "kpi-events-held-context",
        deltaFromPrior(selected.eventsHeld, previous?.eventsHeld, 0, unit),
      );
      setText(
        "kpi-average-turnout-context",
        deltaFromPrior(
          selected.averageTurnout,
          previous?.averageTurnout,
          1,
          unit,
        ),
      );
      setText(
        "kpi-repeat-rate-context",
        reliableRepeatRate
          ? `${formatNumber(selected.repeatAttendees)} repeat participant${
              selected.repeatAttendees === 1 ? "" : "s"
            }`
          : `Needs ${minimumReliableSample} participants for a stable rate`,
      );
    } else if (meta.isPartial) {
      setText(
        "kpi-unique-attendees-context",
        "Members with public attendance totals",
      );
      setText(
        "kpi-total-checkins-context",
        "Summed from member event totals",
      );
      setText("kpi-events-held-context", "Event metrics unavailable; check the public export");
      setText("kpi-average-turnout-context", "Event metrics unavailable; check the public export");
      setText(
        "kpi-repeat-rate-context",
        reliableRepeatRate
          ? "Attended two or more events"
          : `Needs ${minimumReliableSample} participants for a stable rate`,
      );
    } else {
      setText("kpi-unique-attendees-context", "Across all recorded events");
      setText("kpi-total-checkins-context", "All attendance submissions");
      setText("kpi-events-held-context", "Year to date");
      setText("kpi-average-turnout-context", "Check-ins per event");
      setText(
        "kpi-repeat-rate-context",
        reliableRepeatRate
          ? "Attended two or more events"
          : `Needs ${minimumReliableSample} participants for a stable rate`,
      );
    }
    if (period?.period && Number(kpis.totalCheckIns) === 0 && periodTiming(period.period, period.unit) === "upcoming") {
      ["unique-attendees", "total-checkins", "events-held", "average-turnout", "repeat-rate"]
        .forEach((id) => setText(`kpi-${id}-context`, "Hasn’t started yet"));
      return;
    }
    if (hasMetric(kpis.eventsHeld) && Number(kpis.eventsHeld) === 0) {
      setText("kpi-average-turnout-context", "Average turnout is available after an event records attendance.");
    }
  }

  function budgetFundingIsConfirmed(budget) {
    // A historical plan only becomes spendable after an explicit confirmation.
    return /^confirmed$/i.test(String(budget.fundingModelStatus || "").trim());
  }

  function renderBudget(budget, source = {}) {
    const trackerLink = document.getElementById("budget-tracker-link");
    if (trackerLink) {
      const url = publicSheetLink(source.budgetTrackerUrl) || "#resources";
      setSafeHref(trackerLink, url);
      trackerLink.target = url.startsWith("#") ? "_self" : "_blank";
      trackerLink.rel = url.startsWith("#") ? "" : "noopener";
    }

    const budgetDetails = document.getElementById("budget-technical");
    const writeBudgetDetails = (text) => {
      if (budgetDetails) budgetDetails.hidden = !text;
      setText("budget-technical-copy", text);
    };
    if (!budget.available) {
      [
        "budget-approved-income",
        "budget-approved-expenses",
        "budget-pending-approval",
        "budget-remaining",
        "budget-used-rate",
      ].forEach((id) => setText(id, "—"));
      setText("budget-period", source.label || "Not connected");
      setText("budget-planned-context", "Budget totals unavailable");
      setText("budget-freshness", budget.error?.startsWith("Loading ") ? budget.error : "Budget totals aren’t available for this year.");
      writeBudgetDetails(budget.error?.startsWith("Loading ") ? "" : budget.error || "No public budget export is configured.");
      const emptyFill = document.getElementById("budget-progress-fill");
      if (emptyFill) emptyFill.style.width = "0%";
      const emptyProgress = emptyFill?.parentElement;
      if (emptyProgress) emptyProgress.setAttribute("aria-valuenow", "0");
      document.getElementById("budget-usage-card")?.classList.remove("is-warning");
      document.getElementById("budget-remaining-card")?.classList.remove("is-warning");
      setText("budget-remaining-label", "Left to spend");
      setText("budget-used-label", "Budget used");
      const unavailableContext = document.getElementById("budget-used-context");
      if (unavailableContext) unavailableContext.hidden = true;
      if (emptyProgress) emptyProgress.hidden = false;
      renderBudgetCategories([], { unavailableMessage: "Spending by category isn’t available." });
      return;
    }

    const money = (value) =>
      hasMetric(value) ? currencyFormatter.format(Number(value)) : "—";
    const percent = metricNumber(budget.budgetUsedPercent);
    const plannedBudget = metricNumber(budget.plannedBudget);
    const approvedExpenses = metricNumber(budget.approvedExpenses);
    const remainingBudget = metricNumber(budget.remainingBudget);
    const usageMetricsAvailable =
      percent !== null && plannedBudget !== null && plannedBudget > 0;
    const fundingIsConfirmed = budgetFundingIsConfirmed(budget);
    const boundedPercent = usageMetricsAvailable
      ? Math.max(0, Math.min(100, percent))
      : 0;
    const needsBudgetPlan = !usageMetricsAvailable || !fundingIsConfirmed;
    const qualityMessages = Array.isArray(budget.qualityMessages)
      ? budget.qualityMessages.filter(Boolean)
      : [];

    setText("budget-period", budget.academicYear || source.label || "Current year");
    setText("budget-approved-income", money(budget.approvedIncome));
    setText("budget-approved-expenses", money(approvedExpenses));
    setText("budget-pending-approval", money(budget.pendingApproval));
    setText("budget-remaining", money(budget.remainingBudget));
    setText(
      "budget-used-rate",
      percent === null
        ? "—"
        : needsBudgetPlan
          ? "Needs confirmation"
          : `${Math.round(percent)}%`,
    );
    setText(
      "budget-planned-context",
      plannedBudget === null
        ? "Budget data is incomplete"
        : needsBudgetPlan
        ? "Confirm the budget plan"
        : `Of ${money(budget.plannedBudget)} planned`,
    );

    const fill = document.getElementById("budget-progress-fill");
    if (fill) fill.style.width = `${boundedPercent}%`;
    const progress = fill?.parentElement;
    if (progress) {
      progress.setAttribute("aria-valuenow", String(Math.round(boundedPercent)));
      progress.hidden = needsBudgetPlan;
    }
    const usageCard = document.getElementById("budget-usage-card");
    const remainingCard = document.getElementById("budget-remaining-card");
    const usageContext = document.getElementById("budget-used-context");
    usageCard?.classList.toggle("is-warning", needsBudgetPlan);
    remainingCard?.classList.toggle(
      "is-warning",
      !Number.isFinite(remainingBudget) || remainingBudget < 0,
    );
    setText(
      "budget-remaining-label",
      fundingIsConfirmed ? "Left to spend" : "Planned balance",
    );
    setText("budget-used-label", "Budget used");
    if (usageContext) {
      usageContext.hidden = !needsBudgetPlan;
      usageContext.textContent = percent === null || plannedBudget === null
        ? "Some budget totals are missing"
        : approvedExpenses !== null
        ? `${money(approvedExpenses)} spent. The budget plan needs confirmation.`
        : "Confirm the budget plan to see how much is used.";
    }
    const { months } = selectedYearPeriods(source.academicYearKey || budget.academicYear || source.label);
    const start = months[0]?.start;
    let elapsed = null;
    if (start) {
      const year = start.getFullYear();
      const firstDay = Date.UTC(year, 7, 1);
      const nextYear = Date.UTC(year + 1, 7, 1);
      const today = Date.parse(calendarDayKey(new Date()));
      elapsed = Math.min(100, Math.max(0, (today - firstDay) / (nextYear - firstDay) * 100));
    }
    renderBudgetCategories(budget.categories || [], { fundingIsConfirmed, elapsed });

    const updated = budget.updatedAt ? new Date(budget.updatedAt) : null;
    const freshness = updated && !Number.isNaN(updated.getTime())
      ? `${
          budget.updatedAtKind === "source" ? "Budget updated" : "Totals refreshed"
        } ${new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(updated)}`
      : "Update time unavailable";
    setText("budget-freshness", qualityMessages.length ? `${freshness} · Ask the Treasurer to review these totals.` : freshness);
    writeBudgetDetails([budget.freshnessNotice, ...qualityMessages].filter(Boolean).join(" · "));
  }

  function donutBackground(values) {
    if (!values.some((value) => value > 0)) return "var(--border)";
    const slices = values.map((value, index) => ({ value, color: chartPalette[index % chartPalette.length], degrees: 0 }))
      .filter((slice) => slice.value > 0);
    let remainingDegrees = 360;
    let remainingTotal = slices.reduce((sum, slice) => sum + slice.value, 0);
    // Work from the smallest values so only slices that need the 2° minimum are enlarged.
    for (const slice of [...slices].sort((a, b) => a.value - b.value)) {
      const scaled = slice.value / remainingTotal * remainingDegrees;
      slice.degrees = Math.max(2, scaled);
      remainingDegrees -= slice.degrees;
      remainingTotal -= slice.value;
    }
    let start = 0;
    const stops = slices.map((slice, index) => {
      const end = index === slices.length - 1 ? 360 : start + slice.degrees;
      const stop = `${slice.color} ${start}deg ${end}deg`;
      start = end;
      return stop;
    });
    return `conic-gradient(${stops.join(", ")})`;
  }

  function renderBudgetCategories(categories, { fundingIsConfirmed = false, elapsed = null, unavailableMessage = "" } = {}) {
    const donut = document.getElementById("budget-category-donut");
    const total = document.getElementById("budget-category-total");
    const legend = document.getElementById("budget-category-legend");
    const bars = document.getElementById("budget-category-bars");
    if (!donut || !total || !legend || !bars) return;

    const sourceCategories = Array.isArray(categories) ? categories : [];
    const hasIncompleteCategory = !sourceCategories.length || sourceCategories.some(
      (category) =>
        metricNumber(category.actual) === null ||
        metricNumber(category.planned) === null,
    );
    const clean = sourceCategories
      .map((category) => ({
        label: String(category.label || category.slug || "Other"),
        actual: metricNumber(category.actual),
        planned: metricNumber(category.planned),
      }))
      .filter(
        (category) =>
          category.actual !== null &&
          category.planned !== null &&
          (category.actual > 0 || category.planned > 0),
      );

    const actualCategories = clean
      .filter((category) => category.actual > 0)
      .sort((a, b) => b.actual - a.actual);
    const visibleActual = actualCategories.slice(0, 6);
    if (actualCategories.length > 6) {
      visibleActual.push({
        label: "Other",
        actual: actualCategories
          .slice(6)
          .reduce((sum, category) => sum + category.actual, 0),
        planned: 0,
      });
    }
    const actualTotal = visibleActual.reduce(
      (sum, category) => sum + category.actual,
      0,
    );
    total.textContent = hasIncompleteCategory
      ? "—"
      : currencyFormatter.format(actualTotal);
    legend.replaceChildren();

    if (hasIncompleteCategory) {
      donut.style.background = "conic-gradient(var(--border) 0 100%)";
      donut.setAttribute("aria-label", unavailableMessage || "Category spending data is incomplete");
      const empty = document.createElement("p");
      empty.className = "budget-empty-state";
      empty.textContent = unavailableMessage || "Category data is incomplete.";
      legend.append(empty);
    } else if (!actualTotal) {
      donut.style.background = "conic-gradient(var(--border) 0 100%)";
      donut.setAttribute("aria-label", "No approved spending by category yet");
      const empty = document.createElement("p");
      empty.className = "budget-empty-state";
      empty.textContent = "No approved spending yet.";
      legend.append(empty);
    } else {
      donut.style.background = donutBackground(visibleActual.map((category) => category.actual));
      donut.setAttribute(
        "aria-label",
        `Approved spending by category, ${currencyFormatter.format(actualTotal)} total`,
      );
      legend.append(
        ...visibleActual.map((category, index) => {
          const row = document.createElement("div");
          row.className = "budget-legend-row";
          const marker = document.createElement("i");
          marker.style.background = chartPalette[index % chartPalette.length];
          marker.setAttribute("aria-hidden", "true");
          const label = document.createElement("span");
          label.textContent = category.label;
          const value = document.createElement("strong");
          value.textContent = currencyFormatter.format(category.actual);
          row.append(marker, label, value);
          return row;
        }),
      );
    }

    bars.replaceChildren();
    const paceKey = document.getElementById("budget-pace-key");
    if (paceKey) paceKey.hidden = true;
    const paced = clean
      .sort((a, b) => b.actual - a.actual || b.planned - a.planned)
      .slice(0, 8);
    if (!paced.length) {
      const empty = document.createElement("p");
      empty.className = "budget-empty-state";
      empty.textContent = unavailableMessage || (hasIncompleteCategory
        ? "Category data is incomplete. A dash means unavailable, not zero; check the category rows in the public export."
        : fundingIsConfirmed
          ? "Zero category allocations reviewed. Add allocations to see pacing."
          : "Treasurer review required. Category allocations are zero; confirm the funding plan.");
      bars.append(empty);
      return;
    }

    if (!fundingIsConfirmed) {
      const review = document.createElement("p");
      review.className = "budget-empty-state";
      review.textContent = "Treasurer review required. Category pacing uses an unreviewed funding plan.";
      bars.append(review);
    }
    const showYearMarker = fundingIsConfirmed && elapsed !== null && paced.some((category) => category.planned > 0);
    const elapsedPercent = Math.round(elapsed);
    if (paceKey && showYearMarker) {
      paceKey.hidden = false;
      paceKey.textContent = `${elapsedPercent}% through the budget year (Aug–Jul)`;
    }
    bars.append(
      ...paced.map((category) => {
        const row = document.createElement("div");
        row.className = "budget-category-row";
        const rate = category.planned > 0 ? Math.max(0, category.actual / category.planned * 100) : null;
        if (rate === null && category.actual > 0) {
          row.classList.add("is-unplanned");
        } else if (fundingIsConfirmed && rate > 100) {
          row.classList.add("is-over");
        } else if (fundingIsConfirmed && rate >= 90) {
          row.classList.add("is-near");
        }
        const heading = document.createElement("div");
        heading.className = "budget-category-row-head";
        const label = document.createElement("strong");
        label.textContent = category.label;
        const value = document.createElement("span");
        value.textContent = category.planned > 0
          ? `${currencyFormatter.format(category.actual)} of ${currencyFormatter.format(category.planned)} category plan`
          : `${currencyFormatter.format(category.actual)} · no reported category allocation`;
        heading.append(label, value);
        const track = document.createElement("div");
        track.className = "budget-category-track";
        if (rate === null) {
          track.setAttribute("aria-hidden", "true");
        } else {
          track.setAttribute("role", "progressbar");
          track.setAttribute("aria-label", `${category.label} ${fundingIsConfirmed ? "confirmed category plan" : "legacy/reference category plan"}`);
          track.setAttribute("aria-valuemin", "0");
          track.setAttribute("aria-valuemax", "100");
          track.setAttribute("aria-valuenow", String(Math.round(Math.min(100, rate))));
          track.setAttribute("aria-valuetext", `${Math.round(rate)}% of plan used${showYearMarker ? `, ${elapsedPercent}% through the budget year` : ""}`);
        }
        const fill = document.createElement("span");
        fill.style.width = `${rate === null ? (category.actual > 0 ? 100 : 0) : Math.min(100, rate)}%`;
        track.append(fill);
        if (showYearMarker && rate !== null) {
          const marker = document.createElement("i");
          marker.className = "budget-year-marker";
          marker.style.left = `${elapsed}%`;
          track.append(marker);
        }
        row.append(heading, track);
        return row;
      }),
    );
  }

  let attendanceChartItems = [];
  let attendanceChartPeriodLabel = "";
  let attendanceChartAverage = null;
  let attendanceChartSize = { width: 0, height: 0 };
  let attendanceChartSelectedKey = "";

  function clearAttendanceChartDetails() {
    attendanceChartSelectedKey = "";
    const controls = document.getElementById("attendance-chart-controls");
    if (controls) controls.hidden = true;
    const picker = document.getElementById("attendance-event-picker");
    if (picker) {
      picker.replaceChildren();
      picker.onchange = null;
    }
    ["attendance-event-position", "attendance-event-name", "attendance-event-meta", "attendance-event-count"].forEach((id) => setText(id, ""));
  }

  function formatEventDate(value, includeYear = false) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value ?? NaN);
    if (!Number.isFinite(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-US", {
      month: "short", day: "numeric", ...(includeYear ? { year: "numeric" } : {}),
      timeZone: calendarDisplayTimeZone,
    }).format(date);
  }

  function renderAttendanceChart(items, periodLabel = "", averageTurnout = null) {
    attendanceChartItems = items;
    attendanceChartPeriodLabel = periodLabel;
    const average = metricNumber(averageTurnout);
    attendanceChartAverage = average;
    const averageLabel = average === null ? "" : `Average turnout · ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(average)}`;
    const svg = document.getElementById("attendance-chart");
    const chartWrap = svg.closest(".chart-wrap");
    const chartPanel = svg.closest(".trend-panel");
    const legend = document.getElementById("attendance-chart-legend");
    const summary = document.getElementById("trend-summary");
    const chartDescription = items.length
      ? `Attendance for ${periodLabel || "the selected academic year"}: ${items.map((item) => `${item.label}, ${countLabel(item.attendance, "check-in")}`).join("; ")}.${averageLabel ? ` ${averageLabel}.` : ""}`
      : `No recorded attendance for ${periodLabel || "the selected academic year"} yet.`;
    svg.setAttribute("aria-label", chartDescription);
    setText("attendance-chart-desc", chartDescription);
    svg.replaceChildren();
    legend.replaceChildren();

    if (!items.length) {
      clearAttendanceChartDetails();
      chartWrap?.classList.add("is-empty");
      chartPanel?.classList.add("is-chart-empty");
      const width = Math.round(svg.getBoundingClientRect().width) || 700;
      const height = Math.round(svg.getBoundingClientRect().height) || 160;
      attendanceChartSize = { width, height };
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      const left = 38;
      const right = width - 18;
      const baselineY = height - 44;
      const baseline = svgElement("line", {
        x1: String(left),
        y1: String(baselineY),
        x2: String(right),
        y2: String(baselineY),
        class: "chart-grid-line chart-empty-grid",
      });
      const ticks = Array.from({ length: 5 }, (_, index) => {
        const x = left + ((right - left) * index) / 4;
        return svgElement("line", {
          x1: String(x),
          y1: String(baselineY - 8),
          x2: String(x),
          y2: String(baselineY + 8),
          class: "chart-grid-line chart-empty-grid",
        });
      });
      const message = svgElement("text", {
        x: String(width / 2),
        y: String(height / 2),
        "text-anchor": "middle",
        class: "chart-axis-label",
      });
      message.textContent = "No attendance data available";
      svg.append(baseline, ...ticks, message);
      summary.textContent = "No events";
      return;
    }

    chartWrap?.classList.remove("is-empty");
    chartPanel?.classList.remove("is-chart-empty");

    const width = Math.round(svg.getBoundingClientRect().width) || 760;
    const height = Math.round(svg.getBoundingClientRect().height) || 285;
    attendanceChartSize = { width, height };
    const margin = { top: 27, right: 31, bottom: 36, left: 38 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    // Layout switches (e.g. entering meeting view) can report a near-zero size for a frame.
    // Drawing then produces negative geometry; the resize observer redraws once it settles.
    if (innerWidth < 80 || innerHeight < 40) return;
    const values = items.map((item) => Number(item.attendance) || 0);
    const rawMax = Math.max(...values, average ?? 0, 10);
    const yMax = Math.ceil(rawMax / 10) * 10;
    const xStep = items.length > 1 ? innerWidth / (items.length - 1) : innerWidth;
    const pointFor = (value, index) => ({
      x: margin.left + (items.length === 1 ? innerWidth / 2 : xStep * index),
      y: margin.top + innerHeight - (value / yMax) * innerHeight,
    });
    const points = values.map(pointFor);

    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const defs = svgElement("defs");
    const gradient = svgElement("linearGradient", {
      id: "attendance-area-gradient",
      x1: "0",
      y1: "0",
      x2: "0",
      y2: "1",
    });
    gradient.append(
      svgElement("stop", {
        offset: "0%",
        "stop-color": "var(--scarlet)",
        "stop-opacity": "0.19",
      }),
      svgElement("stop", {
        offset: "100%",
        "stop-color": "var(--scarlet)",
        "stop-opacity": "0",
      }),
    );
    defs.append(gradient);
    svg.append(defs);

    for (let tick = 0; tick <= 4; tick += 1) {
      const value = (yMax / 4) * tick;
      const y = margin.top + innerHeight - (value / yMax) * innerHeight;
      svg.append(
        svgElement("line", {
          x1: margin.left,
          y1: y,
          x2: width - margin.right,
          y2: y,
          class: "chart-grid-line",
        }),
      );
      const label = svgElement("text", {
        x: margin.left - 9,
        y: y + 3,
        "text-anchor": "end",
        class: "chart-axis-label",
      });
      label.textContent = String(Math.round(value));
      svg.append(label);
    }

    const linePath = points
      .map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`)
      .join(" ");
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${
      margin.top + innerHeight
    } L ${points[0].x} ${margin.top + innerHeight} Z`;

    svg.append(svgElement("path", { d: areaPath, class: "chart-area" }));
    if (average !== null) {
      const { y } = pointFor(average, 0);
      svg.append(svgElement("line", {
        x1: margin.left, x2: width - margin.right, y1: y, y2: y,
        class: "chart-average-line", "aria-hidden": "true",
      }));
    }
    svg.append(svgElement("path", { d: linePath, class: "chart-line" }));

    const picker = document.getElementById("attendance-event-picker");
    const controls = document.getElementById("attendance-chart-controls");
    const pointButtons = [];
    const valueLabels = [];
    const eventKey = (item) => JSON.stringify([item.label, item.date || ""]);
    picker?.replaceChildren(...items.map((item, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      const compact = width < 420;
      const name = compact && item.label.length > 22 ? `${item.label.slice(0, 21).trimEnd()}…` : item.label;
      const date = formatEventDate(item.date, !compact);
      option.textContent = [`${index + 1}. ${name}`, date].filter(Boolean).join(" · ");
      return option;
    }));

    const selectEvent = (index) => {
      const item = items[index];
      if (!item) return;
      attendanceChartSelectedKey = eventKey(item);
      if (picker) picker.value = String(index);
      setText("attendance-event-position", `Event ${index + 1} of ${items.length}`);
      setText("attendance-event-name", item.label);
      setText("attendance-event-meta", [formatEventDate(item.date, true), item.type].filter(Boolean).join(" · "));
      setText("attendance-event-count", formatNumber(values[index]));
      pointButtons.forEach((button, pointIndex) => {
        button.setAttribute("aria-pressed", String(pointIndex === index));
        valueLabels[pointIndex].setAttribute("visibility", pointIndex === index ? "visible" : "hidden");
      });
    };

    // Thin the visible labels on narrow charts while keeping every point inspectable.
    const axisLabelStride = Math.max(1, Math.ceil(64 / xStep));
    points.forEach((point, index) => {
      const valueLabel = svgElement("text", {
        x: point.x,
        y: point.y - 14,
        "text-anchor": "middle",
        class: "chart-point-label",
        "aria-hidden": "true",
      });
      valueLabel.textContent = String(values[index]);
      valueLabels.push(valueLabel);

      const xLabel = svgElement("text", {
        x: point.x,
        y: height - 12,
        "text-anchor": "middle",
        class: "chart-axis-label",
        "aria-hidden": "true",
      });
      const item = items[index];
      const shortName = item.shortLabel || item.label;
      xLabel.textContent = formatEventDate(item.date) || (shortName.length > 9 ? `${shortName.slice(0, 8).trim()}…` : shortName);

      const button = svgElement("g", {
        role: "button",
        tabindex: "0",
        class: "chart-event-point",
        "aria-label": `Event ${index + 1}: ${items[index].label}, ${formatEventDate(items[index].date, true) || "Date unavailable"}, ${countLabel(values[index], "check-in")}`,
        "aria-pressed": "false",
      });
      const tooltip = svgElement("title");
      tooltip.textContent = `${item.label} · ${countLabel(values[index], "check-in")}`;
      const hitWidth = Math.min(44, xStep);
      button.append(
        tooltip,
        svgElement("rect", { x: point.x - hitWidth / 2, y: point.y - 22, width: hitWidth, height: 44, fill: "transparent" }),
        svgElement("circle", { cx: point.x, cy: point.y, r: 5, class: "chart-point" }),
      );
      button.addEventListener("click", () => selectEvent(index));
      button.addEventListener("pointerenter", () => selectEvent(index));
      button.addEventListener("focus", () => selectEvent(index));
      button.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectEvent(index);
        } else if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
            : Math.max(0, Math.min(items.length - 1, index + (event.key === "ArrowRight" ? 1 : -1)));
          selectEvent(next);
          pointButtons[next].focus();
        }
      });
      pointButtons.push(button);
      svg.append(valueLabel);
      if (index === 0 || index === items.length - 1 || (index % axisLabelStride === 0 && index <= items.length - 1 - axisLabelStride)) svg.append(xLabel);
      svg.append(button);
    });

    if (picker) picker.onchange = () => selectEvent(Number(picker.value));
    const previousIndex = items.findIndex((item) => eventKey(item) === attendanceChartSelectedKey);
    selectEvent(previousIndex >= 0 ? previousIndex : items.length - 1);
    if (controls) controls.hidden = false;
    const reference = document.createElement("span");
    reference.className = "chart-average-key";
    reference.textContent = averageLabel;
    legend.replaceChildren(
      ...(averageLabel ? [reference] : []),
      document.createTextNode("Choose a point or event for details."),
    );

    summary.textContent = periodLabel
      ? `${countLabel(items.length, "event")} · ${periodLabel}`
      : countLabel(items.length, "recent event");
  }

  const attendanceChartElement = document.getElementById("attendance-chart");
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const sizeChanged =
        Math.abs(width - attendanceChartSize.width) >= 1 ||
        Math.abs(height - attendanceChartSize.height) >= 1;
      if (activeDashboardData && activeDashboardData.meta?.eventMetricsAvailable !== false && width && height && sizeChanged) {
        renderAttendanceChart(attendanceChartItems, attendanceChartPeriodLabel, attendanceChartAverage);
      }
    }).observe(attendanceChartElement);
  } else {
    window.addEventListener("resize", () => {
      if (activeDashboardData && activeDashboardData.meta?.eventMetricsAvailable !== false) renderAttendanceChart(attendanceChartItems, attendanceChartPeriodLabel, attendanceChartAverage);
    });
  }

  function renderHealthInsight(period, previous, kind) {
    const container = document.getElementById("health-insight");
    const status = document.getElementById("health-insight-status");
    const copy = document.getElementById("health-insight-copy");
    container.classList.remove("is-positive", "is-watch", "is-alert", "is-neutral");

    if (!period) {
      container.hidden = false;
      container.classList.add("is-neutral");
      status.textContent = "Chapter pulse";
      copy.textContent =
        "Attendance will become more useful after the first recorded event.";
      return;
    }

    const checkIns = Number(period.totalCheckIns) || 0;
    const participants = Number(period.uniqueAttendees) || 0;
    const previousCheckIns = Number(previous?.totalCheckIns) || 0;
    const repeatRate = Math.round(Number(period.repeatAttendanceRate) || 0);
    const previousRepeat = Math.round(
      Number(previous?.repeatAttendanceRate) || 0,
    );
    if (kind === "year") {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    const comparison = previousCheckIns
      ? Math.round(((checkIns - previousCheckIns) / previousCheckIns) * 100)
      : null;
    const timing = periodTiming(period, kind);
    const events = metricNumber(period.eventsHeld);
    const previousEvents = metricNumber(previous?.eventsHeld);
    const turnout = metricNumber(period.averageTurnout);
    const previousTurnout = metricNumber(previous?.averageTurnout);
    // Fewer events with the same or better turnout is a scheduling change, not a turnout problem.
    const fewerEvents = events !== null && previousEvents !== null && events < previousEvents &&
      turnout !== null && previousTurnout !== null && turnout >= previousTurnout;
    let tone = "is-neutral";
    let label = "Chapter pulse";

    if (checkIns === 0) {
      tone = timing === "upcoming" ? "is-neutral" : "is-watch";
      label = timing === "upcoming" ? "Not started yet" : "No activity yet";
    } else if (comparison === null) {
      tone = "is-positive";
      label = "Baseline established";
    } else if (timing === "current" && comparison < 0) {
      label = kind === "month" ? "Month in progress" : "Semester in progress";
    } else if (comparison >= 0 && (timing === "current" || repeatRate >= previousRepeat)) {
      tone = "is-positive";
      label = "Momentum building";
    } else if (comparison <= -20 && fewerEvents) {
      tone = "is-watch";
      label = "Fewer events";
    } else if (comparison <= -20) {
      tone = "is-alert";
      label = "Turnout needs attention";
    } else {
      tone = "is-watch";
      label = "Worth watching";
    }
    container.classList.add(tone);
    status.textContent = label;

    if (!checkIns) {
      copy.textContent = timing === "upcoming"
        ? `${period.label || `This ${kind}`} hasn’t started. Numbers appear after its first event.`
        : `No check-ins are recorded for this ${kind} yet. Confirm upcoming events and attendance forms are ready.`;
      return;
    }

    // Comparing part of a month with a whole one would always look like a drop.
    if (timing === "current" && comparison !== null) {
      const total = (count, held) => `${countLabel(count, "check-in")}${held === null ? "" : ` at ${countLabel(held, "event")}`}`;
      copy.textContent = `${period.label || `This ${kind}`} so far: ${total(checkIns, events)}. ${previous.label || `The prior ${kind}`} had ${total(previousCheckIns, previousEvents)}.`;
      return;
    }

    const turnoutText = comparison === null
      ? `${period.label || `This ${kind}`} is the first ${kind} with recorded activity.`
      : `${period.label ? `${period.label} check-ins` : "Check-ins"} were ${comparison === 0 ? "level with" : `${comparison > 0 ? "up" : "down"} ${Math.abs(comparison)}% from`} ${previous.label || `the prior ${kind}`}${
        fewerEvents ? `, with ${countLabel(events, "event")} instead of ${formatNumber(previousEvents)}. Average turnout was ${turnout.toFixed(1)} per event` : ""}.`;
    const repeatText = participants >= minimumReliableSample && previous
      ? repeatRate === previousRepeat ? " The return rate held steady."
        : repeatRate > previousRepeat ? " More attendees came back." : " Fewer attendees came back."
      : "";
    copy.textContent = turnoutText + repeatText;
  }

  function renderParticipationFunnel(kpis, periodLabel) {
    const participated = metricNumber(kpis.uniqueAttendees);
    const stages = {
      participated,
      returned: metricNumber(kpis.repeatAttendees),
      engaged: metricNumber(kpis.highlyEngagedAttendees),
    };
    setText("funnel-period", periodLabel || "Year to date");
    for (const [key, value] of Object.entries(stages)) {
      const share = participated > 0 && value !== null ? Math.round(value / participated * 100) : null;
      setText(`funnel-${key}`, formatNumber(value));
      if (key !== "participated") {
        setText(`funnel-${key}-share`, share === null ? "" : `${share}%`);
      }
      document.getElementById(`funnel-${key}-bar`).style.width = `${Math.min(100, Math.max(0, share ?? 0))}%`;
    }
  }

  function renderEventPerformance(events, periodLabel) {
    const body = document.getElementById("event-performance-body");
    const toggle = document.getElementById("event-performance-toggle");
    const sorted = [...events].sort((a, b) => Number(b.attendance || 0) - Number(a.attendance || 0));
    const groups = new Map();
    const typeOf = (event) => event.type || "Other";
    for (const event of sorted) {
      const count = metricNumber(event.attendance);
      if (!(count > 0)) continue;
      const type = typeOf(event);
      const group = groups.get(type) || { total: 0, events: 0 };
      group.total += count;
      group.events += 1;
      groups.set(type, group);
    }
    const withoutCheckIns = sorted.filter((event) => metricNumber(event.attendance) === 0).length;
    setText("performance-summary", [
      sorted.length ? countLabel(sorted.length, "event") : "No events",
      withoutCheckIns ? `${formatNumber(withoutCheckIns)} with no check-ins` : "",
      periodLabel,
    ].filter(Boolean).join(" · "));
    const previewSize = 8;
    if (toggle) {
      toggle.hidden = sorted.length <= previewSize;
      toggle.setAttribute("aria-expanded", "false");
      toggle.onclick = () => showRows(toggle.getAttribute("aria-expanded") !== "true");
    }

    if (!sorted.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.className = "performance-empty";
      cell.textContent = "No configured events fall within this review period.";
      row.append(cell);
      body.replaceChildren(row);
      return;
    }

    const rows = sorted.map((event) => {
      const row = document.createElement("tr");
      const name = document.createElement("td");
      name.dataset.label = "Event";
      const nameStrong = document.createElement("strong");
      nameStrong.textContent = event.name;
      name.append(nameStrong);
      const type = document.createElement("td");
      type.dataset.label = "Type";
      type.textContent = typeOf(event);
      const date = document.createElement("td");
      date.dataset.label = "Date";
      date.textContent = formatEventDate(event.date) || "TBD";
      const attendance = document.createElement("td");
      attendance.dataset.label = "Check-ins";
      attendance.className = "performance-number";
      attendance.textContent = formatNumber(event.attendance);
      attendance.dataset.unit = metricNumber(event.attendance) === 1 ? "check-in" : "check-ins";
      const statusCell = document.createElement("td");
      statusCell.dataset.label = "Rating";
      const chip = document.createElement("span");
      const count = metricNumber(event.attendance);
      const group = groups.get(typeOf(event));
      if (count === null) {
        chip.className = "performance-status is-neutral";
        chip.textContent = "No turnout data";
      } else if (count === 0) {
        chip.className = "performance-status is-empty";
        chip.textContent = "No check-ins";
      } else if (!group || group.events < 2) {
        chip.className = "performance-status is-neutral";
        chip.textContent = "No comparable turnout";
      } else {
        const difference = count * group.events - group.total;
        chip.className = `performance-status is-${difference > 0 ? "above" : difference < 0 ? "below" : "neutral"}`;
        chip.textContent = `${difference > 0 ? "Above" : difference < 0 ? "Below" : "At"} type average`;
        const average = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(group.total / group.events);
        chip.title = `${typeOf(event)} average: ${average} check-ins`;
      }
      statusCell.append(chip);
      row.append(name, type, date, attendance, statusCell);
      return row;
    });
    body.replaceChildren(...rows);
    showRows(false);

    function showRows(expanded) {
      rows.forEach((row, index) => { row.hidden = !expanded && index >= previewSize; });
      if (!toggle) return;
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.textContent = expanded ? "Show fewer" : `Show all ${formatNumber(sorted.length)}`;
    }
  }

  function goalPace(kpis, meta) {
    const target = Number(kpis.engagementGoal) || 0;
    const current = Number(kpis.uniqueAttendees) || 0;
    const yearMatch = String(meta.academicYear || "").match(/(\d{4})/);
    const startYear = Number(yearMatch?.[1]);
    if (!target || !startYear) {
      return { label: "Goal set", tone: "is-neutral", variance: null };
    }
    const start = new Date(startYear, 7, 1);
    const end = new Date(startYear + 1, 7, 1);
    const referenceCandidate = new Date(meta.lastUpdated || Date.now());
    const reference = Number.isNaN(referenceCandidate.getTime())
      ? new Date()
      : referenceCandidate;
    const clamped = new Date(
      Math.min(end.getTime(), Math.max(start.getTime(), reference.getTime())),
    );
    const elapsed =
      (clamped.getTime() - start.getTime()) / (end.getTime() - start.getTime());
    const actual = current / target;
    const variance = Math.round((actual - elapsed) * 100);
    if (variance >= 0) {
      return { label: "On pace", tone: "is-positive", variance };
    }
    if (variance >= -10) {
      return { label: "Watch", tone: "is-watch", variance };
    }
    return { label: "Behind pace", tone: "is-alert", variance };
  }

  function renderGoal(kpis, meta, period = null) {
    const current = Number(kpis.uniqueAttendees) || 0;
    const target = Number(kpis.engagementGoal) || 0;
    const ratio = target > 0 ? current / target : 0;
    const percent = target > 0 ? Math.floor(current * 100 / target) : 0;
    const { semesters } = selectedYearPeriods(meta.academicYear);
    const now = new Date();
    const reachedEarly = ratio > 1.5 && now >= semesters[0]?.start && now < semesters[1]?.start;
    const remaining = Math.max(0, target - current);
    const ring = document.getElementById("goal-ring");
    const pace = goalPace(kpis, meta);
    const paceChip = document.getElementById("goal-status");

    ring.style.setProperty("--goal-progress", `${Math.min(100, percent)}%`);
    ring.style.setProperty("--goal-overflow-progress", `${Math.min(100, Math.max(0, percent - 100))}%`);
    ring.classList.toggle("is-over-goal", ratio > 1);
    ring.setAttribute(
      "aria-label",
      `${formatNumber(current)} of ${formatNumber(target)} unique attendees, ${percent}% of goal`,
    );
    setText("goal-percent", `${percent}%`);
    setText("goal-current", formatNumber(current));
    setText("goal-target", formatNumber(target));
    paceChip.className = `pace-chip ${ratio >= 1 ? "is-positive" : pace.tone}`;
    paceChip.textContent = ratio > 1 ? "Goal exceeded" : ratio === 1 ? "Goal reached" : pace.label;
    document.getElementById("goal-note").hidden = !period && ratio >= 1;
    const prompt = document.getElementById("goal-early-prompt");
    if (prompt) prompt.hidden = !reachedEarly;
    setText(
      "goal-note",
      period
        ? `${countLabel(period.uniqueAttendees, "participant")} in ${period.label} · ${remaining ? `${formatNumber(remaining)} remaining to the annual goal.` : "Annual goal reached."}`
        : remaining
          ? `${formatNumber(
              remaining,
            )} more unique attendees to reach the annual goal${
              pace.variance === null
                ? "."
                : ` · ${Math.abs(pace.variance)} points ${
                    pace.variance >= 0 ? "ahead of" : "behind"
                  } expected pace.`
            }`
          : "Annual engagement goal reached.",
    );
  }

  function renderEventTypes(items) {
    const list = document.getElementById("event-type-list");
    const donut = document.getElementById("event-type-donut");
    const sorted = [...items].sort((a, b) => Number(b.count) - Number(a.count));
    const counts = sorted.map((item) => Math.max(0, metricNumber(item.count) ?? 0));
    const total = counts.reduce((sum, count) => sum + count, 0);
    donut.style.background = donutBackground(counts);
    donut.setAttribute(
      "aria-label",
      sorted.length
        ? sorted.map((item) => `${item.name}: ${countLabel(item.count, "check-in")}`).join(", ")
        : "No event type data",
    );
    setText("donut-total", formatNumber(total));

    list.replaceChildren(
      ...sorted.map((item, index) => {
        const row = document.createElement("div");
        row.className = "type-row";

        const dot = document.createElement("span");
        dot.className = "type-dot";
        dot.style.backgroundColor = counts[index] ? chartPalette[index % chartPalette.length] : "var(--border)";
        dot.setAttribute("aria-hidden", "true");

        const name = document.createElement("span");
        name.className = "type-name";
        name.textContent = item.name;

        const values = document.createElement("span");
        values.className = "type-values";
        values.append(
          document.createTextNode(formatNumber(item.count)),
          document.createTextNode(" "),
        );
        const small = document.createElement("small");
        small.textContent = hasMetric(item.events)
          ? `· ${countLabel(item.events, "event")}`
          : "· public total";
        values.append(small);

        row.append(dot, name, values);
        return row;
      }),
    );
  }

  function calendarEventMetadata(item) {
    const parts = [item.time || (item.allDay ? "All day" : "Time TBD")];
    if (item.location) parts.push(item.location);
    else if (!item.allDay) parts.push("Location TBD");
    return parts.join(" · ");
  }

  function renderUpcomingEvents(items) {
    const container = document.getElementById("upcoming-events");

    const events = chapterCalendarEvents(items).slice(0, 5);
    const academic = academicCalendarSummary(items);
    const cards = events.map((item) => {
      const date = parseDate(item.date);
      const article = document.createElement("article");
      article.className = "upcoming-item";

      const tile = document.createElement("div");
      tile.className = "date-tile";
      const month = document.createElement("span");
      month.textContent = new Intl.DateTimeFormat("en-US", {
        month: "short",
        timeZone: calendarDisplayTimeZone,
      })
        .format(date)
        .toUpperCase();
      const day = document.createElement("strong");
      day.textContent = new Intl.DateTimeFormat("en-US", {
        day: "numeric",
        timeZone: calendarDisplayTimeZone,
      }).format(date);
      tile.append(month, day);

      const detail = document.createElement("div");
      detail.className = "event-detail";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const meta = document.createElement("span");
      meta.textContent = calendarEventMetadata(item);
      detail.append(title, meta);

      const status = document.createElement("span");
      const statusClass = String(item.status || "")
        .toLowerCase()
        .replace(/\s+/g, "-");
      status.className = `status-pill is-${statusClass}`;
      status.textContent = item.status || "Planning";

      article.append(tile, detail, status);
      return article;
    });
    if (!cards.length) {
      const empty = document.createElement("p");
      empty.className = "goal-note";
      empty.textContent = "No upcoming chapter events are listed.";
      cards.push(empty);
    }
    if (academic) cards.push(academic);
    container.replaceChildren(...cards);

    const chapterCount = chapterCalendarEvents(items).length;
    setText(
      "upcoming-summary",
      chapterCount ? `${countLabel(chapterCount, "chapter event")} on the calendar` : "Nothing scheduled yet",
    );
    renderUpcomingPlanLink();
  }

  // Bottom of the upcoming-events panel: a direct path to planning the next event.
  function renderUpcomingPlanLink() {
    const link = document.getElementById("upcoming-plan-link");
    if (!link) return;
    const tracker = activeResources.find((resource) => resource.id === "event-operations");
    link.hidden = !setSafeHref(link, tracker?.url);
    if (link.hidden) return;
    link.target = "_blank";
    link.rel = "noopener";
  }

  function renderOperations(items) {
    activeOperations = items;
    const count = actionableOperations(items).length;
    setText("operations-count", countLabel(count, "open item"));
    const badge = document.getElementById("nav-alert-count");
    if (badge) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
      badge.setAttribute("aria-label", `${countLabel(count, "open item")}. Go to Role priorities`);
    }
    const link = document.getElementById("health-priorities-link");
    if (link) link.hidden = count === 0;
  }

  function renderHealth(items) {
    const healthyContainer = document.getElementById("health-grid");
    const attentionContainer = document.getElementById("health-attention-grid");
    const healthySystems = document.getElementById("healthy-systems");
    if (!healthyContainer || !attentionContainer || !healthySystems) return;
    const openItems = actionableOperations(activeOperations);
    const inPriorities = (item) => item.status !== "LIVE" && openItems.some((operation) =>
      operation.system === item.label || (item.detail && operation.detail === item.detail)
    );
    const seePriorities = () => {
      const link = document.createElement("a");
      link.className = "health-item-priority";
      link.textContent = "See priorities";
      setSafeHref(link, "#role-priorities");
      return link;
    };
    const createHealthItem = (item) => {
      const article = document.createElement("article");
      const status = String(item.status || "NOTICE").toLowerCase();
      article.className = `health-item is-${status === "stale" ? "notice" : status}`;
      const header = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = item.label;
      const pill = document.createElement("span");
      pill.textContent = item.status || "NOTICE";
      header.append(title, pill);
      const detail = document.createElement("p");
      detail.textContent = item.detail || "No detail provided";
      if (item.technicalDetail) detail.title = item.technicalDetail;
      article.append(header, inPriorities(item) ? seePriorities() : detail);
      return article;
    };
    const healthy = items.filter(
      (item) => String(item.status || "").toUpperCase() === "LIVE",
    );
    const attention = items.filter(
      (item) => String(item.status || "").toUpperCase() !== "LIVE",
    );
    const meetingStatus = document.getElementById("meeting-health-status");
    if (meetingStatus) {
      const overall = items.length === 0 ? "Unavailable" : attention.length ? "Attention" : "Healthy";
      meetingStatus.textContent = overall === "Unavailable"
        ? "Status unavailable"
        : attention.length
          ? `${attention.length} ${attention.length === 1 ? "needs" : "need"} attention`
          : "All healthy";
      meetingStatus.classList.toggle("is-healthy", overall === "Healthy");
      meetingStatus.classList.toggle("is-attention", overall === "Attention");
      meetingStatus.title = attention.length
        ? `${attention.length} system${attention.length === 1 ? " needs" : "s need"} attention; see details below.`
        : overall === "Healthy" ? "All connected systems are reporting normally." : "System status is not available yet.";
    }
    const meetingSystems = document.getElementById("meeting-system-list");
    if (meetingSystems) {
      meetingSystems.replaceChildren(...items.map((item) => {
        const isHealthy = String(item.status || "").toUpperCase() === "LIVE";
        const row = document.createElement("div");
        row.className = `meeting-system-row${isHealthy ? "" : " is-issue"}`;
        const label = document.createElement("strong");
        label.textContent = item.label;
        const status = document.createElement("span");
        status.textContent = isHealthy ? "Healthy" : (item.detail || "Status unavailable");
        row.append(label, inPriorities(item) ? seePriorities() : status);
        return row;
      }));
    }
    healthyContainer.replaceChildren(...healthy.map(createHealthItem));
    attentionContainer.replaceChildren(...attention.map(createHealthItem));
    attentionContainer.hidden = attention.length === 0;
    healthySystems.hidden = healthy.length === 0;
    healthySystems.open = false;
    setText(
      "healthy-systems-count",
      attention.length === 0
        ? "All systems healthy"
        : `${healthy.length} system${healthy.length === 1 ? "" : "s"} healthy`,
    );
  }

  function resourceCategoryKey(category = "") {
    return String(category)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "resource";
  }

  function resourceIconName(resource = {}) {
    const categoryIcons = {
      Attendance: "check-square",
      Communications: "mail",
      Events: "calendar",
      Finance: "wallet",
      Members: "users",
      "Officer Access": "lock",
      Operations: "settings",
      Public: "globe",
      Technology: "code",
    };
    return resource.icon || categoryIcons[resource.category] || "link";
  }

  function createResourceAction(url) {
    const action = document.createElement("a");
    if (!setSafeHref(action, url)) return document.createElement("span");
    const samePage = String(url).trim().startsWith("#");
    action.target = samePage ? "_self" : "_blank";
    if (!samePage) action.rel = "noopener";
    return action;
  }

  function renderFrequentResources(resources) {
    if (!elements.frequentResourceGrid) return;
    const featured = resourcesForRole(resources).slice(0, 4);
    elements.frequentResourceGrid.replaceChildren(
      ...featured.map((resource) => {
        const action = createResourceAction(resource.url);
        action.className = `frequent-resource is-${resourceCategoryKey(resource.category)}${
          action.tagName === "A" ? "" : " is-disabled"
        }`;
        const icon = document.createElement("span");
        icon.className = "frequent-resource-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.append(createHubIcon(resourceIconName(resource)));
        const copy = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = resource.title;
        const detail = document.createElement("small");
        detail.textContent = action.tagName !== "A" ? "Setup needed" : resource.custom ? "Personal browser link" : resource.browserOnly
          ? "Browser only"
          : resource.access === "m365"
            ? "Private · Microsoft 365"
            : resource.access === "restricted"
              ? "Private sign-in"
              : resource.category;
        copy.append(title, detail);
        action.append(icon, copy);
        if (action.tagName === "A") action.append(createHubIcon(action.target === "_blank" ? "external" : "arrow-right", "link-chain-icon"));
        return action;
      }),
    );
  }

  function resourceGroup(category) {
    if (category === "Officer Access" || category === "Events") return "Operations";
    if (category === "Public") return "Members";
    return category || "Other";
  }

  function createResourceRow(resource) {
    const item = document.createElement("li");
    const row = createResourceAction(resource.url);
    const linked = row.tagName === "A";
    row.className = `resource-row is-${resourceCategoryKey(resource.category)}`;
    row.classList.toggle("is-disabled", !linked);

    const icon = createHubIcon(resourceIconName(resource), "resource-row-icon");
    const copy = document.createElement("span");
    copy.className = "resource-row-copy";
    const title = document.createElement("strong");
    title.textContent = resource.title;
    const description = document.createElement("small");
    description.textContent = resource.description;
    description.title = resource.description;
    copy.append(title, description);

    const meta = document.createElement("span");
    meta.className = "resource-row-meta";
    const access = resource.browserOnly ? "Browser only"
      : resource.access === "m365" || resource.access === "restricted" ? "Private" : "";
    if (access) {
      const badge = document.createElement("span");
      badge.className = "resource-access";
      badge.title = resource.access === "m365" ? "Private · Microsoft 365" : access;
      badge.append(createHubIcon("lock"), document.createTextNode(access));
      meta.append(badge);
    }
    if (linked) {
      meta.append(createHubIcon(row.target === "_blank" ? "external" : "arrow-right", "resource-row-destination"));
    } else {
      const setup = document.createElement("span");
      setup.className = "resource-row-status";
      setup.textContent = "Setup needed";
      meta.append(setup);
    }
    row.append(icon, copy, meta);
    item.append(row);
    return item;
  }

  function renderResources(resources) {
    const container = document.getElementById("resource-grid");
    activeResources = resources;
    window.ASME_TRANSITION_RESOURCES = activeResources;
    window.ASME_TRANSITION_RESOURCE_SNAPSHOT = {
      resources: activeResources, records: sharedResourceRecords, defaults: config.resources || [],
    };
    if (typeof CustomEvent === "function") {
      document.dispatchEvent(new CustomEvent("transition:resources-updated", { detail: window.ASME_TRANSITION_RESOURCE_SNAPSHOT }));
    }
    renderFrequentResources(resources);
    const categoryOrder = ["Operations", "Attendance", "Finance", "Communications", "Members", "Technology"];
    const groups = [...new Set(resources.map((resource) => resourceGroup(resource.category)))];
    const categories = [
      ...categoryOrder.filter((category) => groups.includes(category)),
      ...groups.filter((category) => !categoryOrder.includes(category)).sort((a, b) => a.localeCompare(b)),
    ];
    const currentFilter = elements.resourceFilter?.value || "all";
    if (elements.resourceFilter) {
      elements.resourceFilter.replaceChildren(
        new Option("All categories", "all"),
        ...categories.map((category) => new Option(category, category)),
      );
      elements.resourceFilter.value = categories.includes(currentFilter)
        ? currentFilter
        : "all";
    }
    const selectedCategory = elements.resourceFilter?.value || "all";
    const query = String(elements.resourceSearch?.value || "")
      .trim()
      .toLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    const visibleResources = resources.filter((resource) => {
      const group = resourceGroup(resource.category);
      const inCategory = selectedCategory === "all" || group === selectedCategory;
      const haystack = `${resource.title} ${resource.description} ${resource.label} ${resource.category} ${group}`.toLowerCase();
      return inCategory && terms.every((term) => haystack.includes(term));
    });
    if (elements.frequentResources) {
      elements.frequentResources.hidden =
        selectedCategory !== "all" || terms.length > 0;
    }
    if (elements.resourceCount) {
      elements.resourceCount.textContent = countLabel(visibleResources.length, "resource");
    }
    if (!visibleResources.length) {
      const empty = document.createElement("section");
      empty.className = "resource-empty-state";
      empty.append(createHubIcon("search"));
      const title = document.createElement("h3");
      title.textContent = "No matching resources";
      const detail = document.createElement("p");
      detail.textContent = "Try a different search or choose All categories.";
      empty.append(title, detail);
      container.replaceChildren(empty);
      return;
    }
    const sections = categories.flatMap((category) => {
      const matches = visibleResources.filter((resource) => resourceGroup(resource.category) === category);
      if (!matches.length) return [];
      const section = document.createElement("section");
      section.className = "resource-group";
      section.dataset.group = resourceCategoryKey(category);
      const heading = document.createElement("h3");
      heading.textContent = category;
      const list = document.createElement("ul");
      list.setAttribute("role", "list");
      list.append(...matches.map(createResourceRow));
      section.append(heading, list);
      return [section];
    });
    container.replaceChildren(...sections);
  }

  function renderQuickActions(resources) {
    const container = document.getElementById("quick-action-grid");
    if (!container) return;
    const actions = resourcesForRole(resources).slice(0, 4);

    container.replaceChildren(
      ...actions.map((resource) => {
        const action = createResourceAction(resource.url);
        const linked = action.tagName === "A";
        action.className = `quick-action${linked ? "" : " is-disabled"}`;

        const icon = document.createElement("span");
        icon.className = "quick-action-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.append(
          createHubIcon(
            resource.quickAction?.icon || resourceIconName(resource),
          ),
        );

        const copy = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = resource.quickAction?.label || resource.label;
        const detail = document.createElement("small");
        detail.textContent = linked
          ? resource.custom ? "Personal browser link" : resource.browserOnly
            ? "Browser-only shortcut"
            : resource.access === "m365"
              ? "Private · Microsoft 365"
              : resource.quickAction?.detail || resource.category
          : "Setup needed";
        copy.append(title, detail);
        action.append(icon, copy);
        return action;
      }),
    );
  }

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.body.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.content = resolved === "dark" ? "#061426" : "#f2f5f9";
    }
    [
      elements.themeToggle,
      elements.sidebarThemeToggle,
      elements.gateThemeToggle,
    ].forEach((button) => {
      if (!button) return;
      const label =
        resolved === "dark" ? "Switch to light theme" : "Switch to dark theme";
      button.setAttribute("aria-label", label);
      if (button !== elements.sidebarThemeToggle) button.title = label;
    });

    if (elements.gateThemeToggle) {
      const gateLabel = elements.gateThemeToggle.querySelector(
        ".gate-theme-label",
      );
      if (gateLabel) {
        gateLabel.textContent = resolved === "dark" ? "Light mode" : "Dark mode";
      }
    }
    document
      .querySelectorAll(
        ".theme-icon use, .gate-theme-icon use, #sidebar-theme-toggle use",
      )
      .forEach((use) =>
        use.setAttribute(
          "href",
          resolved === "dark" ? "#icon-sun" : "#icon-theme",
        ),
      );
  }

  function setMobileNavigation(open) {
    const resolved = Boolean(open);
    document.body.classList.toggle("nav-open", resolved);
    elements.mobileMenuButton.setAttribute("aria-expanded", String(resolved));
    elements.mobileMenuButton.setAttribute(
      "aria-label",
      resolved ? "Close navigation" : "Open navigation",
    );
  }

  function applySidebarState(collapsed) {
    const desktop = window.matchMedia("(min-width: 1081px)").matches;
    const resolved = Boolean(collapsed && desktop);
    document.body.classList.toggle("sidebar-collapsed", resolved);
    elements.sidebarCollapse.setAttribute("aria-expanded", String(!resolved));
    elements.sidebarCollapse.setAttribute(
      "aria-label",
      resolved ? "Expand sidebar" : "Collapse sidebar",
    );
    elements.sidebarCollapse.title = resolved
      ? "Expand sidebar"
      : "Collapse sidebar";
  }

  function setupNavigation() {
    const navLinks = [
      ...document.querySelectorAll(".nav-link, .mobile-section-link"),
    ];
    const sections = navLinks
      .map((link) => document.querySelector(link.getAttribute("href")))
      .filter(
        (section, index, all) =>
          section && all.findIndex((candidate) => candidate?.id === section.id) === index,
      );
    const mobileGroups = [
      ...document.querySelectorAll("[data-mobile-sections]"),
    ];
    const mobileViewport = window.matchMedia("(max-width: 720px)");
    let navigationTargetId = "";
    let navigationTimer = 0;

    const navigationSection = (id) => id === "role-priorities" ? "overview" : id;

    const sectionTitles = new Map([
      ["overview", "Chapter pulse"],
      ["events", "Events and members"],
      ["members", "Events and members"],
      ["finances", "Finances"],
      ["operations", "System health"],
      ["resources", "Tools and resources"],
      ["transition", "Year transition"],
    ]);

    const setActiveNavigation = (sectionId) => {
      const current = navigationSection(sectionId);
      setText("topbar-section-title", sectionTitles.get(current) || "Chapter pulse");
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === `#${current}`;
        link.classList.toggle("is-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
      showActiveTab(current);
    };

    // The phone tab strip scrolls sideways; bring a newly selected tab into it.
    let shownTab = "";
    const showActiveTab = (sectionId) => {
      const strip = document.querySelector(".mobile-section-tabs");
      if (!strip?.clientWidth || shownTab === sectionId) return;
      const tab = strip.querySelector(".is-active");
      if (!tab) return;
      shownTab = sectionId;
      const tabBox = tab.getBoundingClientRect(), stripBox = strip.getBoundingClientRect();
      strip.scrollLeft += tabBox.left + tabBox.width / 2 - (stripBox.left + stripBox.width / 2);
    };

    const applyMobileSection = (sectionId = "overview") => {
      const isMobile = mobileViewport.matches;
      document.body.classList.toggle("mobile-section-view", isMobile);
      mobileGroups.forEach((group) => {
        const sectionIds = String(group.dataset.mobileSections || "").split(/\s+/);
        group.classList.toggle(
          "is-mobile-active",
          !isMobile || sectionIds.includes(navigationSection(sectionId)),
        );
      });
    };
    setActiveMobileSection = applyMobileSection;

    let scrollFrame = 0;
    const updateNavigationFromScroll = () => {
      if (elements.appShell.hidden || navigationTargetId) return;
      if (mobileViewport.matches) {
        setActiveNavigation(window.location.hash.slice(1) || "overview");
        return;
      }
      const pageBottom = window.scrollY + window.innerHeight;
      const documentBottom = document.documentElement.scrollHeight;

      if (pageBottom >= documentBottom - 12) {
        setActiveNavigation(sections[sections.length - 1].id);
        return;
      }

      const readingLine =
        window.scrollY + Math.min(window.innerHeight * 0.3, 260);
      const activeSection = sections.reduce((current, section) => {
        const sectionTop = section.getBoundingClientRect().top + window.scrollY;
        return sectionTop <= readingLine ? section : current;
      }, sections[0]);
      setActiveNavigation(activeSection.id);
    };

    const releaseNavigationLock = () => {
      if (!navigationTargetId) return;
      navigationTargetId = "";
      window.clearTimeout(navigationTimer);
      navigationTimer = 0;
      updateNavigationFromScroll();
    };

    const navigateToSection = (sectionId, updateHistory = true) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      navigationTargetId = sectionId;
      applyMobileSection(sectionId);
      setActiveNavigation(sectionId);
      if (updateHistory && window.location.hash !== `#${sectionId}`) {
        window.history.pushState(null, "", `#${sectionId}`);
      }
      target.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
      window.clearTimeout(navigationTimer);
      navigationTimer = window.setTimeout(releaseNavigationLock, 850);
      setMobileNavigation(false);
    };

    navLinks.forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        navigateToSection(link.getAttribute("href").slice(1));
      });
    });
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      if (navLinks.includes(link)) return;
      const sectionId = link.getAttribute("href").slice(1);
      if (!sections.some((section) => section.id === navigationSection(sectionId))) return;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        navigateToSection(sectionId);
      });
    });

    window.addEventListener(
      "scroll",
      () => {
        if (scrollFrame) return;
        scrollFrame = window.requestAnimationFrame(() => {
          scrollFrame = 0;
          updateNavigationFromScroll();
        });
      },
      { passive: true },
    );
    if ("onscrollend" in window) {
      window.addEventListener("scrollend", releaseNavigationLock);
    }
    window.addEventListener("popstate", () => {
      const sectionId = window.location.hash.slice(1) || "overview";
      navigateToSection(sectionId, false);
    });
    mobileViewport.addEventListener("change", () => {
      const sectionId = window.location.hash.slice(1) || "overview";
      applyMobileSection(sectionId);
      window.requestAnimationFrame(() => {
        document.getElementById(sectionId)?.scrollIntoView({
          behavior: "auto",
          block: "start",
        });
        setActiveNavigation(sectionId);
      });
    });

    refreshNavigation = updateNavigationFromScroll;
    applyMobileSection(window.location.hash.slice(1) || "overview");
    if (!elements.appShell.hidden) updateNavigationFromScroll();
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function hasMetric(value) {
    return metricNumber(value) !== null;
  }

  function metricNumber(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "string" && !value.trim()) return null;
    if (typeof value !== "number" && typeof value !== "string") return null;
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : null;
  }

  function countLabel(count, singular, plural = `${singular}s`) {
    return `${formatNumber(count)} ${Number(count) === 1 ? singular : plural}`;
  }

  function formatNumber(value) {
    if (!hasMetric(value)) return "—";
    const numericValue = Number(value);
    return numberFormatter.format(numericValue);
  }

  function parseDate(dateValue) {
    const value = String(dateValue || "");
    const date = new Date(value.includes("T") ? value : `${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? new Date() : date;
  }

  function formatCompactDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "unknown";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }

  function svgElement(name, attributes = {}) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attributes).forEach(([key, value]) =>
      element.setAttribute(key, String(value)),
    );
    return element;
  }

  function createHubIcon(name = "link", className = "") {
    const icon = svgElement("svg", {
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    });
    icon.classList.add("ui-icon");
    if (className) icon.classList.add(className);
    const use = svgElement("use", { href: `#icon-${name}` });
    icon.append(use);
    return icon;
  }

  [elements.sidebarSettings].filter(Boolean).forEach((button) => {
    button.addEventListener("click", () => openSettings());
  });

  document.addEventListener("transition:annual-settings-draft", async (event) => {
    try {
      const { annualSettingsDraft } = await import("./annual-link-draft.js?v=20261224share");
      const { annualSettingsInput, annualSettingsTransferUrl } = await import("./annual-settings-input.js?v=20261224share");
      buildAnnualSettingsInput = annualSettingsInput;
      buildAnnualTransferUrl = annualSettingsTransferUrl;
      const draft = annualSettingsDraft(event.detail?.draft, config);
      const existing = getYearSource(draft.yearKey);
      if (existing?.isCurrent === true) throw new Error("This year is current in the loaded Google registry. Choose an inactive transition year.");
      openSettings(draft.yearKey);
      fillSettingsForm(draft.yearKey, { ...(existing || {}), ...draft }, !existing);
      annualSaveHandoff = event.detail.draft;
      document.getElementById("settings-annual-save").hidden = false;
      document.getElementById("settings-annual-status").value = "Draft; annual checks pending";
      document.getElementById("settings-annual-event-tab").value = existing?.eventMetricsSheetTab || "Event_Metrics_Public";
      const service = document.getElementById("settings-annual-service");
      const serviceUrl = config.annualSettingsSave?.url || "";
      if (/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(serviceUrl)) {
        setSafeHref(service, serviceUrl);
        service.hidden = false;
        document.getElementById("settings-annual-connection").textContent = "The authorized annual save service is connected. Google will independently verify this draft against the chapter’s configured annual rules.";
      } else {
        service.hidden = true;
        document.getElementById("settings-annual-connection").textContent = "The authorized annual save service is not connected yet. You can prepare the file; shared saving currently uses Edit shared settings.";
      }
      elements.settingsStatus.textContent = "Annual link draft ready for review, inactive and noncurrent. This only fills the form; it has not saved a preview or Google row. Google settings remain authoritative. Review public suitability before saving in Google, then Compare with Google. Form editor and annual folder links remain in the private handoff.";
      event.detail?.report?.();
    } catch (error) {
      event.detail?.report?.(`Cannot prepare Year Settings: ${error.message}`);
    }
  });

  document.addEventListener("transition:current-settings", () => openSettings(config.currentAcademicYear));
  function reviewedAnnualSettingsInput() {
    const goal = elements.settingsEngagementGoal;
    goal.setCustomValidity("");
    const value = Number(goal.value);
    if (!Number.isInteger(value) || value <= 0) {
      const message = "Enter a positive whole-number engagement goal.";
      goal.setCustomValidity(message);
      goal.reportValidity();
      throw new Error(message);
    }
    if (!buildAnnualSettingsInput) throw new Error("Open the new-year draft from the transition guide first.");
    const reviewed = { ...readSettingsForm(), engagementGoal: Number(elements.settingsEngagementGoal.value), attendanceSheetTab: elements.settingsAttendanceTab.value.trim(), budgetExportSheetTab: elements.settingsBudgetTab.value.trim() };
    return buildAnnualSettingsInput(annualSaveHandoff, reviewed, config, {
      statusNote: document.getElementById("settings-annual-status").value.trim(),
      eventMetricsTab: document.getElementById("settings-annual-event-tab").value.trim(),
    });
  }
  document.getElementById("settings-annual-service").addEventListener("click", (event) => {
    try {
      const url = buildAnnualTransferUrl(config.annualSettingsSave?.url || "", reviewedAnnualSettingsInput());
      if (!setSafeHref(event.currentTarget, url)) throw new Error("The annual save URL is invalid.");
      elements.settingsStatus.textContent = "Draft sent to the Google save page for review. Choose Verify with Google, then confirm the inactive save there.";
    } catch (error) { event.preventDefault(); elements.settingsStatus.textContent = error.message; }
  });
  document.getElementById("settings-download-annual").addEventListener("click", async () => {
    try {
      const input = reviewedAnnualSettingsInput();
      const url = URL.createObjectURL(new Blob([JSON.stringify(input, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `asme-${input.handoff.year}-google-save.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      elements.settingsStatus.textContent = "Google save file downloaded. Import it on the authorized annual save page to verify and save. Downloading does not save settings to Google.";
    } catch (error) { elements.settingsStatus.textContent = error.message; }
  });

  [elements.settingsClose, elements.settingsCancel].forEach((button) => {
    button.addEventListener("click", closeSettings);
  });

  elements.settingsNewYear.addEventListener("click", () => {
    let newYear = nextAcademicYear(
      elements.settingsYearKey.value || elements.academicYear.value,
    );
    while (newYear && yearSources[newYear]) {
      newYear = nextAcademicYear(newYear);
    }
    if (!newYear) {
      elements.settingsStatus.textContent =
        "Enter the current year in the format 2026-2027 first.";
      return;
    }

    const current = readSettingsForm();
    fillSettingsForm(
      newYear,
      {
        label: displayLabelForYear(newYear),
        attendanceSheetTab: "Leaderboard_Public",
        engagementGoal: current.engagementGoal,
        calendarUrl: current.calendarUrl,
        calendarIcalUrl: current.calendarIcalUrl,
        budgetTrackerUrl: "",
        budgetExportSheetUrl: "",
        budgetExportSheetTab: "Budget_Public",
        bankingUrl: current.bankingUrl,
        fundraisingUrl: current.fundraisingUrl,
        isActive: false,
        isCurrent: false,
      },
      true,
    );
  });

  elements.settingsVerify.addEventListener("click", verifySharedSettings);
  elements.settingsEngagementGoal.addEventListener("input", () => elements.settingsEngagementGoal.setCustomValidity(""));
  elements.settingsForm.addEventListener("input", invalidateSettingsReadback);
  elements.settingsForm.addEventListener("change", invalidateSettingsReadback);
  elements.settingsDialog.addEventListener("close", invalidateSettingsReadback);

  function applyYearPreview(sources, preferredYear) {
    if (!Object.values(sources).some((source) => source.isActive !== false)) {
      elements.settingsStatus.textContent = "Keep at least one academic year visible in this tab.";
      return;
    }
    saveYearSources(sources);
    yearSources = sources;
    populateYears(preferredYear);
    closeSettings();
    return loadDashboard(elements.academicYear.value);
  }

  elements.settingsDiscard.addEventListener("click", () => {
    const year = elements.settingsForm.dataset.originalYear;
    if (getYearSource(year)?.settingsProvenance !== "tab preview") return;
    const sources = { ...yearSources };
    if (sharedYearSources[year]) sources[year] = { ...sharedYearSources[year] };
    else delete sources[year];
    return applyYearPreview(sources, elements.academicYear.value);
  });

  elements.settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const settings = readSettingsForm();
    const validationMessage = validateSettings(settings);
    if (validationMessage) {
      elements.settingsStatus.textContent = validationMessage;
      return;
    }

    const originalYear = normalizeYearKey(
      elements.settingsForm.dataset.originalYear,
    );
    if (originalYear !== settings.yearKey && yearSources[settings.yearKey]) {
      elements.settingsStatus.textContent =
        "That academic year already exists. Select it from the dashboard to edit it.";
      return;
    }

    const sources = { ...yearSources };
    const { yearKey, ...source } = settings;
    if (originalYear && originalYear !== yearKey) {
      if (sharedYearSources[originalYear]) sources[originalYear] = { ...sharedYearSources[originalYear] };
      else delete sources[originalYear];
    }
    if (source.isActive === false) delete sources[yearKey];
    else sources[yearKey] = { ...source, settingsProvenance: "tab preview" };
    return applyYearPreview(sources, yearKey);
  });

  elements.accessForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = elements.accessForm.querySelector('[type="submit"]');
    if (submitButton.disabled) return;
    const waitMessage = (seconds) => ` Wait ${seconds} second${seconds === 1 ? "" : "s"} before trying again.`;
    const { failures, retryAt } = readAccessAttempts();
    const remaining = Math.ceil((retryAt - Date.now()) / 1000);
    if (remaining > 0) {
      elements.accessError.textContent = `Too many incorrect attempts.${waitMessage(remaining)}`;
      return;
    }

    elements.accessError.textContent = "";
    submitButton.disabled = true;
    submitButton.firstChild.textContent = "Checking access ";

    try {
      if (!(await verifyAccessPhrase(elements.password.value.trim(), config.access))) {
        const delay = recordAccessFailure(failures);
        elements.accessError.textContent =
          "That password does not match. Check capitalization and try again." + (delay ? waitMessage(delay) : "");
        elements.password.select();
        return;
      }
      sessionStorage.removeItem(accessAttemptsKey);
      await unlockDashboard();
      elements.password.value = "";
    } catch (error) {
      elements.accessError.textContent = error.message;
    } finally {
      submitButton.disabled = false;
      submitButton.firstChild.textContent = "Open dashboard ";
    }
  });

  elements.passwordToggle.addEventListener("click", () => {
    const showing = elements.password.type === "text";
    elements.password.type = showing ? "password" : "text";
    elements.passwordToggle.textContent = showing ? "Show" : "Hide";
    elements.passwordToggle.setAttribute(
      "aria-label",
      showing ? "Show password" : "Hide password",
    );
  });

  elements.lockDashboard.addEventListener("click", showGate);

  elements.academicYear.addEventListener("change", () => {
    loadDashboard(elements.academicYear.value);
  });

  elements.periodFilter.addEventListener("change", () => {
    selectedPeriod = elements.periodFilter.value;
    renderSelectedPeriod();
  });

  const prepareHubPrint = () => {
    if (document.body.classList.contains("transition-print")) return;
    const yearLabel =
      elements.academicYear.selectedOptions[0]?.textContent?.trim() ||
      elements.academicYear.value ||
      "Current year";
    const periodLabel =
      elements.periodFilter.selectedOptions[0]?.textContent?.trim() ||
      "Year to date";
    document.body.dataset.printMode = "full";
    document.title = `ASME Officer Hub - Complete report - ${yearLabel}`;
    if (elements.printReportMeta) {
      elements.printReportMeta.textContent = `${yearLabel} · ${periodLabel} · ${new Intl.DateTimeFormat(
        "en-US",
        { month: "short", day: "numeric", year: "numeric" },
      ).format(new Date())}`;
    }
    if (elements.healthySystems) {
      if (!elements.healthySystems.dataset.printWasOpen) {
        elements.healthySystems.dataset.printWasOpen = String(
          elements.healthySystems.open,
        );
      }
      elements.healthySystems.open = true;
    }
  };

  const cleanupHubPrint = () => {
    if (elements.healthySystems?.dataset.printWasOpen) {
      elements.healthySystems.open =
        elements.healthySystems.dataset.printWasOpen === "true";
      delete elements.healthySystems.dataset.printWasOpen;
    }
    delete document.body.dataset.printMode;
    document.title = defaultDocumentTitle;
  };

  window.addEventListener("beforeprint", prepareHubPrint);
  window.addEventListener("afterprint", () => {
    cleanupHubPrint();
  });

  if (elements.printHubButton) {
    elements.printHubButton.addEventListener("click", () => {
      prepareHubPrint();
      window.print();
    });
  }

  [
    elements.themeToggle,
    elements.sidebarThemeToggle,
    elements.gateThemeToggle,
  ].forEach((button) => {
    if (!button) return;
    button.addEventListener("click", () => {
      const nextTheme =
        document.body.dataset.theme === "dark" ? "light" : "dark";
      localStorage.setItem(themeStorageKey, nextTheme);
      applyTheme(nextTheme);
    });
  });

  elements.sidebarCollapse.addEventListener("click", () => {
    const nextCollapsed = !document.body.classList.contains(
      "sidebar-collapsed",
    );
    localStorage.setItem(sidebarStorageKey, String(nextCollapsed));
    applySidebarState(nextCollapsed);
  });

  window.addEventListener("resize", () => {
    applySidebarState(localStorage.getItem(sidebarStorageKey) === "true");
  });

  elements.mobileMenuButton.addEventListener("click", () => {
    const opening = !document.body.classList.contains("nav-open");
    setMobileNavigation(opening);
    if (opening) document.getElementById("sidebar-close")?.focus();
  });

  document.getElementById("sidebar-close")?.addEventListener("click", () => {
    setMobileNavigation(false);
    elements.mobileMenuButton.focus();
  });

  if (elements.searchButton) {
    elements.searchButton.addEventListener("click", openHubSearch);
  }
  if (elements.searchClose) {
    elements.searchClose.addEventListener("click", closeHubSearch);
  }
  if (elements.searchInput) {
    elements.searchInput.addEventListener("input", () => {
      renderHubSearchResults(elements.searchInput.value);
    });
    elements.searchInput.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || !["Enter", "ArrowDown"].includes(event.key)) return;
      const first = elements.searchResults?.querySelector(".hub-search-result");
      if (!first) return;
      event.preventDefault();
      first.focus();
    });
  }
  [elements.officerRole, elements.sidebarOfficerRole].forEach((select) => {
    if (!select) return;
    select.addEventListener("change", () => {
      applyOfficerRole(select.value);
      if (select === elements.sidebarOfficerRole) setMobileNavigation(false);
    });
  });
  if (elements.resourceFilter) {
    elements.resourceFilter.addEventListener("change", () => {
      renderResources(activeResources);
    });
  }
  if (elements.resourceSearch) {
    elements.resourceSearch.addEventListener("input", () => {
      renderResources(activeResources);
    });
  }
  elements.managePriorities?.addEventListener("click", () => {
    populatePriorityResources();
    renderPriorityManager();
    resetPriorityForm();
    openDialog(elements.prioritiesDialog, elements.priorityTitle);
  });
  elements.prioritiesClose?.addEventListener("click", () => closeDialog(elements.prioritiesDialog));
  elements.priorityCancel?.addEventListener("click", resetPriorityForm);
  elements.priorityForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!elements.priorityForm.reportValidity()) return;
    const items = loadPersonalPriorities();
    const id = elements.priorityId.value || newBrowserId("priority");
    const resourceOption = elements.priorityResource.selectedOptions[0];
    const next = {
      id,
      title: elements.priorityTitle.value.trim(),
      dueDate: elements.priorityDue.value,
      role: elements.priorityRole.value,
      resourceUrl: elements.priorityResource.value,
      resourceTitle: elements.priorityResource.value ? resourceOption?.textContent || "" : "",
      completed: items.find((item) => item.id === id)?.completed || false,
      createdAt: items.find((item) => item.id === id)?.createdAt || new Date().toISOString(),
    };
    const existingIndex = items.findIndex((item) => item.id === id);
    if (existingIndex >= 0) items[existingIndex] = next;
    else items.push(next);
    savePersonalPriorities(items);
    resetPriorityForm();
    renderPriorityManager();
    renderPersonalPrioritySummary();
  });

  elements.manageCustomLinks?.addEventListener("click", () => {
    renderCustomLinkManager();
    resetCustomLinkForm();
    openDialog(elements.customLinksDialog, elements.customLinkTitle);
  });
  elements.customLinksClose?.addEventListener("click", () => closeDialog(elements.customLinksDialog));
  elements.customLinkCancel?.addEventListener("click", resetCustomLinkForm);
  elements.customLinkForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!elements.customLinkForm.reportValidity()) return;
    const links = loadCustomLinks();
    const id = elements.customLinkId.value || newBrowserId("link");
    const roles = [...elements.customLinkRoles.querySelectorAll("input:checked")].map((input) => input.value);
    if (!roles.length) {
      elements.customLinkError.textContent = "Choose at least one role.";
      return;
    }
    const normalized = normalizeCustomLink({
      id,
      title: elements.customLinkTitle.value,
      url: elements.customLinkUrl.value,
      description: elements.customLinkDescription.value,
      category: elements.customLinkCategory.value,
      roles,
      pinned: elements.customLinkPin.checked,
      order: links.findIndex((item) => item.id === id),
    });
    if (!normalized) {
      elements.customLinkError.textContent = "Enter a valid http or https web address.";
      return;
    }
    const duplicate = links.find((item) => item.url === normalized.url && item.id !== id);
    if (duplicate) {
      elements.customLinkError.textContent = `That address is already saved as “${duplicate.title}.”`;
      return;
    }
    const existingIndex = links.findIndex((item) => item.id === id);
    if (existingIndex >= 0) links[existingIndex] = normalized;
    else links.push(normalized);
    saveCustomLinks(links);
    resetCustomLinkForm();
    renderCustomLinkManager();
    refreshPersonalizedResources();
  });
  elements.customLinksExport?.addEventListener("click", () => {
    const payload = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), links: loadCustomLinks() }, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
    const download = document.createElement("a");
    download.href = url;
    download.download = "asme-officer-links.json";
    download.click();
    URL.revokeObjectURL(url);
  });
  elements.customLinksImport?.addEventListener("change", async () => {
    const file = elements.customLinksImport.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const rawLinks = Array.isArray(payload) ? payload : payload.links;
      if (!Array.isArray(rawLinks)) throw new Error("No links list found.");
      const imported = rawLinks.map(normalizeCustomLink).filter(Boolean);
      if (!imported.length && rawLinks.length) throw new Error("No valid http or https links found.");
      saveCustomLinks(imported);
      resetCustomLinkForm();
      renderCustomLinkManager();
      refreshPersonalizedResources();
    } catch (error) {
      elements.customLinkError.textContent = `Could not import this file: ${error.message}`;
    } finally {
      elements.customLinksImport.value = "";
    }
  });
  elements.customLinksReset?.addEventListener("click", () => {
    if (!window.confirm("Remove every browser-only officer link from this device?")) return;
    localStorage.removeItem(customLinksStorageKey);
    resetCustomLinkForm();
    renderCustomLinkManager();
    refreshPersonalizedResources();
  });

  elements.meetingModeButton?.addEventListener("click", () => setMeetingMode(true));
  document.getElementById("topbar-meeting-button")?.addEventListener("click", () => setMeetingMode(true));
  elements.meetingExit?.addEventListener("click", () => setMeetingMode(false));
  elements.meetingPrint?.addEventListener("click", () => {
    prepareHubPrint();
    window.print();
  });

  document.addEventListener("click", (event) => {
    if (
      document.body.classList.contains("nav-open") &&
      !elements.mobileMenuButton.contains(event.target) &&
      !document.getElementById("sidebar").contains(event.target)
    ) {
      setMobileNavigation(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openHubSearch();
      return;
    }
    if (
      event.key === "Escape" &&
      document.body.classList.contains("nav-open")
    ) {
      setMobileNavigation(false);
      elements.mobileMenuButton.focus();
    }
  });

  async function initialize() {
    // Decide from local session state before any remote settings/resource waits.
    // The initial HTML keeps sign-in hidden behind a neutral loading screen.
    if (!isUnlocked()) showGate();
    populateOfficerRoles();
    populatePersonalRoleControls();
    applyOfficerRole(localStorage.getItem(roleStorageKey) || "all", {
      persist: false,
    });

    const savedTheme = localStorage.getItem(themeStorageKey);
    const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)")
      .matches
      ? "dark"
      : "light";
    applyTheme(savedTheme || preferredTheme);

    sharedSettingsReady = loadSharedYearSources();
    await sharedSettingsReady;
    // Links refresh in place; a slow links sheet must not hold up the dashboard.
    void refreshSharedResources();
    document.dispatchEvent(new Event("transition:year-updated"));

    const sharedSettingsUrl =
      config.sharedSettings && config.sharedSettings.editUrl;
    [elements.settingsSharedLink, elements.settingsSharedAction].forEach(
      (link) => {
        if (link) setSafeHref(link, sharedSettingsUrl);
      },
    );


    populateYears();
    setupNavigation();
    applySidebarState(localStorage.getItem(sidebarStorageKey) === "true");

    if (isUnlocked()) {
      elements.gate.hidden = true;
      elements.appShell.hidden = false;
      await loadDashboard(elements.academicYear.value);
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      const hashTarget = window.location.hash
        ? document.getElementById(window.location.hash.slice(1))
        : null;
      if (hashTarget) {
        setActiveMobileSection(hashTarget.id);
        hashTarget.scrollIntoView({ behavior: "auto", block: "start" });
      }
      refreshNavigation();
    } else if (elements.gate.hidden) {
      showGate();
    }
  }

  document.getElementById("shared-resources-refresh")?.addEventListener("click", refreshSharedResources);

  // Runs when an officer comes back to an open tab: end an expired session, or
  // refresh old numbers. An open dialog may hold unsaved work, so leave it alone.
  function resumeDashboard() {
    if (document.visibilityState !== "visible" || elements.appShell.hidden) return;
    if (document.querySelector("dialog[open]")) return;
    if (!isUnlocked()) {
      showGate();
      return;
    }
    if (dashboardLoadController || Date.now() - dashboardLoadedAt < dashboardRefreshAfterMs) return;
    void refreshSharedResources();
    void loadDashboard(elements.academicYear.value, { quiet: true });
  }
  document.addEventListener("visibilitychange", resumeDashboard);
  window.addEventListener("focus", resumeDashboard);

  initialize();
})();
