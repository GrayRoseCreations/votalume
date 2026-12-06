/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage2-ui.js - Core voter experience controller
 */

import { VotalumeDataEngine } from "./votalume-data-engine.js";
import { VotalumeGlossaryEngine } from "./votalume-glossary.js";
import { VotalumeStage4Accountability } from "./votalume-stage4-accountability.js";

export class VotalumeStage2UI {
  constructor() {
    this.bills = [];
    this.members = [];
    this.activeTag = "ALL";
    this.activeSearch = "";
    this.mountBillFeed = document.getElementById("vot-bills-feed");
    this.mountMemberFeed = document.getElementById("vot-members-feed");
    this.mountGhostBanner = document.getElementById("vot-ghost-banner");
  }

  async initialize() {
    try {
      const config = window.VOTALUME_CONFIG || {};
      const sheetId = config.SPREADSHEET_ID || "1gcU-CVHfysi37Vtp_aDf6qOUFGUnfrpXpfNDTXBNgaM";
      const [rawBills, rawHouse, rawSenate] = await Promise.all([
        VotalumeDataEngine.fetchSheetTab(sheetId, "Bills_Summary"),
        VotalumeDataEngine.fetchSheetTab(sheetId, "House_Summary"),
        VotalumeDataEngine.fetchSheetTab(sheetId, "Senate_Summary")
      ]);
      this.bills = rawBills?.length > 1 ? rawBills.slice(1).map(VotalumeDataEngine.normalizeBill) : [];
      this.members = [...(rawHouse?.slice(1) || []), ...(rawSenate?.slice(1) || [])].map(VotalumeDataEngine.normalizeMember);
      this.renderGhostBanner();
      this.renderFilterPills();
      this.renderBills();
      this.renderMembers();
      this.bindModalEvents();
    } catch (error) {
      if (this.mountBillFeed) this.mountBillFeed.innerHTML = '<div class="p-4 text-center text-rose-700 bg-rose-50 border border-rose-200 rounded">Public records feed temporarily synchronizing. Please refresh momentarily.</div>';
    }
  }

  renderGhostBanner() {
    if (!this.mountGhostBanner) return;
  }

  renderFilterPills() {
    const mount = document.getElementById("vot-filter-bar");
    if (!mount) return;
    const tags = ["All Kitchen Table Issues", "Healthcare Affordability", "Housing & Cost of Living", "Jobs & Wages", "Veterans & Military Families", "Education & Student Debt", "Tax Fairness & Small Biz", "Civil Rights & Privacy", "Environment & Clean Water"];
    mount.innerHTML = tags.map((tag, index) => `<button class="filter-pill ${index === 0 ? "active" : ""}" data-tag="${index === 0 ? "ALL" : VotalumeDataEngine.escapeHTML(tag)}">${VotalumeDataEngine.escapeHTML(tag)}</button>`).join("");
    mount.querySelectorAll(".filter-pill").forEach(button => button.addEventListener("click", () => {
      mount.querySelectorAll(".filter-pill").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      this.activeTag = button.dataset.tag;
      this.renderBills();
    }));
  }

