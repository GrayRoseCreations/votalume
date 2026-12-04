/**
 * VOTALUME — Index Page Controller
 * Initializes homepage stats strip, state/district delegation finder,
 * featured lawmakers, and recent landmark roll calls.
 */

document.addEventListener("DOMContentLoaded", async () => {
  VotalumeUI.initCommon();
  VotalumeAuth.init();
  await VotalumeData.initCoreData();
  await VotalumeData.loadVoteLogsIfNeeded();

  initStatsStrip();
  const delegationFinder = VotalumeDelegationFinder.init("home-delegation-finder");
  window.addEventListener("votalume:data-refreshed", async () => {
    initStatsStrip();
    await delegationFinder?.refresh();
    await renderFeaturedLawmakers();
    await renderFeaturedBills();
  });
  await renderFeaturedLawmakers();
  await renderFeaturedBills();
});

function initStatsStrip() {
  const meta = VotalumeData.getStore().Site_Metadata || {};
  const stats = VotalumeData.getCoverageStats();
  const activeSessionEl = document.getElementById("stat-active-session");
  const billsCountEl = document.getElementById("stat-bills-count");
  const votesCountEl = document.getElementById("stat-votes-count");
  const backfillEl = document.getElementById("stat-backfill-progress");

  if (activeSessionEl) {
    activeSessionEl.textContent = meta.Active_Congress?.split(" ")[0] || "119th";
  }
  if (billsCountEl) {
    billsCountEl.textContent = stats.billCount.toLocaleString();
  }
  if (votesCountEl) {
    votesCountEl.textContent = stats.rollCallCount.toLocaleString();
  }
  if (backfillEl) {
    backfillEl.textContent = `${stats.backfillPercent.toFixed(1)}%`;
  }
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };
  setText("stat-bills-detail", `${stats.policyBillCount.toLocaleString()} policy bills`);
  setText("stat-votes-detail", `${stats.proceduralNominationVoteCount.toLocaleString()} procedural / nomination votes`);
  setText("stat-backfill-detail", `${stats.completedChunks.toLocaleString()} complete; ${stats.remainingChunks.toLocaleString()} chunks remaining`);
  setText("coverage-date-range", `${stats.firstVoteDate} to ${stats.lastVoteDate}`);
  setText("coverage-archive-target", `vs. ${stats.archiveTarget}`);
  setText("coverage-vote-count", stats.rollCallCount.toLocaleString());
  setText("coverage-vote-breakdown", `${stats.policyBillCount.toLocaleString()} policy bills (${stats.policyVoteCount.toLocaleString()} roll calls); ${stats.proceduralNominationVoteCount.toLocaleString()} procedural / nomination votes; ${stats.otherVoteCount.toLocaleString()} consensus / other votes`);
  setText("coverage-last-updated", formatMetadataTimestamp(meta.Last_Updated_Timestamp || stats.lastUpdated));
  setText("top-data-status", VotalumeData.isCached() ? "Showing cached data" : "Live civic data loaded");
}

function formatMetadataTimestamp(value) {
  if (!value || value === "Not available") return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    });
}

