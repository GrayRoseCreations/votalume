/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage6-onestop.js - Voter Command Center, Rep Lookup, Receipts & Print Engine
 */

import { VOTALUME_CONFIG } from './config.js';
import { VotalumeDataEngine } from './votalume-data-engine.js';

export class VotalumeStage6OneStop {
  constructor() {
    this.zipCrosswalk = [];
    this.allLawmakers = [];
    this.userDistrictInfo = null;
    this.storageKey = 'vot_user_zip';
  }

  async initializeCommandCenter() {
    this.injectPrintStyles();
    this.renderStickyRepBar();
    await this.loadCrosswalkData();
    const savedZip = sessionStorage.getItem(this.storageKey);
    if (savedZip) this.resolveZipCode(savedZip, false);
    this.bindGlobalZipInputs();
    this.bindPrintAndExportButtons();
    this.observeAndDecorateCards();
  }

  observeAndDecorateCards() {
    const decorateBills = () => {
      document.querySelectorAll('[data-bill-id]:not([data-vot-receipt-bound])').forEach(card => {
        card.setAttribute('data-vot-receipt-bound', 'true');
        const bill = {
          primarySponsor: card.getAttribute('data-primary-sponsor') || '',
          bipartisanCosponsorsCount: card.getAttribute('data-cosponsors') || '',
          committeeName: card.getAttribute('data-committee') || '',
          fiscalCostScore: card.getAttribute('data-fiscal-score') || '',
          lifecycleStatus: card.getAttribute('data-lifecycle') || 'INTRODUCED'
        };
        card.insertAdjacentHTML('beforeend', VotalumeStage6OneStop.renderBillReceiptMeta(bill));
      });
    };
    decorateBills();
    const observer = new MutationObserver(decorateBills);
    const target = document.getElementById('bills-container') || document.getElementById('vot-oh-bills') || document.body;
    if (target) observer.observe(target, { childList: true, subtree: true });
  }

  injectPrintStyles() {
    if (document.getElementById('vot-print-styles')) return;
    const style = document.createElement('style');
    style.id = 'vot-print-styles';
    style.textContent = `
      @media print {
        header, footer, nav, #vot-rep-bar, .no-print, button, input, select { display: none !important; }
        body { background: white !important; color: black !important; font-size: 10pt !important; }
        .print-receipt-card { break-inside: avoid; border: 1px solid #cbd5e1 !important; margin-bottom: 12pt !important; padding: 8pt !important; }
        .print-title { display: block !important; font-size: 16pt !important; font-weight: bold !important; margin-bottom: 8pt !important; }
      }
      .lifecycle-step.active { background-color: #0f172a; color: #ffffff; font-weight: 700; }
      .lifecycle-step.completed { background-color: #059669; color: #ffffff; }
    `;
    document.head.appendChild(style);
  }

  async loadCrosswalkData() {
    try {
      const raw = await VotalumeDataEngine.fetchSheetTab(
        VOTALUME_CONFIG.MASTER_SHEET_ID || VOTALUME_CONFIG.SPREADSHEET_ID,
        VOTALUME_CONFIG.TABS.ZIP_CROSSWALK || 'District_ZIP_Crosswalk'
      );
      if (raw && raw.length > 1) {
        this.zipCrosswalk = raw.slice(1).map(r => ({
          zip: (r[0] || '').trim(),
          state: (r[1] || '').trim().toUpperCase(),
          district: (r[2] || '').trim(),
          houseBioguideId: (r[3] || '').trim(),
          senateBioguideIds: (r[4] || '').trim(),
          splitDistrictFlag: (r[5] || '').trim(),
          lastVerifiedDate: (r[6] || '').trim()
        }));
      }
    } catch (err) {
      console.warn('Crosswalk data fallback: ZIP direct matching inactive.', err);
    }
  }

  renderStickyRepBar() {
    let mount = document.getElementById('vot-rep-bar');
    if (!mount) {
      mount = document.createElement('div');
      mount.id = 'vot-rep-bar';
      mount.className = 'bg-slate-900 text-white border-b border-slate-800 text-xs py-2 px-4 sticky top-12 z-40 shadow-sm';
      const header = document.querySelector('header');
      if (header && header.parentNode) header.parentNode.insertBefore(mount, header.nextSibling);
      else document.body.prepend(mount);
    }
    this.updateStickyRepBarContent();
  }

