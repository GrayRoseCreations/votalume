/**
 * VOTALUME — Central Configuration Module
 * "Shining Light on the Vote"
 */

const ACTIVE_CONGRESS = "119";
const CONGRESS_ERAS = {};
for (let congress = 106; congress <= 120; congress++) {
  const startYear = 1999 + (congress - 106) * 2;
  const endYear = startYear + 2;
  CONGRESS_ERAS[String(congress)] = {
    dateRange: `${startYear}-01-03 to ${endYear}-01-03`,
    startDate: `${startYear}-01-03`,
    endDate: `${endYear}-01-03`,
    crosswalkPath: `data/zip-to-district-${congress}.json`
  };
}

function normalizeCongressKey(value) {
  const match = String(value || "").trim().match(/^(\d{1,3})(?:st|nd|rd|th)?$/i);
  return match ? match[1] : ACTIVE_CONGRESS;
}

function getCongressForDate(dateString) {
  const value = String(dateString || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
  if (timestamp < Date.UTC(1999, 0, 3)) return null;

  let congress = 106 + Math.floor((Number(value.slice(0, 4)) - 1999) / 2);
  const congressStartYear = 1999 + (congress - 106) * 2;
  if (timestamp < Date.UTC(congressStartYear, 0, 3)) congress--;
  return String(congress);
}

function getCongressCrosswalkPath(congress) {
  const key = normalizeCongressKey(congress);
  return CONGRESS_ERAS[key]?.crosswalkPath || `data/zip-to-district-${key}.json`;
}

const VOTALUME_CONFIG = {
  ACTIVE_CONGRESS,
  CONGRESS_ERAS,
  normalizeCongressKey,
  getCongressForDate,
  getCongressCrosswalkPath,

  MASTER_SHEET_ID: "1gcU-CVHfysi37Vtp_aDf6qOUFGUnfrpXpfNDTXBNgaM",
  STATE_INDEX_SHEET_ID: "10ZAzeiiSdytD9fJiSRrw27lKLHZM0Q75fRT2gLxLebg",
  OH_SHEET_ID: "1TOKEF8BenVXNaGVNfOs6UQkuWlLZ1hV1kL9Gdtq_0Mw",
  CACHE_TTL_MS: 15 * 60 * 1000,

  // Brand & Version
  SITE_NAME: "Votalume",
  SITE_TAGLINE: "Shining Light on the Vote",
  VERSION: "3.5.0",
  AUTHOR: "GrayRoseCreations",
  GITHUB_REPO: "https://github.com/GrayRoseCreations/votalume",
  GITHUB_PROFILE: "https://github.com/GrayRoseCreations",

  // Google Sheets Master Database
  SPREADSHEET_ID: "1gcU-CVHfysi37Vtp_aDf6qOUFGUnfrpXpfNDTXBNgaM",
  SHEETS_BASE_URL: "https://docs.google.com/spreadsheets/d/1gcU-CVHfysi37Vtp_aDf6qOUFGUnfrpXpfNDTXBNgaM/gviz/tq?tqx=out:csv",
  STATE_MASTER_INDEX: {
    spreadsheetId: "10ZAzeiiSdytD9fJiSRrw27lKLHZM0Q75fRT2gLxLebg",
    sheetName: "",
    headers: 1
  },
  JURISDICTIONS: {
    federal: {
      label: "Federal (U.S. Congress)",
      type: "federal"
    },
    states: {
      OH: {
        label: "Ohio (136th General Assembly)",
        type: "state",
        code: "OH",
        spreadsheetId: "1TOKEF8BenVXNaGVNfOs6UQkuWlLZ1hV1kL9Gdtq_0Mw",
        tabs: {
          BILLS_SUMMARY: { name: "Bills_Summary", headers: 1 },
          GOVERNOR_ACTIONS: { name: "Governor_Actions", headers: 1 },
          HOUSE_SUMMARY: { name: "House_Summary", headers: 1 },
          SENATE_SUMMARY: { name: "Senate_Summary", headers: 1 },
          PARTY_COMPARISON: { name: "Party_Comparison", headers: 1 }
        }
      }
    }
  },

  // Tab definitions & header handling
  TABS: {
    REDISTRICTING: "Redistricting_Gerrymandering",
    STATES_REGISTRY: "States_Registry",
    ZIP_CROSSWALK: "District_ZIP_Crosswalk",
    STATE_POLICY_BENCHMARKS: "State_Policy_Benchmarks",
    OH_BILLS: "Bills_Summary",
    OH_HOUSE: "House_Summary",
    OH_SENATE: "Senate_Summary",
    OH_GOVERNOR: "Governor_Actions",
    BILLS_SUMMARY: { name: "Bills_Summary", headers: 1 },
    HOUSE_SUMMARY: { name: "House_Summary", headers: 1 },
    SENATE_SUMMARY: { name: "Senate_Summary", headers: 1 },
    PARTY_COMPARISON: { name: "Party_Comparison", headers: 1 },
    VOTING_TRENDS: { name: "Voting_Trends", headers: 1 },
    ACCOUNTABILITY_EXTRAS: { name: "Accountability_Extras", headers: 1 },
    TAG_DEFINITIONS: { name: "Tag_Definitions", headers: 1 },
    QUIZ_QUESTION_BANK: { name: "Quiz_Question_Bank", headers: 1 },
    QUIZ_BENCHMARKS: { name: "Quiz_Benchmarks", headers: 1 },
    BACKFILL_QUEUE: { name: "Backfill_Queue", headers: 1 },
    DISCREPANCY_REPORTS: { name: "Discrepancy_Reports", headers: 1 },
    SITE_METADATA: { name: "Site_Metadata", headers: 1 },
    // Large Vote Logs: Lazy loaded with headers=0
    HOUSE_VOTES_LOG: { name: "House_Votes_Log", headers: 0, lazy: true },
    SENATE_VOTES_LOG: { name: "Senate_Votes_Log", headers: 0, lazy: true },
    // Public audit log: Tab 12 is internal control plane; only public Applied records rendered
    CHANGE_CONTROL_AND_HEALTH: { name: "Change_Control_And_Health", headers: 1, publicFiltered: true },
    UPDATE_SCHEDULE_LIVE: { name: "Update_Schedule_Live", headers: 1 }
  },

  // Google Doc Neutral Impact Analysis Viewers
  DOCS: {
    HOUSE_ANALYSIS: "https://docs.google.com/document/d/1ERY8G6DMIQHtsaCcmlSMSkvKCuQizuQado4uoC2bE0w/edit?tab=t.0#heading=h.m1ocict6ti1c",
    SENATE_ANALYSIS: "https://docs.google.com/document/d/1MBkvNt09esmncivhz-RUKUJqHWXsPYprw2IIDs1rV-Y/edit?tab=t.0#heading=h.eny4xpj6ephe"
  },

  // Firebase Spark Configuration
  FIREBASE: {
    apiKey: "AIzaSyCUwv-NFJhTQaiaYG5qwg51ad5-d3OyUGU",
    authDomain: "votalume-civic.firebaseapp.com",
    projectId: "votalume-civic",
    storageBucket: "votalume-civic.firebasestorage.app",
    messagingSenderId: "1025598488849",
    appId: "1:1025598488849:web:1692f1f5d8192cd3268cb0"
  },

  // Cache & Storage Settings
  CACHE_TTL_MINUTES: 15,
  MAX_FETCH_RETRIES: 2,
  RETRY_DELAY_MS: 800,

  // Google Apps Script Webhook Endpoint (Master Database Discrepancy_Reports Tab)
  REPORT_WEBHOOK_URL: "https://script.google.com/macros/s/AKfycbxvYWowL0Vi8eLLKwjFZP_TtAImfTrBVf-PrVcFABd9GeLBQaBCbzcS-i3yc594-i5RvQ/exec",

  // Ko-fi Support
  KOFI_URL: "https://ko-fi.com/C8M02B83R2",

  // External Reference URLs
  EXTERNAL_SOURCES: {
    CONGRESS_GOV: "https://www.congress.gov",
    HOUSE_CLERK: "https://clerk.house.gov",
    SENATE_VOTES: "https://www.senate.gov",
    BIOGUIDE: "https://bioguide.congress.gov",
    CBO: "https://www.cbo.gov",
    JCT: "https://www.jct.gov",
    FEC: "https://www.fec.gov"
  },

  // Helper to generate the exact CSV fetch URL
  getSheetCsvUrl: function(tabKey, cacheBust = false, jurisdictionKey = "federal") {
    const stateCode = String(jurisdictionKey).match(/^state:(.+)$/i)?.[1]?.toUpperCase();
    const jurisdiction = stateCode ? this.JURISDICTIONS.states[stateCode] : null;
    const tab = jurisdiction ? jurisdiction.tabs[tabKey] : this.TABS[tabKey];
    if (!tab) throw new Error(`Unknown tabKey for ${jurisdictionKey}: ${tabKey}`);
    const spreadsheetId = jurisdiction?.spreadsheetId || this.SPREADSHEET_ID;
    const baseUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv`;
    const url = `${baseUrl}&sheet=${encodeURIComponent(tab.name)}&headers=${tab.headers}`;
    return cacheBust ? `${url}&t=${Date.now()}` : url;
  },

  getStateMasterIndexCsvUrl: function(cacheBust = false) {
    const index = this.STATE_MASTER_INDEX;
    const sheetQuery = index.sheetName ? `&sheet=${encodeURIComponent(index.sheetName)}` : "";
    const url = `https://docs.google.com/spreadsheets/d/${index.spreadsheetId}/gviz/tq?tqx=out:csv${sheetQuery}&headers=${index.headers}`;
    return cacheBust ? `${url}&t=${Date.now()}` : url;
  }
};

if (typeof window !== "undefined") {
  window.ACTIVE_CONGRESS = ACTIVE_CONGRESS;
  window.CONGRESS_ERAS = CONGRESS_ERAS;
  window.getCongressForDate = getCongressForDate;
  window.VOTALUME_CONFIG = VOTALUME_CONFIG;
}