async function renderFeaturedLawmakers() {
  const container = document.getElementById("featured-lawmakers-grid");
  if (!container) return;

  // Highlight key continuous career members
  const featuredIds = ["B001299", "S001150", "S001208", "M001184"];
  const profiles = await Promise.all(featuredIds.map((id) => VotalumeData.getUnifiedMemberProfile(id)));

  container.innerHTML = "";
  profiles.filter(Boolean).forEach((p) => {
    const card = document.createElement("div");
    card.className = "member-card";
    const partyBadge = p.party === "Democratic" ? "badge-dem" : p.party === "Republican" ? "badge-rep" : "badge-ind";

    card.innerHTML = `
      <div class="member-card-top">
        <div class="member-portrait-wrapper">
          <img src="${p.photoUrl}" alt="${VotalumeUI.escapeHtml(p.name)}" class="member-portrait" onerror="VotalumeUI.handlePortraitError(this)" />
        </div>
        <div class="member-card-info">
          <h3><a href="member.html?id=${p.memberId}">${VotalumeUI.escapeHtml(p.name)}</a></h3>
          <div style="font-size:0.775rem;color:var(--color-civic-navy);font-weight:600;margin-top:0.15rem;">
            ${p.isChamberSwitcher ? '<span class="plain-label-stack"><span class="plain-label-main">Served in House & Senate</span><small class="plain-label-subtitle">Cross-Chamber Career Record</small></span>' : VotalumeUI.escapeHtml(p.careerTitle)}
            ${p.isChamberSwitcher ? `<small class="plain-label-subtitle">${VotalumeUI.escapeHtml(p.careerTitle)}</small>` : ""}
          </div>
          <div style="margin-top: 0.35rem; display: flex; gap: 0.35rem; flex-wrap: wrap;">
            <span class="badge ${partyBadge}">${p.party}</span>
            ${p.isChamberSwitcher ? '<span class="badge badge-crossover">Unified Multi-Chamber</span>' : ''}
          </div>
        </div>
      </div>

      <div class="member-metrics-mini">
        <div class="metric-mini-item">
          <span class="stat-label">Regular Attendance</span>
          <span class="metric-mini-val">${p.regularAttendancePct}</span>
        </div>
        <div class="metric-mini-item">
          <span class="plain-label-stack"><span class="plain-label-main">Voted Across the Aisle</span><small class="plain-label-subtitle">Bipartisan Crossover Rate</small></span>
          <span class="metric-mini-val" style="color: var(--color-crossover);">${p.crossoverVotePct}</span>
        </div>
      </div>
      ${VotalumeUI.renderMemberAccountability(p)}

      <div style="margin-top: auto; padding-top: 0.5rem;">
        <a href="member.html?id=${p.memberId}" class="btn btn-secondary btn-sm" style="width: 100%;">View Full Profile →</a>
      </div>
    `;
    container.appendChild(card);
  });
}

async function renderFeaturedBills() {
  const container = document.getElementById("featured-bills-grid");
  if (!container) return;

  const bills = await VotalumeData.getAllBills();
  const featuredBills = bills.slice(0, 3);
  const voteCounts = await Promise.all(featuredBills.map((bill) => VotalumeData.getVoteCountsForBill(bill.Roll_Call_ID)));
  container.innerHTML = featuredBills.map((b, index) => {
    const card = document.createElement("div");
    card.className = "card";
    const billUrl = `bill.html?id=${encodeURIComponent(b.Roll_Call_ID || "")}`;
    const officialUrl = /^https?:\/\//i.test(String(b.Official_Bill_Link || "")) ? b.Official_Bill_Link : "";
    card.innerHTML = `
      <div class="card-header"><div>
        <span class="badge badge-gold" style="margin-bottom:0.35rem;">${VotalumeUI.escapeHtml(b.Chamber || "Congress")}</span>
        <h3 class="card-title" style="font-size:1.15rem;"><a href="${billUrl}">${VotalumeUI.escapeHtml(b.Plain_English_Title || b.Bill_Number || "Bill details")}</a></h3>
        <div class="card-subtitle">${VotalumeUI.escapeHtml([b.Bill_Number, b.Roll_Call_ID, b.Vote_Category].filter(Boolean).join(" • "))}</div>
      </div></div>
      <p style="font-size:0.9rem;color:var(--color-text-secondary);margin:0.65rem 0;">${VotalumeUI.escapeHtml(b.Why_It_Matters || "")}</p>
      ${VotalumeUI.renderBillCardDetails(b, voteCounts[index])}
      <a href="${billUrl}" class="btn btn-primary btn-sm">See Lawmaker Votes</a>
      ${officialUrl ? `<a href="${VotalumeUI.escapeHtml(officialUrl)}" class="btn btn-secondary btn-sm" target="_blank" rel="noopener">Official Record ↗</a>` : ""}
      ${VotalumeUI.renderOfficialRollCallLink(b)}
    `;
    return card.outerHTML;
  }).join("");
}
