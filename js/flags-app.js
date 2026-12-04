/**
 * Vlaggen Trainer (maps.meijssen.com/vlaggen)
 * Drie Oefenmodi:
 * 1. Vlag -> Typ naam (type) met klikbare voorstellen & alias-matching
 * 2. Naam -> Kies vlag (choice) met slimme afleiders & harde uitsluiting
 * 3. Vlag -> Wijs land aan op de kaart (map) via gedeelde WorldGlobe & WorldGeometry
 */

(function (root) {
  'use strict';

  const CONTINENTS = [
    'Europa',
    'Azië',
    'Afrika',
    'Noord-Amerika',
    'Zuid-Amerika',
    'Oceanië'
  ];

  const MODES = [
    { id: 'type', label: 'Typ naam', fullLabel: 'Vlag → Typ naam' },
    { id: 'choice', label: 'Kies vlag', fullLabel: 'Naam → Kies vlag' },
    { id: 'map', label: 'Op de kaart', fullLabel: 'Vlag → Op de kaart' }
  ];

  const MODE_MAP = Object.fromEntries(MODES.map(m => [m.id, m]));

  // Dedicated localStorage keys for /vlaggen (leaves /nl and /wereld untouched)
  const STORAGE_KEYS = {
    SETTINGS: 'flags_trainer_settings_v1',
    MASTERED: 'flags_trainer_mastered_v1'
  };

  /* --------------------------------------------------------------------------
     Pure Testable Logic (exported via window.FlagsLogic & module.exports)
     -------------------------------------------------------------------------- */

  function getProps(item) {
    return (item && item.properties) ? item.properties : (item || {});
  }

  /**
   * Normalize Dutch country names, aliases, and user input:
   * - lowercase
   * - NFD strip diacritics (België -> belgie, Côte -> cote, Haïti -> haiti)
   * - strip apostrophes (Bahama's / Bahama’s / Bahamas -> bahamas)
   * - replace hyphens/punctuation with spaces and collapse whitespace
   */
  function normalizeFlagText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’‘`´]/g, '')
      .replace(/[-–—.,()/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasWordStartMatch(normText, normQuery) {
    if (!normText || !normQuery) return false;
    const words = normText.split(' ');
    for (let i = 0; i < words.length; i++) {
      if (words[i].startsWith(normQuery)) return true;
    }
    return false;
  }

  /**
   * Rank country suggestions against canonical Dutch name and all aliases.
   * Ranking order:
   * 0: exact canonical name
   * 1: prefix canonical name
   * 2: exact alias
   * 3: prefix alias
   * 4: word-start canonical name
   * 5: word-start alias
   * 6: substring canonical name
   * 7: substring alias
   */
  function searchCountrySuggestions(query, countries, maxResults) {
    const q = normalizeFlagText(query);
    const limit = typeof maxResults === 'number' && maxResults > 0 ? maxResults : 7;
    if (!q || !Array.isArray(countries)) return [];

    const matches = [];

    for (let i = 0; i < countries.length; i++) {
      const feature = countries[i];
      const p = getProps(feature);
      const name = p.name || '';
      const normName = normalizeFlagText(name);
      const aliases = Array.isArray(p.aliases) ? p.aliases : [];

      let bestScore = Infinity;
      let matchedAlias = null;

      if (normName === q) {
        bestScore = 0;
      } else if (normName.startsWith(q)) {
        bestScore = 1;
      } else if (hasWordStartMatch(normName, q)) {
        bestScore = 4;
      } else if (normName.includes(q)) {
        bestScore = 6;
      }

      for (let j = 0; j < aliases.length; j++) {
        const rawAlias = aliases[j];
        const normAlias = normalizeFlagText(rawAlias);
        if (!normAlias) continue;

        let aliasScore = Infinity;
        if (normAlias === q) {
          aliasScore = 2;
        } else if (normAlias.startsWith(q)) {
          aliasScore = 3;
        } else if (hasWordStartMatch(normAlias, q)) {
          aliasScore = 5;
        } else if (normAlias.includes(q)) {
          aliasScore = 7;
        }

        if (aliasScore < bestScore) {
          bestScore = aliasScore;
          matchedAlias = rawAlias;
        }
      }

      if (bestScore < Infinity) {
        matches.push({
          feature,
          id: String(p.id || ''),
          name,
          continent: p.continent || '',
          matchedAlias,
          score: bestScore,
          normLength: normName.length
        });
      }
    }

    matches.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.normLength !== b.normLength) return a.normLength - b.normLength;
      return a.name.localeCompare(b.name, 'nl');
    });

    return matches.slice(0, limit);
  }

  /**
   * Check whether a raw typed input exactly matches a target country (canonical name or alias)
   * after normalization.
   */
  function matchExactCountry(query, targetFeature) {
    const q = normalizeFlagText(query);
    if (!q || !targetFeature) return false;

    const p = getProps(targetFeature);
    if (normalizeFlagText(p.name) === q) return true;

    const aliases = Array.isArray(p.aliases) ? p.aliases : [];
    for (let i = 0; i < aliases.length; i++) {
      if (normalizeFlagText(aliases[i]) === q) return true;
    }
    return false;
  }

  /**
   * Find an exact country match across the full list (for informative feedback on wrong guesses).
   */
  function findExactCountryInList(query, countries) {
    const q = normalizeFlagText(query);
    if (!q || !Array.isArray(countries)) return null;

    for (let i = 0; i < countries.length; i++) {
      if (matchExactCountry(q, countries[i])) {
        return countries[i];
      }
    }
    return null;
  }

  /**
   * Hard exclusion check for near-identical flag pairs (e.g. ro <-> td, id <-> mc).
   */
  function isExcludedDistractor(targetFeature, candidateFeature) {
    const tp = getProps(targetFeature);
    const cp = getProps(candidateFeature);
    const tid = String(tp.id || '');
    const cid = String(cp.id || '');
    if (!tid || !cid || tid === cid) return true;

    const tExcl = Array.isArray(tp.excludeFromDistractors) ? tp.excludeFromDistractors : [];
    const cExcl = Array.isArray(cp.excludeFromDistractors) ? cp.excludeFromDistractors : [];
    return tExcl.includes(cid) || cExcl.includes(tid);
  }

  function shuffleArray(arr, rng) {
    const randomFn = typeof rng === 'function' ? rng : Math.random;
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function pickRandomOne(list, rng) {
    if (!list || list.length === 0) return null;
    const randomFn = typeof rng === 'function' ? rng : Math.random;
    return list[Math.floor(randomFn() * list.length)];
  }

  /**
   * Select 4 unique flag options (target + 3 distractors) for 4-choice mode:
   * - Respects active continent filter (filteredCountries)
   * - Hard-excludes excludeFromDistractors (ro<->td, id<->mc)
   * - Balanced mix: 1 similarFlags (if available), 1 same continent, 1 random from filteredCountries
   * - Falls back to allCountries ONLY when filteredCountries has < 4 eligible options
   */
  function selectDistractors(targetFeature, filteredCountries, allCountries, rng) {
    const tp = getProps(targetFeature);
    const targetId = String(tp.id || '');
    const similarSet = new Set(Array.isArray(tp.similarFlags) ? tp.similarFlags.map(String) : []);
    const picked = [];
    const pickedIds = new Set([targetId]);

    const basePool = Array.isArray(filteredCountries) ? filteredCountries : [];
    const eligibleInFilter = basePool.filter(c => {
      const cid = String(getProps(c).id || '');
      return cid && !pickedIds.has(cid) && !isExcludedDistractor(targetFeature, c);
    });

    function addCandidate(candidate) {
      if (!candidate) return false;
      const cid = String(getProps(candidate).id || '');
      if (!cid || pickedIds.has(cid)) return false;
      if (isExcludedDistractor(targetFeature, candidate)) return false;
      picked.push(candidate);
      pickedIds.add(cid);
      return true;
    }

    // 1. Try 1 distractor from similarFlags within active filter
    if (similarSet.size > 0) {
      const simCandidates = eligibleInFilter.filter(c => similarSet.has(String(getProps(c).id || '')));
      addCandidate(pickRandomOne(simCandidates, rng));
    }

    // 2. Try 1 distractor from same continent within active filter
    if (tp.continent) {
      const sameContCandidates = eligibleInFilter.filter(c => {
        const cp = getProps(c);
        return cp.continent === tp.continent && !pickedIds.has(String(cp.id || ''));
      });
      addCandidate(pickRandomOne(sameContCandidates, rng));
    }

    // 3. Fill remaining slots randomly from active filter
    const remainingInFilter = shuffleArray(
      eligibleInFilter.filter(c => !pickedIds.has(String(getProps(c).id || ''))),
      rng
    );
    for (let i = 0; i < remainingInFilter.length && picked.length < 3; i++) {
      addCandidate(remainingInFilter[i]);
    }

    // 4. Fallback to allCountries ONLY if active filter had fewer than 4 eligible countries
    if (picked.length < 3 && Array.isArray(allCountries)) {
      const fallbackPool = shuffleArray(
        allCountries.filter(c => {
          const cid = String(getProps(c).id || '');
          return cid && !pickedIds.has(cid) && !isExcludedDistractor(targetFeature, c);
        }),
        rng
      );
      for (let i = 0; i < fallbackPool.length && picked.length < 3; i++) {
        addCandidate(fallbackPool[i]);
      }
    }

    return shuffleArray([targetFeature].concat(picked), rng);
  }

  /**
   * Allowed Foutafstand margin (km) for countries in Map mode (matches /wereld).
   * - Precies: 0 km (25 km for microstates < 1,000 km²)
   * - Ruim: 50 km
   */
  function getAllowedFlagMarginKm(feature, marginMode) {
    const p = getProps(feature);
    if (marginMode === 'precise') {
      return p.isMicrostate ? 25 : 0;
    }
    return 50;
  }

  const FlagsLogic = {
    normalizeFlagText,
    searchCountrySuggestions,
    matchExactCountry,
    findExactCountryInList,
    isExcludedDistractor,
    selectDistractors,
    getAllowedFlagMarginKm
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = FlagsLogic;
  } else {
    root.FlagsLogic = FlagsLogic;
  }

  // Stop here when imported in Node (non-browser environment)
  if (typeof document === 'undefined') {
    return;
  }

  /* --------------------------------------------------------------------------
     Browser Application State
     -------------------------------------------------------------------------- */

  const DEFAULT_SETTINGS = {
    mode: 'type',             // 'type' | 'choice' | 'map'
    showSuggestions: true,    // true | false
    projection: 'globe',      // 'globe' | 'mercator'
    baseLayer: 'normal',      // 'normal' | 'satellite'
    marginMode: 'wide',       // 'precise' | 'wide'
    continents: []            // string[] (empty = Hele wereld)
  };

  const state = {
    countriesGeojson: null,
    allCountries: [],
    filteredCountries: [],
    questionPool: [],
    masteredByMode: {
      type: new Set(),
      choice: new Set(),
      map: new Set()
    },
    settings: { ...DEFAULT_SETTINGS },
    isSettingsOpen: false,
    isResetModalOpen: false,
    isCompletionModalOpen: false,
    isFlagZoomOpen: false,
    currentTarget: null,
    currentChoiceOptions: [],
    currentGok: null,         // [lon, lat] in map mode
    isFeedbackPhase: false,
    suggestions: [],
    activeSuggestionIndex: -1
  };

  let globe = null;
  let globeInitialized = false;
  const preloadedFlagIds = new Set();

  // DOM Elements cache
  const el = {
    // Top-left & settings
    btnSettingsToggle: document.getElementById('btn-settings-toggle'),
    settingsPanel: document.getElementById('settings-panel'),
    settingsBackdrop: document.getElementById('settings-backdrop'),
    btnSettingsClose: document.getElementById('btn-settings-close'),
    quickModeBtns: document.querySelectorAll('.mode-pill-btn[data-quick-mode]'),
    settingsModeBtns: document.querySelectorAll('.segment-btn[data-mode-option]'),
    suggestionsBtns: document.querySelectorAll('.segment-btn[data-suggestions]'),
    suggestionsHintText: document.getElementById('suggestions-hint-text'),
    projectionBtns: document.querySelectorAll('.segment-btn[data-projection]'),
    styleBtnsSettings: document.querySelectorAll('.segment-btn[data-style]'),
    marginBtns: document.querySelectorAll('.segment-btn[data-margin]'),
    marginHintText: document.getElementById('margin-hint-text'),
    btnContAll: document.getElementById('btn-cont-all'),
    btnContClear: document.getElementById('btn-cont-clear'),
    continentGrid: document.getElementById('continent-grid'),

    // Settings stats & reset
    statsActiveModeName: document.getElementById('stats-active-mode-name'),
    statsCurrentMastered: document.getElementById('stats-current-mastered'),
    statsCurrentTotal: document.getElementById('stats-current-total'),
    statsCurrentPct: document.getElementById('stats-current-pct'),
    statsModeBreakdown: document.getElementById('stats-mode-breakdown'),
    btnResetProgress: document.getElementById('btn-reset-progress'),

    // Card workspace (type & choice)
    cardWorkspace: document.getElementById('card-workspace'),
    cardModeLabel: document.getElementById('card-mode-label'),
    cardFilterBadge: document.getElementById('card-filter-badge'),
    cardProgressFill: document.getElementById('card-progress-fill'),
    cardMasteredCount: document.getElementById('card-mastered-count'),
    cardPoolTotal: document.getElementById('card-pool-total'),
    cardEmptyState: document.getElementById('card-empty-state'),
    cardEmptyTitle: document.getElementById('card-empty-title'),
    cardEmptyText: document.getElementById('card-empty-text'),
    btnCardOpenSettings: document.getElementById('btn-card-open-settings'),

    // Modus 1: Type
    modeTypePanel: document.getElementById('mode-type-panel'),
    typeFlagImg: document.getElementById('type-flag-img'),
    typeInput: document.getElementById('type-input'),
    suggestionsList: document.getElementById('suggestions-list'),
    btnTypeSubmit: document.getElementById('btn-type-submit'),
    btnTypeReveal: document.getElementById('btn-type-reveal'),
    typeHintShortcut: document.getElementById('type-hint-shortcut'),
    typeFeedbackArea: document.getElementById('type-feedback-area'),
    typeFeedbackBanner: document.getElementById('type-feedback-banner'),
    typeFeedbackHeadline: document.getElementById('type-feedback-headline'),
    typeFeedbackDetails: document.getElementById('type-feedback-details'),
    typeFeedbackGuess: document.getElementById('type-feedback-guess'),
    btnTypeNext: document.getElementById('btn-type-next'),

    // Modus 2: Choice
    modeChoicePanel: document.getElementById('mode-choice-panel'),
    choiceCountryName: document.getElementById('choice-country-name'),
    choiceGrid: document.getElementById('choice-grid'),
    choiceFeedbackArea: document.getElementById('choice-feedback-area'),
    choiceFeedbackBanner: document.getElementById('choice-feedback-banner'),
    choiceFeedbackHeadline: document.getElementById('choice-feedback-headline'),
    choiceFeedbackDetails: document.getElementById('choice-feedback-details'),
    choiceFeedbackGuess: document.getElementById('choice-feedback-guess'),
    btnChoiceNext: document.getElementById('btn-choice-next'),

    // Modus 3: Map
    mapWorkspace: document.getElementById('map-workspace'),
    projGlobeBtn: document.getElementById('proj-globe'),
    projMercatorBtn: document.getElementById('proj-mercator'),
    styleNormalBtn: document.getElementById('style-normal'),
    styleSatBtn: document.getElementById('style-sat'),
    btnMapFlagZoom: document.getElementById('btn-map-flag-zoom'),
    mapFlagImg: document.getElementById('map-flag-img'),
    mapTargetTitle: document.getElementById('map-target-title'),
    mapTargetBadge: document.getElementById('map-target-badge'),
    mapTargetDetails: document.getElementById('map-target-details'),
    btnMapOk: document.getElementById('btn-map-ok'),
    btnMapNext: document.getElementById('btn-map-next'),
    mapPromptSubRow: document.getElementById('map-prompt-sub-row'),
    mapProgressFill: document.getElementById('map-progress-fill'),
    mapMasteredCount: document.getElementById('map-mastered-count'),
    mapPoolTotal: document.getElementById('map-pool-total'),
    mapFeedbackBox: document.getElementById('map-feedback-box'),
    mapFeedbackText: document.getElementById('map-feedback-text'),

    // Lightbox & Modals
    flagZoomModal: document.getElementById('flag-zoom-modal'),
    flagZoomImg: document.getElementById('flag-zoom-img'),
    btnFlagZoomClose: document.getElementById('btn-flag-zoom-close'),
    resetModal: document.getElementById('reset-modal'),
    resetModalText: document.getElementById('reset-modal-text'),
    btnConfirmResetMode: document.getElementById('btn-confirm-reset-mode'),
    btnConfirmResetAll: document.getElementById('btn-confirm-reset-all'),
    btnCancelReset: document.getElementById('btn-cancel-reset'),
    completionModal: document.getElementById('completion-modal'),
    completionMessage: document.getElementById('completion-message'),
    btnRestart: document.getElementById('btn-restart'),
    btnOpenSettingsFromModal: document.getElementById('btn-open-settings-from-modal')
  };

  /* --------------------------------------------------------------------------
     Helpers & Preloading
     -------------------------------------------------------------------------- */

  function getBasePath() {
    return typeof window.APP_BASE_PATH === 'string' ? window.APP_BASE_PATH : '../';
  }

  function getFlagUrl(countryId) {
    return `${getBasePath()}assets/flags/${encodeURIComponent(String(countryId || '').toLowerCase())}.svg`;
  }

  function getCountryId(feature) {
    return String(getProps(feature).id || '');
  }

  function formatCountryDetails(feature) {
    const p = getProps(feature);
    const parts = [];
    if (p.continent) parts.push(p.continent);
    if (p.capital) parts.push(`Hoofdstad: ${p.capital}`);
    if (typeof p.areaKm2 === 'number' && p.areaKm2 > 0) {
      const areaStr = p.areaKm2 < 10
        ? p.areaKm2.toLocaleString('nl-NL', { maximumFractionDigits: 2 })
        : Math.round(p.areaKm2).toLocaleString('nl-NL');
      parts.push(`${areaStr} km²`);
    }
    if (typeof p.population === 'number' && p.population > 0) {
      parts.push(`${Math.round(p.population).toLocaleString('nl-NL')} inwoners`);
    }
    return parts.join(' · ');
  }

  function iso2ToFlagEmoji(iso2) {
    const code = String(iso2 || '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return '';
    return String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
  }

  function renderGuessLine(containerEl, guessOption) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    if (!guessOption) {
      containerEl.hidden = true;
      return;
    }

    if (guessOption.feature) {
      const guessedProps = getProps(guessOption.feature);
      const guessedId = getCountryId(guessOption.feature);
      const label = document.createElement('span');
      label.textContent = `Jouw gok: ${guessedProps.name}`;
      containerEl.appendChild(label);

      if (guessedId) {
        const img = document.createElement('img');
        img.className = 'feedback-guess-flag';
        img.src = getFlagUrl(guessedId);
        img.alt = iso2ToFlagEmoji(guessedId) || `Vlag van ${guessedProps.name}`;
        img.decoding = 'async';
        containerEl.appendChild(img);
      }
      containerEl.hidden = false;
      return;
    }

    if (guessOption.raw) {
      containerEl.textContent = `Jouw gok: "${guessOption.raw}"`;
      containerEl.hidden = false;
      return;
    }

    containerEl.hidden = true;
  }

  function formatDistanceKm(km) {
    if (km < 10) {
      return `${km.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
    }
    return `${Math.round(km).toLocaleString('nl-NL')} km`;
  }

  function preloadFlagById(id) {
    if (!id || preloadedFlagIds.has(id)) return;
    preloadedFlagIds.add(id);
    const img = new Image();
    img.decoding = 'async';
    img.src = getFlagUrl(id);
  }

  function preloadUpcomingFlags() {
    if (!state.questionPool || state.questionPool.length === 0) return;
    const sampleCount = Math.min(6, state.questionPool.length);
    for (let i = 0; i < sampleCount; i++) {
      const candidate = state.questionPool[Math.floor(Math.random() * state.questionPool.length)];
      preloadFlagById(getCountryId(candidate));
    }
  }

  /* --------------------------------------------------------------------------
     Persistence (localStorage)
     -------------------------------------------------------------------------- */

  function loadStoredSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        const validMode = MODE_MAP[parsed.mode] ? parsed.mode : 'type';
        const validConts = Array.isArray(parsed.continents)
          ? parsed.continents.filter(c => CONTINENTS.includes(c))
          : [];
        return {
          mode: validMode,
          showSuggestions: parsed.showSuggestions !== false,
          projection: parsed.projection === 'mercator' ? 'mercator' : 'globe',
          baseLayer: parsed.baseLayer === 'satellite' ? 'satellite' : 'normal',
          marginMode: parsed.marginMode === 'precise' ? 'precise' : 'wide',
          continents: validConts
        };
      }
    } catch (err) {
      console.warn('Kon vlaggen-instellingen niet lezen uit localStorage:', err);
    }
    return { ...DEFAULT_SETTINGS, continents: [] };
  }

  function saveStoredSettings() {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
    } catch (err) {
      console.warn('Kon vlaggen-instellingen niet opslaan in localStorage:', err);
    }
  }

  function loadStoredMastered() {
    const result = {
      type: new Set(),
      choice: new Set(),
      map: new Set()
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MASTERED);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          MODES.forEach(m => {
            if (Array.isArray(parsed[m.id])) {
              result[m.id] = new Set(parsed[m.id].map(String));
            }
          });
        }
      }
    } catch (err) {
      console.warn('Kon beheerste vlaggen niet lezen uit localStorage:', err);
    }
    return result;
  }

  function saveStoredMastered() {
    try {
      const payload = {
        type: Array.from(state.masteredByMode.type),
        choice: Array.from(state.masteredByMode.choice),
        map: Array.from(state.masteredByMode.map)
      };
      localStorage.setItem(STORAGE_KEYS.MASTERED, JSON.stringify(payload));
    } catch (err) {
      console.warn('Kon beheerste vlaggen niet opslaan in localStorage:', err);
    }
  }

  function getActiveMasteredSet() {
    return state.masteredByMode[state.settings.mode] || state.masteredByMode.type;
  }

  /* --------------------------------------------------------------------------
     Continent Filtering & Question Pool
     -------------------------------------------------------------------------- */

  function matchesContinentFilter(feature) {
    const sel = state.settings.continents;
    if (!sel || sel.length === 0 || sel.length === CONTINENTS.length) {
      return true;
    }
    if (sel.includes('_none_')) {
      return false;
    }
    const p = getProps(feature);
    return Boolean(p.continent && sel.includes(p.continent));
  }

  function getFilterSummaryLabel() {
    const sel = state.settings.continents;
    if (!sel || sel.length === 0 || sel.length === CONTINENTS.length) {
      return 'Hele wereld';
    }
    if (sel.includes('_none_')) {
      return 'Geen continent';
    }
    if (sel.length === 1) {
      return sel[0];
    }
    return `${sel.length} continenten`;
  }

  function rebuildPoolAndUI() {
    const masteredSet = getActiveMasteredSet();
    state.filteredCountries = state.allCountries.filter(matchesContinentFilter);
    state.questionPool = state.filteredCountries.filter(f => !masteredSet.has(getCountryId(f)));

    updateProgressUI();
    updateSettingsStatsUI();
    updateContinentCheckboxesCounts();
  }

  /* --------------------------------------------------------------------------
     UI Synchronization
     -------------------------------------------------------------------------- */

  function updateModeUI() {
    const mode = state.settings.mode;
    const modeMeta = MODE_MAP[mode] || MODES[0];

    document.body.setAttribute('data-mode', mode);

    el.quickModeBtns.forEach(btn => {
      const active = btn.getAttribute('data-quick-mode') === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    el.settingsModeBtns.forEach(btn => {
      const active = btn.getAttribute('data-mode-option') === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    if (el.cardModeLabel) el.cardModeLabel.textContent = modeMeta.fullLabel;
    if (el.statsActiveModeName) el.statsActiveModeName.textContent = modeMeta.label;

    const isMap = mode === 'map';
    el.cardWorkspace.hidden = isMap;
    el.mapWorkspace.hidden = !isMap;

    if (!isMap) {
      el.modeTypePanel.hidden = mode !== 'type';
      el.modeChoicePanel.hidden = mode !== 'choice';
    } else {
      ensureGlobeInitialized();
      if (globe) {
        requestAnimationFrame(() => globe.resize());
      }
    }
  }

  function updateSuggestionsUI() {
    const enabled = state.settings.showSuggestions;
    el.suggestionsBtns.forEach(btn => {
      const isCurrent = (btn.getAttribute('data-suggestions') === 'on') === enabled;
      btn.classList.toggle('active', isCurrent);
      btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
    });

    if (el.suggestionsHintText) {
      el.suggestionsHintText.textContent = enabled
        ? 'Toont klikbare landvoorstellen tijdens het typen (ook op aliassen zoals VS of VK).'
        : 'Uitgeschakeld: typ de volledige landnaam (of bekende alias zoals VS of VK) en druk op Enter.';
    }

    if (el.typeHintShortcut) {
      el.typeHintShortcut.textContent = enabled
        ? 'Tip: gebruik ↑↓ en Enter voor voorstellen'
        : 'Voorstellen staan uit (aan te zetten in Instellingen)';
    }

    if (!enabled) {
      closeSuggestionsDropdown();
    } else if (state.settings.mode === 'type' && !state.isFeedbackPhase && el.typeInput && el.typeInput.value.trim()) {
      renderSuggestionsForInput(el.typeInput.value);
    }
  }

  function updateProjectionUI(proj) {
    if (el.projGlobeBtn) el.projGlobeBtn.classList.toggle('active', proj === 'globe');
    if (el.projMercatorBtn) el.projMercatorBtn.classList.toggle('active', proj === 'mercator');

    el.projectionBtns.forEach(btn => {
      const isCurrent = btn.getAttribute('data-projection') === proj;
      btn.classList.toggle('active', isCurrent);
      btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
    });
  }

  function updateBaseLayerUI(type) {
    if (el.styleNormalBtn) el.styleNormalBtn.classList.toggle('active', type === 'normal');
    if (el.styleSatBtn) el.styleSatBtn.classList.toggle('active', type === 'satellite');

    el.styleBtnsSettings.forEach(btn => {
      const isCurrent = btn.getAttribute('data-style') === type;
      btn.classList.toggle('active', isCurrent);
      btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
    });
  }

  function updateMarginUI(mode) {
    el.marginBtns.forEach(btn => {
      const isCurrent = btn.getAttribute('data-margin') === mode;
      btn.classList.toggle('active', isCurrent);
      btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
    });

    if (el.marginHintText) {
      el.marginHintText.textContent = mode === 'precise'
        ? 'Precies: Landen 0 km (microstaten 25 km)'
        : 'Ruim: Landen 50 km';
    }
  }

  function updateProgressUI() {
    const total = state.filteredCountries.length;
    const mastered = total - state.questionPool.length;
    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

    if (el.cardFilterBadge) el.cardFilterBadge.textContent = getFilterSummaryLabel();
    if (el.cardMasteredCount) el.cardMasteredCount.textContent = mastered;
    if (el.cardPoolTotal) el.cardPoolTotal.textContent = total;
    if (el.cardProgressFill) el.cardProgressFill.style.width = pct + '%';

    if (el.mapMasteredCount) el.mapMasteredCount.textContent = mastered;
    if (el.mapPoolTotal) el.mapPoolTotal.textContent = total;
    if (el.mapProgressFill) el.mapProgressFill.style.width = pct + '%';
  }

  function updateSettingsStatsUI() {
    const totalInFilter = state.filteredCountries.length;
    const masteredInFilter = totalInFilter - state.questionPool.length;
    const pctInFilter = totalInFilter > 0 ? Math.round((masteredInFilter / totalInFilter) * 100) : 0;

    if (el.statsCurrentMastered) el.statsCurrentMastered.textContent = masteredInFilter;
    if (el.statsCurrentTotal) el.statsCurrentTotal.textContent = totalInFilter;
    if (el.statsCurrentPct) el.statsCurrentPct.textContent = pctInFilter + '%';

    if (el.statsModeBreakdown) {
      el.statsModeBreakdown.innerHTML = '';
      const grandTotal = state.allCountries.length || 197;

      MODES.forEach(m => {
        const set = state.masteredByMode[m.id] || new Set();
        const count = state.filteredCountries.reduce((acc, f) => acc + (set.has(getCountryId(f)) ? 1 : 0), 0);
        const denom = totalInFilter > 0 ? totalInFilter : grandTotal;
        const pct = denom > 0 ? Math.round((count / denom) * 100) : 0;

        const row = document.createElement('div');
        row.className = 'stat-cat-row';
        row.innerHTML = `
          <span class="stat-cat-label">${m.label}</span>
          <div class="stat-cat-right">
            <div class="stat-cat-bar"><div class="stat-cat-fill" style="width: ${pct}%"></div></div>
            <span class="stat-cat-val">${count} / ${denom}</span>
          </div>
        `;
        el.statsModeBreakdown.appendChild(row);
      });
    }
  }

  function updateContinentCheckboxesCounts() {
    if (!el.continentGrid) return;
    const counts = {};
    CONTINENTS.forEach(c => { counts[c] = 0; });

    state.allCountries.forEach(f => {
      const c = getProps(f).continent;
      if (counts[c] !== undefined) counts[c]++;
    });

    CONTINENTS.forEach(cont => {
      const badge = el.continentGrid.querySelector(`[data-cont-count="${cont}"]`);
      if (badge) badge.textContent = `(${counts[cont]})`;
    });
  }

  function renderContinentCheckboxes() {
    if (!el.continentGrid) return;
    el.continentGrid.innerHTML = '';

    const sel = state.settings.continents;
    const isAllSelected = sel.length === 0 || sel.length === CONTINENTS.length;

    CONTINENTS.forEach(cont => {
      const label = document.createElement('label');
      label.className = 'province-checkbox-label';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = cont;
      checkbox.checked = isAllSelected || sel.includes(cont);
      checkbox.addEventListener('change', handleContinentCheckboxChange);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'province-item-name';
      nameSpan.textContent = cont;

      const countSpan = document.createElement('span');
      countSpan.className = 'province-item-count';
      countSpan.setAttribute('data-cont-count', cont);
      countSpan.textContent = '(0)';

      label.appendChild(checkbox);
      label.appendChild(nameSpan);
      label.appendChild(countSpan);
      el.continentGrid.appendChild(label);
    });

    updateContinentCheckboxesCounts();
  }

  /* --------------------------------------------------------------------------
     Map / WorldGlobe Integration (Modus 3)
     -------------------------------------------------------------------------- */

  function ensureGlobeInitialized() {
    if (globeInitialized) return;
    if (typeof WorldGlobe === 'undefined') return;

    globeInitialized = true;
    globe = WorldGlobe.create('map', {
      initialProjection: state.settings.projection,
      initialBaseLayer: state.settings.baseLayer,
      showMicrostateDots: true,
      onClick: handleMapClick
    });

    if (state.countriesGeojson) {
      globe.setCountriesSource(state.countriesGeojson);
    }
  }

  function resetCameraForActiveFilter() {
    if (!globe) return;
    const sel = state.settings.continents || [];
    if (sel.length === 0 || sel.length === CONTINENTS.length || sel.includes('_none_')) {
      globe.flyToContinent('all');
    } else {
      globe.flyToContinent(sel);
    }
  }

  function handleMapClick(lngLat) {
    if (state.settings.mode !== 'map') return;
    if (state.isSettingsOpen || state.isResetModalOpen || state.isCompletionModalOpen || state.isFlagZoomOpen) return;
    if (state.isFeedbackPhase || !state.currentTarget) return;

    state.currentGok = [lngLat.lng, lngLat.lat];
    if (globe) globe.setPendingGuess(state.currentGok);
    el.btnMapOk.disabled = false;
  }

  /* --------------------------------------------------------------------------
     Settings Actions
     -------------------------------------------------------------------------- */

  function setMode(nextMode) {
    if (!MODE_MAP[nextMode]) return;
    if (state.settings.mode === nextMode && state.currentTarget) return;

    state.settings.mode = nextMode;
    saveStoredSettings();
    closeSuggestionsDropdown();
    updateModeUI();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function setShowSuggestions(enabled) {
    const next = Boolean(enabled);
    if (state.settings.showSuggestions === next) return;
    state.settings.showSuggestions = next;
    saveStoredSettings();
    updateSuggestionsUI();
  }

  function setProjection(proj) {
    const next = proj === 'mercator' ? 'mercator' : 'globe';
    if (state.settings.projection === next) return;
    state.settings.projection = next;
    saveStoredSettings();
    updateProjectionUI(next);
    if (globe) globe.setProjection(next);
  }

  function setBaseLayer(type) {
    const next = type === 'satellite' ? 'satellite' : 'normal';
    if (state.settings.baseLayer === next) return;
    state.settings.baseLayer = next;
    saveStoredSettings();
    updateBaseLayerUI(next);
    if (globe) globe.setBaseLayer(next);
  }

  function setMarginMode(mode) {
    const next = mode === 'precise' ? 'precise' : 'wide';
    if (state.settings.marginMode === next) return;
    state.settings.marginMode = next;
    saveStoredSettings();
    updateMarginUI(next);
  }

  function handleContinentCheckboxChange() {
    const checkboxes = el.continentGrid.querySelectorAll('input[type="checkbox"]');
    const checked = [];
    checkboxes.forEach(cb => {
      if (cb.checked) checked.push(cb.value);
    });

    if (checked.length === CONTINENTS.length || checked.length === 0) {
      state.settings.continents = [];
      if (checked.length === 0) {
        checkboxes.forEach(cb => { cb.checked = true; });
      }
    } else {
      state.settings.continents = checked;
    }

    saveStoredSettings();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function selectAllContinents() {
    state.settings.continents = [];
    saveStoredSettings();
    if (el.continentGrid) {
      el.continentGrid.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = true; });
    }
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function clearAllContinents() {
    state.settings.continents = ['_none_'];
    saveStoredSettings();
    if (el.continentGrid) {
      el.continentGrid.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = false; });
    }
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  /* --------------------------------------------------------------------------
     Modals & Settings Flyout
     -------------------------------------------------------------------------- */

  function toggleSettings() {
    if (state.isSettingsOpen) closeSettings();
    else openSettings();
  }

  function openSettings() {
    state.isSettingsOpen = true;
    el.settingsPanel.hidden = false;
    el.settingsBackdrop.hidden = false;
    el.btnSettingsToggle.setAttribute('aria-expanded', 'true');
    updateSettingsStatsUI();
  }

  function closeSettings() {
    state.isSettingsOpen = false;
    el.settingsPanel.hidden = true;
    el.settingsBackdrop.hidden = true;
    el.btnSettingsToggle.setAttribute('aria-expanded', 'false');
  }

  function openFlagZoom() {
    if (!state.currentTarget) return;
    state.isFlagZoomOpen = true;
    const id = getCountryId(state.currentTarget);
    el.flagZoomImg.src = getFlagUrl(id);
    el.flagZoomModal.hidden = false;
    el.flagZoomModal.classList.add('active');
  }

  function closeFlagZoom() {
    state.isFlagZoomOpen = false;
    el.flagZoomModal.hidden = true;
    el.flagZoomModal.classList.remove('active');
  }

  function openResetModal() {
    state.isResetModalOpen = true;
    const modeLabel = (MODE_MAP[state.settings.mode] || MODES[0]).label;
    if (el.btnConfirmResetMode) {
      el.btnConfirmResetMode.textContent = `Alleen "${modeLabel}" resetten`;
    }
    el.resetModal.hidden = false;
    el.resetModal.classList.add('active');
  }

  function closeResetModal() {
    state.isResetModalOpen = false;
    el.resetModal.hidden = true;
    el.resetModal.classList.remove('active');
  }

  function confirmResetCurrentMode() {
    getActiveMasteredSet().clear();
    saveStoredMastered();
    closeResetModal();
    closeSettings();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function confirmResetAllModes() {
    MODES.forEach(m => state.masteredByMode[m.id].clear());
    try {
      localStorage.removeItem(STORAGE_KEYS.MASTERED);
    } catch (err) {
      console.warn('Kon localStorage niet wissen:', err);
    }
    closeResetModal();
    closeSettings();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function showCompletionModal() {
    state.isCompletionModalOpen = true;
    const total = state.filteredCountries.length;
    const modeLabel = (MODE_MAP[state.settings.mode] || MODES[0]).fullLabel;
    if (el.completionMessage) {
      el.completionMessage.innerHTML = `Je hebt alle <strong>${total}</strong> vlaggen in <strong>${modeLabel}</strong> voor deze selectie <strong>Beheerst</strong>.`;
    }
    el.completionModal.hidden = false;
    el.completionModal.classList.remove('hidden');
    el.completionModal.classList.add('active');
  }

  function closeCompletionModal() {
    state.isCompletionModalOpen = false;
    el.completionModal.hidden = true;
    el.completionModal.classList.remove('active');
  }

  function restartSession() {
    closeCompletionModal();
    const activeSet = getActiveMasteredSet();
    state.filteredCountries.forEach(f => activeSet.delete(getCountryId(f)));
    saveStoredMastered();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  /* --------------------------------------------------------------------------
     Mastery Helper
     -------------------------------------------------------------------------- */

  function markCurrentTargetMastered() {
    if (!state.currentTarget) return;
    const id = getCountryId(state.currentTarget);
    const activeSet = getActiveMasteredSet();
    activeSet.add(id);
    saveStoredMastered();

    state.questionPool = state.questionPool.filter(f => getCountryId(f) !== id);
    updateProgressUI();
    updateSettingsStatsUI();
  }

  /* --------------------------------------------------------------------------
     Modus 1: Vlag -> Typ naam (Autocomplete & Evaluation)
     -------------------------------------------------------------------------- */

  function closeSuggestionsDropdown() {
    state.suggestions = [];
    state.activeSuggestionIndex = -1;
    if (el.suggestionsList) {
      el.suggestionsList.innerHTML = '';
      el.suggestionsList.hidden = true;
    }
    if (el.typeInput) {
      el.typeInput.setAttribute('aria-expanded', 'false');
    }
  }

  function renderSuggestionsForInput(rawValue) {
    if (!state.settings.showSuggestions || state.isFeedbackPhase) {
      closeSuggestionsDropdown();
      return;
    }

    const results = searchCountrySuggestions(rawValue, state.allCountries, 7);
    state.suggestions = results;
    state.activeSuggestionIndex = results.length > 0 ? 0 : -1;

    if (results.length === 0) {
      closeSuggestionsDropdown();
      return;
    }

    el.suggestionsList.innerHTML = '';
    results.forEach((item, idx) => {
      const li = document.createElement('li');
      li.className = 'suggestion-item' + (idx === state.activeSuggestionIndex ? ' active' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', idx === state.activeSuggestionIndex ? 'true' : 'false');
      li.dataset.index = String(idx);

      const mainWrap = document.createElement('div');
      mainWrap.className = 'suggestion-main';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'suggestion-name';
      nameSpan.textContent = item.name;
      mainWrap.appendChild(nameSpan);

      if (item.matchedAlias) {
        const aliasSpan = document.createElement('span');
        aliasSpan.className = 'suggestion-alias-hint';
        aliasSpan.textContent = `(${item.matchedAlias})`;
        mainWrap.appendChild(aliasSpan);
      }

      const contSpan = document.createElement('span');
      contSpan.className = 'suggestion-continent';
      contSpan.textContent = item.continent;

      li.appendChild(mainWrap);
      li.appendChild(contSpan);

      // Use mousedown so selection happens before input blur
      li.addEventListener('mousedown', function (e) {
        e.preventDefault();
        submitTypeGuessFeature(item.feature);
      });

      el.suggestionsList.appendChild(li);
    });

    el.suggestionsList.hidden = false;
    el.typeInput.setAttribute('aria-expanded', 'true');
  }

  function updateActiveSuggestionHighlight() {
    const items = el.suggestionsList.querySelectorAll('.suggestion-item');
    items.forEach((li, idx) => {
      const isCurrent = idx === state.activeSuggestionIndex;
      li.classList.toggle('active', isCurrent);
      li.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
      if (isCurrent) {
        li.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function showTypeFeedback(isCorrect, headline, details, guessOption) {
    state.isFeedbackPhase = true;
    closeSuggestionsDropdown();

    el.typeInput.disabled = true;
    el.btnTypeSubmit.disabled = true;
    el.btnTypeReveal.hidden = true;

    el.typeFeedbackBanner.className = 'card-feedback-banner ' + (isCorrect ? 'success' : 'incorrect');
    el.typeFeedbackHeadline.textContent = headline;
    el.typeFeedbackDetails.textContent = details;
    renderGuessLine(el.typeFeedbackGuess, guessOption);
    el.typeFeedbackArea.hidden = false;
    el.btnTypeNext.focus();
  }

  function submitTypeGuessFeature(guessedFeature) {
    if (state.isFeedbackPhase || !state.currentTarget || !guessedFeature) return;

    const targetId = getCountryId(state.currentTarget);
    const guessedId = getCountryId(guessedFeature);
    const targetProps = getProps(state.currentTarget);
    const guessedProps = getProps(guessedFeature);

    el.typeInput.value = guessedProps.name || '';

    if (guessedId === targetId) {
      markCurrentTargetMastered();
      showTypeFeedback(
        true,
        `Goed! ${targetProps.name} — Beheerst`,
        formatCountryDetails(state.currentTarget)
      );
    } else {
      showTypeFeedback(
        false,
        `Helaas, dit is ${targetProps.name}`,
        formatCountryDetails(state.currentTarget),
        { feature: guessedFeature }
      );
    }
  }

  function submitTypeFromInput() {
    if (state.isFeedbackPhase || !state.currentTarget) return;

    const raw = (el.typeInput.value || '').trim();
    if (!raw) return;

    // If suggestions are open and an item is highlighted, use it when user presses OK/Enter
    if (state.settings.showSuggestions && state.suggestions.length > 0 && state.activeSuggestionIndex >= 0) {
      const chosen = state.suggestions[state.activeSuggestionIndex];
      if (chosen && chosen.feature) {
        submitTypeGuessFeature(chosen.feature);
        return;
      }
    }

    const targetProps = getProps(state.currentTarget);

    if (matchExactCountry(raw, state.currentTarget)) {
      el.typeInput.value = targetProps.name || raw;
      markCurrentTargetMastered();
      showTypeFeedback(
        true,
        `Goed! ${targetProps.name} — Beheerst`,
        formatCountryDetails(state.currentTarget)
      );
      return;
    }

    const matchedOther = findExactCountryInList(raw, state.allCountries);
    if (matchedOther) {
      submitTypeGuessFeature(matchedOther);
      return;
    }

    showTypeFeedback(
      false,
      `Helaas, dit is ${targetProps.name}`,
      formatCountryDetails(state.currentTarget),
      { raw }
    );
  }

  function revealTypeAnswer() {
    if (state.isFeedbackPhase || !state.currentTarget) return;
    const targetProps = getProps(state.currentTarget);
    showTypeFeedback(
      false,
      `Antwoord: ${targetProps.name}`,
      formatCountryDetails(state.currentTarget)
    );
  }

  function renderTypeQuestion() {
    const target = state.currentTarget;
    const id = getCountryId(target);

    el.typeFlagImg.src = getFlagUrl(id);
    el.typeFlagImg.alt = 'Vlag van te raden land';

    el.typeInput.value = '';
    el.typeInput.disabled = false;
    el.btnTypeSubmit.disabled = false;
    el.btnTypeReveal.hidden = false;
    el.typeFeedbackArea.hidden = true;
    closeSuggestionsDropdown();

    if (!state.isSettingsOpen && !state.isResetModalOpen && !state.isCompletionModalOpen) {
      el.typeInput.focus();
    }
  }

  /* --------------------------------------------------------------------------
     Modus 2: Naam -> Kies vlag (4-keuze)
     -------------------------------------------------------------------------- */

  function renderChoiceQuestion() {
    const target = state.currentTarget;
    const tp = getProps(target);

    el.choiceCountryName.textContent = tp.name || 'Onbekend';
    el.choiceFeedbackArea.hidden = true;

    const options = selectDistractors(target, state.filteredCountries, state.allCountries);
    state.currentChoiceOptions = options;

    el.choiceGrid.innerHTML = '';
    options.forEach((optFeature, idx) => {
      const op = getProps(optFeature);
      const id = String(op.id || '');
      preloadFlagById(id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-card';
      btn.dataset.countryId = id;
      btn.dataset.choiceIndex = String(idx);
      btn.setAttribute('aria-label', `Optie ${idx + 1}`);

      const keyBadge = document.createElement('span');
      keyBadge.className = 'choice-key-badge';
      keyBadge.textContent = String(idx + 1);

      const flagWrap = document.createElement('div');
      flagWrap.className = 'choice-flag-wrap';

      const img = document.createElement('img');
      img.className = 'choice-flag-img';
      img.src = getFlagUrl(id);
      img.alt = `Vlag optie ${idx + 1}`;
      img.decoding = 'async';
      flagWrap.appendChild(img);

      const label = document.createElement('span');
      label.className = 'choice-card-label';
      label.textContent = op.name || '';
      label.hidden = true;

      btn.appendChild(keyBadge);
      btn.appendChild(flagWrap);
      btn.appendChild(label);

      btn.addEventListener('click', () => handleChoiceSelect(idx));
      el.choiceGrid.appendChild(btn);
    });
  }

  function handleChoiceSelect(index) {
    if (state.isFeedbackPhase || !state.currentTarget) return;
    const chosenFeature = state.currentChoiceOptions[index];
    if (!chosenFeature) return;

    state.isFeedbackPhase = true;

    const targetId = getCountryId(state.currentTarget);
    const chosenId = getCountryId(chosenFeature);
    const isCorrect = chosenId === targetId;
    const targetProps = getProps(state.currentTarget);
    const chosenProps = getProps(chosenFeature);

    const cards = el.choiceGrid.querySelectorAll('.choice-card');
    cards.forEach((card, idx) => {
      card.disabled = true;
      const cid = card.dataset.countryId;
      const label = card.querySelector('.choice-card-label');
      if (label) label.hidden = false;

      if (cid === targetId) {
        card.classList.add('is-correct');
      } else if (idx === index && !isCorrect) {
        card.classList.add('is-wrong');
      } else {
        card.classList.add('is-dimmed');
      }
    });

    if (isCorrect) {
      markCurrentTargetMastered();
      el.choiceFeedbackBanner.className = 'card-feedback-banner success';
      el.choiceFeedbackHeadline.textContent = `Goed! ${targetProps.name} — Beheerst`;
      el.choiceFeedbackDetails.textContent = formatCountryDetails(state.currentTarget);
      renderGuessLine(el.choiceFeedbackGuess, null);
    } else {
      el.choiceFeedbackBanner.className = 'card-feedback-banner incorrect';
      el.choiceFeedbackHeadline.textContent = `Helaas, dit is ${targetProps.name}`;
      el.choiceFeedbackDetails.textContent = formatCountryDetails(state.currentTarget);
      renderGuessLine(el.choiceFeedbackGuess, { feature: chosenFeature });
    }

    el.choiceFeedbackArea.hidden = false;
    el.btnChoiceNext.focus();
  }

  /* --------------------------------------------------------------------------
     Modus 3: Vlag -> Wijs land aan op de kaart (Map)
     -------------------------------------------------------------------------- */

  function renderMapQuestion(shouldResetCamera) {
    const target = state.currentTarget;
    const id = getCountryId(target);

    if (globe) {
      globe.clearRound();
      if (shouldResetCamera) {
        resetCameraForActiveFilter();
      }
    }

    el.mapFlagImg.src = getFlagUrl(id);
    el.mapFlagImg.alt = 'Vlag van te raden land';
    el.btnMapFlagZoom.disabled = false;

    el.mapTargetTitle.textContent = 'Welk land hoort bij deze vlag?';
    el.mapTargetBadge.textContent = getFilterSummaryLabel();
    el.mapTargetDetails.textContent = '';
    el.mapTargetDetails.hidden = true;

    el.mapPromptSubRow.hidden = true;
    el.mapFeedbackBox.className = 'feedback-box';
    el.mapFeedbackBox.style.display = 'none';

    el.btnMapNext.hidden = true;
    el.btnMapNext.style.display = 'none';
    el.btnMapOk.hidden = false;
    el.btnMapOk.style.display = 'inline-flex';
    el.btnMapOk.disabled = true;
  }

  function submitMapGuess() {
    if (!state.currentGok || !state.currentTarget || state.isFeedbackPhase) return;

    state.isFeedbackPhase = true;
    const tp = getProps(state.currentTarget);

    el.btnMapOk.hidden = true;
    el.btnMapOk.style.display = 'none';
    el.btnMapNext.hidden = false;
    el.btnMapNext.style.display = 'inline-flex';

    // Reveal country name + details after OK
    el.mapTargetTitle.textContent = tp.name || 'Onbekend';
    el.mapTargetBadge.textContent = tp.continent || 'Land';
    el.mapTargetDetails.textContent = formatCountryDetails(state.currentTarget);
    el.mapTargetDetails.hidden = false;

    const result = WorldGeometry.getDistanceToGeometry(state.currentGok, state.currentTarget.geometry);
    const rawDist = typeof result.rawDistanceKm === 'number' ? result.rawDistanceKm : result.distanceKm;
    const distanceKm = result.inside ? 0 : result.distanceKm;
    const marginKm = getAllowedFlagMarginKm(state.currentTarget, state.settings.marginMode);
    const isDirectHit = result.inside || distanceKm === 0;
    const isMastered = isDirectHit || rawDist <= marginKm;

    if (globe) {
      globe.showRoundResult({
        guessLngLat: state.currentGok,
        targetFeature: state.currentTarget,
        nearestPoint: result.nearestPoint,
        inside: result.inside,
        isCorrect: isMastered,
        fitCamera: true
      });
    }

    if (isMastered) {
      el.mapFeedbackBox.className = 'feedback-box success';
      el.mapFeedbackText.textContent = isDirectHit
        ? 'Precies goed!'
        : `Goed! (${formatDistanceKm(distanceKm)})`;
      markCurrentTargetMastered();
    } else {
      el.mapFeedbackBox.className = 'feedback-box incorrect';
      el.mapFeedbackText.textContent = `Helaas, ${formatDistanceKm(distanceKm)} ernaast`;
    }

    el.mapFeedbackBox.style.display = 'flex';
    el.mapPromptSubRow.hidden = false;
    el.btnMapNext.focus();
  }

  /* --------------------------------------------------------------------------
     Unified Question Lifecycle
     -------------------------------------------------------------------------- */

  function showEmptyOrCompletedState(isCompleted) {
    state.currentTarget = null;

    if (state.settings.mode === 'map') {
      if (globe) globe.clearRound();
      el.btnMapOk.hidden = false;
      el.btnMapOk.disabled = true;
      el.btnMapNext.hidden = true;
      el.btnMapFlagZoom.disabled = true;
      el.mapFlagImg.removeAttribute('src');

      if (isCompleted) {
        el.mapTargetTitle.textContent = 'Selectie voltooid';
        el.mapTargetBadge.textContent = '100% Beheerst';
        el.mapTargetDetails.textContent = 'Alle vlaggen in deze selectie zijn beheerst.';
        el.mapTargetDetails.hidden = false;
        el.mapPromptSubRow.hidden = false;
        showCompletionModal();
      } else {
        el.mapTargetTitle.textContent = 'Geen landen';
        el.mapTargetBadge.textContent = 'Filter leeg';
        el.mapTargetDetails.textContent = 'Selecteer minstens één continent in Instellingen.';
        el.mapTargetDetails.hidden = false;
        el.mapPromptSubRow.hidden = true;
      }
      return;
    }

    el.modeTypePanel.hidden = true;
    el.modeChoicePanel.hidden = true;
    el.cardEmptyState.hidden = false;

    if (isCompleted) {
      el.cardEmptyTitle.textContent = 'Selectie voltooid!';
      el.cardEmptyText.textContent = 'Je hebt alle vlaggen in deze oefenmodus en selectie Beheerst. Speel opnieuw of kies een andere modus of continent.';
      showCompletionModal();
    } else {
      el.cardEmptyTitle.textContent = 'Geen landen geselecteerd';
      el.cardEmptyText.textContent = 'Selecteer minstens één continent in Instellingen om te oefenen.';
    }
  }

  function nextQuestion(shouldResetCamera) {
    const wasFeedback = state.isFeedbackPhase;
    state.isFeedbackPhase = false;
    state.currentGok = null;
    closeFlagZoom();

    if (state.filteredCountries.length === 0) {
      showEmptyOrCompletedState(false);
      return;
    }

    if (state.questionPool.length === 0) {
      showEmptyOrCompletedState(true);
      return;
    }

    el.cardEmptyState.hidden = true;

    // Pick random target from unmastered pool (avoid repeating same flag twice in a row when pool > 1)
    let nextTarget = null;
    const prevId = state.currentTarget ? getCountryId(state.currentTarget) : '';
    if (state.questionPool.length > 1 && prevId) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = state.questionPool[Math.floor(Math.random() * state.questionPool.length)];
        if (getCountryId(candidate) !== prevId) {
          nextTarget = candidate;
          break;
        }
      }
    }
    if (!nextTarget) {
      nextTarget = state.questionPool[Math.floor(Math.random() * state.questionPool.length)];
    }

    state.currentTarget = nextTarget;
    preloadFlagById(getCountryId(nextTarget));
    preloadUpcomingFlags();

    const mode = state.settings.mode;
    if (mode === 'type') {
      el.modeTypePanel.hidden = false;
      el.modeChoicePanel.hidden = true;
      renderTypeQuestion();
    } else if (mode === 'choice') {
      el.modeTypePanel.hidden = true;
      el.modeChoicePanel.hidden = false;
      renderChoiceQuestion();
    } else {
      renderMapQuestion(Boolean(shouldResetCamera || wasFeedback));
    }
  }

  /* --------------------------------------------------------------------------
     Data Loading
     -------------------------------------------------------------------------- */

  async function loadData() {
    const basePath = getBasePath();
    try {
      const res = await fetch(`${basePath}data/world_countries.topo.json`);
      if (!res.ok) {
        throw new Error(`Kon ${basePath}data/world_countries.topo.json niet laden (${res.status})`);
      }

      const topo = await res.json();
      const countriesGeo = topojson.feature(topo, topo.objects.countries);

      state.countriesGeojson = countriesGeo;
      state.allCountries = Array.isArray(countriesGeo.features) ? countriesGeo.features : [];

      if (globe) {
        globe.setCountriesSource(countriesGeo);
      }

      renderContinentCheckboxes();
      rebuildPoolAndUI();
      updateModeUI();
      nextQuestion(true);
    } catch (err) {
      console.error('Fout bij het laden van vlaggen-dataset:', err);
      el.modeTypePanel.hidden = true;
      el.modeChoicePanel.hidden = true;
      el.cardEmptyState.hidden = false;
      el.cardEmptyTitle.textContent = 'Fout bij inladen';
      el.cardEmptyText.textContent = 'Controleer de netwerkverbinding of data/world_countries.topo.json.';
    }
  }

  /* --------------------------------------------------------------------------
     Event Listeners
     -------------------------------------------------------------------------- */

  function setupEventListeners() {
    // Settings panel open/close
    el.btnSettingsToggle.addEventListener('click', toggleSettings);
    el.btnSettingsClose.addEventListener('click', closeSettings);
    el.settingsBackdrop.addEventListener('click', closeSettings);
    el.btnCardOpenSettings.addEventListener('click', openSettings);

    // Quick Oefenmodus pills & Settings Oefenmodus buttons
    el.quickModeBtns.forEach(btn => {
      btn.addEventListener('click', function () {
        setMode(this.getAttribute('data-quick-mode'));
      });
    });
    el.settingsModeBtns.forEach(btn => {
      btn.addEventListener('click', function () {
        setMode(this.getAttribute('data-mode-option'));
      });
    });

    // Suggestions toggle
    el.suggestionsBtns.forEach(btn => {
      btn.addEventListener('click', function () {
        setShowSuggestions(this.getAttribute('data-suggestions') === 'on');
      });
    });

    // Map projection, basemap & margin settings
    if (el.projGlobeBtn) el.projGlobeBtn.addEventListener('click', () => setProjection('globe'));
    if (el.projMercatorBtn) el.projMercatorBtn.addEventListener('click', () => setProjection('mercator'));
    el.projectionBtns.forEach(btn => {
      btn.addEventListener('click', function () {
        setProjection(this.getAttribute('data-projection'));
      });
    });

    if (el.styleNormalBtn) el.styleNormalBtn.addEventListener('click', () => setBaseLayer('normal'));
    if (el.styleSatBtn) el.styleSatBtn.addEventListener('click', () => setBaseLayer('satellite'));
    el.styleBtnsSettings.forEach(btn => {
      btn.addEventListener('click', function () {
        setBaseLayer(this.getAttribute('data-style'));
      });
    });

    el.marginBtns.forEach(btn => {
      btn.addEventListener('click', function () {
        setMarginMode(this.getAttribute('data-margin'));
      });
    });

    // Continents quick actions
    el.btnContAll.addEventListener('click', selectAllContinents);
    el.btnContClear.addEventListener('click', clearAllContinents);

    // Modus 1: Type input & suggestions
    el.typeInput.addEventListener('input', function () {
      renderSuggestionsForInput(this.value);
    });

    el.typeInput.addEventListener('focus', function () {
      if (state.settings.showSuggestions && !state.isFeedbackPhase && this.value.trim()) {
        renderSuggestionsForInput(this.value);
      }
    });

    el.typeInput.addEventListener('blur', function () {
      setTimeout(closeSuggestionsDropdown, 120);
    });

    el.typeInput.addEventListener('keydown', function (e) {
      if (state.isFeedbackPhase) {
        if (e.code === 'Enter') {
          e.preventDefault();
          nextQuestion(false);
        }
        return;
      }

      if (e.code === 'ArrowDown') {
        if (state.suggestions.length > 0) {
          e.preventDefault();
          state.activeSuggestionIndex = (state.activeSuggestionIndex + 1) % state.suggestions.length;
          updateActiveSuggestionHighlight();
        }
      } else if (e.code === 'ArrowUp') {
        if (state.suggestions.length > 0) {
          e.preventDefault();
          state.activeSuggestionIndex =
            (state.activeSuggestionIndex - 1 + state.suggestions.length) % state.suggestions.length;
          updateActiveSuggestionHighlight();
        }
      } else if (e.code === 'Enter') {
        e.preventDefault();
        submitTypeFromInput();
      } else if (e.code === 'Escape') {
        closeSuggestionsDropdown();
      }
    });

    el.btnTypeSubmit.addEventListener('click', submitTypeFromInput);
    el.btnTypeReveal.addEventListener('click', revealTypeAnswer);
    el.btnTypeNext.addEventListener('click', () => nextQuestion(false));

    // Modus 2: Choice next
    el.btnChoiceNext.addEventListener('click', () => nextQuestion(false));

    // Modus 3: Map controls & Flag zoom lightbox
    el.btnMapOk.addEventListener('click', submitMapGuess);
    el.btnMapNext.addEventListener('click', () => nextQuestion(true));
    el.btnMapFlagZoom.addEventListener('click', openFlagZoom);
    el.btnFlagZoomClose.addEventListener('click', closeFlagZoom);
    el.flagZoomModal.addEventListener('click', function (e) {
      if (e.target === el.flagZoomModal) closeFlagZoom();
    });

    // Reset & Completion modals
    el.btnResetProgress.addEventListener('click', openResetModal);
    el.btnConfirmResetMode.addEventListener('click', confirmResetCurrentMode);
    el.btnConfirmResetAll.addEventListener('click', confirmResetAllModes);
    el.btnCancelReset.addEventListener('click', closeResetModal);
    el.btnRestart.addEventListener('click', restartSession);
    el.btnOpenSettingsFromModal.addEventListener('click', function () {
      closeCompletionModal();
      openSettings();
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Escape') {
        if (state.isFlagZoomOpen) {
          closeFlagZoom();
        } else if (state.isResetModalOpen) {
          closeResetModal();
        } else if (state.isCompletionModalOpen) {
          closeCompletionModal();
        } else if (state.isSettingsOpen) {
          closeSettings();
        }
        return;
      }

      if (state.isSettingsOpen || state.isResetModalOpen || state.isCompletionModalOpen || state.isFlagZoomOpen) {
        return;
      }

      const isInputFocused = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT');

      // Choice mode quick keys 1-4
      if (state.settings.mode === 'choice' && !state.isFeedbackPhase && !isInputFocused) {
        if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
          e.preventDefault();
          handleChoiceSelect(parseInt(e.key, 10) - 1);
          return;
        }
      }

      if (isInputFocused) return;

      if (e.code === 'Enter') {
        if (state.isFeedbackPhase) {
          e.preventDefault();
          nextQuestion(state.settings.mode === 'map');
        } else if (state.settings.mode === 'map' && !el.btnMapOk.disabled) {
          e.preventDefault();
          submitMapGuess();
        }
      } else if (e.code === 'Space') {
        if (state.isFeedbackPhase) {
          e.preventDefault();
          nextQuestion(state.settings.mode === 'map');
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    state.settings = loadStoredSettings();
    state.masteredByMode = loadStoredMastered();

    updateSuggestionsUI();
    updateProjectionUI(state.settings.projection);
    updateBaseLayerUI(state.settings.baseLayer);
    updateMarginUI(state.settings.marginMode);
    updateModeUI();
    setupEventListeners();
    loadData();
  });
}(typeof self !== 'undefined' ? self : this));
