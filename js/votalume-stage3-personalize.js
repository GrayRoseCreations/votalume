/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage3-personalize.js - Localization and scorecard generation
 */

export class VotalumeStage3Personalize {
  constructor() {
    this.storageKey = "votalume_user_location";
    this.userLocation = this.getStoredLocation();
  }

  getStoredLocation() {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : { zip: "", state: "", district: "" };
    } catch (error) {
      return { zip: "", state: "", district: "" };
    }
  }

  setStoredLocation(zip, state, district) {
    this.userLocation = { zip, state, district };
    localStorage.setItem(this.storageKey, JSON.stringify(this.userLocation));
  }

  async resolveDistrictFromZip(zip5) {
    const zip = String(zip5).replace(/\D/g, "").substring(0, 5);
    if (zip.length !== 5) throw new Error("A valid 5-digit ZIP code is required.");
    try {
      const response = await fetch(`https://api.zippopotam.us/us/${zip}`);
      if (!response.ok) throw new Error("ZIP lookup unavailable.");
      const data = await response.json();
      const state = data.places?.[0]?.["state abbreviation"] || "";
      if (!state) throw new Error("ZIP location unavailable.");
      this.setStoredLocation(zip, state, "01");
    } catch (error) {
      this.setStoredLocation(zip, "", "");
    }
    return this.userLocation;
  }

  filterMembersForUser(allMembers) {
    if (!this.userLocation.state) return [];
    return allMembers.filter(member => {
      if (member.state.toUpperCase() !== this.userLocation.state.toUpperCase()) return false;
      return member.chamber.toLowerCase() === "senate" ||
        member.district === this.userLocation.district ||
        member.district === "At-Large";
    });
  }

  generateScorecardCanvas(canvasElement, userData) {
    if (!canvasElement) return;
    const ctx = canvasElement.getContext("2d");
    canvasElement.width = 600;
    canvasElement.height = 400;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 600, 400);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(16, 16, 568, 368);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 20px Inter, sans-serif";
    ctx.fillText("My Votalume Civic Alignment Record", 36, 54);
    ctx.font = "12px Inter, sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`Non-Partisan Representation Assessment | District: ${userData.state}-${userData.district}`, 36, 76);
    let y = 115;
    (userData.scores || []).forEach(score => {
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(score.tag, 36, y);
      ctx.fillStyle = "#334155";
      ctx.fillRect(260, y - 10, 220, 10);
      ctx.fillStyle = score.pct >= 70 ? "#10b981" : score.pct >= 45 ? "#3b82f6" : "#f43f5e";
      ctx.fillRect(260, y - 10, (score.pct / 100) * 220, 10);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px Inter, sans-serif";
      ctx.fillText(`${score.pct.toFixed(0)}%`, 495, y);
      ctx.font = "12px Inter, sans-serif";
      y += 26;
    });
  }
}
