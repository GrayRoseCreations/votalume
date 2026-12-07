/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage5-states.js - 50-State Expansion & State Pilot Controller
 */

import { VOTALUME_CONFIG } from './config.js';
import { VotalumeDataEngine } from './votalume-data-engine.js';
import { VotalumeGlossaryEngine } from './votalume-glossary.js';

export class VotalumeStage5States {
  constructor() {
    this.currentJurisdiction = 'FEDERAL';
    this.registryRows = [];
    this.ohioBills = [];
    this.ohioLegislators = [];
    this.ohioGovernor = [];
    this.activePilotTab = 'BILLS';
  }

  renderJurisdictionSwitcher(mountElement, onChangeCallback) {
    if (!mountElement) return;
    const jurisdictions = [
      { id: 'FEDERAL', label: 'Federal (U.S. Congress)', active: true },
      { id: 'OH', label: 'Ohio (Pilot Active)', active: true },
      { id: 'PA', label: 'Pennsylvania (Queued)', active: false },
      { id: 'MI', label: 'Michigan (Queued)', active: false }
    ];
    mountElement.innerHTML = `<div class="flex items-center gap-2 overflow-x-auto py-2 border-b border-slate-200">${jurisdictions.map(j => {
      const isActive = this.currentJurisdiction === j.id;
      return `<button type="button" class="px-3 py-1 text-xs font-semibold rounded whitespace-nowrap ${isActive ? 'bg-slate-900 text-white' : 'bg-white border text-slate-700'} ${j.active ? '' : 'opacity-50 cursor-not-allowed'}" data-jurisdiction="${j.id}" ${j.active ? '' : 'disabled'}>${j.label}</button>`;
    }).join('')}</div>`;
    mountElement.querySelectorAll('button[data-jurisdiction]').forEach(btn => btn.addEventListener('click', () => {
      const selected = btn.getAttribute('data-jurisdiction');
      if (selected === this.currentJurisdiction) return;
      this.currentJurisdiction = selected;
      this.renderJurisdictionSwitcher(mountElement, onChangeCallback);
      if (typeof onChangeCallback === 'function') onChangeCallback(selected);
    }));
  }

  async initializeStatesPage() {
    await Promise.all([this.loadRegistry(), this.loadOhioPilotData()]);
    this.renderRegistrySummary();
    this.renderRegistryGrid();
    this.renderOhioPilotSection();
    this.bindExpansionForm();
  }

