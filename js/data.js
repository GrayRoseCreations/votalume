/**
 * VOTALUME — Master Data Layer & Resilience Engine
 * Handles CSV fetching, PapaParse ingestion, caching, retry logic,
 * lazy-loading of large logs, and unified cross-chamber lawmaker queries.
 */

const VotalumeData = (function() {
  const CACHE_PREFIX = "votalume_cache_v3_";
  const PREVIOUS_CACHE_PREFIX = "votalume_cache_v2_";
  const inFlightTabs = new Map();
  const loadedTabs = new Set();
  const loadedAt = new Map();
  let tagsByRollCallCache = null;
  const jurisdictionStores = new Map();
  const fetchErrors = new Map();
  const sectorTagRules = [
    { pattern: /\b(?:oil|gas|fossil fuel|energy|electric utilities)\b/i, tags: ["[Energy: Fossil Fuel / Domestic Production]", "[Energy: Renewable / Climate Regulation]"] },
    { pattern: /\b(?:health|healthcare|pharma|pharmaceuticals?|hospitals?|nursing homes?|medical)\b/i, tags: ["[Health: Medicare / Medicaid]", "[Health: Prescription Drug Pricing]", "[Health: Insurance / ACA]"] },
    { pattern: /\b(?:finance|banking|commercial banks?|securities|investment|insurance|real estate|crypto)\b/i, tags: ["[Fiscal: Tax Cuts / Deregulation]", "[Econ: Banking / Consumer Finance]", "[Fiscal: Reduces Federal Spending]"] },
    { pattern: /\b(?:defense|aerospace)\b/i, tags: ["[Defense: Military Spending / Procurement]"] },
    { pattern: /\b(?:agribusiness|agriculture|crops?|food retail|ranching)\b/i, tags: ["[Ag: Farm Subsidies / Nutrition]"] },
    { pattern: /\b(?:telecom|tech(?:nology)?|media|semiconductors?|AI)\b/i, tags: ["[Tech: AI / Data Privacy / Telecom]"] }
  ];
  const financialNotices = {
    correlation: "Donor and portfolio sector overlap highlights documented alignment between public FEC/STOCK Act disclosures and legislative roll-call topics. Correlation does not establish causation or improper influence.",
    fec: "Aggregated Federal Election Commission (FEC) campaign finance data is displayed strictly for non-commercial civic reference and may not be used to solicit contributions or for any commercial purpose."
  };

  function createStore() {
    return {
      Bills_Summary: [],
      House_Summary: [],
      Senate_Summary: [],
      Party_Comparison: [],
      Governor_Actions: [],
      Update_Schedule_Live: [],
      Voting_Trends: [],
      Accountability_Extras: [],
      Tag_Definitions: [],
      Quiz_Question_Bank: [],
      Quiz_Benchmarks: [],
      Backfill_Queue: [],
      Site_Metadata: {},
      House_Votes_Log: null,
      Senate_Votes_Log: null,
      Change_Control_And_Health: []
    };
  }

  function isKnownJurisdiction(key) {
    if (key === "federal") return true;
    const stateCode = String(key || "").match(/^state:(.+)$/i)?.[1]?.toUpperCase();
    return Boolean(stateCode && window.VOTALUME_CONFIG?.JURISDICTIONS?.states?.[stateCode]);
  }

  function getStoredJurisdiction() {
    try {
      const saved = localStorage.getItem("votalume_active_jurisdiction");
      return isKnownJurisdiction(saved) ? saved : "federal";
    } catch (error) {
      return "federal";
    }
  }

  function getStoreForJurisdiction(jurisdictionKey) {
    if (!jurisdictionStores.has(jurisdictionKey)) {
      jurisdictionStores.set(jurisdictionKey, createStore());
    }
    return jurisdictionStores.get(jurisdictionKey);
  }

  let activeJurisdictionKey = getStoredJurisdiction();
  let store = getStoreForJurisdiction(activeJurisdictionKey);
  let isUsingCachedFallback = false;

  function isStateJurisdiction(jurisdictionKey = activeJurisdictionKey) {
    return jurisdictionKey !== "federal";
  }

  function getTabConfiguration(tabKey, jurisdictionKey = activeJurisdictionKey) {
    if (!isStateJurisdiction(jurisdictionKey)) return window.VOTALUME_CONFIG.TABS[tabKey] || null;
    const stateCode = String(jurisdictionKey).replace(/^state:/i, "").toUpperCase();
    return window.VOTALUME_CONFIG.JURISDICTIONS.states[stateCode]?.tabs?.[tabKey] || null;
  }

  function getTabCollection(jurisdictionKey = activeJurisdictionKey) {
    if (!isStateJurisdiction(jurisdictionKey)) return window.VOTALUME_CONFIG.TABS;
    const stateCode = String(jurisdictionKey).replace(/^state:/i, "").toUpperCase();
    return window.VOTALUME_CONFIG.JURISDICTIONS.states[stateCode]?.tabs || {};
  }

  function scopedTabName(tabName, jurisdictionKey = activeJurisdictionKey) {
    return `${jurisdictionKey}:${tabName}`;
  }

  function getStorageKey(tabName, jurisdictionKey = activeJurisdictionKey) {
    return jurisdictionKey === "federal"
      ? CACHE_PREFIX + tabName
      : `${CACHE_PREFIX}${jurisdictionKey.replace("state:", "state_")}_${tabName}`;
  }

  function getCurrentFetchErrors() {
    const prefix = `${activeJurisdictionKey}:`;
    return [...fetchErrors.keys()].filter((key) => key.startsWith(prefix));
  }

  function hasMetricValue(value) {
    return value !== undefined && value !== null && String(value).trim() !== "";
  }

  function metricText(row, keys) {
    const key = keys.find((candidate) => hasMetricValue(row?.[candidate]));
    return key ? String(row[key]).trim() : "Pending Backfill";
  }

  function metricScore(row, keys) {
    const value = metricText(row, keys);
    if (value === "Not enough votes yet") return null;
    const score = parseFloat(value);
    return Number.isFinite(score) ? score : null;
  }

  function hasChamberSwitchBadge(value) {
    return /(chamber[\s_-]*switch|switcher|full\s+career|house\s*\+\s*senate)/i.test(String(value || "")) ||
      /^(true|yes|1)$/i.test(String(value || "").trim());
  }

  // --- Fetching & Ingestion ---

  async function fetchWithRetry(url, retries = 2, delay = 800) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        return await response.text();
      } catch (err) {
        if (attempt === retries) throw err;
        await new Promise((res) => setTimeout(res, delay * Math.pow(2, attempt)));
      }
    }
  }

  function getCachedTab(tabName, jurisdictionKey = activeJurisdictionKey) {
    try {
      const cached = sessionStorage.getItem(getStorageKey(tabName, jurisdictionKey));
      if (!cached) return null;
      const parsed = JSON.parse(cached);
      const now = Date.now();
      const ttlMs = (window.VOTALUME_CONFIG?.CACHE_TTL_MINUTES || 15) * 60 * 1000;
      if (now - parsed.timestamp < ttlMs) {
        return parsed.data;
      }
      sessionStorage.removeItem(getStorageKey(tabName, jurisdictionKey));
      return null;
    } catch (e) {
      return null;
    }
  }

  function setCachedTab(tabName, data, jurisdictionKey = activeJurisdictionKey) {
    try {
      const payload = JSON.stringify({
        timestamp: Date.now(),
        data: data
      });
      sessionStorage.setItem(getStorageKey(tabName, jurisdictionKey), payload);
    } catch (e) {
      console.warn("Storage quota exceeded, could not cache", tabName);
    }
  }

  function getRowValue(row, candidates) {
    const normalized = new Map(Object.keys(row || {}).map((key) => [
      key.toLowerCase().replace(/[^a-z0-9]/g, ""),
      row[key]
    ]));
    for (const candidate of candidates) {
      const value = normalized.get(candidate.toLowerCase().replace(/[^a-z0-9]/g, ""));
      if (value !== undefined && value !== null && String(value).trim() !== "") return value;
    }
    return "";
  }

  function hasStateTabShape(tabKey, rows) {
    if (!rows.length) return true;
    const availableFields = new Set(Object.keys(rows[0] || {}).map((key) =>
      key.toLowerCase().replace(/[^a-z0-9]/g, "")
    ));
    const hasAny = (fields) => fields.some((field) =>
      availableFields.has(field.toLowerCase().replace(/[^a-z0-9]/g, ""))
    );
    if (tabKey === "BILLS_SUMMARY") return hasAny(["Bill_ID", "Roll_Call_ID"]);
    if (tabKey === "GOVERNOR_ACTIONS") {
      return hasAny(["Action_ID"]) || (
        hasAny(["Action_Type", "Veto_Type"]) &&
        hasAny(["Action_Date", "Executive_Rationale_Summary", "Official_Source_URL"])
      );
    }
    if (tabKey === "HOUSE_SUMMARY" || tabKey === "SENATE_SUMMARY") {
      return hasAny(["Member_Name", "Legislator_Name", "Name"]);
    }
    if (tabKey === "PARTY_COMPARISON") return hasAny(["Party_Caucus", "Caucus", "Party"]);
    return true;
  }

  function normalizeStateRows(tabKey, rows, jurisdictionKey) {
    const stateCode = jurisdictionKey.replace(/^state:/i, "").toUpperCase();
    return rows.map((row) => {
      if (tabKey === "BILLS_SUMMARY") {
        const billId = String(getRowValue(row, ["Bill_ID", "Roll_Call_ID", "Bill_Number"])).trim();
        const chamberValue = String(getRowValue(row, ["Chamber"])).trim();
        const chamber = /senate/i.test(chamberValue) ? "Senate"
          : /house|representative/i.test(chamberValue) ? "House" : chamberValue;
        return {
          ...row,
          Roll_Call_ID: billId,
          Chamber: chamber,
          Outcome: getRowValue(row, ["Vote_Result", "Outcome", "Result"]),
          Result: getRowValue(row, ["Vote_Result", "Result", "Outcome"]),
          Official_Bill_Link: getRowValue(row, ["Official_Bill_URL", "Official_Bill_Link"])
        };
      }
      if (tabKey === "HOUSE_SUMMARY" || tabKey === "SENATE_SUMMARY") {
        const name = String(getRowValue(row, ["Member_Name", "Legislator_Name", "Name"])).trim();
        const chamber = tabKey === "HOUSE_SUMMARY" ? "House" : "Senate";
        const idValue = getRowValue(row, ["Member_ID", "State_Legislator_ID", "Legislator_ID", "Ohio_Legislator_ID", "ID"]);
        const fallbackId = `${stateCode}-${chamber}-${name}`.toUpperCase().replace(/[^A-Z0-9]+/g, "-");
        return {
          ...row,
          Member_ID: String(idValue || fallbackId).trim().toUpperCase(),
          Member_Name: name || String(idValue || "Lawmaker"),
          Party: getRowValue(row, ["Party", "Political_Party", "Caucus", "Party_Caucus"]),
          Caucus: getRowValue(row, ["Caucus", "Party_Caucus", "Party", "Political_Party"]),
          State: getRowValue(row, ["State", "State_Code", "State_Abbreviation"]) || stateCode,
          District: getRowValue(row, ["District", "District_Number"]),
          Chamber: getRowValue(row, ["Chamber"]) || chamber
        };
      }
      if (tabKey === "PARTY_COMPARISON") {
        const chamberValue = String(getRowValue(row, ["Chamber", "Chamber_Scope"])).trim();
        const chamber = /senate/i.test(chamberValue) ? "Senate"
          : /house/i.test(chamberValue) ? "House"
            : /both|combined/i.test(chamberValue) ? "Both" : chamberValue;
        return {
          ...row,
          Party_Caucus: getRowValue(row, ["Party_Caucus", "Caucus", "Party"]),
          Chamber: chamber
        };
      }
      return { ...row };
    });
  }

  async function fetchTab(tabKey, forceRefresh = false, failOnFetchError = false, jurisdictionKey = activeJurisdictionKey) {
    const tabConf = getTabConfiguration(tabKey, jurisdictionKey);
    if (!tabConf) {
      if (isStateJurisdiction(jurisdictionKey)) return [];
      throw new Error(`Unknown tabKey: ${tabKey}`);
    }
    const tabName = tabConf.name;
    const scopedName = scopedTabName(tabName, jurisdictionKey);
    const targetStore = getStoreForJurisdiction(jurisdictionKey);

    const ttlMs = (window.VOTALUME_CONFIG?.CACHE_TTL_MINUTES || 15) * 60 * 1000;
    if (!forceRefresh && loadedTabs.has(scopedName) && Date.now() - (loadedAt.get(scopedName) || 0) < ttlMs) {
      return targetStore[tabName];
    }
    if (!forceRefresh && loadedTabs.has(scopedName)) loadedTabs.delete(scopedName);

    if (!forceRefresh) {
      const cached = getCachedTab(tabName, jurisdictionKey);
      if (cached !== null) {
        targetStore[tabName] = cached;
        tagsByRollCallCache = null;
        loadedTabs.add(scopedName);
        loadedAt.set(scopedName, Date.now());
        return cached;
      }
    }

    const url = window.VOTALUME_CONFIG.getSheetCsvUrl(tabKey, forceRefresh, jurisdictionKey);
    try {
      const csvText = await fetchWithRetry(url, window.VOTALUME_CONFIG.MAX_FETCH_RETRIES, window.VOTALUME_CONFIG.RETRY_DELAY_MS);
      const parsed = Papa.parse(csvText, {
        header: tabConf.headers === 1,
        skipEmptyLines: true,
        dynamicTyping: false
      });

      let cleanData = parsed.data;
      if (!isStateJurisdiction(jurisdictionKey)) {
        const schemaColumns = {
          BILLS_SUMMARY: {
            Supporters_Say: 20,
            Critics_Say: 21,
            Kitchen_Table_Tag: 22,
            Roll_Call_Source_URL: 23,
            Donor_Context_Note: 24
          },
          HOUSE_SUMMARY: {
            Key_Missed_Votes: 37,
            Party_Line_Lockstep_Pct: 38,
            Attendance_Rate_Pct: 39
          },
          SENATE_SUMMARY: {
            Key_Missed_Votes: 37,
            Party_Line_Lockstep_Pct: 38,
            Attendance_Rate_Pct: 39
          },
          PARTY_COMPARISON: {
            Ghost_Or_Voice_Votes_Count: 21
          }
        };
        const schema = schemaColumns[tabKey];
        if (schema && Array.isArray(cleanData) && cleanData.length) {
          const rawRows = Papa.parse(csvText, {
            header: false,
            skipEmptyLines: true,
            dynamicTyping: false
          }).data;
          const headers = (rawRows[0] || []).map((value) =>
            String(value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "")
          );
          const fields = Object.keys(schema);
          const indexes = Object.fromEntries(fields.map((field) => {
            const namedIndex = headers.indexOf(field.toLowerCase().replace(/[^a-z0-9]/g, ""));
            return [field, namedIndex >= 0 ? namedIndex : schema[field]];
          }));
          cleanData.forEach((row, rowIndex) => {
            const cells = rawRows[rowIndex + 1] || [];
            fields.forEach((field) => {
              const value = cells[indexes[field]];
              row[field] = value === undefined || value === null ? "" : String(value).trim();
            });
          });
        }
      } else if (Array.isArray(cleanData) && !hasStateTabShape(tabKey, cleanData)) {
        console.warn(`[VotalumeData] Ignoring unexpected tab contents for ${jurisdictionKey}:${tabName}.`);
        cleanData = [];
      } else if (Array.isArray(cleanData)) {
        cleanData = normalizeStateRows(tabKey, cleanData, jurisdictionKey);
      }

      if (tabKey === "SITE_METADATA") {
        const metaObj = {
          Active_Congress: "119th Congress (2nd Session)",
          Last_Updated_Timestamp: "",
          Total_Bills_Analyzed: "0",
          Total_Roll_Calls: "0",
          Backfill_Completion_Pct: "0.00%"
        };
        const canonicalMetadataKeys = {
          active_congress: "Active_Congress",
          last_updated_timestamp: "Last_Updated_Timestamp",
          total_bills_analyzed: "Total_Bills_Analyzed",
          total_roll_calls: "Total_Roll_Calls",
          backfill_completion_pct: "Backfill_Completion_Pct"
        };
        (Array.isArray(cleanData) ? cleanData : []).forEach((row) => {
          const keys = Object.keys(row);
          const metricKey = keys.find((key) => /^(metric|key)$/i.test(key.trim())) || keys[0];
          const valueKey = keys.find((key) => /^(value|val)$/i.test(key.trim())) || keys[1];
          if (!metricKey || !valueKey) return;
          const metric = String(row[metricKey] || "").trim();
          const value = String(row[valueKey] || "").trim();
          if (metric && !/^(metric|key)$/i.test(metric)) {
            const normalizedMetric = metric.toLowerCase().replace(/[\s-]+/g, "_");
            metaObj[canonicalMetadataKeys[normalizedMetric] || metric] = value;
          }
        });
        cleanData = metaObj;
      }

      const isEmpty = !cleanData || (Array.isArray(cleanData) && cleanData.length === 0);
      if (isEmpty) {
        cleanData = isStateJurisdiction(jurisdictionKey)
          ? []
          : tabKey === "ACCOUNTABILITY_EXTRAS" ? [] : getSeedFallback(tabKey);
      }

      targetStore[tabName] = cleanData;
      fetchErrors.delete(scopedName);
      if (activeJurisdictionKey === jurisdictionKey) {
        const emptyFallback = isEmpty && (isStateJurisdiction() || tabKey !== "ACCOUNTABILITY_EXTRAS");
        isUsingCachedFallback = getCurrentFetchErrors().length > 0 || emptyFallback;
      }
      tagsByRollCallCache = null;
      loadedTabs.add(scopedName);
      loadedAt.set(scopedName, Date.now());
      setCachedTab(tabName, cleanData, jurisdictionKey);
      dispatchStatusEvent();
      return cleanData;
    } catch (err) {
      console.warn(`[VotalumeData] Live fetch failed for ${jurisdictionKey}:${tabName}, falling back to cache/seed:`, err);
      fetchErrors.set(scopedName, err);
      if (activeJurisdictionKey === jurisdictionKey) isUsingCachedFallback = true;
      dispatchStatusEvent();

      const cached = getCachedTab(tabName, jurisdictionKey);
      if (cached !== null) {
        targetStore[tabName] = cached;
        tagsByRollCallCache = null;
        loadedTabs.add(scopedName);
        loadedAt.set(scopedName, Date.now());
        return cached;
      }

      const fallback = isStateJurisdiction(jurisdictionKey) ? [] : getSeedFallback(tabKey);
      targetStore[tabName] = fallback;
      tagsByRollCallCache = null;
      loadedTabs.add(scopedName);
      loadedAt.set(scopedName, Date.now());
      if (failOnFetchError) throw err;
      return fallback;
    }
  }

  async function loadTab(tabKey, forceRefresh = false, failOnFetchError = false, jurisdictionKey = activeJurisdictionKey) {
    const tabConf = getTabConfiguration(tabKey, jurisdictionKey);
    if (!tabConf) {
      if (isStateJurisdiction(jurisdictionKey)) return [];
      throw new Error(`Unknown tabKey: ${tabKey}`);
    }
    const requestKey = scopedTabName(tabConf.name, jurisdictionKey);
    if (inFlightTabs.has(requestKey)) return inFlightTabs.get(requestKey);
    const pending = fetchTab(tabKey, forceRefresh, failOnFetchError, jurisdictionKey);
    inFlightTabs.set(requestKey, pending);
    try {
      return await pending;
    } finally {
      inFlightTabs.delete(requestKey);
    }
  }

  async function refreshTab(tabKey, jurisdictionKey = activeJurisdictionKey) {
    const tabConf = getTabConfiguration(tabKey, jurisdictionKey);
    if (!tabConf) {
      if (isStateJurisdiction(jurisdictionKey)) return { data: [], isLive: false };
      throw new Error(`Unknown tabKey: ${tabKey}`);
    }
    const scopedName = scopedTabName(tabConf.name, jurisdictionKey);
    const storageKey = getStorageKey(tabConf.name, jurisdictionKey);
    const pending = inFlightTabs.get(scopedName);
    if (pending) {
      try {
        await pending;
      } catch (error) {
        console.warn(`[VotalumeData] Existing fetch failed before refreshing ${tabConf.name}.`, error);
      }
    }
    try {
      sessionStorage.removeItem(storageKey);
      localStorage.removeItem(storageKey);
    } catch (error) {
      console.warn("[VotalumeData] Could not clear cached sheet data before refresh.", error);
    }
    loadedTabs.delete(scopedName);
    loadedAt.delete(scopedName);
    fetchErrors.delete(scopedName);
    const data = await loadTab(tabKey, true, false, jurisdictionKey);
    return { data, isLive: !fetchErrors.has(scopedName) };
  }

  function getSeedFallback(tabKey) {
    const seed = window.VOTALUME_SEED;
    if (!seed) return [];
    switch (tabKey) {
      case "BILLS_SUMMARY": return seed.BILLS || [];
      case "HOUSE_SUMMARY": return seed.HOUSE_SUMMARY || [];
      case "SENATE_SUMMARY": return seed.SENATE_SUMMARY || [];
      case "PARTY_COMPARISON": return seed.PARTY_COMPARISON || [];
      case "VOTING_TRENDS": return seed.VOTING_TRENDS || [];
      case "ACCOUNTABILITY_EXTRAS": return seed.ACCOUNTABILITY_EXTRAS || [];
      case "QUIZ_QUESTION_BANK": return seed.QUIZ_QUESTION_BANK || [];
      case "QUIZ_BENCHMARKS": return [];
      case "UPDATE_SCHEDULE_LIVE": return seed.UPDATE_SCHEDULE_LIVE || [];
      case "SITE_METADATA": return {
        Active_Congress: "119th Congress (2nd Session)",
        Last_Updated_Timestamp: "",
        Total_Bills_Analyzed: "",
        Total_Roll_Calls: "",
        Backfill_Completion_Pct: ""
      };
      case "CHANGE_CONTROL_AND_Health": return [
        {
          Change_ID: "CHG-0001",
          Date_Submitted: "2026-11-23",
          Change_Type: "Minor_Fix",
          Severity: "Minor_Fix",
          Status: "Applied",
          Target_Scope: "Global",
          Plain_English_Summary: "Initialized Votalume V3.4 Master Database with 12 tabs, active legislative tags, and 2025-01-03 to 2026-11-22 backfill queue."
        }
      ];
      default: return [];
    }
  }

  function dispatchStatusEvent() {
    if (typeof window !== "undefined") {
      const failedTabs = getCurrentFetchErrors().map((key) => key.slice(activeJurisdictionKey.length + 1));
      window.dispatchEvent(new CustomEvent("votalume:cache-status", {
        detail: {
          isCached: isUsingCachedFallback || failedTabs.length > 0,
          jurisdiction: activeJurisdictionKey,
          failedTabs
        }
      }));
    }
  }

  function getActiveJurisdiction() {
    if (activeJurisdictionKey === "federal") {
      return { key: "federal", ...window.VOTALUME_CONFIG.JURISDICTIONS.federal };
    }
    const stateCode = activeJurisdictionKey.replace(/^state:/i, "").toUpperCase();
    return {
      key: activeJurisdictionKey,
      ...window.VOTALUME_CONFIG.JURISDICTIONS.states[stateCode]
    };
  }

  async function setJurisdiction(jurisdictionKey) {
    const nextKey = isKnownJurisdiction(jurisdictionKey) ? jurisdictionKey : "federal";
    if (nextKey === activeJurisdictionKey) return true;
    activeJurisdictionKey = nextKey;
    store = getStoreForJurisdiction(nextKey);
    tagsByRollCallCache = null;
    isUsingCachedFallback = getCurrentFetchErrors().length > 0;
    try {
      localStorage.setItem("votalume_active_jurisdiction", nextKey);
    } catch (error) {
      console.warn("[VotalumeData] Could not save the selected jurisdiction.", error);
    }
    await initCoreData(nextKey);
    window.dispatchEvent(new CustomEvent("votalume:jurisdiction-changed", {
      detail: { jurisdiction: getActiveJurisdiction() }
    }));
    return true;
  }

  function getDataStatus() {
    return {
      jurisdiction: activeJurisdictionKey,
      isCached: isUsingCachedFallback || getCurrentFetchErrors().length > 0,
      failedTabs: getCurrentFetchErrors().map((key) => key.slice(activeJurisdictionKey.length + 1))
    };
  }

  function getTabStatus(tabKey, jurisdictionKey = activeJurisdictionKey) {
    const tabConf = getTabConfiguration(tabKey, jurisdictionKey);
    if (!tabConf) return { isLoaded: false, hasError: false };
    const scopedName = scopedTabName(tabConf.name, jurisdictionKey);
    return {
      isLoaded: loadedTabs.has(scopedName),
      hasError: fetchErrors.has(scopedName)
    };
  }

  // --- Initial Core Data Loading (Zero Large Vote Logs) ---
  async function initCoreData(jurisdictionKey = activeJurisdictionKey) {
    const coreKeys = isStateJurisdiction(jurisdictionKey)
      ? ["BILLS_SUMMARY", "HOUSE_SUMMARY", "SENATE_SUMMARY", "PARTY_COMPARISON", "GOVERNOR_ACTIONS"]
      : ["BILLS_SUMMARY", "SITE_METADATA", "HOUSE_SUMMARY", "SENATE_SUMMARY", "BACKFILL_QUEUE", "PARTY_COMPARISON", "TAG_DEFINITIONS"];

    await Promise.allSettled(coreKeys.map((key) => loadTab(key, false, false, jurisdictionKey)));
    if (jurisdictionKey === activeJurisdictionKey) {
      isUsingCachedFallback = getCurrentFetchErrors().length > 0 ||
        (isStateJurisdiction() && !(store.Bills_Summary || []).length);
    }
    dispatchStatusEvent();
  }

  // --- Lazy Loading for Specific Pages ---

  async function loadVoteLogsIfNeeded() {
    if (isStateJurisdiction()) {
      store.House_Votes_Log = [];
      store.Senate_Votes_Log = [];
      return;
    }
    // Large vote logs only loaded when requested
    if (!store.House_Votes_Log) {
      await loadTab("HOUSE_VOTES_LOG");
    }
    if (!store.Senate_Votes_Log) {
      await loadTab("SENATE_VOTES_LOG");
    }
  }

  async function loadQuizQuestions() {
    return await loadTab("QUIZ_QUESTION_BANK");
  }

  async function loadQuizBenchmarks() {
    return await loadTab("QUIZ_BENCHMARKS");
  }

  async function loadVotingTrends() {
    return await loadTab("VOTING_TRENDS");
  }

  async function loadAccountabilityExtras() {
    return await loadTab("ACCOUNTABILITY_EXTRAS");
  }

  async function loadGovernorActions() {
    if (!isStateJurisdiction()) return [];
    return await loadTab("GOVERNOR_ACTIONS");
  }

  async function loadChangeControlPublic() {
    const records = await loadTab("CHANGE_CONTROL_AND_HEALTH");
    // Tab 12 is an internal administrative control plane and auto-healing log;
    // Strictly filter to public client records with Status = "Applied"
    if (Array.isArray(records)) {
      return records.filter((r) => String(r.Status).trim() === "Applied");
    }
    return [];
  }

  function getCoverageStats() {
    const bills = store.Bills_Summary || [];
    const queue = store.Backfill_Queue || [];
    const dates = bills.map((bill) => Date.parse(bill.Vote_Date)).filter(Number.isFinite);
    const byCategory = (bill) => String(bill.Vote_Category || bill.Category || bill.Vote_Type || "").toLowerCase();
    const uniqueBillIds = (rows) => new Set(rows.map((bill) => String(bill.Bill_Number || bill.Roll_Call_ID || "").trim()).filter(Boolean)).size;
    const loggedRollCalls = getLoggedRollCallIds();
    const allRollCalls = new Set([
      ...loggedRollCalls,
      ...bills.map((bill) => String(bill.Roll_Call_ID || "").trim().toUpperCase()).filter(Boolean)
    ]);
    const policyBills = bills.filter((bill) => byCategory(bill).includes("policy"));
    const proceduralNominationVotes = bills.filter((bill) => /procedural|nomination/.test(byCategory(bill)));
    const otherVoteCount = Math.max(0, bills.length - policyBills.length - proceduralNominationVotes.length);
    const statusFor = (row) => {
      const statusKey = Object.keys(row).find((key) => /status/i.test(key));
      return String(statusKey ? row[statusKey] : "").trim().toLowerCase();
    };
    const archiveRows = queue.filter((row) => {
      const congressKey = Object.keys(row).find((key) => /congress/i.test(key));
      if (congressKey) {
        const congressMatch = String(row[congressKey]).match(/(\d{3})/);
        if (congressMatch) return Number(congressMatch[1]) >= 106 && Number(congressMatch[1]) <= 119;
      }
      const startKey = Object.keys(row).find((key) => /start.?date/i.test(key));
      const endKey = Object.keys(row).find((key) => /end.?date/i.test(key));
      const yearMatch = String((startKey && row[startKey]) || (endKey && row[endKey]) || "").match(/(19|20)\d{2}/);
      return !yearMatch || (Number(yearMatch[0]) >= 1999 && Number(yearMatch[0]) <= 2026);
    });
    // The queue is monthly by chamber; absent historical months still count as remaining archive work.
    const expectedArchiveChunks = 28 * 12 * 2;
    const queueChunkIds = new Set(archiveRows.map((row) => {
      const chunkKey = Object.keys(row).find((key) => /chunk|roll.?call/i.test(key));
      return String((chunkKey && row[chunkKey]) || "").trim();
    }).filter(Boolean));
    const targetChunkCount = Math.max(expectedArchiveChunks, queueChunkIds.size);
    const completedChunks = Math.min(targetChunkCount, new Set(archiveRows.filter((row) =>
      /\b(completed|complete|done)\b/i.test(statusFor(row)) && !/pending|in progress|not complete|incomplete/i.test(statusFor(row))
    ).map((row) => {
      const chunkKey = Object.keys(row).find((key) => /chunk|roll.?call/i.test(key));
      return String((chunkKey && row[chunkKey]) || "").trim();
    }).filter(Boolean)).size);
    const backfillPercent = targetChunkCount ? Math.min(100, (completedChunks / targetChunkCount) * 100) : 0;
    const dateLabel = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);

    return {
      billCount: uniqueBillIds(bills),
      rollCallCount: allRollCalls.size,
      policyBillCount: uniqueBillIds(policyBills),
      policyVoteCount: policyBills.length,
      proceduralNominationVoteCount: proceduralNominationVotes.length,
      otherVoteCount,
      firstVoteDate: dates.length ? dateLabel(Math.min(...dates)) : "Not available",
      lastVoteDate: dates.length ? dateLabel(Math.max(...dates)) : "Not available",
      backfillPercent,
      completedChunks,
      remainingChunks: Math.max(0, targetChunkCount - completedChunks),
      archiveTarget: "106th–119th Congress (1999–2026)",
      lastUpdated: (store.Site_Metadata || {}).Last_Updated_Timestamp || "Not available"
    };
  }

  function getLoggedRollCallIds() {
    const ids = new Set();
    const addId = (value) => {
      const id = String(value || "").trim();
      if (/^[HS]-\d{3}-\d{1,2}-\d+/i.test(id)) ids.add(id.toUpperCase());
    };
    [store.House_Votes_Log, store.Senate_Votes_Log].forEach((rows) => {
      if (!Array.isArray(rows) || !rows.length) return;
      const header = (rows[0] || []).map((value) => String(value || "").trim());
      const rollCallColumn = header.findIndex((value) => /^(roll.?call.?id|roll.?call|vote.?id)$/i.test(value));
      if (rollCallColumn >= 0) rows.slice(1).forEach((row) => addId(row[rollCallColumn]));
      header.forEach(addId);
      rows.forEach((row) => addId(row?.[0]));
    });
    return ids;
  }

  function getActiveTagDefinitions() {
    return (store.Tag_Definitions || []).filter((row) =>
      /active/i.test(`${row.House_Status || ""} ${row.Senate_Status || ""}`)
    );
  }

  function parseTags(value) {
    const text = String(value || "");
    return (text.match(/\[[^\]]+\]/g) || text.split(/[;,]/))
      .map((tag) => tag.trim())
      .filter(Boolean);
  }

  function getSectorTagsFromText(value) {
    const text = String(value || "");
    return [...new Set(sectorTagRules
      .filter((rule) => rule.pattern.test(text))
      .flatMap((rule) => rule.tags))];
  }

  function getSectorTagsForDisclosure(extras) {
    return getSectorTagsFromText([
      extras?.Top_Donor_Sectors_Display,
      extras?.Top_Donor_Industries_And_Committee_Overlap,
      extras?.Held_Sectors_Vote_Counts
    ].filter(Boolean).join(" "));
  }

  function getSectorTagMatches(extras, bill) {
    const billTags = new Set(getTagsForRollCall(bill?.Roll_Call_ID));
    return getSectorTagsForDisclosure(extras).filter((tag) => billTags.has(tag));
  }

  function dateStamp(year, month, day) {
    const timestamp = Date.UTC(year, month - 1, day);
    const date = new Date(timestamp);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? timestamp
      : null;
  }

  function getDisclosureDates(value) {
    const text = String(value || "");
    const dates = new Set();
    const collect = (pattern, parseMatch) => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const timestamp = parseMatch(match);
        if (timestamp !== null) dates.add(timestamp);
      }
    };
    collect(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g, (match) =>
      dateStamp(Number(match[1]), Number(match[2]), Number(match[3])));
    collect(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/g, (match) =>
      dateStamp(Number(match[3]), Number(match[1]), Number(match[2])));
    const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    collect(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/gi, (match) =>
      dateStamp(Number(match[3]), months[match[1].slice(0, 3).toLowerCase()], Number(match[2])));
    return [...dates];
  }

  function hasStockActTradeProximity(extras, bill, matchedTags) {
    const stockText = String(extras?.STOCK_Act_Trades_And_Timing || "");
    const billTimestamp = Date.parse(bill?.Vote_Date || "");
    if (!Number.isFinite(billTimestamp)) return false;
    const maxDistance = 45 * 24 * 60 * 60 * 1000;
    return stockText.split(/[\n;|]+/).some((fragment) => {
      if (/\b(?:no|none|zero)\s+(?:reported\s+)?(?:trades?|transactions?|purchases?|sales?)\b/i.test(fragment)) return false;
      if (!/\b(?:bought|buy|purchased?|sold|sale|traded?|transaction|acquired|disposed)\b/i.test(fragment)) return false;
      const stockTags = getSectorTagsFromText(fragment);
      if (!matchedTags?.some((tag) => stockTags.includes(tag))) return false;
      return getDisclosureDates(fragment).some((timestamp) => Math.abs(timestamp - billTimestamp) <= maxDistance);
    });
  }

  function hasLateFilingFlag(extras) {
    const fieldValue = String(
      extras?.LATE_FILING_FLAG ||
      extras?.Late_Filing_Flag ||
      extras?.["LATE-FILING FLAG"] ||
      extras?.Stock_Act_Late_Filing_Flag ||
      ""
    ).trim();
    if (/^(?:no|false|0|none|n\/a|not flagged)$/i.test(fieldValue)) return false;
    if (/^(?:true|yes|1|flagged|late[-\s]filing(?:\s+flag)?)$/i.test(fieldValue)) return true;
    if (/\blate[-\s]filing(?:\s+flag)?\b/i.test(fieldValue)) {
      return !/\bno\s+late[-\s]filing\b/i.test(fieldValue);
    }
    const stockText = String(extras?.STOCK_Act_Trades_And_Timing || "");
    return /\blate[-\s]filing(?:\s+flag)?\b/i.test(stockText) &&
      !/\bno\s+late[-\s]filing\b/i.test(stockText);
  }

  function getDisclosureSourceLinks(extras) {
    const links = new Map();
    Object.values(extras || {}).forEach((value) => {
      const text = String(value || "");
      const matches = text.match(/https?:\/\/[^\s)<>]+/gi) || [];
      matches.forEach((rawUrl) => {
        const url = rawUrl.replace(/[.,;!?]+$/, "");
        if (!/^https?:\/\//i.test(url) || links.has(url)) return;
        let label = url;
        try {
          const host = new URL(url).hostname.replace(/^www\./i, "");
          label = host === "fec.gov" ? "FEC.gov"
            : host.endsWith("senate.gov") ? "Senate.gov"
              : host === "congress.gov" ? "Congress.gov"
                : host === "legistorm.com" ? "LegiStorm"
                  : host === "quiverquant.com" ? "Quiver Quant" : host;
        } catch (error) {
          return;
        }
        links.set(url, label);
      });
    });
    return [...links.entries()].map(([url, label]) => ({ url, label }));
  }

  function getTagsForRollCall(rollCallId) {
    const normalizedId = String(rollCallId || "").trim().toUpperCase();
    if (!tagsByRollCallCache) {
      tagsByRollCallCache = new Map();
      const addTags = (id, value) => {
        const key = String(id || "").trim().toUpperCase();
        if (!key) return;
        const tags = parseTags(value);
        if (!tags.length) return;
        const current = tagsByRollCallCache.get(key) || new Set();
        tags.forEach((tag) => current.add(tag));
        tagsByRollCallCache.set(key, current);
      };

      (store.Bills_Summary || []).forEach((bill) => {
        addTags(bill.Roll_Call_ID, bill.Tags);
        addTags(bill.Roll_Call_ID, bill.Assigned_Tags);
      });
      [store.House_Votes_Log, store.Senate_Votes_Log].forEach((rows) => {
        if (!Array.isArray(rows) || !rows.length) return;
        const header = (rows[0] || []).map((value) => String(value || "").trim());
        const normalizedHeader = header.map((value) => value.toLowerCase().replace(/[^a-z]/g, ""));
        const rollCallColumn = normalizedHeader.findIndex((value) => /^(rollcallid|rollcall|voteid)$/.test(value));
        const tagColumn = normalizedHeader.findIndex((value) => /^(assignedtags|tags)$/.test(value));
        if (rollCallColumn >= 0 && tagColumn >= 0) {
          rows.slice(1).forEach((row) => addTags(row[rollCallColumn], row[tagColumn]));
        }

        const rollCallColumns = header.map((value, index) =>
          /^[HS]-\d{3}-\d{1,2}-\d+/i.test(value) ? index : -1
        ).filter((index) => index >= 0);
        if (rollCallColumns.length) {
          rows.slice(1).forEach((row) => {
            if (/^(assigned_tags|tags)$/i.test(String(row?.[0] || "").trim())) {
              rollCallColumns.forEach((column) => addTags(header[column], row[column]));
            }
          });
        }
        if (tagColumn >= 0) {
          rows.slice(1).forEach((row) => addTags(row?.[0], row?.[tagColumn]));
        }
      });
    }
    return [...(tagsByRollCallCache.get(normalizedId) || [])];
  }

  async function refreshLiveData() {
    const jurisdictionKey = activeJurisdictionKey;
    const targetStore = getStoreForJurisdiction(jurisdictionKey);
    const tabCollection = getTabCollection(jurisdictionKey);
    const standardRefreshKeys = isStateJurisdiction(jurisdictionKey)
      ? ["BILLS_SUMMARY", "GOVERNOR_ACTIONS", "HOUSE_SUMMARY", "SENATE_SUMMARY", "PARTY_COMPARISON"]
      : ["BILLS_SUMMARY", "SITE_METADATA", "HOUSE_SUMMARY", "SENATE_SUMMARY", "BACKFILL_QUEUE", "PARTY_COMPARISON", "TAG_DEFINITIONS", "VOTING_TRENDS", "ACCOUNTABILITY_EXTRAS", "QUIZ_QUESTION_BANK", "UPDATE_SCHEDULE_LIVE"];
    const loadedKeys = Object.keys(tabCollection).filter((key) =>
      loadedTabs.has(scopedTabName(tabCollection[key].name, jurisdictionKey))
    );
    const keysToRefresh = Array.from(new Set([...standardRefreshKeys, ...loadedKeys]))
      .filter((key) => tabCollection[key]);

    const allTabCollections = [
      window.VOTALUME_CONFIG.TABS,
      ...Object.values(window.VOTALUME_CONFIG.JURISDICTIONS.states).map((state) => state.tabs)
    ];
    allTabCollections.forEach((collection, index) => {
      Object.values(collection).forEach((tab) => {
        const key = index === 0 ? CACHE_PREFIX + tab.name : getStorageKey(tab.name, `state:${Object.keys(window.VOTALUME_CONFIG.JURISDICTIONS.states)[index - 1]}`);
        try {
          sessionStorage.removeItem(key);
          localStorage.removeItem(key);
          if (index === 0) {
            sessionStorage.removeItem(PREVIOUS_CACHE_PREFIX + tab.name);
            localStorage.removeItem(PREVIOUS_CACHE_PREFIX + tab.name);
          }
        } catch (error) {
          console.warn("Could not clear cached sheet data", tab.name, error);
        }
      });
    });
    keysToRefresh.forEach((key) => {
      const tab = tabCollection[key];
      const tabName = tab.name;
      targetStore[tabName] = tab.lazy ? null : [];
      const scopedName = scopedTabName(tabName, jurisdictionKey);
      loadedTabs.delete(scopedName);
      loadedAt.delete(scopedName);
      fetchErrors.delete(scopedName);
    });
    tagsByRollCallCache = null;

    isUsingCachedFallback = false;
    const results = await Promise.allSettled(keysToRefresh.map((key) => loadTab(key, true, true, jurisdictionKey)));
    const refreshed = results.every((result) => result.status === "fulfilled");
    if (activeJurisdictionKey === jurisdictionKey) {
      isUsingCachedFallback = !refreshed || getCurrentFetchErrors().length > 0 ||
        (isStateJurisdiction(jurisdictionKey) && !(targetStore.Bills_Summary || []).length);
      dispatchStatusEvent();
    }
    return refreshed;
  }

  // --- Unified Multi-Chamber Query Engine ---

  /**
   * Queries both Senate_Summary and House_Summary by Bioguide_ID (Member_ID)
   * so chamber-switchers display one continuous career profile with zero false
   * 'Not In Office' absences.
   */
  async function getUnifiedMemberProfile(bioguideId) {
    if (!bioguideId) return null;
    const cleanId = String(bioguideId).trim().toUpperCase();

    // Ensure summaries are loaded
    await loadTab("HOUSE_SUMMARY");
    await loadTab("SENATE_SUMMARY");
    await loadAccountabilityExtras();
    await loadVotingTrends();

    const houseList = store.House_Summary || [];
    const senateList = store.Senate_Summary || [];

    const houseRecord = houseList.find((m) => String(m.Member_ID).trim().toUpperCase() === cleanId);
    const senateRecord = senateList.find((m) => String(m.Member_ID).trim().toUpperCase() === cleanId);

    if (!houseRecord && !senateRecord) {
      return null;
    }

    // Primary / current record is senate if currently in senate, else house
    const primary = senateRecord || houseRecord;
    const stateMode = isStateJurisdiction();
    const isChamberSwitcher = !!(houseRecord && senateRecord) ||
      hasChamberSwitchBadge(senateRecord?.Chamber_Switch_Badge) ||
      hasChamberSwitchBadge(houseRecord?.Chamber_Switch_Badge);

    // Career narrative title
    let careerTitle = "";
    if (stateMode) {
      careerTitle = `${primary.Chamber || "State"} member of ${getActiveJurisdiction().label}`;
    } else if (isChamberSwitcher) {
      const senateTerm = senateRecord?.Term_Window || "Prior Senate service";
      const houseTerm = houseRecord?.Term_Window || "Prior House service";
      careerTitle = `U.S. Senator ${senateTerm} | U.S. Representative ${houseTerm}`;
    } else if (senateRecord) {
      careerTitle = `U.S. Senator (${senateRecord.State})`;
    } else {
      careerTitle = `U.S. Representative (${houseRecord.State}-${houseRecord.District})`;
    }

    // Merge Accountability Extras
    const extrasList = store.Accountability_Extras || [];
    const extras = extrasList.find((e) => String(e.Member_ID).trim().toUpperCase() === cleanId) || null;

    // Merge Voting Trends
    const trendsList = store.Voting_Trends || [];
    const trends = trendsList.filter((t) => String(t.Member_ID).trim().toUpperCase() === cleanId);

    return {
      memberId: cleanId,
      name: primary.Member_Name,
      party: primary.Party,
      caucus: primary.Caucus || primary.Party,
      historicalPartyLog: primary.Historical_Party_Log || `${primary.Party} (${primary.Term_Window})`,
      state: primary.State,
      district: primary.District || "Statewide",
      districtLean: primary.District_Lean || "Unrated",
      termWindow: primary.Term_Window,
      departureReason: primary.Departure_Reason || "Active",
      isChamberSwitcher,
      careerTitle,
      photoUrl: primary.Photo_URL || (stateMode ? "assets/seal-fallback.svg" : `https://bioguide.congress.gov/bioguide/photo/${cleanId[0]}/${cleanId}.jpg`),
      officialWebsiteUrl: primary.Official_Website_URL || (stateMode ? "" : `https://www.congress.gov/member/${cleanId}`),
      bioguideUrl: primary.Bioguide_URL || (stateMode ? "" : `https://bioguide.congress.gov/search/bio/${cleanId}`),
      committeesAndChairs: primary.Committees_And_Chairs || "",
      stateMajorIndustries: primary.State_Major_Industries || "",

      // Attendance Metrics (Active primary chamber)
      regularAttendancePct: metricText(primary, ["Regular_Attendance_Pct", "Regular_Attendance"]),
      attendanceRatePct: String(primary.Attendance_Rate_Pct || "").trim(),
      lameDuckAttendancePct: metricText(primary, ["Lame_Duck_Attendance_Pct", "Lame_Duck_Attendance"]),
      recentAttendance20Pct: metricText(primary, ["Recent_Attendance_20_Pct", "Recent_Attendance_20"]),
      presentRatePct: metricText(primary, ["Present_Rate_Pct"]),
      longestConsecutiveMissedStreak: metricText(primary, ["Longest_Consecutive_Missed_Streak"]),
      decisiveLandmarkMissedCount: metricText(primary, ["Decisive_Landmark_Missed_Count"]),

      // Partisan & Presidential Alignment
      partyUnityPct: metricText(primary, ["Party_Unity_Pct", "Party_Unity"]),
      partyLineLockstepPct: String(primary.Party_Line_Lockstep_Pct || "").trim(),
      keyMissedVotes: String(primary.Key_Missed_Votes || "").trim(),
      crossoverVotePct: metricText(primary, ["Crossover_Vote_Pct", "Crossover_Vote"]),
      presSupportInPartyPct: metricText(primary, ["Pres_Support_In_Party_Pct", "Pres_Support_In_Party"]),
      presSupportInPartyN: metricText(primary, ["Pres_Support_In_Party_N"]),
      presSupportOppositionPct: metricText(primary, ["Pres_Support_Opposition_Pct", "Pres_Support_Opposition"]),
      presSupportOppositionN: metricText(primary, ["Pres_Support_Opposition_N"]),
      voteReversalRatePct: metricText(primary, ["Vote_Reversal_Rate_Pct"]),
      quarterlySwingPts: metricText(primary, ["Quarterly_Swing_Pts"]),
      alignmentDriftDelta: metricText(primary, ["Alignment_Drift_Delta"]),

      // 6 Composite Indices
      indices: {
        economic: { score: metricScore(primary, ["Index_Economic_Fiscal_Pct", "Index_Economic_Fiscal"]), n: metricText(primary, ["Index_Economic_Sample_N"]) },
        social: { score: metricScore(primary, ["Index_Social_Rights_Pct", "Index_Social_Rights"]), n: metricText(primary, ["Index_Social_Sample_N"]) },
        governance: { score: metricScore(primary, ["Index_Gov_Oversight_Pct", "Index_Gov_Oversight"]), n: metricText(primary, ["Index_Gov_Sample_N"]) },
        security: { score: metricScore(primary, ["Index_Security_Foreign_Pct", "Index_Security_Foreign"]), n: metricText(primary, ["Index_Security_Sample_N"]) },
        health: { score: metricScore(primary, ["Index_Health_Entitlements_Pct", "Index_Health_Entitlements"]), n: metricText(primary, ["Index_Health_Sample_N"]) },
        energy: { score: metricScore(primary, ["Index_Energy_Tech_Ag_Pct", "Index_Energy_Tech_Ag"]), n: metricText(primary, ["Index_Energy_Sample_N"]) }
      },

      // Underlying chamber records for chamber switcher tabs
      houseRecord,
      senateRecord,
      extras,
      trends
    };
  }

  // --- Delegation Query (Find Senators & Rep) ---
  async function getDelegation(stateCode, districtNumber, stateDistricts = {}, jurisdictionKey = activeJurisdictionKey) {
    if (!stateCode) return { senators: [], representative: null };
    const st = stateCode.toUpperCase();
    const targetJurisdiction = isKnownJurisdiction(jurisdictionKey) ? jurisdictionKey : activeJurisdictionKey;
    await Promise.all([
      loadTab("SENATE_SUMMARY", false, false, targetJurisdiction),
      loadTab("HOUSE_SUMMARY", false, false, targetJurisdiction)
    ]);

    const targetStore = getStoreForJurisdiction(targetJurisdiction);
    const senateList = targetStore.Senate_Summary || [];
    const houseList = targetStore.House_Summary || [];
    const stateMode = isStateJurisdiction(targetJurisdiction);
    const stateName = window.VOTALUME_STATES?.find((state) => state.code === st)?.name || "";
    const sameState = (member) => {
      const memberState = String(member.State || "").trim().toUpperCase();
      return memberState === st || Boolean(stateName && memberState === stateName.toUpperCase());
    };
    const matchesDistrict = (member, requestedDistrict) => {
      if (requestedDistrict === undefined || requestedDistrict === null || String(requestedDistrict).trim() === "") return false;
      const actual = String(member.District || "").trim();
      const requested = String(requestedDistrict).trim();
      if (actual === requested || (/^at[- ]large$/i.test(actual) && requested === "1")) return true;
      const actualNumber = actual.match(/\d+/g)?.pop();
      const requestedNumber = requested.match(/\d+/g)?.pop();
      return Boolean(actualNumber && requestedNumber && (
        Number(actualNumber) === Number(requestedNumber) ||
        Number(actualNumber) === 0 && Number(requestedNumber) === 1
      ));
    };

    const senators = senateList.filter((member) => sameState(member) && (
      !stateMode || Boolean(stateDistricts.senateDistrict) && matchesDistrict(member, stateDistricts.senateDistrict)
    ));
    const houseDistrict = stateMode ? stateDistricts.houseDistrict : districtNumber;
    const representative = houseList.find((member) => sameState(member) && matchesDistrict(member, houseDistrict)) || null;

    return {
      state: st,
      district: houseDistrict,
      senators,
      representative
    };
  }

  // --- Bills & Votes Access ---
  async function getAllBills() {
    const bills = await loadTab("BILLS_SUMMARY");
    if (Array.isArray(bills) && bills.length) return bills;
    return isStateJurisdiction() ? [] : (window.VOTALUME_SEED?.BILLS || []);
  }

  async function getVoteCountsForBill(rollCallId) {
    const isSenate = /^S-/i.test(String(rollCallId || ""));
    const tabKey = isSenate ? "SENATE_VOTES_LOG" : "HOUSE_VOTES_LOG";
    await loadTab(tabKey);
    const result = { yes: 0, no: 0, present: 0, didntVote: 0 };
    const votes = await getMemberVotesForBill(rollCallId);
    Object.values(votes).forEach((voteValue) => {
      const vote = String(voteValue || "").trim().toLowerCase();
      if (["yea", "yes", "voted yes"].includes(vote)) result.yes++;
      else if (["nay", "no", "voted no"].includes(vote)) result.no++;
      else if (["present", "present (abstained)"].includes(vote)) result.present++;
      else if (["nv", "not voting", "absent", "absent (didn't vote)", "didn't vote", "did not vote"].includes(vote)) result.didntVote++;
    });
    return result;
  }

  function getFriendlyTagLabel(tag) {
    const normalized = String(tag || "").trim();
    const definition = (store.Tag_Definitions || []).find((row) => String(row.Tag || "").trim() === normalized);
    return definition?.Voter_Friendly_Label || normalized;
  }

  async function getBillById(rollCallId) {
    const bills = await getAllBills();
    const requestedId = String(rollCallId || "").trim().toUpperCase();
    return bills.find((bill) => String(bill.Roll_Call_ID || "").trim().toUpperCase() === requestedId) || null;
  }

  async function getMemberVotesForBill(rollCallId) {
    const logs = [store.House_Votes_Log, store.Senate_Votes_Log].filter(Array.isArray);
    const liveVotes = {};
    const normalizeVote = (value) => {
      const vote = String(value || "").trim();
      if (/^(yea|yes|y)$/i.test(vote)) return "Yea";
      if (/^(nay|no|n)$/i.test(vote)) return "Nay";
      if (/^present$/i.test(vote)) return "Present";
      if (/^(nv|not voting|absent|didn't vote|did not vote)$/i.test(vote)) return "Absent (Didn't Vote)";
      if (/^not in office$/i.test(vote)) return "Not In Office (Excluded from Attendance)";
      return vote;
    };

    logs.forEach((rows) => {
      if (!rows.length) return;
      const header = (rows[0] || []).map((value) => String(value || "").trim());
      const normalizedHeader = header.map((value) => value.toLowerCase().replace(/[^a-z]/g, ""));
      const memberColumn = normalizedHeader.findIndex((value) => /^(memberid|bioguideid|bioguide)$/.test(value));
      const voteColumn = normalizedHeader.findIndex((value) => /^(vote|voteposition|membervote)$/.test(value));
      const rollCallColumn = normalizedHeader.findIndex((value) => /^(rollcallid|rollcall|voteid)$/.test(value));

      if (memberColumn >= 0 && voteColumn >= 0 && rollCallColumn >= 0) {
        rows.slice(1).forEach((row) => {
          if (String(row[rollCallColumn]).trim() !== rollCallId) return;
          const memberId = String(row[memberColumn] || "").trim().toUpperCase();
          const vote = normalizeVote(row[voteColumn]);
          if (memberId && vote) liveVotes[memberId] = vote;
        });
        return;
      }

      const voteColumnInMatrix = header.findIndex((value) => value.toUpperCase() === String(rollCallId).toUpperCase());
      if (voteColumnInMatrix >= 0) {
        const memberHeaderIndex = rows.findIndex((row) => /^(member_id|memberid|bioguide_id|bioguideid)$/i.test(String(row[0] || "").trim()));
        const firstMemberRow = memberHeaderIndex >= 0 ? memberHeaderIndex + 1 : 1;
        rows.slice(firstMemberRow).forEach((row) => {
          const memberId = String(row[0] || "").trim().toUpperCase();
          const vote = normalizeVote(row[voteColumnInMatrix]);
          if (/^[A-Z]\d{6}$/.test(memberId) && vote) liveVotes[memberId] = vote;
        });
        return;
      }

      const rollCallRow = rows.find((row) => String(row[0] || "").trim() === rollCallId);
      if (rollCallRow && header.length > 1) {
        header.slice(1).forEach((memberId, index) => {
          const normalizedId = memberId.trim().toUpperCase();
          const vote = normalizeVote(rollCallRow[index + 1]);
          if (normalizedId && vote) liveVotes[normalizedId] = vote;
        });
      }
    });

    if (Object.keys(liveVotes).length || isStateJurisdiction()) return liveVotes;
    return window.VOTALUME_SEED?.ROLL_CALL_VOTES?.[rollCallId] || {};
  }

  return {
    initCoreData,
    setJurisdiction,
    getActiveJurisdiction,
    getDataStatus,
    getTabStatus,
    loadTab,
    refreshTab,
    loadVoteLogsIfNeeded,
    loadQuizQuestions,
    loadQuizBenchmarks,
    loadVotingTrends,
    loadAccountabilityExtras,
    loadGovernorActions,
    loadChangeControlPublic,
    getCoverageStats,
    hasChamberSwitchBadge,
    getActiveTagDefinitions,
    getTagsForRollCall,
    getSectorTagsForDisclosure,
    getSectorTagMatches,
    hasStockActTradeProximity,
    hasLateFilingFlag,
    getDisclosureSourceLinks,
    getFinancialDisclosureNotices: () => ({ ...financialNotices }),
    refreshLiveData,
    getUnifiedMemberProfile,
    getDelegation,
    getAllBills,
    getVoteCountsForBill,
    getFriendlyTagLabel,
    getBillById,
    getMemberVotesForBill,
    getStore: () => store,
    isCached: () => isUsingCachedFallback
  };
})();

if (typeof window !== "undefined") {
  window.VotalumeData = VotalumeData;
}
