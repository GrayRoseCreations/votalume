/**
 * VOTALUME — Authentication & User Profile Management
 * Integrates Firebase Auth + Cloud Firestore with seamless localStorage guest fallback.
 */

const VotalumeAuth = (function() {
  const defaultCongress = window.VOTALUME_CONFIG?.ACTIVE_CONGRESS || "119";

  const STORAGE_KEYS = {
    GUEST_PROFILE: "votalume_guest_profile",
    USER_PREFS: "votalume_user_prefs",
    HOME_LOCATION: "votalume_home_location"
  };

  let firebaseApp = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let userProfileData = {
    homeState: "",
    homeDistrict: "",
    congressMapEra: `${defaultCongress}th`,
    bookmarkedLawmakers: [],
    quizResponses: {}
  };

  function normalizeCongress(value) {
    return window.VOTALUME_CONFIG?.normalizeCongressKey(value) || defaultCongress;
  }

  function congressEraLabel(value) {
    const congress = Number(normalizeCongress(value));
    const lastTwoDigits = congress % 100;
    const suffix = lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? "th"
      : congress % 10 === 1 ? "st" : congress % 10 === 2 ? "nd" : congress % 10 === 3 ? "rd" : "th";
    return `${congress}${suffix}`;
  }

  // Listeners for auth state change
  const listeners = [];

  function init() {
    loadGuestData();

    // Check if Firebase SDK is available via CDN
    if (typeof firebase !== "undefined" && window.VOTALUME_CONFIG?.FIREBASE?.apiKey) {
      try {
        if (!firebase.apps.length) {
          firebaseApp = firebase.initializeApp(window.VOTALUME_CONFIG.FIREBASE);
        } else {
          firebaseApp = firebase.app();
        }
        auth = firebase.auth();
        db = firebase.firestore();

        // Listen for Auth changes
        auth.onAuthStateChanged(async (user) => {
          currentUser = user;
          if (user) {
            await syncUserProfileFromCloud(user.uid);
          } else {
            loadGuestData();
          }
          dispatchHomeLocationChange();
          notifyListeners();
          updateHeaderAuthUI();
        });
      } catch (err) {
        console.warn("[Votalume Auth] Firebase init error, running in local guest mode:", err);
        notifyListeners();
        updateHeaderAuthUI();
      }
    } else {
      console.info("[Votalume Auth] Firebase CDN not loaded. Operating in guest localStorage mode.");
      notifyListeners();
      updateHeaderAuthUI();
    }
  }

  function loadGuestData() {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.GUEST_PROFILE);
      if (stored) {
        userProfileData = JSON.parse(stored);
      }
    } catch (e) {
      console.warn("Could not read localStorage profile:", e);
    }
  }

  function saveGuestData() {
    try {
      localStorage.setItem(STORAGE_KEYS.GUEST_PROFILE, JSON.stringify(userProfileData));
    } catch (e) {
      console.warn("Could not save to localStorage:", e);
    }
  }

  async function syncUserProfileFromCloud(uid) {
    if (!db) return;
    try {
      const docRef = db.collection("users").doc(uid);
      const docSnap = await docRef.get();
      if (docSnap.exists) {
        const cloudData = docSnap.data();
        // Merge cloud data with any local guest responses
        userProfileData = {
          homeState: cloudData.homeState || userProfileData.homeState || "",
          homeDistrict: cloudData.homeDistrict || userProfileData.homeDistrict || "",
          congressMapEra: congressEraLabel(cloudData.congressMapEra || userProfileData.congressMapEra || defaultCongress),
          bookmarkedLawmakers: Array.from(new Set([...(cloudData.bookmarkedLawmakers || []), ...(userProfileData.bookmarkedLawmakers || [])])),
          quizResponses: { ...(userProfileData.quizResponses || {}) }
        };
        await docRef.set(getCloudProfileData());
      } else {
        await docRef.set(getCloudProfileData());
      }
      saveGuestData();
      syncLocalHomeLocation(userProfileData.homeState || "", userProfileData.homeDistrict || "", userProfileData.congressMapEra || defaultCongress);
    } catch (err) {
      console.warn("[Votalume Auth] Firestore profile sync failed:", err);
    }
  }

  async function persistUserProfile() {
    saveGuestData();
    if (currentUser && db) {
      try {
        await db.collection("users").doc(currentUser.uid).set(getCloudProfileData());
      } catch (err) {
        console.warn("[Votalume Auth] Firestore save error:", err);
      }
    }
    notifyListeners();
  }

  function getCloudProfileData() {
    const profile = { ...userProfileData };
    delete profile.quizResponses;
    return profile;
  }

  // --- Auth Actions ---

  async function signInWithGoogle() {
    if (!auth) throw new Error("Firebase Auth is not initialized.");
    const provider = new firebase.auth.GoogleAuthProvider();
    return await auth.signInWithPopup(provider);
  }

  async function signInWithEmailPassword(email, password) {
    if (!auth) throw new Error("Firebase Auth is not initialized.");
    return await auth.signInWithEmailAndPassword(email, password);
  }

  async function signUpWithEmailPassword(email, password) {
    if (!auth) throw new Error("Firebase Auth is not initialized.");
    return await auth.createUserWithEmailAndPassword(email, password);
  }

  async function signOut() {
    if (auth && currentUser) {
      await auth.signOut();
    }
    currentUser = null;
    loadGuestData();
    notifyListeners();
    updateHeaderAuthUI();
  }

  // --- Profile / Preferences Setters ---

  async function setHomeDistrict(stateCode, districtNumber, mapEra = defaultCongress) {
    const state = stateCode ? stateCode.toUpperCase() : "";
    const district = districtNumber !== undefined ? String(districtNumber) : "";
    const congress = normalizeCongress(mapEra);
    const era = congressEraLabel(congress);
    userProfileData.homeState = state;
    userProfileData.homeDistrict = district;
    userProfileData.congressMapEra = era;
    syncLocalHomeLocation(state, district, congress);
    await persistUserProfile();
    dispatchHomeLocationChange();
  }

  function getHomeDistrict() {
    return {
      state: userProfileData.homeState || "",
      district: userProfileData.homeDistrict || "",
      congress: normalizeCongress(userProfileData.congressMapEra || defaultCongress),
      era: congressEraLabel(userProfileData.congressMapEra || defaultCongress)
    };
  }

  async function setHomeLocation(location) {
    const district = String(location?.district || location?.federalDistrict || "");
    const congress = normalizeCongress(location?.congress || location?.era || userProfileData.congressMapEra || defaultCongress);
    const savedLocation = {
      zip: /^\d{5}$/.test(String(location?.zip || "")) ? String(location.zip) : "",
      state: String(location?.state || "").toUpperCase(),
      district,
      federalDistrict: district,
      stateHouseDistrict: String(location?.stateHouseDistrict || ""),
      stateSenateDistrict: String(location?.stateSenateDistrict || ""),
      congress,
      era: congressEraLabel(congress)
    };
    try {
      localStorage.setItem(STORAGE_KEYS.HOME_LOCATION, JSON.stringify(savedLocation));
    } catch (error) {
      console.warn("[Votalume Auth] Could not save the local home location.", error);
    }
    await setHomeDistrict(savedLocation.state, savedLocation.federalDistrict, congress);
  }

  function getHomeLocation() {
    let localLocation = {};
    try {
      localLocation = JSON.parse(localStorage.getItem(STORAGE_KEYS.HOME_LOCATION) || "{}");
      if (!localLocation || typeof localLocation !== "object") localLocation = {};
    } catch (error) {
      console.warn("[Votalume Auth] Could not read the local home location.", error);
    }
    const profileLocation = getHomeDistrict();
    const district = profileLocation.district || String(localLocation.district || localLocation.federalDistrict || "");
    const congress = normalizeCongress(
      profileLocation.congress || localLocation.congress || profileLocation.era || localLocation.era || defaultCongress
    );
    return {
      zip: /^\d{5}$/.test(String(localLocation.zip || "")) ? String(localLocation.zip) : "",
      state: profileLocation.state || String(localLocation.state || "").toUpperCase(),
      district,
      federalDistrict: district,
      stateHouseDistrict: String(localLocation.stateHouseDistrict || ""),
      stateSenateDistrict: String(localLocation.stateSenateDistrict || ""),
      congress,
      era: congressEraLabel(congress)
    };
  }

  async function clearHomeLocation() {
    try {
      localStorage.removeItem(STORAGE_KEYS.HOME_LOCATION);
    } catch (error) {
      console.warn("[Votalume Auth] Could not clear the local home location.", error);
    }
    await setHomeDistrict("", "");
  }

  function dispatchHomeLocationChange() {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("votalume:home-location-changed"));
    }
  }

  function syncLocalHomeLocation(state, district, mapEra) {
    let location = {};
    try {
      location = JSON.parse(localStorage.getItem(STORAGE_KEYS.HOME_LOCATION) || "{}");
      if (!location || typeof location !== "object") location = {};
    } catch (error) {
      console.warn("[Votalume Auth] Could not update the local home location.", error);
    }
    const previousDistrict = String(location.district || location.federalDistrict || "");
    if (location.state !== state || previousDistrict !== district) {
      location.zip = "";
      location.stateHouseDistrict = "";
      location.stateSenateDistrict = "";
    }
    location.state = state;
    location.district = district;
    location.federalDistrict = district;
    location.congress = normalizeCongress(mapEra);
    location.era = congressEraLabel(location.congress);
    try {
      if (state) localStorage.setItem(STORAGE_KEYS.HOME_LOCATION, JSON.stringify(location));
      else localStorage.removeItem(STORAGE_KEYS.HOME_LOCATION);
    } catch (error) {
      console.warn("[Votalume Auth] Could not update the local home location.", error);
    }
  }

  async function toggleBookmark(memberId) {
    if (!memberId) return false;
    let list = userProfileData.bookmarkedLawmakers || [];
    const index = list.indexOf(memberId);
    let isBookmarked = false;
    if (index > -1) {
      list.splice(index, 1);
      isBookmarked = false;
    } else {
      list.push(memberId);
      isBookmarked = true;
    }
    userProfileData.bookmarkedLawmakers = list;
    await persistUserProfile();
    return isBookmarked;
  }

  function isBookmarked(memberId) {
    return (userProfileData.bookmarkedLawmakers || []).includes(memberId);
  }

  function getBookmarks() {
    return [...(userProfileData.bookmarkedLawmakers || [])];
  }

  // Quiz Response handling: key is [Question_ID]__[Calendar_Quarter]
  async function recordQuizVote(questionId, quarter, voteAnswer, weight = 1.0) {
    const key = `${questionId}__${quarter}`;
    if (!userProfileData.quizResponses) userProfileData.quizResponses = {};
    userProfileData.quizResponses[key] = {
      questionId,
      quarter,
      answer: voteAnswer, // "Yea" | "Nay"
      weight: weight,
      timestamp: new Date().toISOString()
    };
    await persistUserProfile();
  }

  function getQuizResponses() {
    return { ...(userProfileData.quizResponses || {}) };
  }

  function onAuthStateChanged(cb) {
    listeners.push(cb);
  }

  function notifyListeners() {
    listeners.forEach((fn) => {
      try {
        fn({
          user: currentUser,
          profile: userProfileData,
          isGuest: !currentUser
        });
      } catch (e) {
        console.error("Error in auth listener:", e);
      }
    });
  }

  function updateHeaderAuthUI() {
    const authBtn = document.getElementById("header-user-auth-btn");
    if (!authBtn) return;
    if (currentUser) {
      const displayName = currentUser.displayName || currentUser.email?.split("@")[0] || "Citizen";
      authBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
        </svg>
        <span>${escapeHtml(displayName)}</span>
      `;
      authBtn.title = `Signed in as ${currentUser.email}. Click for Profile & District.`;
    } else {
      authBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
          <circle cx="12" cy="7" r="4"></circle>
        </svg>
        <span>Sign In / Profile</span>
      `;
      authBtn.title = "Sign in to save your district, bookmarks, and quarterly alignment";
    }
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }

  return {
    init,
    signInWithGoogle,
    signInWithEmailPassword,
    signUpWithEmailPassword,
    signOut,
    getUser: () => currentUser,
    getProfile: () => ({ ...userProfileData }),
    setHomeDistrict,
    getHomeDistrict,
    setHomeLocation,
    getHomeLocation,
    clearHomeLocation,
    toggleBookmark,
    isBookmarked,
    getBookmarks,
    recordQuizVote,
    getQuizResponses,
    onAuthStateChanged
  };
})();

if (typeof window !== "undefined") {
  window.VotalumeAuth = VotalumeAuth;
}
