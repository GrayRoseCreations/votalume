/**
 * VOTALUME — Local ZIP and district lookup shared by the homepage and lawmakers directory.
 */
const VotalumeDelegationFinder = (function() {
  const zipCrosswalkPromises = new Map();

  function congressKey(value) {
    return window.VOTALUME_CONFIG.normalizeCongressKey(value || window.VOTALUME_CONFIG.ACTIVE_CONGRESS);
  }

  function congressOrdinal(value) {
    const congress = Number(congressKey(value));
    const lastTwoDigits = congress % 100;
    const suffix = lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? "th"
      : congress % 10 === 1 ? "st" : congress % 10 === 2 ? "nd" : congress % 10 === 3 ? "rd" : "th";
    return `${congress}${suffix}`;
  }

  function loadZipCrosswalk(congress) {
    const key = congressKey(congress);
    if (!zipCrosswalkPromises.has(key)) {
      const url = window.VOTALUME_CONFIG.getCongressCrosswalkPath(key);
      const pending = fetch(url, { credentials: "same-origin" })
        .then((response) => {
          if (!response.ok) throw new Error(`Congress ${key} ZIP map request failed with HTTP ${response.status}.`);
          return response.json();
        })
        .then((map) => {
          if (!map || typeof map !== "object" || Array.isArray(map)) {
            throw new TypeError(`The Congress ${key} ZIP map has an invalid format.`);
          }
          return map;
        })
        .catch((error) => {
          zipCrosswalkPromises.delete(key);
          throw error;
        });
      zipCrosswalkPromises.set(key, pending);
    }
    return zipCrosswalkPromises.get(key);
  }

  function getCurrentStateCode() {
    const active = VotalumeData.getActiveJurisdiction();
    return active.type === "state" ? active.code || active.key.replace(/^state:/i, "") : "";
  }

  function parseDistrictCodes(codes) {
    if (!Array.isArray(codes)) return [];
    return codes.map((value) => {
      const match = String(value || "").trim().toUpperCase().match(/^([A-Z]{2})-(\d{1,2}|AL)$/);
      if (!match || !window.VOTALUME_STATES.some((state) => state.code === match[1])) return null;
      const stateCode = match[1];
      const rawDistrict = match[2];
      const atLarge = rawDistrict === "AL" || Number(rawDistrict) === 0;
      return {
        state: stateCode,
        district: atLarge ? "1" : String(Number(rawDistrict)),
        code: `${stateCode}-${atLarge ? "AL" : String(Number(rawDistrict))}`,
        atLarge
      };
    }).filter(Boolean).filter((candidate, index, list) =>
      list.findIndex((other) => other.code === candidate.code) === index
    );
  }

  function stateName(stateCode) {
    return window.VOTALUME_STATES.find((state) => state.code === stateCode)?.name || stateCode;
  }

  function districtLabel(district, stateCode) {
    const state = window.VOTALUME_STATES.find((item) => item.code === stateCode);
    return state?.atLarge && String(district) === "1"
      ? "At-Large (Single Statewide District)"
      : String(district) === "0" ? "At-Large" : `District ${district}`;
  }

  function makeDistrictOptions(select, label, values, selectedValue = "", stateCode = "") {
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = values.length > 1
      ? `Confirm ${label.toLowerCase()}`
      : `Select ${label.toLowerCase()}`;
    select.appendChild(placeholder);
    values.forEach((value) => {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = districtLabel(value, stateCode);
      select.appendChild(option);
    });
    if (values.length === 1) select.value = String(values[0]);
    if (selectedValue && values.some((value) => String(value) === String(selectedValue))) {
      select.value = String(selectedValue);
    }
    select.disabled = values.length === 0;
  }

  function init(containerId) {
    const root = document.getElementById(containerId);
    if (!root) return null;

    const form = root.querySelector("[data-finder-form]");
    const zipInput = root.querySelector("[data-finder-zip]");
    const stateSelect = root.querySelector("[data-finder-state]");
    const federalSelect = root.querySelector("[data-finder-federal-district]");
    const eraSelect = root.querySelector("[data-finder-era]");
    const dateInput = root.querySelector("[data-finder-date]");
    const ohioFields = root.querySelector("[data-finder-ohio-fields]");
    const houseSelect = root.querySelector("[data-finder-ohio-house]");
    const senateSelect = root.querySelector("[data-finder-ohio-senate]");
    const clearButton = root.querySelector("[data-finder-clear]");
    const feedback = root.querySelector("[data-finder-feedback]");
    const output = root.querySelector("[data-finder-output]");
    const outputTitle = root.querySelector("[data-finder-output-title]");
    const outputGrid = root.querySelector("[data-finder-output-grid]");
    const savedLabel = root.querySelector("[data-finder-saved-label]");
    const districtPicker = root.querySelector("[data-finder-district-picker]");
    const candidateList = root.querySelector("[data-finder-candidates]");
    const ohioPrompt = root.querySelector("[data-finder-ohio-prompt]");
    const ohioSwitchButton = root.querySelector("[data-finder-ohio-switch]");
    const ohioOutput = root.querySelector("[data-finder-ohio-output]");
    const ohioOutputGrid = root.querySelector("[data-finder-ohio-output-grid]");

    if (!form || !zipInput || !stateSelect || !federalSelect || !clearButton || !feedback || !output || !outputGrid || !outputTitle) return null;

    window.VOTALUME_STATES.forEach((state) => {
      const option = document.createElement("option");
      option.value = state.code;
      option.textContent = `${state.name} (${state.code})`;
      stateSelect.appendChild(option);
    });

    function ensureCongressOption(value) {
      const key = congressKey(value);
      if (!eraSelect || [...eraSelect.options].some((option) => option.value === key)) return key;
      const option = document.createElement("option");
      option.value = key;
      const era = window.VOTALUME_CONFIG.CONGRESS_ERAS[key];
      const dateRange = era?.dateRange || "No local crosswalk listed";
      option.textContent = `${congressOrdinal(key)} Congress (${dateRange})`;
      eraSelect.appendChild(option);
      return key;
    }

    if (eraSelect) {
      const registry = window.VOTALUME_CONFIG.CONGRESS_ERAS;
      eraSelect.replaceChildren();
      Object.keys(registry).sort((a, b) => Number(b) - Number(a)).forEach((key) => {
        const option = document.createElement("option");
        option.value = key;
        option.textContent = `${congressOrdinal(key)} Congress (${registry[key].dateRange})`;
        eraSelect.appendChild(option);
      });
      eraSelect.value = congressKey(window.VOTALUME_CONFIG.ACTIVE_CONGRESS);
    }

    let activeZipCandidates = null;
    let activeZipCongress = "";
    let lookupOutcome = "idle";
    let zipLookupSequence = 0;

    function setFeedback(message) {
      feedback.textContent = message;
    }

    function allFederalDistricts(stateCode) {
      const state = window.VOTALUME_STATES.find((item) => item.code === stateCode);
      if (!state) return [];
      const count = congressKey(eraSelect?.value) === "120" ? state.districts120 : state.districts119;
      return Array.from({ length: count || 1 }, (_, index) => String(index + 1));
    }

    function federalDistrictsForState(stateCode) {
      if (activeZipCandidates && activeZipCongress === congressKey(eraSelect?.value)) {
        return activeZipCandidates
          .filter((candidate) => candidate.state === stateCode)
          .map((candidate) => candidate.district)
          .filter((district, index, list) => list.indexOf(district) === index);
      }
      return allFederalDistricts(stateCode);
    }

    function updateDistrictOptions(saved = {}) {
      const stateCode = stateSelect.value;
      const previousFederal = federalSelect.value || saved.district || saved.federalDistrict || "";
      makeDistrictOptions(federalSelect, "Congressional district", federalDistrictsForState(stateCode), previousFederal, stateCode);

      const isOhio = stateCode === "OH";
      if (ohioFields) ohioFields.hidden = !isOhio;
      if (isOhio && houseSelect && senateSelect) {
        const previousHouse = houseSelect.value || saved.stateHouseDistrict || "";
        const previousSenate = senateSelect.value || saved.stateSenateDistrict || "";
        makeDistrictOptions(houseSelect, "Ohio House district", allStateDistricts(99), previousHouse, stateCode);
        makeDistrictOptions(senateSelect, "Ohio Senate district", allStateDistricts(33), previousSenate, stateCode);
      } else {
        if (houseSelect) makeDistrictOptions(houseSelect, "Ohio House district", [], "");
        if (senateSelect) makeDistrictOptions(senateSelect, "Ohio Senate district", [], "");
      }
    }

    function allStateDistricts(count) {
      return Array.from({ length: count }, (_, index) => String(index + 1));
    }

    function readFormLocation() {
      return {
        zip: zipInput.value.trim(),
        state: stateSelect.value,
        district: federalSelect.value,
        federalDistrict: federalSelect.value,
        stateHouseDistrict: houseSelect?.value || "",
        stateSenateDistrict: senateSelect?.value || "",
        congress: congressKey(eraSelect?.value)
      };
    }

    function safePhotoUrl(member) {
      const id = String(member.Member_ID || "").trim().toUpperCase();
      const fallback = id ? `https://bioguide.congress.gov/bioguide/photo/${id[0]}/${id}.jpg` : "assets/seal-fallback.svg";
      const rawUrl = String(member.Photo_URL || fallback).trim();
      try {
        const url = new URL(rawUrl, window.location.href);
        return ["http:", "https:"].includes(url.protocol) ? url.href : fallback;
      } catch (error) {
        return fallback;
      }
    }

    function makeMemberCard(member, role) {
      const card = document.createElement("article");
      card.className = "member-card";
      if (!member) {
        card.innerHTML = `<div class="member-card-info"><h3>${VotalumeUI.escapeHtml(role)}</h3><p class="quick-finder-feedback">A matching profile is not available in the current data yet.</p></div>`;
        return card;
      }
      const id = String(member.Member_ID || "").trim().toUpperCase();
      const party = String(member.Party || member.Caucus || "Party not listed");
      const partyClass = /dem/i.test(party) ? "badge-dem" : /rep/i.test(party) ? "badge-rep" : "badge-ind";
      const profileLink = id ? `member.html?id=${encodeURIComponent(id)}` : "lawmakers.html";
      card.innerHTML = `
        <div class="member-card-top">
          <div class="member-portrait-wrapper">
            <img src="${VotalumeUI.escapeHtml(safePhotoUrl(member))}" alt="${VotalumeUI.escapeHtml(member.Member_Name || "Lawmaker")}" class="member-portrait" onerror="VotalumeUI.handlePortraitError(this)" />
          </div>
          <div class="member-card-info">
            <h3><a href="${profileLink}">${VotalumeUI.escapeHtml(member.Member_Name || "Name not listed")}</a></h3>
            <div class="member-district-sub">${VotalumeUI.escapeHtml(role)}</div>
            <div style="margin-top:.35rem"><span class="badge ${partyClass}">${VotalumeUI.escapeHtml(party)}</span></div>
          </div>
        </div>
        ${VotalumeUI.renderMemberAccountability(member)}
        <a href="${profileLink}" class="btn btn-secondary btn-sm" style="margin-top:auto">View Full Profile</a>
      `;
      return card;
    }

    function setOhioPrompt(location) {
      const isOhio = location?.state === "OH";
      if (ohioPrompt) ohioPrompt.hidden = !isOhio;
      const active = VotalumeData.getActiveJurisdiction();
      if (ohioSwitchButton) ohioSwitchButton.hidden = active.type === "state" && getCurrentStateCode() === "OH";
    }

    async function renderOhioStateDelegation(location) {
      if (!ohioOutput || !ohioOutputGrid) return;
      const active = VotalumeData.getActiveJurisdiction();
      if (location?.state !== "OH" || active.type !== "state" || getCurrentStateCode() !== "OH" ||
          !location.stateHouseDistrict || !location.stateSenateDistrict) {
        ohioOutput.hidden = true;
        return;
      }
      const delegation = await VotalumeData.getDelegation("OH", location.district || location.federalDistrict, {
        houseDistrict: location.stateHouseDistrict,
        senateDistrict: location.stateSenateDistrict
      }, active.key);
      ohioOutputGrid.replaceChildren(
        makeMemberCard(delegation.representative, `Ohio House District ${location.stateHouseDistrict}`),
        makeMemberCard(delegation.senators[0], `Ohio Senate District ${location.stateSenateDistrict}`)
      );
      ohioOutput.hidden = false;
    }

    async function renderFederalLocation(location) {
      if (!location?.state || !(location.district || location.federalDistrict)) return;
      const district = location.district || location.federalDistrict;
      const delegation = await VotalumeData.getDelegation(location.state, district, {}, "federal");
      const senators = delegation.senators || [];
      outputTitle.textContent = "Your U.S. Representation";
      outputGrid.replaceChildren();
      if (senators.length) {
        senators.forEach((senator) => outputGrid.appendChild(makeMemberCard(senator, `U.S. Senator • ${stateName(location.state)}`)));
      } else {
        outputGrid.appendChild(makeMemberCard(null, `U.S. Senators • ${stateName(location.state)}`));
      }
      outputGrid.appendChild(makeMemberCard(
        delegation.representative,
        `U.S. Representative (${location.state}-${district})`
      ));
      if (districtPicker) districtPicker.hidden = true;
      if (candidateList) candidateList.replaceChildren();
      if (savedLabel) {
        savedLabel.hidden = false;
        savedLabel.textContent = "Saved on this device";
      }
      output.hidden = false;
      setOhioPrompt(location);
      await renderOhioStateDelegation(location);
    }

    async function persistLocation(location, message = "Your delegation is saved on this device.") {
      try {
        await VotalumeAuth.setHomeLocation(location);
        clearButton.hidden = false;
        lookupOutcome = "saved";
        setFeedback(message);
        await renderFederalLocation(location);
      } catch (error) {
        console.error("[Votalume Delegation Finder] Could not save the selected district.", error);
        setFeedback("Your district could not be saved. You can try again or browse by State and District.");
      }
    }

    function candidateDistrictMatches(memberDistrict, candidate) {
      const actual = String(memberDistrict || "").trim().toUpperCase();
      if (candidate.atLarge) return /^(?:AT[- ]?LARGE|AL|00|0|1)$/.test(actual);
      const actualNumber = actual.match(/\d+/)?.[0];
      return Boolean(actualNumber && Number(actualNumber) === Number(candidate.district));
    }

    function memberMatchesCandidate(member, candidate) {
      const memberState = String(member.State || "").trim().toUpperCase();
      return (memberState === candidate.state || memberState === stateName(candidate.state).toUpperCase()) &&
        candidateDistrictMatches(member.District, candidate);
    }

    async function showSplitDistrictMatch(candidates) {
      const states = [...new Set(candidates.map((candidate) => candidate.state))];
      const [houseRows, delegations] = await Promise.all([
        VotalumeData.loadTab("HOUSE_SUMMARY", false, false, "federal"),
        Promise.all(states.map((state) => VotalumeData.getDelegation(state, "", {}, "federal")))
      ]);
      outputGrid.replaceChildren();
      const senators = delegations.flatMap((delegation) => delegation.senators || []);
      if (senators.length) {
        senators.forEach((senator) => {
          const memberState = window.VOTALUME_STATES.find((state) =>
            String(senator.State || "").toUpperCase() === state.code || String(senator.State || "").toUpperCase() === state.name.toUpperCase()
          )?.code;
          outputGrid.appendChild(makeMemberCard(senator, `U.S. Senator • ${stateName(memberState || "")}`));
        });
      } else {
        outputGrid.appendChild(makeMemberCard(null, "U.S. Senators"));
      }

      candidateList?.replaceChildren();
      candidates.forEach((candidate) => {
        const representative = (houseRows || []).find((member) => memberMatchesCandidate(member, candidate));
        const button = document.createElement("button");
        button.type = "button";
        button.className = "zip-district-option";
        const code = document.createElement("strong");
        code.textContent = candidate.code;
        const details = document.createElement("span");
        details.textContent = representative
          ? `${representative.Member_Name || "Representative"} · ${representative.Party || "Party not listed"}`
          : "Representative profile not available yet";
        button.append(code, details);
        button.addEventListener("click", async () => {
          stateSelect.value = candidate.state;
          const congress = congressKey(eraSelect?.value);
          updateDistrictOptions({
            district: candidate.district,
            stateHouseDistrict: VotalumeAuth.getHomeLocation().stateHouseDistrict,
            stateSenateDistrict: VotalumeAuth.getHomeLocation().stateSenateDistrict
          });
          federalSelect.value = candidate.district;
          const previous = VotalumeAuth.getHomeLocation();
          const location = {
            zip: zipInput.value.trim(),
            state: candidate.state,
            district: candidate.district,
            federalDistrict: candidate.district,
            stateHouseDistrict: candidate.state === previous.state ? previous.stateHouseDistrict : "",
            stateSenateDistrict: candidate.state === previous.state ? previous.stateSenateDistrict : "",
            congress
          };
          await persistLocation(location, "Your district choice is saved on this device.");
        });
        candidateList?.appendChild(button);
      });

      outputTitle.textContent = "Your U.S. Senators";
      if (savedLabel) {
        savedLabel.hidden = false;
        savedLabel.textContent = "Confirm district to save";
      }
      if (districtPicker) districtPicker.hidden = false;
      output.hidden = false;
      const candidateStates = [...new Set(candidates.map((candidate) => candidate.state))];
      setOhioPrompt(candidateStates.length === 1 && candidateStates[0] === "OH" ? { state: "OH" } : null);
      if (candidateStates.length === 1) {
        stateSelect.value = candidateStates[0];
        updateDistrictOptions();
      }
    }

    async function applyZipLookup() {
      const zip = zipInput.value.trim();
      const congress = congressKey(eraSelect?.value);
      const requestNumber = ++zipLookupSequence;
      activeZipCandidates = null;
      activeZipCongress = "";

      if (!zip) {
        lookupOutcome = "idle";
        updateDistrictOptions();
        setFeedback("");
        return;
      }
      if (!/^\d{5}$/.test(zip)) {
        lookupOutcome = "invalid";
        updateDistrictOptions();
        setFeedback("Enter a 5-digit ZIP Code, or browse by State and District.");
        return;
      }

      setFeedback(`Checking the local ${congressOrdinal(congress)} Congress map…`);
      let crosswalk;
      try {
        crosswalk = await loadZipCrosswalk(congress);
      } catch (error) {
        if (requestNumber !== zipLookupSequence || zip !== zipInput.value.trim()) return;
        lookupOutcome = "error";
        output.hidden = true;
        setFeedback(`A local ZIP map for the ${congressOrdinal(congress)} Congress is not available. Select your State and District below.`);
        stateSelect.focus();
        return;
      }
      if (requestNumber !== zipLookupSequence || zip !== zipInput.value.trim()) return;

      const candidates = parseDistrictCodes(crosswalk[zip]);
      if (!candidates.length) {
        lookupOutcome = "unlisted";
        activeZipCandidates = null;
        activeZipCongress = "";
        updateDistrictOptions();
        output.hidden = true;
        setFeedback("That ZIP isn't in the residential boundary map—select your State and District below.");
        stateSelect.focus();
        return;
      }

      activeZipCandidates = candidates;
      activeZipCongress = congress;

      if (candidates.length === 1) {
        const candidate = candidates[0];
        stateSelect.value = candidate.state;
        const previous = VotalumeAuth.getHomeLocation();
        updateDistrictOptions({
          district: candidate.district,
          stateHouseDistrict: candidate.state === previous.state ? previous.stateHouseDistrict : "",
          stateSenateDistrict: candidate.state === previous.state ? previous.stateSenateDistrict : ""
        });
        federalSelect.value = candidate.district;
        const location = {
          zip,
          state: candidate.state,
          district: candidate.district,
          federalDistrict: candidate.district,
          stateHouseDistrict: candidate.state === previous.state ? previous.stateHouseDistrict : "",
          stateSenateDistrict: candidate.state === previous.state ? previous.stateSenateDistrict : "",
          congress
        };
        await persistLocation(location, "ZIP Code matched one congressional district and was saved locally.");
        return;
      }

      lookupOutcome = "split";
      const candidateStates = [...new Set(candidates.map((candidate) => candidate.state))];
      if (candidateStates.length === 1) stateSelect.value = candidateStates[0];
      updateDistrictOptions();
      setFeedback("This ZIP overlaps multiple congressional districts. Your senators are shown below; choose the matching district to save your location.");
      await showSplitDistrictMatch(candidates);
    }

    function restoreSavedLocation(location) {
      if (!location?.state) return;
      zipInput.value = location.zip || "";
      stateSelect.value = location.state;
      if (eraSelect) {
        eraSelect.value = ensureCongressOption(location.congress || location.era || window.VOTALUME_CONFIG.ACTIVE_CONGRESS);
      }
      activeZipCandidates = null;
      activeZipCongress = "";
      lookupOutcome = "saved";
      updateDistrictOptions(location);
      if (federalSelect) federalSelect.value = location.district || location.federalDistrict || "";
      clearButton.hidden = false;
      if (savedLabel) savedLabel.textContent = "Saved on this device";
    }

    stateSelect.addEventListener("change", () => {
      updateDistrictOptions();
      if (activeZipCandidates && !activeZipCandidates.some((candidate) => candidate.state === stateSelect.value)) {
        setFeedback("That ZIP Code does not match the selected state. Choose a matching district or enter another ZIP Code.");
      }
    });

    function handleCongressChange(clearDate) {
      if (clearDate && dateInput) dateInput.value = "";
      activeZipCandidates = null;
      activeZipCongress = "";
      updateDistrictOptions();
      if (/^\d{5}$/.test(zipInput.value.trim())) {
        void applyZipLookup();
      } else {
        lookupOutcome = "idle";
        setFeedback(`Using the ${congressOrdinal(eraSelect?.value)} Congress map when you search by ZIP.`);
      }
    }

    eraSelect?.addEventListener("change", () => {
      handleCongressChange(true);
    });

    dateInput?.addEventListener("change", () => {
      if (!eraSelect) return;
      const congress = window.VOTALUME_CONFIG.getCongressForDate(dateInput.value);
      if (!congress) {
        setFeedback("Choose a date on or after January 3, 1999 to select a Congress.");
        dateInput.focus();
        return;
      }
      ensureCongressOption(congress);
      eraSelect.value = congress;
      handleCongressChange(false);
    });

    zipInput.addEventListener("input", () => {
      if (/^\d{5}$/.test(zipInput.value.trim())) {
        void applyZipLookup();
      } else {
        zipLookupSequence++;
        activeZipCandidates = null;
        activeZipCongress = "";
        lookupOutcome = zipInput.value.trim() ? "invalid" : "idle";
        updateDistrictOptions();
        setFeedback(zipInput.value.trim() ? "Enter a full 5-digit ZIP Code, or browse by State and District." : "");
      }
    });
    zipInput.addEventListener("change", () => {
      if (/^\d{5}$/.test(zipInput.value.trim())) void applyZipLookup();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (zipInput.value.trim() && !/^\d{5}$/.test(zipInput.value.trim())) {
        setFeedback("Enter a valid 5-digit ZIP Code, or clear it and choose a state and district.");
        zipInput.focus();
        return;
      }
      if (lookupOutcome === "split") {
        setFeedback("Choose one of the matching congressional districts above to save your location.");
        candidateList?.querySelector("button")?.focus();
        return;
      }
      if (zipInput.value.trim() && (lookupOutcome === "idle" || lookupOutcome === "invalid")) {
        await applyZipLookup();
        return;
      }

      const location = readFormLocation();
      const active = VotalumeData.getActiveJurisdiction();
      if (!location.state) {
        setFeedback("Choose your state, or enter a ZIP Code that maps to one state.");
        stateSelect.focus();
        return;
      }
      if (active.type === "state") {
        if (location.state !== getCurrentStateCode()) {
          setFeedback(`Choose ${active.label} in the jurisdiction menu, then select Ohio state districts.`);
          return;
        }
        if (!location.district || !location.stateHouseDistrict || !location.stateSenateDistrict) {
          setFeedback("Choose your congressional district and both Ohio state districts.");
          return;
        }
      } else if (!location.district) {
        setFeedback("Choose your congressional district.");
        federalSelect.focus();
        return;
      }

      await persistLocation(location);
    });

    clearButton.addEventListener("click", async () => {
      zipLookupSequence++;
      await VotalumeAuth.clearHomeLocation();
      activeZipCandidates = null;
      activeZipCongress = "";
      lookupOutcome = "idle";
      form.reset();
      stateSelect.value = "";
      if (eraSelect) eraSelect.value = window.VOTALUME_CONFIG.ACTIVE_CONGRESS;
      if (dateInput) dateInput.value = "";
      updateDistrictOptions();
      output.hidden = true;
      if (districtPicker) districtPicker.hidden = true;
      if (ohioPrompt) ohioPrompt.hidden = true;
      clearButton.hidden = true;
      setFeedback("Saved ZIP Code and district choices cleared.");
      zipInput.focus();
    });

    ohioSwitchButton?.addEventListener("click", () => {
      const jurisdictionSelect = document.getElementById("jurisdiction-select");
      if (jurisdictionSelect) {
        jurisdictionSelect.value = "state:OH";
        jurisdictionSelect.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        void VotalumeData.setJurisdiction("state:OH");
      }
    });

    window.addEventListener("votalume:home-location-changed", () => {
      const location = VotalumeAuth.getHomeLocation();
      if (!location.state) {
        output.hidden = true;
        clearButton.hidden = true;
        if (ohioPrompt) ohioPrompt.hidden = true;
        return;
      }
      restoreSavedLocation(location);
      if (location.district || location.federalDistrict) void renderFederalLocation(location);
    });
    window.addEventListener("votalume:jurisdiction-changed", () => {
      const location = VotalumeAuth.getHomeLocation();
      if (location.state && (location.district || location.federalDistrict)) void renderFederalLocation(location);
    });

    const savedLocation = VotalumeAuth.getHomeLocation();
    if (savedLocation.state) {
      restoreSavedLocation(savedLocation);
      if (savedLocation.district || savedLocation.federalDistrict) void renderFederalLocation(savedLocation);
    }

    return {
      refresh: () => {
        const location = VotalumeAuth.getHomeLocation();
        if (location.state && (location.district || location.federalDistrict)) return renderFederalLocation(location);
      }
    };
  }

  return { init };
})();

if (typeof window !== "undefined") {
  window.VotalumeDelegationFinder = VotalumeDelegationFinder;
}