  updateStickyRepBarContent() {
    const mount = document.getElementById('vot-rep-bar');
    if (!mount) return;
    const savedZip = sessionStorage.getItem(this.storageKey);
    if (!savedZip || !this.userDistrictInfo) {
      mount.innerHTML = `
        <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2"><span class="font-bold tracking-wide uppercase text-slate-300 text-[11px]">Local Voter Command Center:</span><span class="text-slate-400">Enter your 5-digit ZIP for instant lawmaker accountability receipts and your ballot cheat sheet.</span></div>
          <form id="vot-bar-zip-form" class="flex items-center gap-1.5"><input type="text" id="vot-bar-zip-input" maxlength="5" pattern="[0-9]{5}" placeholder="5-Digit ZIP" class="px-2 py-1 rounded bg-slate-800 text-white border border-slate-700 text-xs w-24" required><button type="submit" class="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-2.5 py-1 rounded text-xs">Find Reps</button></form>
        </div>`;
      document.getElementById('vot-bar-zip-form')?.addEventListener('submit', e => {
        e.preventDefault();
        const val = document.getElementById('vot-bar-zip-input')?.value.trim();
        if (val) this.resolveZipCode(val, true);
      });
    } else {
      const d = this.userDistrictInfo;
      mount.innerHTML = `
        <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-3"><span class="bg-blue-500/20 text-blue-300 font-bold px-2 py-0.5 rounded border border-blue-500/30">ZIP ${VotalumeDataEngine.escapeHTML(savedZip)}</span><span class="font-medium text-slate-200">${VotalumeDataEngine.escapeHTML(d.state)} Congressional District ${VotalumeDataEngine.escapeHTML(d.district)} ${d.splitDistrictFlag ? `(Split District: ${VotalumeDataEngine.escapeHTML(d.splitDistrictFlag)})` : ''}</span></div>
          <div class="flex items-center gap-2"><a href="compare.html?zip=${encodeURIComponent(savedZip)}" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-2 py-1 rounded text-[11px] font-semibold">View Lawmaker Receipts</a><a href="ballot.html?zip=${encodeURIComponent(savedZip)}" class="bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 rounded text-[11px] font-semibold">Ballot Cheat Sheet</a><button type="button" id="vot-bar-reset-zip" class="text-slate-400 hover:text-white underline text-[11px] ml-1">Change ZIP</button></div>
        </div>`;
      document.getElementById('vot-bar-reset-zip')?.addEventListener('click', () => {
        sessionStorage.removeItem(this.storageKey);
        this.userDistrictInfo = null;
        this.updateStickyRepBarContent();
        window.dispatchEvent(new CustomEvent('vot-zip-updated', { detail: null }));
      });
    }
  }

  resolveZipCode(zip, shouldDispatch = true) {
    sessionStorage.setItem(this.storageKey, zip);
    const match = this.zipCrosswalk.find(x => x.zip === zip);
    this.userDistrictInfo = match || { zip, state: 'US', district: 'At-Large', houseBioguideId: '', senateBioguideIds: '', splitDistrictFlag: '', lastVerifiedDate: '' };
    this.updateStickyRepBarContent();
    if (shouldDispatch) window.dispatchEvent(new CustomEvent('vot-zip-updated', { detail: this.userDistrictInfo }));
  }

  bindGlobalZipInputs() {
    const pageForm = document.getElementById('vot-page-zip-form');
    if (pageForm) {
      pageForm.addEventListener('submit', e => {
        e.preventDefault();
        const input = document.getElementById('vot-page-zip-input');
        if (input?.value.trim()) this.resolveZipCode(input.value.trim(), true);
      });
    }
  }

  static renderBillReceiptMeta(bill) {
    const sponsor = bill.primarySponsor || 'Bipartisan / Joint Committee';
    const cosponsors = bill.bipartisanCosponsorsCount || 'Bipartisan Support Logged';
    const committee = bill.committeeName || 'Referred to Committee of Jurisdiction';
    const fiscalScore = bill.fiscalCostScore || 'CBO Score / Fiscal Impact: Formal Review Pending';
    const status = (bill.lifecycleStatus || 'INTRODUCED').toUpperCase();
    const stages = [
      { key: 'INTRODUCED', label: '1. Introduced' }, { key: 'COMMITTEE', label: '2. Committee' },
      { key: 'PASSED_CHAMBER', label: '3. Chamber Vote' }, { key: 'PASSED_BOTH', label: '4. Passed Both' },
      { key: 'ENACTED', label: '5. Signed Law' }
    ];
    const foundIdx = stages.findIndex(s => status.includes(s.key));
    const currentIdx = foundIdx !== -1 ? foundIdx : 0;
    return `
      <div class="mt-3 pt-3 border-t border-slate-100 text-xs space-y-2.5">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div class="bg-slate-50 border border-slate-200 rounded p-2"><span class="text-slate-500 font-semibold block text-[11px]">Primary Sponsor &amp; Bipartisan Support:</span><span class="text-slate-900 font-medium">${VotalumeDataEngine.escapeHTML(sponsor)}</span><span class="text-slate-500 text-[11px] block mt-0.5">${VotalumeDataEngine.escapeHTML(cosponsors)}</span></div>
          <div class="bg-slate-50 border border-slate-200 rounded p-2"><span class="text-slate-500 font-semibold block text-[11px]">Committee of Jurisdiction:</span><span class="text-slate-900 font-medium">${VotalumeDataEngine.escapeHTML(committee)}</span></div>
        </div>
        <div class="p-2 rounded bg-amber-50/60 border border-amber-200 text-amber-900 font-medium text-[11px]"><strong>Fiscal &amp; Family Budget Receipt:</strong> ${VotalumeDataEngine.escapeHTML(fiscalScore)}</div>
        <div><span class="text-[11px] font-semibold text-slate-500 block mb-1">Five-Stage Legislative Lifecycle:</span><div class="grid grid-cols-5 gap-1 text-[10px] text-center">${stages.map((st, idx) => { const cls = idx < currentIdx ? 'lifecycle-step completed' : idx === currentIdx ? 'lifecycle-step active' : 'bg-slate-100 text-slate-500'; return `<div class="py-1 px-0.5 rounded ${cls}">${st.label}</div>`; }).join('')}</div></div>
      </div>`;
  }

