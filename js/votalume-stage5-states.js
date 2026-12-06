/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage5-states.js - Multi-jurisdiction engine
 */

import { VotalumeDataEngine } from "./votalume-data-engine.js";

export class VotalumeStage5States {
  constructor() {
    this.currentJurisdiction = "FEDERAL";
    this.jurisdictions = [
      { id: "FEDERAL", label: "Federal (U.S. Congress)", active: true },
      { id: "OH", label: "Ohio (State Pilot Active)", active: true },
      { id: "PA", label: "Pennsylvania (Queued)", active: false },
      { id: "MI", label: "Michigan (Queued)", active: false }
    ];
  }

  renderJurisdictionSwitcher(mountElement, onChangeCallback) {
    if (!mountElement) return;
    mountElement.innerHTML = `<div class="flex items-center gap-2 overflow-x-auto py-2 border-b border-slate-200">${this.jurisdictions.map(jurisdiction => {
      const active = jurisdiction.id === this.currentJurisdiction;
      return `<button class="px-3 py-1 text-xs font-semibold rounded whitespace-nowrap ${active ? "bg-slate-900 text-white" : "bg-white border text-slate-700"} ${jurisdiction.active ? "" : "opacity-50 cursor-not-allowed"}" data-jurisdiction="${jurisdiction.id}" ${jurisdiction.active ? "" : "disabled"}>${jurisdiction.label}</button>`;
    }).join("")}</div>`;
    mountElement.querySelectorAll("button[data-jurisdiction]").forEach(button => {
      button.addEventListener("click", () => {
        const selected = button.getAttribute("data-jurisdiction");
        if (selected === this.currentJurisdiction) return;
        this.currentJurisdiction = selected;
        this.renderJurisdictionSwitcher(mountElement, onChangeCallback);
        if (typeof onChangeCallback === "function") onChangeCallback(selected);
      });
    });
  }

  async loadStateData(jurisdictionId) {
    if (jurisdictionId !== "OH") return null;
    const config = window.VOTALUME_CONFIG || {};
    const sheetId = config.JURISDICTIONS?.states?.OH?.spreadsheetId || "1TOKEF8BenVXNaGVNfOs6UQkuWlLZ1hV1kL9Gdtq_0Mw";
    const [bills, governor] = await Promise.all([
      VotalumeDataEngine.fetchSheetTab(sheetId, "Bills_Summary"),
      VotalumeDataEngine.fetchSheetTab(sheetId, "OH_Governor_Actions")
    ]);
    return {
      bills: bills?.length > 1 ? bills.slice(1).map(VotalumeDataEngine.normalizeBill) : [],
      governorActions: governor?.length > 1 ? governor.slice(1) : []
    };
  }

  renderGovernorActions(actions, mountElement) {
    if (!mountElement || !actions?.length) return;
    mountElement.innerHTML = `<div class="bg-white border rounded p-4 mb-4">
      <h4 class="text-sm font-bold text-slate-800 mb-2">Executive Front: Governor Actions</h4>
      <div class="divide-y divide-slate-100">${actions.map(action => `<div class="py-2 text-xs">
        <div class="flex justify-between font-semibold"><span>${VotalumeDataEngine.escapeHTML(action[1] || "State Measure")}</span><span class="text-slate-600">${VotalumeDataEngine.escapeHTML(action[3] || "Signed")}</span></div>
        <p class="text-slate-500 mt-1">${VotalumeDataEngine.escapeHTML(action[2] || "Official record reviewed.")}</p>
      </div>`).join("")}</div>
    </div>`;
  }
}