  renderBills() {
    if (!this.mountBillFeed) return;
    let filtered = this.bills.filter(bill => {
      const tagMatch = this.activeTag === "ALL" || bill.tag?.toLowerCase() === this.activeTag.toLowerCase();
      const searchMatch = !this.activeSearch || `${bill.plainTitle} ${bill.officialNumber} ${bill.blurb}`.toLowerCase().includes(this.activeSearch.toLowerCase());
      return tagMatch && searchMatch;
    });
    const policyOnly = document.getElementById("vot-toggle-policy-only")?.checked;
    const incomeTier = document.getElementById("vot-select-income-tier")?.value || "ALL";
    if (policyOnly) filtered = VotalumeStage4Accountability.filterPolicyOnly(filtered);
    filtered = VotalumeStage4Accountability.filterByIncomeTier(filtered, incomeTier);
    if (!filtered.length) {
      this.mountBillFeed.innerHTML = '<p class="text-slate-500 py-6 text-center">No verified roll calls match your current filter parameters.</p>';
      return;
    }
    this.mountBillFeed.innerHTML = filtered.map(bill => `<article class="bg-white border border-slate-200 rounded-lg p-5 mb-4 shadow-sm">
      <div class="flex items-center justify-between mb-2"><span class="text-xs font-semibold px-2 py-1 rounded bg-slate-100">${VotalumeDataEngine.escapeHTML(bill.officialNumber)} | ${VotalumeDataEngine.escapeHTML(bill.chamber)}</span><span class="lifecycle-pill lifecycle-${VotalumeDataEngine.escapeHTML(bill.lifecycleStatus)}">${VotalumeDataEngine.escapeHTML(bill.lifecycleStatus)}</span></div>
      <h3 class="text-lg font-bold text-slate-900 mb-2">${VotalumeDataEngine.escapeHTML(bill.plainTitle)}</h3><p class="text-sm text-slate-600 mb-4">${VotalumeDataEngine.escapeHTML(bill.blurb)}</p>
      <div class="consequence-grid"><div class="consequence-card vote-yes-box"><strong>A "Yes" Vote Means</strong>${VotalumeDataEngine.escapeHTML(bill.voteYesMeans)}</div><div class="consequence-card vote-no-box"><strong>A "No" Vote Means</strong>${VotalumeDataEngine.escapeHTML(bill.voteNoMeans)}</div><div class="consequence-card vote-miss-box"><strong>Missed / Abstention Means</strong>${VotalumeDataEngine.escapeHTML(bill.voteAbstainMeans)}</div></div>
      <div class="arguments-grid"><div class="arg-card arg-supporters"><h4>Arguments in Favor</h4><p>${VotalumeDataEngine.escapeHTML(bill.supportersSay)}</p></div><div class="arg-card arg-critics"><h4>Arguments in Opposition</h4><p>${VotalumeDataEngine.escapeHTML(bill.criticsSay)}</p></div></div>
      ${VotalumeStage4Accountability.renderEquityCard(bill)}
      ${bill.donorContext ? `<div class="text-xs text-slate-500 bg-slate-50 border p-3 rounded mb-3"><strong>Campaign Finance Disclosure:</strong> ${VotalumeDataEngine.escapeHTML(bill.donorContext)}</div>` : ""}
      <div class="flex items-center justify-between pt-3 border-t text-xs"><a href="${VotalumeDataEngine.escapeHTML(bill.sourceUrl)}" target="_blank" rel="noopener">Official Roll Call Source (.gov)</a><button type="button" class="text-slate-500 discrepancy-trigger" data-bill="${VotalumeDataEngine.escapeHTML(bill.officialNumber)}">Report Record Inaccuracy</button></div>
    </article>`).join("");
    VotalumeGlossaryEngine.decorateGlossaryTerms(this.mountBillFeed);
    this.bindDiscrepancyTriggers();
  }

  renderMembers() {
    if (!this.mountMemberFeed) return;
    this.mountMemberFeed.innerHTML = this.members.map(member => `<div class="bg-white border border-slate-200 rounded-lg p-5 mb-4"><div class="flex items-center justify-between mb-2"><h3>${VotalumeDataEngine.escapeHTML(member.name)} (${VotalumeDataEngine.escapeHTML(member.party)}-${VotalumeDataEngine.escapeHTML(member.state)})</h3><span class="${member.maverickPct >= 25 ? "badge-maverick" : "badge-lockstep"}">${member.maverickPct >= 25 ? "Bipartisan Maverick" : "Party Line Alignment"}</span></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs py-2 bg-slate-50 rounded p-2"><div>Attendance: <strong>${member.attendanceRate.toFixed(1)}%</strong></div><div>Party Lockstep: <strong>${member.lockstepPct.toFixed(1)}%</strong></div><div>Abstentions: <strong>${member.strategicAbstentions}</strong></div><div>Top Donor: <strong>${VotalumeDataEngine.escapeHTML(member.topDonorSector)}</strong></div></div></div>`).join("");
  }

  bindDiscrepancyTriggers() {
    document.querySelectorAll(".discrepancy-trigger").forEach(button => button.addEventListener("click", event => {
      const billId = event.currentTarget.dataset.bill;
      const modal = document.getElementById("vot-modal-discrepancy");
      const input = document.getElementById("vot-discrepancy-bill-id");
      if (modal && input) { input.value = billId; modal.classList.remove("hidden"); }
    }));
  }

  bindModalEvents() {
    const modal = document.getElementById("vot-modal-discrepancy");
    const close = document.getElementById("vot-modal-close");
    const form = document.getElementById("vot-modal-form");
    close?.addEventListener("click", () => modal?.classList.add("hidden"));
    form?.addEventListener("submit", async event => {
      event.preventDefault();
      const payload = {
        submission_type: "discrepancy",
        bill_id: document.getElementById("vot-discrepancy-bill-id")?.value || "",
        notes: document.getElementById("vot-discrepancy-notes")?.value || "",
        submitted_at: new Date().toISOString(),
        user_agent: navigator.userAgent
      };
      try {
        await fetch(window.VOTALUME_CONFIG?.REPORT_WEBHOOK_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
        alert("Report received. Civic data team will inspect against official roll calls.");
        modal?.classList.add("hidden");
        form.reset();
      } catch (error) {
        alert("Transmission failure. Please review network connection.");
      }
    });
  }
}