  async loadRegistry() {
    try {
      const raw = await VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.STATE_INDEX_SHEET_ID, VOTALUME_CONFIG.TABS.STATES_REGISTRY);
      if (raw?.length > 1) this.registryRows = raw.slice(1);
    } catch (err) {
      console.error('Failed to load States_Registry:', err);
    }
  }

  async loadOhioPilotData() {
    try {
      const [rawBills, rawHouse, rawSenate, rawGov] = await Promise.all([
        VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.OH_SHEET_ID, VOTALUME_CONFIG.TABS.OH_BILLS),
        VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.OH_SHEET_ID, VOTALUME_CONFIG.TABS.OH_HOUSE),
        VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.OH_SHEET_ID, VOTALUME_CONFIG.TABS.OH_SENATE),
        VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.OH_SHEET_ID, VOTALUME_CONFIG.TABS.OH_GOVERNOR)
      ]);
      this.ohioBills = rawBills?.length > 1 ? rawBills.slice(1).map(VotalumeDataEngine.normalizeBill) : [];
      const legs = [];
      if (rawHouse?.length > 1) legs.push(...rawHouse.slice(1).map(VotalumeDataEngine.normalizeMember));
      if (rawSenate?.length > 1) legs.push(...rawSenate.slice(1).map(VotalumeDataEngine.normalizeMember));
      this.ohioLegislators = legs;
      this.ohioGovernor = rawGov?.length > 1 ? rawGov.slice(1) : [];
    } catch (err) {
      console.error('Failed to load Ohio pilot data:', err);
    }
  }

  async loadStateData(jurisdictionId) {
    if (jurisdictionId !== 'OH') return null;
    const rawBills = await VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.OH_SHEET_ID, VOTALUME_CONFIG.TABS.OH_BILLS);
    const governor = await VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.OH_SHEET_ID, VOTALUME_CONFIG.TABS.OH_GOVERNOR);
    return {
      bills: rawBills?.length > 1 ? rawBills.slice(1).map(VotalumeDataEngine.normalizeBill) : [],
      governorActions: governor?.length > 1 ? governor.slice(1) : []
    };
  }

  renderGovernorActions(actions, mountElement) {
    if (!mountElement) return;
    if (!actions?.length) {
      mountElement.innerHTML = '';
      return;
    }
    mountElement.innerHTML = `<div class="bg-white border rounded p-4 mb-4"><h4 class="text-sm font-bold text-slate-800 mb-2">Executive Front: Governor Actions</h4><div class="divide-y divide-slate-100">${actions.map(action => `<div class="py-2 text-xs"><div class="flex justify-between font-semibold"><span>${VotalumeDataEngine.escapeHTML(action[1] || 'State Measure')}</span><span class="text-slate-600">${VotalumeDataEngine.escapeHTML(action[3] || 'Signed')}</span></div><p class="text-slate-500 mt-1">${VotalumeDataEngine.escapeHTML(action[2] || 'Official record reviewed.')}</p></div>`).join('')}</div></div>`;
  }

  renderRegistrySummary() {
    const mount = document.getElementById('vot-states-summary');
    if (!mount) return;
    const total = this.registryRows.length;
    const active = this.registryRows.filter(r => /active|pilot/i.test(r[2] || '')).length;
    const queued = this.registryRows.filter(r => /queued/i.test(r[2] || '')).length;
    mount.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6"><div class="bg-white border rounded-lg p-4"><div class="text-xs uppercase text-slate-500 font-semibold">Active State Pilots</div><div class="text-2xl font-bold text-emerald-600 mt-1">${active}</div></div><div class="bg-white border rounded-lg p-4"><div class="text-xs uppercase text-slate-500 font-semibold">Queued Tier-1 States</div><div class="text-2xl font-bold text-amber-600 mt-1">${queued}</div></div><div class="bg-white border rounded-lg p-4"><div class="text-xs uppercase text-slate-500 font-semibold">Total States Tracked</div><div class="text-2xl font-bold text-slate-900 mt-1">${total}</div></div></div>`;
  }

  renderRegistryGrid() {
    const mount = document.getElementById('vot-states-registry');
    if (!mount) return;
    if (!this.registryRows.length) {
      mount.innerHTML = '<p class="text-center text-slate-500 py-6">Loading 50-state registry data...</p>';
      return;
    }
    mount.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">${this.registryRows.map(r => {
      const code = r[0] || '';
      const stateName = r[1] || 'Unknown State';
      const status = r[2] || 'Queued';
      const legName = r[9] || 'State Legislature';
      const session = r[12] || 'Active Session';
      const govName = r[14] || 'Governor';
      const govParty = r[15] || 'N/A';
      const govUrl = r[19] || 'https://www.usa.gov/state-government';
      const billsCount = r[21] || '0';
      const badgeClass = /active|pilot/i.test(status) ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : /queued|s3/i.test(status) ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-100 text-slate-700 border-slate-200';
      return `<div class="bg-white border border-slate-200 rounded-lg p-4 shadow-sm"><div class="flex items-center justify-between mb-2"><h4 class="text-base font-bold text-slate-900">${VotalumeDataEngine.escapeHTML(stateName)} <span class="text-slate-400">(${VotalumeDataEngine.escapeHTML(code)})</span></h4><span class="text-xs font-semibold px-2 py-0.5 rounded border ${badgeClass}">${VotalumeDataEngine.escapeHTML(status)}</span></div><div class="text-xs text-slate-600 mb-2"><strong>Legislature:</strong> ${VotalumeDataEngine.escapeHTML(legName)} (${VotalumeDataEngine.escapeHTML(session)})</div><div class="text-xs text-slate-600 mb-2"><strong>Executive:</strong> Gov. ${VotalumeDataEngine.escapeHTML(govName)} (${VotalumeDataEngine.escapeHTML(govParty)})</div><div class="text-xs text-slate-500"><strong>Tracked Measures:</strong> ${VotalumeDataEngine.escapeHTML(billsCount)} logged</div><div class="pt-3 mt-3 border-t flex justify-between text-xs"><a href="${VotalumeDataEngine.escapeHTML(govUrl)}" target="_blank" rel="noopener" class="text-blue-600">Official State Portal (.gov)</a>${code === 'OH' ? '<a href="#pilot-ohio" class="font-semibold text-slate-900">View Pilot Data ↓</a>' : ''}</div></div>`;
    }).join('')}</div>`;
  }

  renderOhioPilotSection() {
    this.renderPilotTabs();
    this.renderActivePilotTab();
  }

  renderPilotTabs() {
    const mount = document.getElementById('vot-ohio-tabs');
    if (!mount) return;
    const tabs = [
      { id: 'BILLS', label: `Ohio Bills (${this.ohioBills.length})` },
      { id: 'GOVERNOR', label: `Governor Actions (${this.ohioGovernor.length})` },
      { id: 'LEGISLATORS', label: `Ohio Legislators (${this.ohioLegislators.length})` }
    ];
    mount.innerHTML = `<div class="flex border-b border-slate-200 gap-2 mb-4">${tabs.map(t => `<button type="button" class="pilot-tab-btn py-2 px-4 text-xs font-semibold border-b-2 ${this.activePilotTab === t.id ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500'}" data-tab="${t.id}">${t.label}</button>`).join('')}</div>`;
    mount.querySelectorAll('.pilot-tab-btn').forEach(btn => btn.addEventListener('click', () => {
      this.activePilotTab = btn.getAttribute('data-tab');
      this.renderPilotTabs();
      this.renderActivePilotTab();
    }));
  }

  renderActivePilotTab() {
    const mountBills = document.getElementById('vot-oh-bills');
    const mountGov = document.getElementById('vot-governor-actions');
    const mountLegs = document.getElementById('vot-oh-legislators');
    if (mountBills) mountBills.classList.toggle('hidden', this.activePilotTab !== 'BILLS');
    if (mountGov) mountGov.classList.toggle('hidden', this.activePilotTab !== 'GOVERNOR');
    if (mountLegs) mountLegs.classList.toggle('hidden', this.activePilotTab !== 'LEGISLATORS');
    if (this.activePilotTab === 'BILLS' && mountBills) {
      mountBills.innerHTML = this.ohioBills.length ? this.ohioBills.map(b => `<div class="bg-white border border-slate-200 rounded-lg p-5 mb-4"><div class="text-xs mb-2"><strong>${VotalumeDataEngine.escapeHTML(b.officialNumber)} | Ohio ${VotalumeDataEngine.escapeHTML(b.chamber)}</strong></div><h3 class="text-base font-bold mb-1">${VotalumeDataEngine.escapeHTML(b.plainTitle)}</h3><p class="text-xs text-slate-600 mb-3">${VotalumeDataEngine.escapeHTML(b.blurb)}</p><div class="grid gap-2 sm:grid-cols-3"><div class="border rounded p-2 text-xs"><strong>Yes:</strong> ${VotalumeDataEngine.escapeHTML(b.voteYesMeans)}</div><div class="border rounded p-2 text-xs"><strong>No:</strong> ${VotalumeDataEngine.escapeHTML(b.voteNoMeans)}</div><div class="border rounded p-2 text-xs"><strong>Missed:</strong> ${VotalumeDataEngine.escapeHTML(b.voteAbstainMeans)}</div></div><a href="${VotalumeDataEngine.escapeHTML(b.sourceUrl)}" target="_blank" rel="noopener" class="text-blue-600 text-xs mt-3 inline-block">Official General Assembly Record (.gov)</a></div>`).join('') : '<p class="text-center text-slate-500 py-6">No Ohio General Assembly bills currently synchronized.</p>';
      VotalumeGlossaryEngine.decorateGlossaryTerms(mountBills);
    }
    if (this.activePilotTab === 'GOVERNOR' && mountGov) {
      mountGov.innerHTML = this.ohioGovernor.length ? `<div class="bg-white border rounded-lg p-5">${this.ohioGovernor.map(a => `<div class="py-3 border-b text-xs"><strong>${VotalumeDataEngine.escapeHTML(a[3] || 'State Measure')}</strong> - ${VotalumeDataEngine.escapeHTML(a[7] || 'Action')}<p class="text-slate-600 mt-1">${VotalumeDataEngine.escapeHTML(a[10] || 'Official record reviewed.')}</p></div>`).join('')}</div>` : '<p class="text-center text-slate-500 py-6">No executive actions logged for the current period.</p>';
    }
    if (this.activePilotTab === 'LEGISLATORS' && mountLegs) {
      mountLegs.innerHTML = this.ohioLegislators.length ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${this.ohioLegislators.map(m => `<div class="bg-white border rounded-lg p-4"><h4 class="text-sm font-bold">${VotalumeDataEngine.escapeHTML(m.name)} (${VotalumeDataEngine.escapeHTML(m.party)}-OH District ${VotalumeDataEngine.escapeHTML(m.district)})</h4><div class="grid grid-cols-2 gap-2 text-xs mt-2 bg-slate-50 p-2"><div>Attendance: ${m.attendanceRate.toFixed(1)}%</div><div>Party alignment: ${m.lockstepPct.toFixed(1)}%</div></div></div>`).join('')}</div>` : '<p class="text-center text-slate-500 py-6">No Ohio legislative roster entries currently synchronized.</p>';
    }
  }

  bindExpansionForm() {
    const form = document.getElementById('vot-state-request-form');
    if (!form) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const payload = {
        submission_type: 'suggestion',
        category: 'State Expansion Request',
        text: `Requested State: ${document.getElementById('vot-req-state-name')?.value || ''} | Priority Reason: ${document.getElementById('vot-req-state-reason')?.value || ''}`,
        user_agent: navigator.userAgent || 'Anonymous Browser',
        submitted_at: new Date().toISOString()
      };
      const feedback = document.getElementById('vot-req-feedback');
      const submitBtn = form.querySelector('button[type="submit"]');
      try {
        if (submitBtn) submitBtn.disabled = true;
        await fetch(VOTALUME_CONFIG.REPORT_WEBHOOK_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
        if (feedback) {
          feedback.className = 'text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-3 rounded mt-3 block';
          feedback.textContent = 'Thank you. Your state expansion request has been logged into our master civic queue.';
        }
        form.reset();
      } catch (err) {
        if (feedback) {
          feedback.className = 'text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded mt-3 block';
          feedback.textContent = 'Network error submitting request. Please try again shortly.';
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
}