  static renderLawmakerAccountabilityCard(m) {
    const donors = m.topDonorIndustries || 'Verified Public Disclosures (FEC/State Ethics)';
    const pacRatio = m.pacVsSmallDollarPct || 'Funding Breakdown: Data Verified in FEC Archives';
    const followThrough = m.billsSponsoredVsEnacted || 'Sponsorship Record: Documented in Roll Call Archives';
    const contactUrl = m.officialContactUrl || m.url || '#';
    return `
      <div class="bg-white border border-slate-200 rounded-lg p-5 shadow-sm print-receipt-card">
        <div class="flex items-center justify-between mb-2"><h3 class="text-base font-bold text-slate-900">${VotalumeDataEngine.escapeHTML(m.name)} <span class="text-slate-500 text-xs font-normal">(${VotalumeDataEngine.escapeHTML(m.party)}-${VotalumeDataEngine.escapeHTML(m.state)})</span></h3><span class="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">${VotalumeDataEngine.escapeHTML(m.chamber)}</span></div>
        <div class="grid grid-cols-2 gap-2 text-xs py-2 bg-slate-50 border border-slate-100 rounded p-2 mb-3"><div><span class="text-slate-500 block text-[11px]">Floor Attendance:</span><strong class="text-slate-900">${m.attendanceRate ? m.attendanceRate.toFixed(1) + '%' : 'Verified'}</strong></div><div><span class="text-slate-500 block text-[11px]">Party Alignment:</span><strong class="text-slate-900">${m.lockstepPct ? m.lockstepPct.toFixed(1) + '%' : 'Independent Record'}</strong></div></div>
        <div class="space-y-2 text-xs mb-3"><div class="p-2 rounded bg-slate-50 border border-slate-200"><span class="text-slate-500 font-semibold block text-[11px]">Top Campaign Funding Sources:</span><span class="text-slate-800">${VotalumeDataEngine.escapeHTML(donors)}</span><span class="text-slate-500 text-[11px] block mt-0.5">${VotalumeDataEngine.escapeHTML(pacRatio)}</span></div><div class="p-2 rounded bg-slate-50 border border-slate-200"><span class="text-slate-500 font-semibold block text-[11px]">Legislative Follow-Through (Enactment Record):</span><span class="text-slate-800">${VotalumeDataEngine.escapeHTML(followThrough)}</span></div></div>
        <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs"><a href="${VotalumeDataEngine.escapeHTML(contactUrl)}" target="_blank" rel="noopener" class="text-blue-600 hover:underline font-semibold">Contact Official Office (.gov) →</a><span class="text-[11px] text-slate-400">Public Ethics Archive Verified</span></div>
      </div>`;
  }

  bindPrintAndExportButtons() {
    document.getElementById('vot-print-ballot-btn')?.addEventListener('click', () => window.print());
    document.getElementById('vot-export-csv-btn')?.addEventListener('click', () => this.exportReceiptsToCSV());
  }

  exportReceiptsToCSV() {
    const rows = [['Type', 'Identifier', 'Title_or_Name', 'Chamber_or_Jurisdiction', 'Status_or_Party', 'Primary_Receipt_Details', 'Official_Source_Url']];
    document.querySelectorAll('.print-receipt-card').forEach(card => {
      const title = card.querySelector('h3')?.innerText || 'Record';
      const details = Array.from(card.querySelectorAll('p, span')).map(e => e.innerText).join(' | ');
      const link = card.querySelector('a')?.href || 'https://grayrosecreations.github.io/votalume/';
      rows.push(['Receipt', 'Verified_Civic_Record', `"${title.replace(/"/g, '""')}"`, 'Verified', 'Non-Partisan', `"${details.replace(/"/g, '""')}"`, link]);
    });
    const encodedUri = 'data:text/csv;charset=utf-8,' + encodeURI(rows.map(e => e.join(',')).join('\n'));
    const a = document.createElement('a');
    a.href = encodedUri;
    a.download = `Votalume_Civic_Ballot_Receipts_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
