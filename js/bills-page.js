/**
 * VOTALUME — Bills & Roll Calls Directory Controller
 */

document.addEventListener("DOMContentLoaded", async () => {
  VotalumeUI.initCommon();
  VotalumeAuth.init();
  await VotalumeData.initCoreData();

  setupFilterListeners();
  window.addEventListener("votalume:data-refreshed", () => {
    renderBills();
    renderGovernorActions();
  });
  renderBills();
  renderGovernorActions();
});

let allBills = [];

function getOfficialBillUrl(bill, requireGov = false) {
  const rawUrl = String(bill?.Official_Bill_Link || bill?.Official_Bill_URL || bill?.Congress_Gov_URL || "").trim();
  try {
    const url = new URL(rawUrl);
    if (!["http:", "https:"].includes(url.protocol) || (requireGov && !/(^|\.)gov$/i.test(url.hostname))) return "";
    return url.href;
  } catch (error) {
    return "";
  }
}

function setupFilterListeners() {
  const searchInput = document.getElementById("bill-search-input");
  const chamberSelect = document.getElementById("bill-chamber-select");
  const quarterSelect = document.getElementById("bill-quarter-select");
  const categorySelect = document.getElementById("bill-category-select");
  const topicSelect = document.getElementById("bill-topic-select");
  const tagSelect = document.getElementById("bill-tag-select");
  const outcomeSelect = document.getElementById("bill-outcome-select");
  const specialSelect = document.getElementById("bill-special-select");
  const resetBtn = document.getElementById("btn-reset-bill-filters");
  const kitchenFilter = document.getElementById("kitchen-table-filter");

  [searchInput, chamberSelect, quarterSelect, categorySelect, topicSelect, tagSelect, outcomeSelect, specialSelect].forEach((el) => {
    el?.addEventListener("input", renderBills);
    el?.addEventListener("change", renderBills);
  });
  kitchenFilter?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-kitchen-tag]");
    if (!button) return;
    kitchenFilter.querySelectorAll("[data-kitchen-tag]").forEach((pill) => {
      const active = pill === button;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-pressed", String(active));
    });
    renderBills();
  });

  resetBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    if (chamberSelect) chamberSelect.value = "ALL";
    if (quarterSelect) quarterSelect.value = "ALL";
    if (categorySelect) categorySelect.value = "ALL";
    if (topicSelect) topicSelect.value = "ALL";
    if (tagSelect) tagSelect.value = "ALL";
    if (outcomeSelect) outcomeSelect.value = "ALL";
    if (specialSelect) specialSelect.value = "ALL";
    const allKitchenPill = kitchenFilter?.querySelector('[data-kitchen-tag="ALL"]');
    if (allKitchenPill) {
      kitchenFilter.querySelectorAll("[data-kitchen-tag]").forEach((pill) => {
        const active = pill === allKitchenPill;
        pill.classList.toggle("is-active", active);
        pill.setAttribute("aria-pressed", String(active));
      });
    }
    renderBills();
  });
}

