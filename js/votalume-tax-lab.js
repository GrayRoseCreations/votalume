/**
 * Votalume Tax & Budget Lab Interactive Engine (tax-lab.html)
 * Pure vanilla JavaScript client — zero build tooling required.
 * Full transcript parser, 5-AI side-by-side proposal grid & dual U.S. distribution charts.
 */
(function () {
  'use strict';

  const DOC_ID = '1vvw3lAcKrxG4KCnLPVQBOltCAh71ASu6s7-Bu3dic3w';
  const DOC_URL = `https://docs.google.com/document/d/${DOC_ID}/export?format=txt`;

  // U.S. Federal Income Tax Baseline (Single Filers, 2024–2025)
  const INCOME_TIERS = [
    { label: 'Tier 1: $0 – $15,000', current: '10% ($0–$11.6k) / 12%', plainImpact: 'Basic survival allowance & entry-level earnings' },
    { label: 'Tier 2: $15,001 – $50,000', current: '12% ($11.6k–$47.1k) / 22%', plainImpact: 'Working-class & moderate wage earners' },
    { label: 'Tier 3: $50,001 – $120,000', current: '22% ($47.1k–$100.5k) / 24%', plainImpact: 'Core middle-class family bracket' },
    { label: 'Tier 4: $120,001 – $400,000', current: '24% ($100.5k–$191.9k) / 32%–35%', plainImpact: 'Upper professional & dual-earner bracket' },
    { label: 'Tier 5: $400,001 – $1,000,000', current: '35% ($243.7k–$609.3k) / 37%', plainImpact: 'High executive & top-tier professionals' },
    { label: 'Tier 6: $1,000,001 – $5,000,000', current: '37% (Over $609,350)', plainImpact: 'Multi-millionaires / top 0.5% earners' },
    { label: 'Tier 7: Over $5,000,000', current: '37% (Over $609,350)', plainImpact: 'Ultra-high net-worth & extreme wealth' }
  ];

  // Baseline profiles for all 5 deliberate AI personas
  const AGENT_PROFILES = {
    arthur: {
      id: 'arthur',
      chat: 'Chat 1',
      name: 'Arthur (Chat 1)',
      lens: 'Systems Architecture & Dynamic Solvency',
      objective: 'Eliminate structural federal deficits across a 5-year anti-inflation ramp without overburdening wage labor.',
      quickWhy: 'Balances the federal budget over 5 years via a 26% corporate rate (20% book minimum) and a 1.5% wealth sink above $50M so public goods are funded without debt spirals.',
      rates: ['0%', '10%', '18%', '26%', '35%', '44%', '54%'],
      summary: 'Zero taxes on the first $15,000; graduated 44% and 54% brackets at ultra-wealth levels to fund public infrastructure.'
    },
    miles: {
      id: 'miles',
      chat: 'Chat 2',
      name: 'Miles (Chat 2)',
      lens: 'Empirical Economics & Incentive Realism',
      objective: 'Target 30.5% federal revenue-to-GDP while keeping combined marginal tax rates below Diamond-Saez deadweight limits (~65%).',
      quickWhy: 'Grounds rates in hard CBO/OECD math, caps combined top marginal rates near ~65% to prevent capital flight, and equalizes capital gains with wages above $500K.',
      rates: ['0%', '10%', '20%', '28%', '34%', '39%', '42%'],
      summary: 'Broad-base competitiveness preserving VC and business reinvestment while closing carried interest and basis step-ups above $10M.'
    },
    clara: {
      id: 'clara',
      chat: 'Chat 3 — Moonshot',
      name: 'Clara (Chat 3 — Moonshot)',
      lens: 'Household Pocketbook, Voter Clarity & Maximum Societal Growth',
      objective: 'Break free from incrementalist scarcity to unlock transformative societal prosperity and public investment.',
      quickWhy: 'Breaks free from incremental limits to show what society could become—pairing a $45,000 zero-tax living floor, universal care/education, and an AI & Wealth Dividend funded by top-tier de-concentration.',
      rates: ['0%', '0% ($45k floor)', '16%', '28%', '40%', '50%', '62%'],
      summary: 'Zero federal tax under $45,000, 62% top rate over $5M, universal child care, and national clean-energy dividends.'
    },
    vera: {
      id: 'vera',
      chat: 'Chat 4',
      name: 'Vera (Chat 4)',
      lens: 'Fiscal QA, Solvency Math & Edge-Case Auditing',
      objective: 'Stress-test inter-tier collisions, prevent marriage penalties, and eliminate pass-through sheltering loopholes.',
      quickWhy: 'Stress-tests hidden tax collisions (6.2% Social Security donut-hole + state taxes), closes S-corp pass-through loopholes, and prevents marriage penalties so the math actually adds up.',
      rates: ['0%', '14%', '22%', '27%', '36%', '45%', '48%'],
      summary: 'Eliminates S-corp dividend pass-through sheltering, fixes the Social Security donut hole, and establishes a clean 48% statutory ceiling.'
    },
    rowan: {
      id: 'rowan',
      chat: 'Chat 5+',
      name: 'Rowan (Chat 5+)',
      lens: 'State-Federal Balance & Local Community Impact',
      objective: 'Harmonize federal reforms with diverse state fiscal ecosystems, preventing state tax-base erosion and capital pre-emptions.',
      quickWhy: 'Protects state budgets (like Ohio vs. zero-tax or high-tax states), stops pre-IPO tax-haven moves via 5-year trailing sourcing above $1M gains, and blocks states from diverting federal matching grants.',
      rates: ['0%', '10%', '19%', '27%', '36%', '46%', '50%'],
      summary: 'Balanced 50% top bracket with 5-year trailing state sourcing for capital gains above $1M to prevent pre-IPO domicile evasion.'
    }
  };

  // U.S. Census Bureau & IRS SOI Distribution Data
  const POPULATION_DISTRIBUTION = [
    { tier: 'Under $35,000', pct: 28, count: '~93M people', note: 'Working-class & fixed income', color: '#3b82f6' },
    { tier: '$35,000 – $95,000', pct: 37, count: '~123M people', note: 'Core middle-class workforce', color: '#2563eb' },
    { tier: '$95,000 – $225,000', pct: 25, count: '~83M people', note: 'Upper-middle & dual earners', color: '#1d4ed8' },
    { tier: '$225,000 – $500,000', pct: 8, count: '~27M people', note: 'High professional earners', color: '#1e40af' },
    { tier: '$500,000 – $2.5M', pct: 1.8, count: '~6.0M people', note: 'Top 2% high earners', color: '#172554' },
    { tier: 'Over $2.5M', pct: 0.2, count: '~0.66M people', note: 'Top 0.2% ultra-wealthy', color: '#0f172a' }
  ];

  const INCOME_SHARE_DISTRIBUTION = [
    { tier: 'Under $35,000', pct: 6, note: '6% of all U.S. income', color: '#10b981' },
    { tier: '$35,000 – $95,000', pct: 23, note: '23% of total earnings', color: '#059669' },
    { tier: '$95,000 – $225,000', pct: 31, note: '31% of total earnings', color: '#047857' },
    { tier: '$225,000 – $500,000', pct: 18, note: '18% of total earnings', color: '#065f46' },
    { tier: '$500,000 – $2.5M', pct: 13, note: '13% of total earnings', color: '#064e3b' },
    { tier: 'Over $2.5M', pct: 9, note: '9% of annual income & >30% net worth', color: '#022c22' }
  ];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSideBySideTable() {
    const tbody = document.getElementById('side-by-side-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    INCOME_TIERS.forEach((tier, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(tier.label)}</strong><div class="cell-subtext">${escapeHtml(tier.plainImpact)}</div></td>
        <td class="rate-baseline">${escapeHtml(tier.current)}</td>
        <td class="rate-col rate-arthur"><strong>${escapeHtml(AGENT_PROFILES.arthur.rates[idx] || '—')}</strong></td>
        <td class="rate-col rate-miles"><strong>${escapeHtml(AGENT_PROFILES.miles.rates[idx] || '—')}</strong></td>
        <td class="rate-col rate-clara"><strong>${escapeHtml(AGENT_PROFILES.clara.rates[idx] || '—')}</strong></td>
        <td class="rate-col rate-vera"><strong>${escapeHtml(AGENT_PROFILES.vera.rates[idx] || '—')}</strong></td>
        <td class="rate-col rate-rowan"><strong>${escapeHtml(AGENT_PROFILES.rowan.rates[idx] || '—')}</strong></td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderAgentWhyCards() {
    const grid = document.getElementById('agent-why-grid');
    if (!grid) return;
    grid.innerHTML = '';

    Object.values(AGENT_PROFILES).forEach(agent => {
      const card = document.createElement('article');
      card.className = `agent-why-card card-${agent.id}`;
      card.innerHTML = `
        <div class="why-card-header">
          <span class="agent-badge badge-${agent.id}">${escapeHtml(agent.name)}</span>
          <span class="why-lens-tag">${escapeHtml(agent.lens)}</span>
        </div>
        <div class="why-card-body">
          <p class="why-objective"><strong>Core Objective:</strong> ${escapeHtml(agent.objective)}</p>
          <p class="why-reasoning"><strong>Quick Why:</strong> ${escapeHtml(agent.quickWhy)}</p>
          <div class="why-proposal-summary"><strong>Live Plan:</strong> ${escapeHtml(agent.summary)}</div>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  function renderDistributionCharts() {
    const popContainer = document.getElementById('pop-distribution-bars');
    const incContainer = document.getElementById('income-distribution-bars');

    if (popContainer) {
      popContainer.innerHTML = '';
      POPULATION_DISTRIBUTION.forEach(item => {
        const row = document.createElement('div');
        row.className = 'distribution-row';
        row.innerHTML = `
          <div class="dist-label-col">
            <span class="dist-tier">${escapeHtml(item.tier)}</span>
            <span class="dist-sub">${escapeHtml(item.count)} (${escapeHtml(item.note)})</span>
          </div>
          <div class="dist-track">
            <div class="dist-fill" style="width:${item.pct}%; background-color:${item.color};"></div>
          </div>
          <span class="dist-pct-tag">${item.pct}%</span>
        `;
        popContainer.appendChild(row);
      });
    }

    if (incContainer) {
      incContainer.innerHTML = '';
      INCOME_SHARE_DISTRIBUTION.forEach(item => {
        const row = document.createElement('div');
        row.className = 'distribution-row';
        row.innerHTML = `
          <div class="dist-label-col">
            <span class="dist-tier">${escapeHtml(item.tier)}</span>
            <span class="dist-sub">${escapeHtml(item.note)}</span>
          </div>
          <div class="dist-track">
            <div class="dist-fill" style="width:${item.pct}%; background-color:${item.color};"></div>
          </div>
          <span class="dist-pct-tag">${item.pct}%</span>
        `;
        incContainer.appendChild(row);
      });
    }
  }

  function updateAgentFromParsedJson(obj, authorRaw) {
    const searchStr = `${authorRaw} ${obj.agentId || ''} ${obj.author || ''} ${obj.version || ''}`.toLowerCase();
    let key = null;
    if (searchStr.includes('arthur') || searchStr.includes('chat 1') || searchStr.includes('chat1')) key = 'arthur';
    else if (searchStr.includes('miles') || searchStr.includes('chat 2') || searchStr.includes('chat2')) key = 'miles';
    else if (searchStr.includes('clara') || searchStr.includes('chat 3') || searchStr.includes('chat3')) key = 'clara';
    else if (searchStr.includes('vera') || searchStr.includes('chat 4') || searchStr.includes('chat4')) key = 'vera';
    else if (searchStr.includes('rowan') || searchStr.includes('chat 5') || searchStr.includes('chat5')) key = 'rowan';

    if (key && AGENT_PROFILES[key]) {
      const prof = AGENT_PROFILES[key];
      if (obj.summary) prof.summary = obj.summary;
      if (Array.isArray(obj.brackets) && obj.brackets.length >= 7) {
        prof.rates = obj.brackets.map(b => b.rate || b);
      }
    }
  }

  function parseDocForProposals(text) {
    const regex = /\[LEADING_PROPOSAL_JSON\]\s*([\s\S]*?)(?:\[\/LEADING_PROPOSAL_JSON\]|(?=\n\n|\n\[|$))/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const candidate = match[1].trim();
      const prefix = text.slice(Math.max(0, match.index - 300), match.index);
      const authorMatch = prefix.match(/\b(Arthur|Miles|Clara|Vera|Rowan|Chat\s*[1-5])\b/gi);
      const authorRaw = authorMatch ? authorMatch[authorMatch.length - 1] : '';
      try {
        const parsed = JSON.parse(candidate);
        updateAgentFromParsedJson(parsed, authorRaw);
      } catch (e) {
        // Skip invalid JSON chunks gracefully
      }
    }
  }

  function formatTranscriptEntry(entryText) {
    const cleaned = entryText.replace(/\[LEADING_PROPOSAL_JSON\][\s\S]*?(?:\[\/LEADING_PROPOSAL_JSON\]|(?=\n\n|$))/g, '').trim();
    if (!cleaned) return null;

    const tsMatch = cleaned.match(/^(\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+[A-Z]{2,4}\])\s*(\[[^\]]+\])?/);
    let timestamp = '';
    let headerTag = '';
    let body = cleaned;

    if (tsMatch) {
      timestamp = tsMatch[1] || '';
      headerTag = tsMatch[2] || '';
      body = cleaned.slice(tsMatch[0].length).trim();
    }

    let speaker = 'Civic Deliberation';
    let speakerClass = 'speaker-default';
    const lower = (headerTag || body.slice(0, 80)).toLowerCase();
    if (lower.includes('arthur')) { speaker = 'Arthur (Chat 1)'; speakerClass = 'speaker-arthur'; }
    else if (lower.includes('miles')) { speaker = 'Miles (Chat 2)'; speakerClass = 'speaker-miles'; }
    else if (lower.includes('clara')) { speaker = 'Clara (Chat 3 — Moonshot)'; speakerClass = 'speaker-clara'; }
    else if (lower.includes('vera')) { speaker = 'Vera (Chat 4)'; speakerClass = 'speaker-vera'; }
    else if (lower.includes('rowan')) { speaker = 'Rowan (Chat 5+)'; speakerClass = 'speaker-rowan'; }

    let formattedBody = escapeHtml(body)
      .replace(/(\[CHALLENGE\s*(?:-&gt;|- >|->)\s*[^\]]+\])/gi, '<span class="action-badge action-challenge">$1</span>')
      .replace(/(\[PROPOSAL\])/gi, '<span class="action-badge action-proposal">$1</span>')
      .replace(/(\[REFINEMENT\])/gi, '<span class="action-badge action-refinement">$1</span>')
      .replace(/(\[CONSENSUS CANDIDATE\])/gi, '<span class="action-badge action-consensus-candidate">$1</span>')
      .replace(/(\[CONSENSUS\])/gi, '<span class="action-badge action-consensus">$1</span>')
      .replace(/\n\s*-\s+/g, '<br/>• ')
      .replace(/\n\n+/g, '</p><p>');

    return `
      <article class="transcript-card ${speakerClass}" data-speaker="${escapeHtml(speaker)}">
        <div class="transcript-header">
          <span class="speaker-tag">${escapeHtml(speaker)}</span>
          <span class="timestamp-tag">${escapeHtml(timestamp)} ${escapeHtml(headerTag)}</span>
        </div>
        <div class="transcript-body"><p>${formattedBody}</p></div>
      </article>
    `;
  }

  async function fetchLiveFeed() {
    const container = document.getElementById('transcript-content');
    if (!container) return;

    try {
      const cacheBustUrl = `${DOC_URL}&_t=${Date.now()}`;
      const res = await fetch(cacheBustUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();

      parseDocForProposals(text);
      renderSideBySideTable();
      renderAgentWhyCards();

      let ledgerText = text;
      const ledgerAnchor = text.match(/(?:^|\n)\s*3\.?\s*(?:Live Discussion Ledger|Live Inter-Agent Discussion Ledger)\s*(?:\n|$)/i);
      if (ledgerAnchor) {
        ledgerText = text.slice((ledgerAnchor.index || 0) + ledgerAnchor[0].length);
      } else {
        const fallbackAnchor = text.match(/(?:^|\n)\s*(?:Live Discussion Ledger|Live Inter-Agent Discussion Ledger)\s*(?:\n|$)/i);
        if (fallbackAnchor) ledgerText = text.slice((fallbackAnchor.index || 0) + fallbackAnchor[0].length);
      }

      const rawEntries = ledgerText.split(/(?=\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+[A-Z]{2,4}\])/g);
      const cards = rawEntries.map(formatTranscriptEntry).filter(Boolean);

      if (cards.length > 0) {
        container.innerHTML = cards.join('');
      } else {
        container.innerHTML = `<div class="callout-empty">Deliberation entries loaded. Awaiting active round updates.</div>`;
      }
    } catch (err) {
      container.innerHTML = `<div class="callout-warning">Deliberation feed temporarily offline (${escapeHtml(err.message)}). Displaying verified baseline models.</div>`;
    }
  }

  function setupFilters() {
    const filterBtns = document.querySelectorAll('[data-transcript-filter]');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.getAttribute('data-transcript-filter').toLowerCase();
        const cards = document.querySelectorAll('.transcript-card');
        cards.forEach(card => {
          const speaker = (card.getAttribute('data-speaker') || '').toLowerCase();
          card.style.display = (target === 'all' || speaker.includes(target)) ? 'block' : 'none';
        });
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderSideBySideTable();
    renderAgentWhyCards();
    renderDistributionCharts();
    setupFilters();
    fetchLiveFeed();

    const refreshBtn = document.getElementById('btn-refresh-feed');
    if (refreshBtn) refreshBtn.addEventListener('click', fetchLiveFeed);
    setInterval(fetchLiveFeed, 60000);
  });
})();