/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-stage4-accountability.js - Advanced accountability filters
 */

export class VotalumeStage4Accountability {
  static filterPolicyOnly(billsList) {
    return billsList.filter(bill => !bill.isProcedural);
  }

  static filterByIncomeTier(billsList, tier) {
    if (!tier || tier === "ALL") return billsList;
    return billsList.filter(bill => {
      const text = `${bill.whatYouGain} ${bill.whatYouLoseOrPay} ${bill.plainTitle}`.toLowerCase();
      if (tier === "UNDER_50K") return /snap|medicaid|low-income|minimum wage/.test(text);
      if (tier === "50K_150K") return /middle class|child tax credit|property|mortgage/.test(text);
      if (tier === "150K_400K") return /small business|bracket|capital gains|alternative minimum/.test(text);
      if (tier === "OVER_400K") return /corporate|estate tax|carried interest|top marginal/.test(text);
      return true;
    });
  }

  static renderEquityCard(bill) {
    if (!bill.communityEquity && (!bill.moralFlags || bill.moralFlags.length === 0)) return "";
    const escape = value => String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<div class="mt-3 p-3 bg-slate-50 border-l-4 border-slate-700 rounded text-xs">
      <div class="font-bold text-slate-800 mb-1">Community &amp; Equity Disclosures</div>
      ${bill.moralFlags?.length ? `<div class="flex flex-wrap gap-1 mb-2">${bill.moralFlags.map(value => `<span class="bg-white border px-1.5 py-0.5 rounded text-slate-700 font-medium">${escape(value)}</span>`).join("")}</div>` : ""}
      ${bill.communityEquity ? `<p class="text-slate-600 m-0">${escape(bill.communityEquity)}</p>` : ""}
    </div>`;
  }
}