async function renderBills() {
  const jurisdiction = VotalumeData.getActiveJurisdiction();
  const pageTitle = document.querySelector(".main-content h1");
  if (pageTitle) pageTitle.textContent = jurisdiction.type === "state"
    ? `${jurisdiction.label.split(" (")[0]} Bills & Actions`
    : "Bills & Recorded Roll Calls";
  const pageIntro = pageTitle?.nextElementSibling;
  if (pageIntro) pageIntro.textContent = jurisdiction.type === "state"
    ? "Explore state bills, plain-English vote summaries, governor status, and official Ohio legislative sources."
    : "Filter major legislative enactments, omnibus spending bills, procedural cloture votes, and nominations. Each record links directly to official Congressional records and comprehensive neutral impact analyses.";
  const bills = await VotalumeData.getAllBills();
  await VotalumeData.loadVoteLogsIfNeeded();
  if (jurisdiction.type !== "state") await VotalumeData.loadAccountabilityExtras();
  const accountabilityExtras = jurisdiction.type === "state" ? [] : VotalumeData.getStore().Accountability_Extras || [];
  allBills = bills.map((bill) => ({
    ...bill,
    Tags: VotalumeData.getTagsForRollCall(bill.Roll_Call_ID).join("; "),
    Topic_Plain_English: String(bill.Topic_Plain_English || "").trim() || "General Legislation"
  }));
  populateTopicFilter(allBills);
  populateIssueTagFilter(allBills);
  const requestedTag = new URLSearchParams(window.location.search).get("tag");
  const tagSelect = document.getElementById("bill-tag-select");
  if (requestedTag && tagSelect && tagSelect.value === "ALL" &&
      [...tagSelect.options].some((option) => option.value === requestedTag)) {
    tagSelect.value = requestedTag;
  }

  const searchQuery = (document.getElementById("bill-search-input")?.value || "").toLowerCase().trim();
  const chamberVal = document.getElementById("bill-chamber-select")?.value || "ALL";
  const quarterVal = document.getElementById("bill-quarter-select")?.value || "ALL";
  const categoryVal = document.getElementById("bill-category-select")?.value || "ALL";
  const topicVal = document.getElementById("bill-topic-select")?.value || "ALL";
  const tagVal = document.getElementById("bill-tag-select")?.value || "ALL";
  const outcomeVal = document.getElementById("bill-outcome-select")?.value || "ALL";
  const specialVal = document.getElementById("bill-special-select")?.value || "ALL";
  const kitchenTag = document.querySelector("#kitchen-table-filter .is-active")?.dataset.kitchenTag || "ALL";

  const container = document.getElementById("bills-grid");
  const countBadge = document.getElementById("bills-count-badge");
  const emptyState = document.getElementById("empty-bills-state");

  if (!container) return;

  const filtered = allBills.filter((b) => {
    if (!b || typeof b !== "object") return false;
    if (searchQuery) {
      const match = `${b.Plain_English_Title || ""} ${b.Bill_Number || ""} ${b.Tags || b.Assigned_Tags || ""} ${b.Why_It_Matters || b.Description || ""} ${b.Supporters_Say || ""} ${b.Critics_Say || ""} ${b.Kitchen_Table_Tag || ""}`.toLowerCase();
      if (!match.includes(searchQuery)) return false;
    }

    if (chamberVal !== "ALL" && b.Chamber !== chamberVal) return false;
    if (quarterVal !== "ALL" && b.Calendar_Quarter !== quarterVal) return false;
    const category = String(b.Vote_Category || "").trim().toLowerCase();
    if (categoryVal !== "ALL" && category !== String(categoryVal).toLowerCase()) return false;
    if (topicVal !== "ALL" && b.Topic_Plain_English !== topicVal) return false;
    if (tagVal !== "ALL" && !String(b.Tags || b.Assigned_Tags || "").includes(tagVal)) return false;
    if (kitchenTag !== "ALL" && String(b.Kitchen_Table_Tag || "").trim() !== kitchenTag) return false;

    const outcome = String(b.Outcome || b.Result || "").trim().toLowerCase();
    if (outcomeVal === "PASSED" && !outcome.startsWith("passed") && !outcome.startsWith("confirmed")) return false;
    if (outcomeVal === "FAILED" && !outcome.startsWith("failed")) return false;
    if (specialVal === "DECISIVE" && b.Margin_Type !== "Decisive") return false;
    if (specialVal === "LANDMARK" && b.Landmark_Vote !== "Yes") return false;

    return true;
  });

  if (countBadge) {
    countBadge.textContent = jurisdiction.type === "state"
      ? `Showing ${filtered.length} of ${allBills.length} state bills`
      : `Showing ${filtered.length} of ${allBills.length} recorded votes`;
  }

  if (filtered.length === 0) {
    container.innerHTML = "";
    if (emptyState) {
      emptyState.style.display = "block";
      if (jurisdiction.type === "state" && allBills.length === 0) {
        const heading = emptyState.querySelector("h3");
        const message = emptyState.querySelector("p");
        if (heading) heading.textContent = `${jurisdiction.label.split(" (")[0]} bill data is not available yet`;
        if (message) message.textContent = "The state workbook may be private or still awaiting data. Federal records are not substituted.";
      } else {
        const heading = emptyState.querySelector("h3");
        const message = emptyState.querySelector("p");
        if (heading) heading.textContent = "No Bills Match Your Criteria";
        if (message) message.textContent = "Try resetting the search filters above.";
      }
    }
    return;
  }

  if (emptyState) emptyState.style.display = "none";

  const voteCounts = await Promise.all(filtered.map((bill) => VotalumeData.getVoteCountsForBill(bill.Roll_Call_ID)));
  const sectorBreakdowns = jurisdiction.type === "state"
    ? filtered.map(() => "")
    : await Promise.all(filtered.map((bill) => renderSectorBreakdown(bill, accountabilityExtras)));
  container.innerHTML = filtered.map((b, index) => {
    const rollCallId = String(b.Roll_Call_ID || "");
    const billUrl = `bill.html?id=${encodeURIComponent(rollCallId)}`;
    const officialUrl = getOfficialBillUrl(b, jurisdiction.type === "state");
    const plainTitle = b.Plain_English_Title || b.Bill_Title || b.Bill_Number || "Bill details unavailable";
    const categoryLabel = b.Vote_Category === "Consensus_Minor" ? "Bipartisan / Unanimous" : b.Vote_Category;
    const metadata = [b.Bill_Number, rollCallId, categoryLabel, b.Topic_Plain_English].filter(Boolean).join(" • ");
    const outcome = String(b.Outcome || b.Result || b.Vote_Result || "");
    const outcomeClass = outcome.toLowerCase().startsWith("passed") || outcome.toLowerCase().startsWith("confirmed")
      ? "badge-yea"
      : outcome.toLowerCase().startsWith("failed") ? "badge-nay" : "badge-neutral";

    return `
      <article class="card bill-summary-card" style="padding:1.35rem;">
        <div style="display:flex;gap:0.6rem;align-items:center;flex-wrap:wrap;">
          <span class="badge badge-neutral">${VotalumeUI.escapeHtml(b.Chamber || "Congress")}</span>
          <span class="badge ${outcomeClass}">${VotalumeUI.escapeHtml(outcome || "Outcome not listed")}</span>
          ${b.Governor_Status ? `<span class="badge badge-neutral">${VotalumeUI.escapeHtml(`Governor: ${b.Governor_Status}`)}</span>` : ""}
        </div>
        <h2 style="font-size:1.35rem;margin:0.6rem 0 0.15rem;"><a href="${billUrl}">${VotalumeUI.escapeHtml(plainTitle)}</a></h2>
        <p style="margin:0;color:var(--color-text-muted);font-size:0.85rem;">${VotalumeUI.escapeHtml(metadata)}</p>
        <p style="margin:0.55rem 0;color:var(--color-text-secondary);">${VotalumeUI.escapeHtml(b.Why_It_Matters || "")}</p>
        ${VotalumeUI.renderBillCardDetails(b, voteCounts[index])}
        ${sectorBreakdowns[index]}
        <div style="display:flex;gap:0.6rem;flex-wrap:wrap;">
          <a href="${billUrl}" class="btn btn-primary btn-sm">${jurisdiction.type === "state" ? "View Bill Details" : "See Lawmaker Votes"}</a>
          ${officialUrl ? `<a href="${VotalumeUI.escapeHtml(officialUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">${jurisdiction.type === "state" ? "Official Bill Text (.gov)" : "Official Record ↗"}</a>` : ""}
          ${VotalumeUI.renderOfficialRollCallLink(b)}
        </div>
      </article>
    `;
  }).join("");
}

