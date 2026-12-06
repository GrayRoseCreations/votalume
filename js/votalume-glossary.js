/**
 * Votalume - Public Civic Intelligence Engine
 * js/votalume-glossary.js - Bill explainer terms and DOM decorator
 */

export const VOTALUME_GLOSSARY = {
  "cloture": "The Senate procedure used to end debate and bring a measure to a final vote, normally requiring 60 votes.",
  "motion to table": "A procedural vote intended to end action on a bill, amendment, or measure.",
  "continuing resolution": "Temporary legislation that funds federal agencies until regular appropriations are enacted.",
  "line-item veto": "An executive power to reject specific spending provisions while approving the rest of a bill.",
  "voice vote": "A vote counted by verbal response that does not record individual members.",
  "unanimous consent": "Agreement to proceed without a formal objection from a member present.",
  "discharge petition": "A House procedure that moves a bill to the floor after enough signatures are collected.",
  "reconciliation": "A budget process that can allow certain bills to pass the Senate with a simple majority.",
  "suspension of the rules": "A fast-track House process that requires a two-thirds vote.",
  "filibuster": "A Senate practice that allows prolonged debate to delay or prevent a final vote."
};

export class VotalumeGlossaryEngine {
  static decorateGlossaryTerms(rootElement) {
    if (!rootElement) return;
    const terms = Object.keys(VOTALUME_GLOSSARY).sort((a, b) => b.length - a.length);
    if (terms.length === 0) return;
    const regex = new RegExp(`\\b(${terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "gi");
    const walker = document.createTreeWalker(rootElement, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!node.nodeValue.trim() || !parent) return NodeFilter.FILTER_REJECT;
        if (["SCRIPT", "STYLE", "BUTTON", "A", "TEXTAREA"].includes(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest(".glossary-term")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const text = node.nodeValue;
      regex.lastIndex = 0;
      if (!regex.test(text)) return;
      regex.lastIndex = 0;
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
        const definition = VOTALUME_GLOSSARY[match[0].toLowerCase()];
        const span = document.createElement("span");
        span.className = "glossary-term";
        span.tabIndex = 0;
        span.setAttribute("role", "button");
        span.setAttribute("aria-label", `${match[0]}: ${definition}`);
        span.textContent = match[0];
        const tooltip = document.createElement("span");
        tooltip.className = "glossary-tooltip";
        tooltip.textContent = definition;
        span.appendChild(tooltip);
        fragment.appendChild(span);
        lastIndex = regex.lastIndex;
      }
      if (lastIndex < text.length) fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
      node.parentNode.replaceChild(fragment, node);
    });
    this.bindAccessibleEvents(rootElement);
  }

  static bindAccessibleEvents(container) {
    container.querySelectorAll(".glossary-term").forEach(term => {
      term.addEventListener("click", event => {
        event.stopPropagation();
        const open = term.classList.contains("active");
        container.querySelectorAll(".glossary-term.active").forEach(item => item.classList.remove("active"));
        if (!open) term.classList.add("active");
      });
      term.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          term.click();
        }
      });
    });
  }
}
