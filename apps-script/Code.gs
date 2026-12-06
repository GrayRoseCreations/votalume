/**
 * Votalume - Public Civic Intelligence Engine
 * apps-script/Code.gs - Zero-cookie webhook backend
 */

const MASTER_SHEET_ID = "1gcU-CVHfysi37Vtp_aDf6qOUFGUnfrpXpfNDTXBNgaM";

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const payload = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.openById(MASTER_SHEET_ID);
    const type = (payload.submission_type || "").toLowerCase();
    if (type === "pageview") handlePageView(ss, payload);
    else if (type === "discrepancy") handleDiscrepancy(ss, payload);
    else if (type === "suggestion") handleSuggestion(ss, payload);
    else return jsonOutput({ status: "error", message: "Unknown submission_type" });
    return jsonOutput({ status: "success" });
  } catch (error) {
    return jsonOutput({ status: "error", message: error.toString() });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const ss = SpreadsheetApp.openById(MASTER_SHEET_ID);
  const sheet = getOrCreateSheet(ss, "Site_Traffic", ["Date", "Total_Views", "Unique_Sessions", "Index_Views", "Bills_Views", "Compare_Views", "Ballot_Views", "Trends_Views", "Donate_Views", "Other_Views"]);
  const data = sheet.getDataRange().getValues();
  let totalViews = 0;
  let uniqueSessions = 0;
  let todayViews = 0;
  const today = Utilities.formatDate(new Date(), "America/New_York", "yyyy-MM-dd");
  const pageCounts = { "index.html": 0, "bills.html": 0, "compare.html": 0, "ballot.html": 0, "trends.html": 0, "donate.html": 0 };
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const date = typeof row[0] === "string" ? row[0] : Utilities.formatDate(new Date(row[0]), "America/New_York", "yyyy-MM-dd");
    const views = parseInt(row[1], 10) || 0;
    totalViews += views;
    uniqueSessions += parseInt(row[2], 10) || 0;
    if (date === today) todayViews += views;
    pageCounts["index.html"] += parseInt(row[3], 10) || 0;
    pageCounts["bills.html"] += parseInt(row[4], 10) || 0;
    pageCounts["compare.html"] += parseInt(row[5], 10) || 0;
    pageCounts["ballot.html"] += parseInt(row[6], 10) || 0;
    pageCounts["trends.html"] += parseInt(row[7], 10) || 0;
    pageCounts["donate.html"] += parseInt(row[8], 10) || 0;
  }
  return jsonOutput({ total_views: totalViews, unique_sessions: uniqueSessions, today_views: todayViews, top_pages: pageCounts });
}

function handlePageView(ss, payload) {
  const sheet = getOrCreateSheet(ss, "Site_Traffic", ["Date", "Total_Views", "Unique_Sessions", "Index_Views", "Bills_Views", "Compare_Views", "Ballot_Views", "Trends_Views", "Donate_Views", "Other_Views"]);
  const today = Utilities.formatDate(new Date(), "America/New_York", "yyyy-MM-dd");
  const data = sheet.getDataRange().getValues();
  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    const date = typeof data[i][0] === "string" ? data[i][0] : Utilities.formatDate(new Date(data[i][0]), "America/New_York", "yyyy-MM-dd");
    if (date === today) { rowIndex = i + 1; break; }
  }
  const path = (payload.path || "").toLowerCase();
  let pageColumn = 10;
  if (!path || path.includes("index")) pageColumn = 3;
  else if (path.includes("bills")) pageColumn = 4;
  else if (path.includes("compare")) pageColumn = 5;
  else if (path.includes("ballot")) pageColumn = 6;
  else if (path.includes("trends")) pageColumn = 7;
  else if (path.includes("donate")) pageColumn = 8;
  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 2).setValue((parseInt(sheet.getRange(rowIndex, 2).getValue(), 10) || 0) + 1);
    if (payload.is_new_session) sheet.getRange(rowIndex, 3).setValue((parseInt(sheet.getRange(rowIndex, 3).getValue(), 10) || 0) + 1);
    sheet.getRange(rowIndex, pageColumn).setValue((parseInt(sheet.getRange(rowIndex, pageColumn).getValue(), 10) || 0) + 1);
  } else {
    const row = [today, 1, payload.is_new_session ? 1 : 0, 0, 0, 0, 0, 0, 0, 0];
    row[pageColumn - 1] = 1;
    sheet.appendRow(row);
  }
}

function handleDiscrepancy(ss, payload) {
  const sheet = getOrCreateSheet(ss, "Discrepancy_Reports", ["Timestamp", "Bill_ID", "Notes", "User_Agent"]);
  sheet.appendRow([payload.submitted_at || new Date().toISOString(), payload.bill_id || "Unspecified", payload.notes || "", payload.user_agent || "Anonymous Browser"]);
}

function handleSuggestion(ss, payload) {
  const sheet = getOrCreateSheet(ss, "Suggestions", ["Timestamp", "Category", "Suggestion_Text", "User_Agent"]);
  sheet.appendRow([payload.submitted_at || new Date().toISOString(), payload.category || "General", payload.text || "", payload.user_agent || "Anonymous Browser"]);
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