async function renderGovernorActions() {
  const section = document.getElementById("governor-actions-section");
  const container = document.getElementById("governor-actions-list");
  const empty = document.getElementById("governor-actions-empty");
  if (!section || !container || !empty) return;
  if (VotalumeData.getActiveJurisdiction().type !== "state") {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  const actions = await VotalumeData.loadGovernorActions();
  const escape = VotalumeUI.escapeHtml;
  container.innerHTML = actions.map((action) => {
    const title = action.Plain_English_Title || action.Bill_Number || "Executive action";
    const actionType = action.Action_Type || action.Veto_Type || "Action";
    const rationale = action.Executive_Rationale_Summary || "";
    const override = action.Veto_Override_Status || "";
    const breakdown = action.Override_Vote_Breakdown || "";
    const source = String(action.Official_Source_URL || "").trim();
    let officialLink = "";
    try {
      const url = new URL(source);
      if (["http:", "https:"].includes(url.protocol) && /(^|\.)gov$/i.test(url.hostname)) {
        officialLink = `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Official Source (.gov) ↗</a>`;
      }
    } catch (error) {
      officialLink = "";
    }
    return `<article class="governor-action-card">
      <div class="governor-action-meta"><span class="badge badge-neutral">${escape(actionType)}</span>${action.Action_Date ? `<time>${escape(action.Action_Date)}</time>` : ""}${action.Bill_Number ? `<span>${escape(action.Bill_Number)}</span>` : ""}</div>
      <h3>${escape(title)}</h3>
      ${rationale ? `<p>${escape(rationale)}</p>` : ""}
      ${override ? `<p><strong>Override status:</strong> ${escape(override)}</p>` : ""}
      ${breakdown ? `<p><strong>Override vote:</strong> ${escape(breakdown)}</p>` : ""}
      ${officialLink}
    </article>`;
  }).join("");
  empty.hidden = actions.length > 0;
}

async function renderSectorBreakdown(bill, extrasRows) {
  const votes = await VotalumeData.getMemberVotesForBill(bill.Roll_Call_ID);
  let yes = 0;
  let no = 0;
  const matchedTags = new Set();
  const sourceLinks = new Map();
  (Array.isArray(extrasRows) ? extrasRows : []).forEach((extras) => {
    const memberId = String(extras.Member_ID || "").trim().toUpperCase();
    const tags = VotalumeData.getSectorTagMatches(extras, bill);
    if (!memberId || !tags.length) return;
    const vote = String(votes[memberId] || votes[memberId.toLowerCase()] || "").trim().toLowerCase();
    if (vote === "yea" || vote === "yes") yes++;
    else if (vote === "nay" || vote === "no") no++;
    else return;
    tags.forEach((tag) => matchedTags.add(tag));
    VotalumeData.getDisclosureSourceLinks(extras).forEach(({ url, label }) => sourceLinks.set(url, label));
  });
  if (!yes && !no) return "";
  const notices = VotalumeData.getFinancialDisclosureNotices();
  const escape = VotalumeUI.escapeHtml;
  const tagList = [...matchedTags].map((tag) =>
    `<a class="tag-pill" href="bills.html?tag=${encodeURIComponent(tag)}">${escape(VotalumeData.getFriendlyTagLabel(tag))}</a>`
  ).join(" ");
  const sources = [...sourceLinks.entries()].map(([url, label]) =>
    `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)} ↗</a>`
  ).join(" · ");
  return `
    <details class="card" style="padding:0.85rem;margin:0.75rem 0;">
      <summary style="cursor:pointer;font-weight:700;">Donor &amp; Portfolio Sector Breakdown</summary>
      <p style="margin:0.65rem 0;">Among audited members with an overlapping disclosed sector: <strong>${yes}</strong> Voted Yes · <strong>${no}</strong> Voted No.</p>
      <p style="margin:0.5rem 0;"><strong>Matched sector tags:</strong> ${tagList}</p>
      ${sources ? `<p style="margin:0.5rem 0;"><strong>Public disclosure sources:</strong> ${sources}</p>` : ""}
      <p style="margin:0.5rem 0;font-size:0.82rem;"><strong>Correlation &amp; Non-Partisan Notice:</strong> ${VotalumeUI.escapeHtml(notices.correlation)}</p>
      <p style="margin:0;font-size:0.82rem;"><strong>FEC Compliance Notice (52 U.S.C. § 30111(a)(4)):</strong> ${VotalumeUI.escapeHtml(notices.fec)}</p>
    </details>
  `;
}

function populateIssueTagFilter() {
  const categoryGroup = document.getElementById("bill-category-select")?.closest(".form-group");
  if (!categoryGroup) return;
  let tagSelect = document.getElementById("bill-tag-select");
  if (!tagSelect) {
    const group = document.createElement("div");
    group.className = "form-group";
    group.innerHTML = '<label class="form-label" for="bill-tag-select">Topic</label><select id="bill-tag-select" class="form-select"><option value="ALL">All Topics</option></select>';
    categoryGroup.insertAdjacentElement("afterend", group);
    tagSelect = group.querySelector("select");
    tagSelect.addEventListener("change", renderBills);
  }

  const selected = tagSelect.value;
  VotalumeUI.populateActiveTagFilter(tagSelect, "All Topics");
  if ([...tagSelect.options].some((option) => option.value === selected)) tagSelect.value = selected;
}

function populateTopicFilter(bills) {
  const select = document.getElementById("bill-topic-select");
  if (!select) return;
  const selected = select.value;
  const topics = [...new Set(bills.map((bill) => bill.Topic_Plain_English))].filter(Boolean).sort((a, b) => a.localeCompare(b));
  select.innerHTML = '<option value="ALL">All Topics</option>' + topics
    .map((topic) => `<option value="${VotalumeUI.escapeHtml(topic)}">${VotalumeUI.escapeHtml(topic)}</option>`)
    .join("");
  if (topics.includes(selected)) select.value = selected;
}
