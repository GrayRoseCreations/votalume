/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-analytics.js - Zero-cookie beacon telemetry
 */

export class VotalumeAnalytics {
  static trackPageView() {
    const webhook = window.VOTALUME_CONFIG?.REPORT_WEBHOOK_URL;
    if (!webhook || webhook.includes("PLACEHOLDER_WEBHOOK")) return;
    const currentPath = window.location.pathname.split("/").pop() || "index.html";
    const pageKey = `vot_viewed_${currentPath}`;
    if (sessionStorage.getItem(pageKey)) return;
    const isNewSession = !sessionStorage.getItem("vot_session_active");
    sessionStorage.setItem("vot_session_active", "1");
    sessionStorage.setItem(pageKey, "1");
    const payload = {
      submission_type: "pageview",
      path: currentPath,
      is_new_session: isNewSession,
      user_agent: navigator.userAgent || "Anonymous Browser",
      timestamp: new Date().toISOString()
    };
    const serialized = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      navigator.sendBeacon(webhook, new Blob([serialized], { type: "text/plain;charset=utf-8" }));
    } else {
      fetch(webhook, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: serialized,
        keepalive: true
      }).catch(() => {});
    }
  }

  static async renderTrafficBadge(mountElement) {
    const webhook = window.VOTALUME_CONFIG?.REPORT_WEBHOOK_URL;
    if (!mountElement || !webhook || webhook.includes("PLACEHOLDER_WEBHOOK")) return;
    try {
      const response = await fetch(webhook);
      if (!response.ok) return;
      const stats = await response.json();
      mountElement.innerHTML = `<div class="inline-flex items-center gap-2 px-3 py-1 bg-slate-100 border border-slate-200 rounded-full text-xs text-slate-600 shadow-sm"><span class="w-2 h-2 rounded-full bg-emerald-500"></span><span><strong class="text-slate-800">${Number(stats.total_views || 0).toLocaleString()}</strong> Civic Inquiries Audited</span><span class="text-slate-300">|</span><span><strong class="text-slate-800">${Number(stats.today_views || 0).toLocaleString()}</strong> Today</span></div>`;
    } catch (error) {
      // Telemetry failures do not affect voter-facing content.
    }
  }
}
