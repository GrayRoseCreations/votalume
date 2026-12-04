const VotalumeSchedulePage = (function() {
  const fallbackTimes = [
    ["12:00 AM EST", "Overnight source check", "Check public vote and bill records for updates."],
    ["2:00 AM EST", "House roll-call intake", "Review available roll-call records from the House Clerk."],
    ["4:00 AM EST", "Senate record check", "Review available U.S. Senate vote and bill records."],
    ["6:00 AM EST", "Bill text review", "Prepare plain-English summaries from available bill text."],
    ["8:00 AM EST", "Perspective and topic review", "Check balanced arguments and household topic tags when available."],
    ["10:00 AM EST", "State data check", "Review state bill and governor-action records as coverage allows."],
    ["12:00 PM EST", "Source-link quality check", "Check that public records point to official sources."],
    ["3:00 PM EST", "Data consistency review", "Review records for missing or inconsistent fields."],
    ["6:00 PM EST", "Community report review", "Review user-submitted problem reports and suggestions."],
    ["9:00 PM EST", "Daily progress refresh", "Update public progress counts when new work is recorded."]
  ].map(([time, title, description], index) => ({
    Section: "DAILY_CADENCE",
    Sort_Order: index + 1,
    Time_Or_Tier: time,
    Task_Title: title,
    Description: description,
    Target_Scope: "Example window"
  }));

  const fallbackRoadmap = [
    {
      Section: "ROADMAP",
      Sort_Order: 1,
      Task_Title: "Finish the 848-bill plain-English baseline",
      Description: "Complete the planned plain-English baseline for 848 bills.",
      Target_Scope: "Federal bills"
    },
    {
      Section: "ROADMAP",
      Sort_Order: 2,
      Task_Title: "Expand the Ohio pilot",
      Description: "Broaden coverage of Ohio state bills, legislators, and governor actions.",
      Target_Scope: "Ohio"
    },
    {
      Section: "ROADMAP",
      Sort_Order: 3,
      Task_Title: "Onboard the next 10 high-population states",
      Description: "Add state coverage in planned phases, based on available data and capacity.",
      Target_Scope: "State legislatures"
    },
    {
      Section: "ROADMAP",
      Sort_Order: 4,
      Task_Title: "Launch full-ballot scorecards across all 50 states",
      Description: "Build unified ZIP-code scorecards that cover the full ballot in every state.",
      Target_Scope: "All 50 states"
    }
  ];

  function normalizeKey(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function getValue(row, field) {
    const target = normalizeKey(field);
    const key = Object.keys(row || {}).find((candidate) => normalizeKey(candidate) === target);
    const value = key ? row[key] : "";
    return value == null ? "" : String(value).trim();
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function sortRows(rows) {
    return rows.map((row, index) => ({ row, index })).sort((left, right) => {
      const leftOrder = Number(getValue(left.row, "Sort_Order"));
      const rightOrder = Number(getValue(right.row, "Sort_Order"));
      const safeLeft = getValue(left.row, "Sort_Order") && Number.isFinite(leftOrder) ? leftOrder : Number.MAX_SAFE_INTEGER;
      const safeRight = getValue(right.row, "Sort_Order") && Number.isFinite(rightOrder) ? rightOrder : Number.MAX_SAFE_INTEGER;
      return safeLeft - safeRight || left.index - right.index;
    }).map(({ row }) => row);
  }

  function getSection(rows, section) {
    return sortRows(rows.filter((row) => getValue(row, "Section").toUpperCase() === section));
  }

  function parseCount(value) {
    const cleaned = String(value || "").replace(/,/g, "").trim();
    if (!cleaned) return null;
    const number = Number(cleaned);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function parsePercent(value) {
    const cleaned = String(value || "").replace(/,/g, "").replace(/%/g, "").trim();
    if (!cleaned) return null;
    const number = Number(cleaned);
    return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : null;
  }

  function formatCount(value) {
    const count = parseCount(value);
    return count == null ? "" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(count);
  }

  function getProgress(row) {
    const directPercent = parsePercent(getValue(row, "Pct_Complete"));
    if (directPercent != null) return directPercent;
    const completed = parseCount(getValue(row, "Completed_Count"));
    const total = parseCount(getValue(row, "Total_Count"));
    return completed != null && total > 0 ? Math.min(100, (completed / total) * 100) : null;
  }

  function progressMarkup(row, label) {
    const progress = getProgress(row);
    if (progress == null) return '<p class="schedule-no-progress">Progress not reported</p>';
    return `<div class="schedule-progress"><progress max="100" value="${progress.toFixed(1)}" aria-label="${escapeHtml(label)}: ${Math.round(progress)} percent complete"></progress><span>${Math.round(progress)}% complete</span></div>`;
  }

  function countSummary(row) {
    const completed = formatCount(getValue(row, "Completed_Count"));
    const total = formatCount(getValue(row, "Total_Count"));
    let remaining = formatCount(getValue(row, "Remaining_Count"));
    if (!remaining) {
      const completedValue = parseCount(getValue(row, "Completed_Count"));
      const totalValue = parseCount(getValue(row, "Total_Count"));
      if (completedValue != null && totalValue != null) {
        remaining = formatCount(Math.max(0, totalValue - completedValue));
      }
    }
    if (completed && total) {
      return `${completed} of ${total} complete${remaining ? ` · ${remaining} remaining` : ""}`;
    }
    if (completed && remaining) return `${completed} complete · ${remaining} remaining`;
    if (completed) return `${completed} complete`;
    if (total) return `${total} total`;
    return "";
  }

  function dateMarkup(row) {
    const date = getValue(row, "Est_Completion_Date");
    return date ? `<p class="schedule-estimate"><strong>Estimated completion:</strong> ${escapeHtml(date)}</p>` : "";
  }

  function emptyMarkup(message) {
    return `<p class="schedule-empty-state">${escapeHtml(message)}</p>`;
  }

  function renderMetrics(rows) {
    const container = document.getElementById("schedule-metrics");
    const items = getSection(rows, "LIVE_METRICS");
    if (!items.length) {
      container.innerHTML = emptyMarkup("Live progress metrics will appear here when the schedule feed publishes them.");
      return;
    }
    container.innerHTML = items.map((row) => {
      const title = getValue(row, "Task_Title") || getValue(row, "Time_Or_Tier") || "Progress update";
      const description = getValue(row, "Description");
      const scope = getValue(row, "Target_Scope");
      const summary = countSummary(row);
      return `<article class="card schedule-metric-card">
        <h3>${escapeHtml(title)}</h3>
        ${scope ? `<p class="schedule-scope">${escapeHtml(scope)}</p>` : ""}
        ${description ? `<p>${escapeHtml(description)}</p>` : ""}
        ${summary ? `<p class="schedule-count-summary">${escapeHtml(summary)}</p>` : ""}
        ${progressMarkup(row, title)}
        ${dateMarkup(row)}
      </article>`;
    }).join("");
  }

  function statusClass(status) {
    const classes = {
      "active": "schedule-status-active",
      "in progress": "schedule-status-progress",
      "queued next": "schedule-status-next",
      "queued": "schedule-status-queued",
      "pilot active": "schedule-status-pilot"
    };
    return classes[String(status || "").trim().toLowerCase()] || "schedule-status-neutral";
  }

  function renderQueue(rows) {
    const container = document.getElementById("schedule-priority-queue");
    const items = getSection(rows, "PRIORITY_QUEUE");
    if (!items.length) {
      container.innerHTML = emptyMarkup("The live priority queue is not available yet.");
      return;
    }
    container.innerHTML = items.map((row) => {
      const title = getValue(row, "Task_Title") || getValue(row, "Time_Or_Tier") || "Scheduled work item";
      const range = getValue(row, "Time_Or_Tier");
      const description = getValue(row, "Description");
      const scope = getValue(row, "Target_Scope");
      const status = getValue(row, "Status");
      const summary = countSummary(row);
      return `<li class="schedule-queue-item">
        <article class="card schedule-queue-card">
          <div class="schedule-queue-heading">
            <div>
              <h3>${escapeHtml(title)}</h3>
              ${range && range !== title ? `<p class="schedule-range">${escapeHtml(range)}</p>` : ""}
            </div>
            ${status ? `<span class="badge ${statusClass(status)}">${escapeHtml(status)}</span>` : ""}
          </div>
          ${scope ? `<p class="schedule-scope">${escapeHtml(scope)}</p>` : ""}
          ${description ? `<p>${escapeHtml(description)}</p>` : ""}
          ${summary ? `<p class="schedule-count-summary">${escapeHtml(summary)}</p>` : ""}
          ${progressMarkup(row, title)}
          ${dateMarkup(row)}
        </article>
      </li>`;
    }).join("");
  }

  function renderCadence(rows, hasLiveEntries) {
    const container = document.getElementById("schedule-daily-cadence");
    const note = document.getElementById("schedule-cadence-note");
    const items = getSection(rows, "DAILY_CADENCE");
    const visibleItems = items.length ? items : fallbackTimes;
    note.textContent = items.length
      ? "These update windows and tasks come from the live schedule feed."
      : "Illustrative fallback windows are shown because no daily cadence rows are available. Confirmed windows appear here when the live schedule feed is available.";
    if (!items.length && hasLiveEntries) note.textContent = "The live feed has no daily cadence rows yet; the illustrative fallback windows below are not a confirmed schedule.";
    container.innerHTML = visibleItems.map((row) => {
      const time = getValue(row, "Time_Or_Tier") || "Update window";
      const title = getValue(row, "Task_Title") || "Scheduled update";
      const scope = getValue(row, "Target_Scope");
      const description = getValue(row, "Description");
      return `<article class="schedule-cadence-item">
        <time class="schedule-cadence-time">${escapeHtml(time)}</time>
        <div class="schedule-cadence-content">
          <h3>${escapeHtml(title)}</h3>
          ${scope ? `<p class="schedule-scope">${escapeHtml(scope)}</p>` : ""}
          ${description ? `<p>${escapeHtml(description)}</p>` : ""}
        </div>
      </article>`;
    }).join("");
  }

  function renderRoadmap(rows) {
    const container = document.getElementById("schedule-roadmap");
    const items = getSection(rows, "ROADMAP");
    const visibleItems = items.length ? items : fallbackRoadmap;
    const note = document.getElementById("schedule-roadmap-note");
    note.textContent = items.length
      ? "Milestones listed from the live schedule feed."
      : "Fallback milestones are shown while live roadmap rows are unavailable.";
    container.innerHTML = visibleItems.map((row) => {
      const title = getValue(row, "Task_Title") || "Upcoming milestone";
      const scope = getValue(row, "Target_Scope");
      const description = getValue(row, "Description");
      const status = getValue(row, "Status");
      return `<li class="schedule-roadmap-item">
        <article class="card schedule-roadmap-card">
          <div class="schedule-queue-heading">
            <h3>${escapeHtml(title)}</h3>
            ${status ? `<span class="badge ${statusClass(status)}">${escapeHtml(status)}</span>` : ""}
          </div>
          ${scope ? `<p class="schedule-scope">${escapeHtml(scope)}</p>` : ""}
          ${description ? `<p>${escapeHtml(description)}</p>` : ""}
          ${dateMarkup(row)}
        </article>
      </li>`;
    }).join("");
  }

  function renderLastUpdated(rows) {
    const badge = document.getElementById("schedule-last-updated");
    const timestamp = rows.map((row) => getValue(row, "Last_Updated_EST")).find(Boolean);
    badge.textContent = timestamp ? `Last Updated: ${timestamp}` : "Last Updated: Not provided";
  }

  function render(rows, hasError) {
    const scheduleRows = Array.isArray(rows) ? rows : [];
    renderLastUpdated(scheduleRows);
    renderMetrics(scheduleRows);
    renderQueue(scheduleRows);
    renderCadence(scheduleRows, scheduleRows.length > 0);
    renderRoadmap(scheduleRows);

    const notice = document.getElementById("schedule-feed-notice");
    if (hasError) {
      notice.textContent = "The live schedule sheet could not be reached. Progress and queue data are unavailable; the daily windows and roadmap shown are clearly marked fallbacks.";
      notice.hidden = false;
    } else {
      notice.hidden = true;
      notice.textContent = "";
    }
  }

  async function loadSchedule() {
    const status = document.getElementById("schedule-refresh-status");
    try {
      const rows = await window.VotalumeData.loadTab("UPDATE_SCHEDULE_LIVE", false, false, "federal");
      const tabStatus = window.VotalumeData.getTabStatus("UPDATE_SCHEDULE_LIVE", "federal");
      render(rows, tabStatus.hasError);
    } catch (error) {
      console.error("[VotalumeSchedule] Could not load the update schedule.", error);
      render([], true);
      status.textContent = "The schedule could not be loaded. Please try refreshing.";
    }
  }

  async function refreshSchedule() {
    const button = document.getElementById("schedule-refresh-button");
    const status = document.getElementById("schedule-refresh-status");
    button.disabled = true;
    status.textContent = "Refreshing schedule data…";
    try {
      const result = await window.VotalumeData.refreshTab("UPDATE_SCHEDULE_LIVE", "federal");
      render(result.data, !result.isLive);
      status.textContent = result.isLive
        ? result.data.length ? "Schedule feed refreshed." : "Schedule feed refreshed, but no rows are available."
        : "Live schedule unavailable; showing available fallback data.";
    } catch (error) {
      console.error("[VotalumeSchedule] Could not refresh the update schedule.", error);
      status.textContent = "Could not refresh the schedule. Please try again.";
    } finally {
      button.disabled = false;
    }
  }

  function init() {
    if (window.VotalumeUI?.initCommon) window.VotalumeUI.initCommon();
    document.getElementById("schedule-refresh-button").addEventListener("click", refreshSchedule);
    loadSchedule();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { init, loadSchedule, refreshSchedule };
})();
