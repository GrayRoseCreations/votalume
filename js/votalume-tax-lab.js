/**
 * Votalume Tax & Budget Lab Interactive Engine
 * Zero-build, pure vanilla JavaScript client.
 */
(function () {
  'use strict';

  const DOC_ID = '1vvw3lAcKrxG4KCnLPVQBOltCAh71ASu6s7-Bu3dic3w';
  const DOC_URL = `https://docs.google.com/document/d/${DOC_ID}/export?format=txt`;

  const BASELINE_BRACKETS = [
    { rate: '10%', range: '$0 to $11,600', impact: 'Basic subsistence income' },
    { rate: '12%', range: '$11,600 to $47,150', impact: 'Working class & moderate earners' },
    { rate: '22%', range: '$47,150 to $100,525', impact: 'Core middle class families' },
    { rate: '24%', range: '$100,525 to $191,950', impact: 'Upper-middle income earners' },
    { rate: '32%', range: '$191,950 to $243,725', impact: 'High professional earners' },
    { rate: '35%', range: '$243,725 to $609,350', impact: 'Top 2–3% high-bracket earners' },
    { rate: '37%', range: 'Over $609,350', impact: 'Top federal marginal rate' }
  ];

  const DEFAULT_PROPOSAL = {
    source: 'Roundtable Initial Baseline',
    summary: 'Seven-tier progressive tax schedule with expanded 0% subsistence floor and targeted top wealth tiers.',
    brackets: [
      { tier: 'Tier 1', rate: '0%', range: '$0 to $15,000', impact: 'Untaxed survival allowance' },
      { tier: 'Tier 2', rate: '10%', range: '$15,001 to $45,000', impact: 'Working-class tax reduction' },
      { tier: 'Tier 3', rate: '18%', range: '$45,001 to $120,000', impact: 'Middle-class stability tier' },
      { tier: 'Tier 4', rate: '26%', range: '$120,001 to $400,000', impact: 'Upper professional bracket' },
      { tier: 'Tier 5', rate: '35%', range: '$400,001 to $1,000,000', impact: 'High earner standard' },
      { tier: 'Tier 6', rate: '44%', range: '$1,000,001 to $10,000,000', impact: 'Wage/capital gains parity' },
      { tier: 'Tier 7', rate: '54%', range: 'Over $10,000,000', impact: 'Ultra-wealth soft-cap rate' }
    ],
    revenueCurrent: [
      { label: 'Individual Income Tax', pct: 49, color: '#3b82f6' },
      { label: 'Payroll Taxes (FICA)', pct: 36, color: '#60a5fa' },
      { label: 'Corporate Income Tax', pct: 9, color: '#93c5fd' },
      { label: 'Excise / Customs / Other', pct: 6, color: '#cbd5e1' }
    ],
    revenueProposed: [
      { label: 'Individual & Capital Parity', pct: 45, color: '#059669' },
      { label: 'Payroll (Cap Lifted >$400k)', pct: 28, color: '#10b981' },
      { label: 'Corporate Base Harmonization', pct: 15, color: '#34d399' },
      { label: 'Ultra-Wealth Surcharge', pct: 12, color: '#6ee7b7' }
    ],
    avoidanceReforms: [
      { mechanism: 'capital-gains', status: 'Consensus Candidate', impact: 'Equalize wage and capital gains rates above $1M threshold.' },
      { mechanism: 'buy-borrow-die', status: 'Active Deliberation', impact: 'Cap stepped-up basis exemption at $5M per estate.' },
      { mechanism: 'carried-interest', status: 'Consensus Candidate', impact: 'Reclassify private equity profits as standard wage income.' },
      { mechanism: 'offshore-profit', status: 'Under Review', impact: 'Global minimum effective corporate tax enforcement of 21%.' }
    ]
  };

  const AGENT_MAP = {
    'Arthur': 'Arthur (Chat 1)',
    'Miles': 'Miles (Chat 2)',
    'Clara': 'Clara (Chat 3)',
    'Vera': 'Vera (Chat 4)',
    'Rowan': 'Rowan (Chat 5+)'
  };

  let activeProposalData = JSON.parse(JSON.stringify(DEFAULT_PROPOSAL));

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderBracketsTable() {
    const tbody = document.getElementById('brackets-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    const propBrackets = activeProposalData.brackets || [];
    const maxRows = Math.max(BASELINE_BRACKETS.length, propBrackets.length);
    for (let i = 0; i < maxRows; i++) {
      const base = BASELINE_BRACKETS[i] || { rate: '—', range: '—', impact: '—' };
      const prop = propBrackets[i] || { rate: '—', range: '—', impact: '—' };
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><strong>${escapeHtml(base.rate)}</strong> <span class="tax-lab-rate-divider">/</span> <strong class="tax-lab-proposed-rate">${escapeHtml(prop.rate)}</strong></td><td>${escapeHtml(base.range)}</td><td><strong>${escapeHtml(prop.range || prop.incomeRange || '—')}</strong></td><td>${escapeHtml(prop.impact || prop.note || '—')}</td>`;
      tbody.appendChild(tr);
    }
    const tag = document.getElementById('proposal-source-tag');
    if (tag) tag.textContent = `Live Proposal: ${activeProposalData.source || 'Active Consensus'}`;
  }

  function renderBars(containerId, data) {
    const container = document.getElementById(containerId);
    if (!container || !Array.isArray(data)) return;
    container.innerHTML = '';
    data.forEach(item => {
      const pct = Number(item.pct) || 0;
      const row = document.createElement('div');
      row.className = 'chart-bar-row';
      row.innerHTML = `<span class="chart-label">${escapeHtml(item.label || item.source || 'Revenue Source')}</span><div class="chart-bar-track"><div class="chart-bar-fill" style="width:${pct}%;background-color:${escapeHtml(item.color || '#059669')};"></div></div><span class="chart-pct">${pct}%</span>`;
      container.appendChild(row);
    });
  }

  function renderRevenueCharts() {
    renderBars('current-bars-container', activeProposalData.revenueCurrent);
    renderBars('proposed-bars-container', activeProposalData.revenueProposed || activeProposalData.revenueMix || []);
  }

  function renderAvoidanceBadges() {
    if (!Array.isArray(activeProposalData.avoidanceReforms)) return;
    activeProposalData.avoidanceReforms.forEach(ref => {
      const el = document.querySelector(`[data-avoidance-mechanism="${ref.mechanism}"]`);
      if (!el) return;
      const statusBadge = el.querySelector('.avoidance-status-badge');
      const impactText = el.querySelector('.avoidance-proposal-text');
      if (statusBadge && ref.status) statusBadge.textContent = ref.status;
      if (impactText && ref.impact) impactText.textContent = ref.impact;
    });
  }

  function parseGoogleDocText(rawText) {
    if (!rawText || typeof rawText !== 'string') return;
    const regex = /\[LEADING_PROPOSAL_JSON\]\s*([\s\S]*?)(?:\[\/LEADING_PROPOSAL_JSON\]|(?=\n\n|\n\[|$))/g;
    let match;
    let latestParsed = null;
    while ((match = regex.exec(rawText)) !== null) {
      try {
        const obj = JSON.parse(match[1].trim());
        if (obj && (Array.isArray(obj.brackets) || Array.isArray(obj.revenueMix) || Array.isArray(obj.revenueProposed))) latestParsed = obj;
      } catch (e) {}
    }
    if (!latestParsed) return;
    activeProposalData.source = latestParsed.version || latestParsed.source || 'Roundtable Live Update';
    if (Array.isArray(latestParsed.brackets)) activeProposalData.brackets = latestParsed.brackets;
    if (Array.isArray(latestParsed.revenueMix)) activeProposalData.revenueProposed = latestParsed.revenueMix;
    if (Array.isArray(latestParsed.revenueProposed)) activeProposalData.revenueProposed = latestParsed.revenueProposed;
    if (Array.isArray(latestParsed.avoidanceReforms)) activeProposalData.avoidanceReforms = latestParsed.avoidanceReforms;
  }

  function formatTranscriptEntry(entryText) {
    const cleaned = entryText.replace(/\[LEADING_PROPOSAL_JSON\][\s\S]*?(?:\[\/LEADING_PROPOSAL_JSON\]|(?=\n\n|$))/g, '').trim();
    if (!cleaned) return null;
    const authorMatch = cleaned.match(/^(Arthur|Miles|Clara|Vera|Rowan|Chat\s*[1-5])/i);
    const authorName = authorMatch ? (AGENT_MAP[authorMatch[1]] || authorMatch[1]) : 'Civic Deliberation';
    return `<div class="transcript-card"><div class="transcript-card-header"><span class="tax-lab-agent-badge">${escapeHtml(authorName)}</span></div><div class="transcript-card-body">${escapeHtml(cleaned)}</div></div>`;
  }

  async function fetchLiveFeed() {
    const transcriptEl = document.getElementById('transcript-content');
    if (!transcriptEl) return;
    try {
      const res = await fetch(`${DOC_URL}&_t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
      const text = await res.text();
      parseGoogleDocText(text);
      const sectionContent = text.includes('Section 3') ? text.split('Section 3')[1] : text;
      const rawEntries = sectionContent.split(/\n(?=[A-Z][a-z]+ \(Chat|\b(?:Arthur|Miles|Clara|Vera|Rowan)\b)/g);
      const cards = rawEntries.map(formatTranscriptEntry).filter(Boolean);
      transcriptEl.innerHTML = cards.length ? cards.join('') : escapeHtml(sectionContent.trim() || 'Awaiting consensus entries...');
      renderBracketsTable();
      renderRevenueCharts();
      renderAvoidanceBadges();
    } catch (err) {
      transcriptEl.textContent = `Deliberation feed temporarily offline (${err.message}). Displaying verified baseline proposal.`;
      renderBracketsTable();
      renderRevenueCharts();
      renderAvoidanceBadges();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderBracketsTable();
    renderRevenueCharts();
    renderAvoidanceBadges();
    fetchLiveFeed();
    const refreshBtn = document.getElementById('btn-refresh-feed');
    if (refreshBtn) refreshBtn.addEventListener('click', fetchLiveFeed);
    setInterval(fetchLiveFeed, 60000);
  });
})();
