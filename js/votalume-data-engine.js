/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-data-engine.js - CSV ingestion, cache, and normalization
 */

export class VotalumeDataEngine {
  static getConfig() {
    return window.VOTALUME_CONFIG || {};
  }

  static parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (quoted && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (char === ',' && !quoted) {
        row.push(cell.trim());
        cell = "";
      } else if ((char === '\r' || char === '\n') && !quoted) {
        if (char === '\r' && text[i + 1] === '\n') i++;
        row.push(cell.trim());
        if (row.some(value => value.length > 0)) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += char;
      }
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell.trim());
      if (row.some(value => value.length > 0)) rows.push(row);
    }
    return rows;
  }

  static async fetchSheetTab(sheetId, tabName, forceRefresh = false) {
    const cacheKey = `votalume_${sheetId}_${tabName}`;
    const cached = sessionStorage.getItem(cacheKey);
    const cachedTime = sessionStorage.getItem(`${cacheKey}_time`);
    const ttl = this.getConfig().CACHE_TTL_MS || (this.getConfig().CACHE_TTL_MINUTES || 15) * 60 * 1000;
    if (!forceRefresh && cached && cachedTime && Date.now() - parseInt(cachedTime, 10) < ttl) {
      return JSON.parse(cached);
    }

    const gvizUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}&v=${Date.now()}`;
    const pubUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=${encodeURIComponent(tabName)}&v=${Date.now()}`;
    let text;
    try {
      const response = await fetch(gvizUrl);
      if (!response.ok) throw new Error(`GViz response error: ${response.status}`);
      text = await response.text();
    } catch (error) {
      const response = await fetch(pubUrl);
      if (!response.ok) throw new Error(`Fallback response error: ${response.status}`);
      text = await response.text();
    }

    const rows = this.parseCSV(text);
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify(rows));
      sessionStorage.setItem(`${cacheKey}_time`, Date.now().toString());
    } catch (error) {
      sessionStorage.clear();
    }
    return rows;
  }

  static normalizeBill(row) {
    const C = this.getConfig().BILLS_COLS || {
      BILL_ID: 0, CONGRESS: 1, CHAMBER: 2, ROLL_CALL_NUMBER: 3, OFFICIAL_NUMBER: 4,
      OFFICIAL_TITLE: 5, PLAIN_ENGLISH_TITLE: 6, ONE_SENTENCE_BLURB: 7,
      KITCHEN_TABLE_TAG: 8, TAG_CONFIDENCE: 9, VOTE_YES_MEANS: 10, VOTE_NO_MEANS: 11,
      VOTE_ABSTAIN_OR_MISS_MEANS: 12, WHAT_YOU_GAIN: 13, WHAT_YOU_LOSE_OR_PAY: 14,
      SUPPORTERS_SAY: 15, CRITICS_SAY: 16, BILL_LIFECYCLE_STATUS: 17,
      LIFECYCLE_STAGE_ORDER: 18, PROCEDURAL_VS_FINAL_FLAG: 20,
      CONSENSUS_VS_DIVIDED_FLAG: 21, TOTAL_VOTES_CAST: 22, YES_COUNT: 23, NO_COUNT: 24,
      NOT_VOTING_COUNT: 25, PASSED_FLAG: 26, ROLL_CALL_SOURCE_URL: 27,
      ROLL_CALL_ROSTER_URL: 28, TAG_COLOR_ACCENT: 30, MORAL_AND_EQUITY_FLAGS: 31,
      COMMUNITY_EQUITY_SUMMARY: 32, DONOR_CONTEXT_NOTE: 33
    };
    return {
      billId: row[C.BILL_ID] || "",
      congress: row[C.CONGRESS] || "119",
      chamber: row[C.CHAMBER] || "House",
      rollCallNumber: row[C.ROLL_CALL_NUMBER] || "",
      officialNumber: row[C.OFFICIAL_NUMBER] || "H.R. Pending",
      plainTitle: row[C.PLAIN_ENGLISH_TITLE] || row[C.OFFICIAL_TITLE] || "Legislative Measure",
      blurb: row[C.ONE_SENTENCE_BLURB] || "Data point pending legislative verification.",
      tag: row[C.KITCHEN_TABLE_TAG] || "Economy & Jobs",
      voteYesMeans: row[C.VOTE_YES_MEANS] || "The measure would take effect under this result.",
      voteNoMeans: row[C.VOTE_NO_MEANS] || "The measure would not pass under this result.",
      voteAbstainMeans: row[C.VOTE_ABSTAIN_OR_MISS_MEANS] || "Leaves the status quo unchanged.",
      whatYouGain: row[C.WHAT_YOU_GAIN] || "",
      whatYouLoseOrPay: row[C.WHAT_YOU_LOSE_OR_PAY] || "",
      supportersSay: row[C.SUPPORTERS_SAY] || "Supporters cite the stated public purpose.",
      criticsSay: row[C.CRITICS_SAY] || "Critics cite possible costs or unintended effects.",
      lifecycleStatus: (row[C.BILL_LIFECYCLE_STATUS] || "introduced").toLowerCase(),
      isProcedural: (row[C.PROCEDURAL_VS_FINAL_FLAG] || "").toUpperCase() === "PROCEDURAL",
      isDivided: (row[C.CONSENSUS_VS_DIVIDED_FLAG] || "").toUpperCase() === "DIVIDED",
      yesVotes: parseInt(row[C.YES_COUNT], 10) || 0,
      noVotes: parseInt(row[C.NO_COUNT], 10) || 0,
      notVoting: parseInt(row[C.NOT_VOTING_COUNT], 10) || 0,
      passed: /^(true|passed)$/i.test(row[C.PASSED_FLAG] || ""),
      sourceUrl: row[C.ROLL_CALL_SOURCE_URL] || "https://www.congress.gov",
      rosterUrl: row[C.ROLL_CALL_ROSTER_URL] || "https://www.congress.gov",
      moralFlags: (row[C.MORAL_AND_EQUITY_FLAGS] || "").split(",").map(value => value.trim()).filter(Boolean),
      communityEquity: row[C.COMMUNITY_EQUITY_SUMMARY] || "",
      donorContext: row[C.DONOR_CONTEXT_NOTE] || "",
      lifecycleStatus: row[25] || "INTRODUCED",
      accountabilityTheme: row[26] || "",
      potentialHarmSummary: row[27] || "",
      voteSplitByParty: row[28] || "",
      rollCallRosterUrl: row[29] || "",
      primarySponsor: row[30] || "",
      bipartisanCosponsorsCount: row[31] || "",
      committeeName: row[32] || "",
      fiscalCostScore: row[33] || ""
    };
  }

  static normalizeRedistricting(row) {
    return {
      state: row[0] || "",
      cycleYear: row[1] || "",
      enactedDSeats: parseInt(row[2], 10) || 0,
      enactedRSeats: parseInt(row[3], 10) || 0,
      fairDSeats: parseInt(row[4], 10) || 0,
      fairRSeats: parseInt(row[5], 10) || 0,
      netShiftParty: row[6] || "",
      netShiftSeats: parseInt(row[7], 10) || 0,
      efficiencyGapPct: row[8] || "",
      compactnessScore: row[9] || "",
      crackedCounties: row[10] || "",
      packedCounties: row[11] || "",
      plainSummary: row[12] || "",
      supportersSay: row[13] || "",
      criticsSay: row[14] || "",
      officialSourceUrl: row[15] || ""
    };
  }

  static normalizeMember(row) {
    return {
      name: row[4] || `${row[2] || ""} ${row[3] || ""}`.trim(),
      chamber: row[5] || "",
      state: row[6] || "",
      district: row[7] || "At-Large",
      party: (row[8] || "I").substring(0, 1).toUpperCase(),
      attendanceRate: parseFloat(row[12]) || 100,
      lockstepPct: parseFloat(row[13]) || 50,
      maverickPct: parseFloat(row[14]) || 0,
      strategicAbstentions: parseInt(row[28], 10) || 0,
      topDonorSector: row[30] || "General Individual Donors",
      missedVotesDetails: row[25] || "",
      transparencyOversightVotes: row[40] || "",
      fairnessDignityRecord: row[41] || "",
      strategicAbstentionCount: row[42] || "",
      topDonorIndustries: row[43] || "",
      pacVsSmallDollarPct: row[44] || "",
      billsSponsoredVsEnacted: row[45] || "",
      officialContactUrl: row[46] || ""
    };
  }

  static computeBackfillProgress(queueRows) {
    if (!queueRows || queueRows.length <= 1) return { completed: 0, total: 0, pct: 0, isPending: true };
    const rows = queueRows.slice(1);
    const completed = rows.filter(row => (row[3] || "").toLowerCase() === "complete").length;
    let pct = Math.floor((completed / rows.length) * 100);
    if (completed < rows.length && pct === 100) pct = 99;
    return { completed, total: rows.length, pct, isPending: completed < rows.length };
  }

  static escapeHTML(value) {
    return typeof value === "string"
      ? value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;")
      : "";
  }
}
