/**
 * Votalume - Public Civic Intelligence Engine
 * Live 50-state rollout priority tracker and federal vs. state policy + COLA matrix.
 */

import { VOTALUME_CONFIG } from './config.js';
import { VotalumeDataEngine } from './votalume-data-engine.js';

export class VotalumeStage7Benchmarks {
  constructor() {
    this.registryStates = [];
    this.benchmarkRows = [];
    this.selectedState = 'ALL';
    this.selectedWave = 'ALL';
    this.selectedCategory = 'ALL';
    this.searchQuery = '';
  }

  async initializeStage7() {
    await this.loadLiveSheetData();
    this.renderRolloutPriorityRoadmap();
    this.renderBenchmarksExplorer();
  }

  async loadLiveSheetData() {
    try {
      const [rawRegistry, rawBenchmarks] = await Promise.all([
        VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.STATE_INDEX_SHEET_ID, VOTALUME_CONFIG.TABS.STATES_REGISTRY),
        VotalumeDataEngine.fetchSheetTab(VOTALUME_CONFIG.STATE_INDEX_SHEET_ID, VOTALUME_CONFIG.TABS.STATE_POLICY_BENCHMARKS)
      ]);
      if (rawRegistry?.length > 1) {
        this.registryStates = rawRegistry.slice(1).map((r, idx) => ({
          priorityOrder: idx + 1,
          code: (r[0] || '').trim(),
          name: (r[1] || '').trim(),
          status: (r[2] || 'Queued_Stage_S3').trim(),
          waveNumber: (r[3] || 'Wave 1').trim(),
          targetWindow: (r[5] || 'Schedule Pending').trim(),
          beaColaIndex: parseFloat(r[6]) || null,
          legislature: (r[9] || '').trim(),
          governor: (r[14] || '').trim(),
          govParty: (r[15] || '').trim(),
          officialUrl: (r[19] || 'https://www.usa.gov/state-government').trim(),
          billsCount: parseInt(r[21], 10) || 0,
          govActionsCount: parseInt(r[22], 10) || 0
        }));
      }
      if (rawBenchmarks?.length > 1) {
        const headers = rawBenchmarks[0].map(h => (h || '').trim());
        this.benchmarkRows = rawBenchmarks.slice(1).map(r => {
          const obj = {};
          headers.forEach((h, i) => { obj[h] = (r[i] || '').trim(); });
          return obj;
        });
      }
    } catch (err) {
      console.error('Stage 7 live sheet sync warning:', err);
    }
  }

  getBenchmarkMeta(stateCode) {
    return this.benchmarkRows.find(b => (b.State_Code || '').toUpperCase() === stateCode.toUpperCase()) || null;
  }

  renderRolloutPriorityRoadmap() {
    const mount = document.getElementById('vot-stage7-priority-roadmap');
    if (!mount) return;
    if (!this.registryStates.length) {
      mount.innerHTML = '<div class="p-4 bg-white border border-slate-200 rounded-lg text-xs text-slate-500">Synchronizing live 50-state priority queue from Google Sheets...</div>';
      return;
    }
    const waves = ['Wave 1', 'Wave 2', 'Wave 3', 'Wave 4', 'Wave 5'];
    const activeCount = this.registryStates.filter(s => /active|pilot/i.test(s.status)).length;
    mount.innerHTML = `<div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6"><div class="flex flex-wrap justify-between gap-2 pb-3 mb-4 border-b"><div><h3 class="text-base font-bold">Live 50-State Rollout Priority Schedule</h3><p class="text-xs text-slate-500">Pulled live from States_Registry.</p></div><div class="text-xs"><span class="px-2 py-1 rounded bg-emerald-50 text-emerald-700">${activeCount} Live / Pilot</span></div></div><div class="space-y-4">${waves.map(wave => {
      const states = this.registryStates.filter(s => s.waveNumber === wave);
      if (!states.length) return '';
      return `<div class="border rounded-lg p-3 bg-slate-50"><div class="flex justify-between mb-2"><strong class="text-xs">${wave}</strong><span class="text-xs">${states.length} states</span></div><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">${states.map(st => {
        const isLive = /active|pilot/i.test(st.status);
        return `<div class="border rounded p-2 text-xs ${isLive ? 'bg-emerald-50 border-emerald-300' : 'bg-white'}"><strong>#${st.priorityOrder} ${VotalumeDataEngine.escapeHTML(st.code)}</strong><div>${VotalumeDataEngine.escapeHTML(st.name)}</div><div class="text-slate-500 mt-1">${isLive ? 'Live / Pilot' : 'Coming Soon'} - ${VotalumeDataEngine.escapeHTML(st.targetWindow)}</div></div>`;
      }).join('')}</div></div>`;
    }).join('')}</div></div>`;
  }

  renderBenchmarksExplorer() {
    const mount = document.getElementById('vot-stage7-benchmarks');
    if (!mount) return;
    mount.innerHTML = `<div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm"><div class="pb-4 mb-5 border-b"><h3 class="text-lg font-bold">50-State Rights, Protections &amp; Benefits vs. Federal Minimums + COLA</h3><p class="text-xs text-slate-600 mt-1">Compare federal baseline floors against state laws and purchasing power. Live sheet updates appear automatically.</p></div><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5"><select id="vot-s7-state-filter" class="border rounded px-2 py-1.5 text-xs"><option value="ALL">All 50 States</option>${this.registryStates.map(s => `<option value="${VotalumeDataEngine.escapeHTML(s.code)}">${VotalumeDataEngine.escapeHTML(s.name)} (${VotalumeDataEngine.escapeHTML(s.code)})</option>`).join('')}</select><select id="vot-s7-wave-filter" class="border rounded px-2 py-1.5 text-xs"><option value="ALL">All Waves</option>${['Wave 1','Wave 2','Wave 3','Wave 4','Wave 5'].map(w => `<option>${w}</option>`).join('')}</select><select id="vot-s7-cat-filter" class="border rounded px-2 py-1.5 text-xs"><option value="ALL">All Policy Areas</option><option>Wages &amp; Paychecks</option><option>Family &amp; Medical Leave</option><option>Worker Protections</option><option>Health Care &amp; Coverage</option></select><input type="text" id="vot-s7-search" placeholder="Search state or code" class="border rounded px-2 py-1.5 text-xs"></div><div id="vot-s7-cards-container"></div></div>`;
    document.getElementById('vot-s7-state-filter')?.addEventListener('change', e => { this.selectedState = e.target.value; this.renderBenchmarkCards(); });
    document.getElementById('vot-s7-wave-filter')?.addEventListener('change', e => { this.selectedWave = e.target.value; this.renderBenchmarkCards(); });
    document.getElementById('vot-s7-search')?.addEventListener('input', e => { this.searchQuery = e.target.value.trim().toLowerCase(); this.renderBenchmarkCards(); });
    this.renderBenchmarkCards();
  }

  renderBenchmarkCards() {
    const container = document.getElementById('vot-s7-cards-container');
    if (!container) return;
    const filtered = this.registryStates.filter(st => {
      if (this.selectedState !== 'ALL' && st.code !== this.selectedState) return false;
      if (this.selectedWave !== 'ALL' && st.waveNumber !== this.selectedWave) return false;
      if (this.searchQuery && !`${st.name} ${st.code}`.toLowerCase().includes(this.searchQuery)) return false;
      return true;
    });
    container.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">${filtered.map(st => {
      const bm = this.getBenchmarkMeta(st.code) || {};
      const bea = parseFloat(bm.BEA_RPP_COLA_Index) || st.beaColaIndex;
      const meric = parseFloat(bm.MERIC_Composite_Index) || null;
      const lockTarget = bm.Stage_7_Lock_Target || 'Feb 21, 2027';
      const isVerified = /verified|pilot|active/i.test(`${bm.Benchmark_Status || ''} ${st.status}`);
      return `<div class="border ${isVerified ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200 bg-white'} rounded-lg p-4 shadow-sm"><div class="flex justify-between mb-2"><div><div class="text-[10px] text-slate-500">Priority #${st.priorityOrder} · ${VotalumeDataEngine.escapeHTML(st.waveNumber)}</div><h4 class="text-base font-bold">${VotalumeDataEngine.escapeHTML(st.name)} <span class="text-slate-400">(${VotalumeDataEngine.escapeHTML(st.code)})</span></h4></div><span class="text-[11px] px-2 py-0.5 h-fit rounded ${isVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-50 text-amber-800'}">${isVerified ? 'Baseline Verified' : 'Coming Soon'}</span></div><div class="p-2 rounded bg-slate-50 border text-[11px] mb-3"><div>Est. Window: <strong>${VotalumeDataEngine.escapeHTML(st.targetWindow)}</strong></div><div>Stage 7 Lock: ${VotalumeDataEngine.escapeHTML(lockTarget)}</div></div><div class="grid grid-cols-2 gap-2 text-xs mb-3"><div class="border rounded p-2"><span class="text-slate-500 block">BEA RPP COLA</span><strong>${bea ? `${bea.toFixed(1)} (U.S. = 100.0)` : 'Coming Soon'}</strong></div><div class="border rounded p-2"><span class="text-slate-500 block">MERIC Cost Index</span><strong>${meric ? meric.toFixed(1) : 'Coming Soon'}</strong></div></div><div class="text-xs border rounded p-2 mb-3"><strong>${isVerified ? 'Federal Floor vs. State Statutory Protections' : 'State Statutory Comparison: Coming Soon'}</strong><p class="text-slate-600 mt-1">${bea ? `COLA-adjusted $7.25 federal floor: $${(7.25 * (bea / 100)).toFixed(2)} per hour.` : `Full comparison scheduled in ${VotalumeDataEngine.escapeHTML(st.waveNumber)} (${VotalumeDataEngine.escapeHTML(st.targetWindow)}).`}</p></div><a href="${VotalumeDataEngine.escapeHTML(st.officialUrl)}" target="_blank" rel="noopener" class="text-blue-600 text-[11px]">Official State Portal (.gov)</a></div>`;
    }).join('')}</div>`;
  }
}
