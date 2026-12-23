(function () {
  'use strict';

  const DOC_URL = 'https://docs.google.com/document/d/1kxFv0UofWI1MuKZ0UIWzuqfdLUAfJkRgdC5OC5jUDKs/export?format=txt';
  const BALANCE = {
    status_quo: {
      title: 'U.S. Status Quo', inflows: [['Federal net revenue', 5.60, '#2563eb'], ['State & local own-source revenue', 3.40, '#059669']],
      outflows: [['Federal mandatory', 4.10, '#dc2626'], ['Federal discretionary', 2.10, '#ea580c'], ['Federal net interest', 1.20, '#b91c1c'], ['State & local direct programs', 3.40, '#d97706']]
    },
    utopia: {
      title: 'Hybrid AI Utopia', inflows: [['Baseline federal revenue', 5.60, '#2563eb'], ['State & local own-source revenue', 3.40, '#059669'], ['Hybrid AI funding', 4.50, '#7c3aed']],
      outflows: [['Universal Survival Dividend', 4.80, '#0891b2'], ['State & local direct programs', 3.40, '#d97706'], ['Federal discretionary', 2.10, '#ea580c'], ['Federal net interest', 1.20, '#b91c1c'], ['Remaining safeguards', 1.50, '#dc2626']]
    }
  };
  const RPP = [
    ['Rural', 0.85, 2040], ['Ohio', 0.93, 2232], ['Texas', 0.98, 2352],
    ['National baseline', 1.00, 2400], ['New York', 1.08, 2592], ['California', 1.11, 2664], ['Urban cap', 1.25, 3000]
  ];
  let balanceMode = 'both';
  const FUNDING = [
    { id: 'royalty', title: '15% Border-Adjusted AI Compute Royalty', yield: 1.25, active: true, desc: 'Revenue from frontier AI tokens, inference, and hyperscale data-center compute.' },
    { id: 'equity', title: '10%–15% Public Sovereign AI Equity Stake', yield: 1.10, active: true, desc: 'A public dividend pool seeded from domestic foundational AI equity.' },
    { id: 'curve', title: 'Option B Smooth 95% Progressive Curve', yield: 1.35, active: true, desc: 'A continuous curve that reaches 95% marginal tax above $100 million.' },
    { id: 'basis', title: 'Abolish Stepped-Up Basis', yield: 0.42, active: true, desc: 'Close generational unrealized capital-gain resets above $10 million.' },
    { id: 'loans', title: 'Tax Stock-Backed Loans', yield: 0.38, active: true, desc: 'Treat qualifying securities-backed credit lines above $1 million as realization events.' },
    { id: 'corporate', title: 'Corporate Rate Modernization (21% to 28%)', yield: 0.45, active: false, desc: 'Phase corporate rates upward with automation and job-loss milestones.' }
  ];
  const PHASES = [
    ['Phase 1: 20% displacement', '32-hour workweek', 'Base USD floor', 'AI royalty + corporate minimum'],
    ['Phase 2: 50% displacement', '24-hour workweek', 'Universal population dividend', 'Sovereign equity + Option B'],
    ['Phase 3: 80%+ post-scarcity', 'Voluntary civic labor', 'Full USD + commons', 'Automated sovereign wealth engine']
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function balanceColumn(key) {
    const model = BALANCE[key];
    const inflow = model.inflows.reduce((sum, item) => sum + item[1], 0);
    const outflow = model.outflows.reduce((sum, item) => sum + item[1], 0);
    const net = inflow - outflow;
    const bars = (items) => items.map(item => `<div class="balance-segment" style="width:${Math.max(2, item[1] / 14 * 100)}%;background:${item[2]}"><span>${escapeHtml(item[0])}: $${item[1].toFixed(2)}T</span></div>`).join('');
    return `<article class="balance-col-card"><h3>${escapeHtml(model.title)}</h3><div class="balance-total">Inflows $${inflow.toFixed(2)}T • Outflows $${outflow.toFixed(2)}T • <strong>${net >= 0 ? '+' : '-'}$${Math.abs(net).toFixed(2)}T ${net >= 0 ? 'surplus' : 'gap'}</strong></div><h4>Inflows</h4><div class="stacked-bar-track">${bars(model.inflows)}</div><h4>Outflows</h4><div class="stacked-bar-track">${bars(model.outflows)}</div></article>`;
  }

  function renderBalance() {
    const box = document.getElementById('utopia-balance-sheet-chart');
    if (!box) return;
    box.innerHTML = balanceMode === 'status_quo' ? balanceColumn('status_quo') : balanceMode === 'utopia' ? balanceColumn('utopia') : balanceColumn('status_quo') + balanceColumn('utopia');
  }

  function renderRpp() {
    const bars = document.getElementById('utopia-rpp-bars');
    if (bars) bars.innerHTML = RPP.map(([region, multiplier, monthly]) =>
      `<div class="utopia-rpp-row"><div><strong>${escapeHtml(region)}</strong><small>${multiplier}x local-cost adjustment</small></div><div class="utopia-rpp-track"><div style="width:${monthly / 3200 * 100}%"></div></div><strong>$${monthly.toLocaleString()}/mo</strong></div>`).join('');
    const ohio = document.getElementById('utopia-ohio-breakdown');
    if (ohio) ohio.innerHTML = '<ul><li>Housing and utilities: <strong>$880</strong></li><li>Food and essentials: <strong>$480</strong></li><li>Transit and fuel: <strong>$260</strong></li><li>Basic health and connectivity: <strong>$160</strong></li></ul><p><strong>Essentials: $1,780</strong></p><p>Base discretionary margin: <strong>$452/month</strong></p><p>With a 20% civic service bonus: <strong>$898/month</strong></p>';
  }

  function renderTaxCurve() {
    const box = document.getElementById('utopia-tax-curve-graph');
    if (!box) return;
    box.innerHTML = `<svg viewBox="0 0 800 320" role="img" aria-label="Option B smooth progressive tax curve compared with current brackets">
      <g stroke="#cbd5e1" stroke-dasharray="4"><line x1="80" y1="40" x2="760" y2="40"/><line x1="80" y1="100" x2="760" y2="100"/><line x1="80" y1="160" x2="760" y2="160"/><line x1="80" y1="220" x2="760" y2="220"/><line x1="80" y1="280" x2="760" y2="280"/></g>
      <line x1="80" y1="280" x2="760" y2="280" stroke="#475569"/><line x1="80" y1="40" x2="80" y2="280" stroke="#475569"/>
      <path d="M80 280 C180 270 240 230 320 200 C420 160 520 100 640 60 C700 45 730 42 760 40" fill="none" stroke="#2563eb" stroke-width="4"/>
      <path d="M80 256 L150 256 L150 227 L250 227 L250 196 L350 196 L350 186 L760 186" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5"/>
      <text x="70" y="285" text-anchor="end" font-size="11">0%</text><text x="70" y="45" text-anchor="end" font-size="11">95%</text><text x="80" y="305" font-size="11">$28.8K</text><text x="760" y="305" text-anchor="end" font-size="11">$100M+</text>
    </svg><div class="tax-curve-legend"><span><i class="curve-option-b"></i> Option B</span><span><i class="curve-baseline"></i> Current statutory brackets</span></div>`;
  }

  function fundingTotal() {
    const total = FUNDING.filter(item => item.active).reduce((sum, item) => sum + item.yield, 0);
    document.getElementById('total-funding-yield').textContent = `$${total.toFixed(2)}T`;
    const bar = document.getElementById('funding-progress-bar');
    if (bar) bar.style.width = `${Math.min(100, total / 4.80 * 100)}%`;
  }

  function renderFunding() {
    const grid = document.getElementById('utopia-funding-toggles');
    if (!grid) return;
    grid.innerHTML = FUNDING.map(item => `<article class="proposal-card ${item.active ? 'is-active' : ''}"><div class="proposal-header"><h4>${escapeHtml(item.title)}</h4><button class="btn btn-sm" data-funding-id="${item.id}" aria-pressed="${item.active}">${item.active ? 'ACTIVE — YES' : 'EXCLUDED — NO'}</button></div><p>${escapeHtml(item.desc)}</p><strong>Projected yield: $${item.yield.toFixed(2)}T/year</strong></article>`).join('');
    grid.querySelectorAll('[data-funding-id]').forEach(button => button.addEventListener('click', () => {
      const item = FUNDING.find(candidate => candidate.id === button.dataset.fundingId);
      if (item) { item.active = !item.active; renderFunding(); fundingTotal(); }
    }));
    fundingTotal();
  }

  function renderRoadmap() {
    const box = document.getElementById('utopia-phase-roadmap');
    if (box) box.innerHTML = PHASES.map((phase, index) => `<article class="phase-card phase-${index + 1}"><span class="phase-num">Step ${index + 1}</span><h3>${escapeHtml(phase[0])}</h3><p><strong>Workweek:</strong> ${escapeHtml(phase[1])}</p><p><strong>Dividend scope:</strong> ${escapeHtml(phase[2])}</p><p><strong>Primary revenue:</strong> ${escapeHtml(phase[3])}</p></article>`).join('');
  }

  function formatEntry(text) {
    const cleaned = text.trim();
    if (!cleaned) return '';
    const match = cleaned.match(/^(\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+[A-Z]{2,4}\])\s*(\[[^\]]+\])?/);
    let timestamp = '', tag = '', body = cleaned;
    if (match) { timestamp = match[1]; tag = match[2] || ''; body = cleaned.slice(match[0].length).trim(); }
    const lower = `${tag} ${body.slice(0, 80)}`.toLowerCase();
    const names = ['arthur', 'miles', 'clara', 'vera', 'rowan'];
    const speaker = names.find(name => lower.includes(name)) || 'roundtable';
    return `<article class="transcript-card" data-speaker="${speaker}"><div class="transcript-header"><span class="speaker-tag">${escapeHtml(speaker === 'roundtable' ? 'Roundtable Contributor' : speaker[0].toUpperCase() + speaker.slice(1))}</span><span class="timestamp-tag">${escapeHtml(timestamp)} ${escapeHtml(tag)}</span></div><div class="transcript-body"><p>${escapeHtml(body).replace(/\n\n+/g, '</p><p>').replace(/\n-/g, '<br/>• ')}</p></div></article>`;
  }

  async function fetchFeed() {
    const box = document.getElementById('utopia-transcript-content');
    if (!box) return;
    try {
      const response = await fetch(`${DOC_URL}&_t=${Date.now()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      const entries = text.split(/(?=\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+[A-Z]{2,4}\])/g).map(formatEntry).filter(Boolean);
      box.innerHTML = entries.length ? entries.join('') : '<div class="callout-empty">Live document loaded, but no timestamped entries were found yet.</div>';
    } catch (error) {
      box.innerHTML = `<div class="callout-warning">Pending workbook sync: live feed offline (${escapeHtml(error.message)}). Policy models remain available.</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-balance-mode]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-balance-mode]').forEach(candidate => candidate.classList.remove('active'));
      button.classList.add('active');
      balanceMode = button.dataset.balanceMode;
      renderBalance();
    }));
    document.querySelectorAll('[data-utopia-filter]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-utopia-filter]').forEach(candidate => candidate.classList.remove('active'));
      button.classList.add('active');
      const filter = button.dataset.utopiaFilter;
      document.querySelectorAll('#utopia-transcript-content .transcript-card').forEach(card => {
        card.style.display = filter === 'all' || card.dataset.speaker === filter ? 'block' : 'none';
      });
    }));
    renderBalance();
    renderRpp();
    renderTaxCurve();
    renderFunding();
    renderRoadmap();
    fetchFeed();
    document.getElementById('btn-refresh-utopia-feed')?.addEventListener('click', fetchFeed);
  });
})();
