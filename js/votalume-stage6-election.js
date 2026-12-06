/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage6-election.js - Ballot mode and longitudinal trends
 */

import { VotalumeDataEngine } from "./votalume-data-engine.js";

export class VotalumeStage6Election {
  static renderDriftComparison(trendRows, mountElement) {
    if (!mountElement || !trendRows?.length) return;
    mountElement.innerHTML = `<div class="bg-white border rounded p-4 mb-4"><h4 class="text-sm font-bold text-slate-800 mb-1">Pre-Election vs. Lame-Duck Voting Shift</h4><p class="text-xs text-slate-500 mb-3">Audit of whether floor votes alter after re-election is no longer immediately pending.</p><div class="grid grid-cols-1 md:grid-cols-2 gap-3">${trendRows.slice(1).map(row => `<div class="border p-2 rounded text-xs bg-slate-50"><div class="font-bold text-slate-800">${VotalumeDataEngine.escapeHTML(row[0] || "Historical Cohort")}</div><div class="text-slate-600 mt-1">Standard Session Lockstep: <strong>${VotalumeDataEngine.escapeHTML(row[1] || "0%")}</strong></div><div class="text-slate-600">Lame-Duck Divergence: <strong>${VotalumeDataEngine.escapeHTML(row[2] || "0%")}</strong></div></div>`).join("")}</div></div>`;
  }

  static renderBallotChecklist(userMembers, userBills, mountElement) {
    if (!mountElement) return;
    mountElement.innerHTML = `<div class="bg-white border-2 border-slate-900 rounded p-5 shadow-sm mb-6 print:border-none"><div class="flex justify-between items-center mb-3"><h3 class="text-base font-bold text-slate-900">Your Official Ballot Verification Checklist</h3><button type="button" data-print-ballot class="text-xs bg-slate-900 text-white px-3 py-1 rounded">Print Receipt Sheet</button></div><div class="text-xs text-slate-600 mb-4 bg-slate-50 p-2 border-l-2 border-slate-700">Compare the verified voting record of each representative with your household priorities before casting a ballot.</div><div class="space-y-4">${(userMembers || []).map(member => `<div class="border-b pb-3"><div class="font-bold text-sm text-slate-800">${VotalumeDataEngine.escapeHTML(member.name)} (${VotalumeDataEngine.escapeHTML(member.party)}-${VotalumeDataEngine.escapeHTML(member.state)})</div><div class="text-xs text-slate-500">Attendance: ${member.attendanceRate}% | Party Lockstep: ${member.lockstepPct}%</div></div>`).join("")}</div></div>`;
    mountElement.querySelector("[data-print-ballot]")?.addEventListener("click", () => window.print());
  }

  static exportClientJSON(dataArray, filename = "votalume_civic_data.json") {
    const blob = new Blob([JSON.stringify(dataArray, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
}
