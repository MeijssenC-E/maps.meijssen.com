/**
 * Wereld Topografie Trainer (maps.meijssen.com/wereld)
 * Core gameplay logic, settings management, and localStorage persistence (Issue #14).
 */

(function () {
  'use strict';

  const CONTINENTS = [
    'Europa',
    'Azië',
    'Afrika',
    'Noord-Amerika',
    'Zuid-Amerika',
    'Oceanië'
  ];

  const CATEGORIES = [
    { id: 'land', badge: 'Land', label: 'Landen', hasTiers: false, defaultTier: 1 },
    { id: 'stad', badge: 'Stad', label: 'Steden', hasTiers: true, defaultTier: 1 },
    { id: 'rivier', badge: 'Rivier', label: 'Grote rivieren', hasTiers: true, defaultTier: 1 },
    { id: 'water', badge: 'Zee', label: 'Zeeën & meren', hasTiers: true, defaultTier: 1 },
    { id: 'gebouw', badge: 'Monument', label: 'Belangrijke plaatsen & gebouwen', hasTiers: true, defaultTier: 1 }
  ];

  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  // Dedicated localStorage keys for /wereld (completely separate from /nl)
  const STORAGE_KEYS = {
    SETTINGS: 'world_trainer_settings_v1',
    MASTERED: 'world_trainer_mastered_v1'
  };

  const DEFAULT_CATEGORY_TIERS = {
    land: 1,
    stad: 1,     // 1: Hoofdstad, 2: Top 3, 3: Top 5
    rivier: 1,   // 1: Hoofdrivieren, 2: Bekend, 3: Alle
    water: 1,    // 1: Grote wateren, 2: Bekend, 3: Alle
    gebouw: 1    // 1: Top-iconen, 2: Bekend, 3: Alle
  };

  const DEFAULT_SETTINGS = {
    projection: 'globe',     // 'globe' | 'mercator'
    baseLayer: 'normal',     // 'normal' | 'satellite'
    marginMode: 'wide',      // 'precise' | 'wide'
    categories: ['land'],
    categoryTiers: { ...DEFAULT_CATEGORY_TIERS },
    continents: []           // string[] (empty = Hele wereld)
  };

  const state = {
    allFeatures: [],
    currentFilteredFeatures: [],
    questionPool: [],
    masteredIds: new Set(),
    settings: {
      ...DEFAULT_SETTINGS,
      categories: [...DEFAULT_SETTINGS.categories],
      categoryTiers: { ...DEFAULT_CATEGORY_TIERS }
    },
    isSettingsOpen: false,
    isResetModalOpen: false,
    isCompletionModalOpen: false,
    currentTarget: null,
    currentGok: null,        // [lon, lat]
    isFeedbackPhase: false
  };

  let globe = null;

  // DOM Elements cache
  const el = {
    btnSettingsToggle: document.getElementById('btn-settings-toggle'),
    settingsPanel: document.getElementById('settings-panel'),
    settingsBackdrop: document.getElementById('settings-backdrop'),
    btnSettingsClose: document.getElementById('btn-settings-close'),

    // Settings controls
    projectionBtns: document.querySelectorAll('.segment-btn[data-projection]'),
    settingsLayerNormal: document.querySelector('.segment-btn[data-style="normal"]'),
    settingsLayerSat: document.querySelector('.segment-btn[data-style="satellite"]'),
    marginBtns: document.querySelectorAll('.segment-btn[data-margin]'),
    marginHintText: document.getElementById('margin-hint-text'),
    selectionCountBadge: document.getElementById('selection-count-badge'),
    btnCatAll: document.getElementById('btn-cat-all'),
    btnCatCountriesOnly: document.getElementById('btn-cat-countries-only'),
    categoryCheckboxes: document.querySelectorAll('.category-checkbox'),
    tierBtns: document.querySelectorAll('.tier-btn'),
    btnContAll: document.getElementById('btn-cont-all'),
    btnContClear: document.getElementById('btn-cont-clear'),
    continentGrid: document.getElementById('continent-grid'),

    // Stats & reset
    statsCurrentMastered: document.getElementById('stats-current-mastered'),
    statsCurrentTotal: document.getElementById('stats-current-total'),
    statsCurrentPct: document.getElementById('stats-current-pct'),
    statsTotalMastered: document.getElementById('stats-total-mastered'),
    statsGrandTotal: document.getElementById('stats-grand-total'),
    statsCategoryBreakdown: document.getElementById('stats-category-breakdown'),
    btnResetProgress: document.getElementById('btn-reset-progress'),

    // Top-right quick toggles
    projGlobeBtn: document.getElementById('proj-globe'),
    projMercatorBtn: document.getElementById('proj-mercator'),
    styleNormalBtn: document.getElementById('style-normal'),
    styleSatBtn: document.getElementById('style-sat'),

    // Opdrachtbalk
    targetName: document.getElementById('target-name'),
    targetBadge: document.getElementById('target-badge'),
    targetDetails: document.getElementById('target-details'),
    promptSubRow: document.getElementById('prompt-sub-row'),
    masteredCount: document.getElementById('mastered-count'),
    poolTotal: document.getElementById('pool-total'),
    progressFill: document.getElementById('progress-fill'),
    btnOk: document.getElementById('btn-ok'),
    btnNext: document.getElementById('btn-next'),
    feedbackBox: document.getElementById('feedback-box'),
    feedbackText: document.getElementById('feedback-text'),

    // Modals
    resetModal: document.getElementById('reset-modal'),
    btnConfirmReset: document.getElementById('btn-confirm-reset'),
    btnCancelReset: document.getElementById('btn-cancel-reset'),
    completionModal: document.getElementById('completion-modal'),
    completionMessage: document.getElementById('completion-message'),
    btnRestart: document.getElementById('btn-restart'),
    btnOpenSettingsFromModal: document.getElementById('btn-open-settings-from-modal')
  };

  /* --------------------------------------------------------------------------
     Persistence (localStorage)
     -------------------------------------------------------------------------- */

  function loadStoredSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        const tiers = { ...DEFAULT_CATEGORY_TIERS };

        if (parsed.categoryTiers && typeof parsed.categoryTiers === 'object') {
          CATEGORIES.forEach(c => {
            if (!c.hasTiers) return;
            const val = parseInt(parsed.categoryTiers[c.id], 10);
            if (val >= 1 && val <= 3) {
              tiers[c.id] = val;
            }
          });
        }

        const validCats = Array.isArray(parsed.categories)
          ? parsed.categories.filter(id => CATEGORY_MAP[id])
          : ['land'];

        const validConts = Array.isArray(parsed.continents)
          ? parsed.continents.filter(c => CONTINENTS.includes(c))
          : [];

        return {
          projection: parsed.projection === 'mercator' ? 'mercator' : 'globe',
          baseLayer: parsed.baseLayer === 'satellite' ? 'satellite' : 'normal',
          marginMode: parsed.marginMode === 'precise' ? 'precise' : 'wide',
          categories: validCats.length > 0 ? validCats : ['land'],
          categoryTiers: tiers,
          continents: validConts
        };
      }
    } catch (err) {
      console.warn('Kon wereld-instellingen niet lezen uit localStorage:', err);
    }

    return {
      ...DEFAULT_SETTINGS,
      categories: [...DEFAULT_SETTINGS.categories],
      categoryTiers: { ...DEFAULT_CATEGORY_TIERS }
    };
  }

  function saveStoredSettings() {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
    } catch (err) {
      console.warn('Kon wereld-instellingen niet opslaan in localStorage:', err);
    }
  }

  function loadStoredMastered() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MASTERED);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          return new Set(list.map(String));
        }
      }
    } catch (err) {
      console.warn('Kon beheerste wereld-objecten niet lezen uit localStorage:', err);
    }
    return new Set();
  }

  function saveStoredMastered() {
    try {
      localStorage.setItem(STORAGE_KEYS.MASTERED, JSON.stringify(Array.from(state.masteredIds)));
    } catch (err) {
      console.warn('Kon beheerste wereld-objecten niet opslaan in localStorage:', err);
    }
  }

  /* --------------------------------------------------------------------------
     Map / Globe Initialization & Controls
     -------------------------------------------------------------------------- */

  function initGlobe() {
    globe = WorldGlobe.create('map', {
      initialProjection: state.settings.projection,
      initialBaseLayer: state.settings.baseLayer,
      showMicrostateDots: true,
      onClick: handleMapClick
    });

    updateProjectionUI(state.settings.projection);
    updateBaseLayerUI(state.settings.baseLayer);
    updateMarginUI(state.settings.marginMode);
  }

  function updateProjectionUI(proj) {
    if (el.projGlobeBtn) el.projGlobeBtn.classList.toggle('active', proj === 'globe');
    if (el.projMercatorBtn) el.projMercatorBtn.classList.toggle('active', proj === 'mercator');

    if (el.projectionBtns) {
      el.projectionBtns.forEach(btn => {
        const isCurrent = btn.getAttribute('data-projection') === proj;
        btn.classList.toggle('active', isCurrent);
        btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
      });
    }
  }

  function setProjection(proj) {
    const next = proj === 'mercator' ? 'mercator' : 'globe';
    if (state.settings.projection === next) return;
    state.settings.projection = next;
    saveStoredSettings();
    updateProjectionUI(next);
    if (globe) globe.setProjection(next);
  }

  function updateBaseLayerUI(type) {
    if (el.styleNormalBtn) el.styleNormalBtn.classList.toggle('active', type === 'normal');
    if (el.styleSatBtn) el.styleSatBtn.classList.toggle('active', type === 'satellite');

    if (el.settingsLayerNormal) {
      el.settingsLayerNormal.classList.toggle('active', type === 'normal');
      el.settingsLayerNormal.setAttribute('aria-checked', type === 'normal' ? 'true' : 'false');
    }
    if (el.settingsLayerSat) {
      el.settingsLayerSat.classList.toggle('active', type === 'satellite');
      el.settingsLayerSat.setAttribute('aria-checked', type === 'satellite' ? 'true' : 'false');
    }
  }

  function setBaseLayer(type) {
    const next = type === 'satellite' ? 'satellite' : 'normal';
    if (state.settings.baseLayer === next) return;
    state.settings.baseLayer = next;
    saveStoredSettings();
    updateBaseLayerUI(next);
    if (globe) globe.setBaseLayer(next);
  }

  function updateMarginUI(mode) {
    if (el.marginBtns) {
      el.marginBtns.forEach(btn => {
        const isCurrent = btn.getAttribute('data-margin') === mode;
        btn.classList.toggle('active', isCurrent);
        btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
      });
    }

    if (el.marginHintText) {
      if (mode === 'precise') {
        el.marginHintText.textContent =
          'Precies: Landen 0 km (microstaten 25 km) · Zeeën & meren 0 km · Steden, rivieren & plaatsen 50 km';
      } else {
        el.marginHintText.textContent =
          'Ruim: Landen 50 km · Zeeën & meren 100 km · Steden, rivieren & plaatsen 150 km';
      }
    }
  }

  function setMarginMode(mode) {
    const next = mode === 'precise' ? 'precise' : 'wide';
    if (state.settings.marginMode === next) return;
    state.settings.marginMode = next;
    saveStoredSettings();
    updateMarginUI(next);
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

  /* --------------------------------------------------------------------------
     Feature Filtering & Margin Rules (Issue #12)
     -------------------------------------------------------------------------- */

  function getFeatureId(f) {
    return String((f && f.properties && f.properties.id) || '');
  }

  function getFeatureCategory(f) {
    return (f && f.properties && f.properties.category) || 'land';
  }

  function matchesCategoryTier(f) {
    const cat = getFeatureCategory(f);
    const meta = CATEGORY_MAP[cat];
    if (!meta || !meta.hasTiers) return true;
    const selectedTier = (state.settings.categoryTiers && state.settings.categoryTiers[cat]) || meta.defaultTier;
    const featTier = typeof f.properties.tier === 'number' ? f.properties.tier : 1;
    return featTier <= selectedTier;
  }

  function matchesContinentFilter(f) {
    const sel = state.settings.continents;
    if (!sel || sel.length === 0 || sel.length === CONTINENTS.length) {
      return true;
    }
    if (sel.includes('_none_')) {
      return false;
    }

    const p = (f && f.properties) || {};
    if (Array.isArray(p.continents) && p.continents.length > 0) {
      return p.continents.some(c => sel.includes(c));
    }
    if (p.continent) {
      return sel.includes(p.continent);
    }
    return false;
  }

  function featureBelongsToContinent(f, continentName) {
    const p = (f && f.properties) || {};
    if (Array.isArray(p.continents) && p.continents.length > 0) {
      return p.continents.includes(continentName);
    }
    return p.continent === continentName;
  }

  function getFilteredFeatures() {
    const activeCats = new Set(state.settings.categories || ['land']);
    return state.allFeatures.filter(f => {
      const cat = getFeatureCategory(f);
      if (!activeCats.has(cat)) return false;
      if (!matchesCategoryTier(f)) return false;
      if (!matchesContinentFilter(f)) return false;
      return true;
    });
  }

  /**
   * Exact allowed Foutafstand margin (km) per category & margin mode (Issue #12).
   */
  function getAllowedMarginKm(feature, marginMode) {
    const cat = getFeatureCategory(feature);
    const p = (feature && feature.properties) || {};
    const isPrecise = marginMode === 'precise';

    if (cat === 'land') {
      if (isPrecise) {
        return p.isMicrostate ? 25 : 0;
      }
      return 50;
    }
    if (cat === 'water') {
      return isPrecise ? 0 : 100;
    }
    // stad, rivier, gebouw
    return isPrecise ? 50 : 150;
  }

  function rebuildPoolAndUI() {
    state.currentFilteredFeatures = getFilteredFeatures();
    state.questionPool = state.currentFilteredFeatures.filter(f => !state.masteredIds.has(getFeatureId(f)));

    updateProgressUI();
    updateCategoriesUI();
    updateSettingsStatsUI();
    updateContinentCheckboxesCounts();
  }

  /* --------------------------------------------------------------------------
     UI Synchronization
     -------------------------------------------------------------------------- */

  function updateProgressUI() {
    const total = state.currentFilteredFeatures.length;
    const mastered = total - state.questionPool.length;
    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

    if (el.masteredCount) el.masteredCount.textContent = mastered;
    if (el.poolTotal) el.poolTotal.textContent = total;
    if (el.progressFill) el.progressFill.style.width = pct + '%';
  }

  function updateCategoriesUI() {
    const activeCats = new Set(state.settings.categories || []);
    const countsByCat = {};
    const masteredByCat = {};

    CATEGORIES.forEach(c => {
      countsByCat[c.id] = 0;
      masteredByCat[c.id] = 0;
    });

    state.allFeatures.forEach(f => {
      const cat = getFeatureCategory(f);
      if (countsByCat[cat] === undefined) return;
      if (matchesCategoryTier(f) && matchesContinentFilter(f)) {
        countsByCat[cat]++;
        if (state.masteredIds.has(getFeatureId(f))) {
          masteredByCat[cat]++;
        }
      }
    });

    CATEGORIES.forEach(c => {
      const isEnabled = activeCats.has(c.id);
      const card = document.querySelector(`[data-category-card="${c.id}"]`);
      if (card) card.classList.toggle('active', isEnabled);

      const cb = document.querySelector(`.category-checkbox[data-category="${c.id}"]`);
      if (cb) cb.checked = isEnabled;

      const badge = document.querySelector(`[data-category-count="${c.id}"]`);
      if (badge) {
        badge.textContent = `${masteredByCat[c.id]} / ${countsByCat[c.id]}`;
        badge.title = `${masteredByCat[c.id]} van ${countsByCat[c.id]} beheerst in deze selectie`;
      }

      if (c.hasTiers) {
        const activeTier = (state.settings.categoryTiers && state.settings.categoryTiers[c.id]) || c.defaultTier;
        const tierButtons = document.querySelectorAll(`.tier-btn[data-category-tier="${c.id}"]`);
        tierButtons.forEach(btn => {
          const t = parseInt(btn.getAttribute('data-tier'), 10);
          const isCurrent = t === activeTier;
          btn.classList.toggle('active', isCurrent);
          btn.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
        });
      }
    });

    if (el.statsCategoryBreakdown) {
      el.statsCategoryBreakdown.innerHTML = '';
      CATEGORIES.forEach(c => {
        const tot = countsByCat[c.id];
        const mast = masteredByCat[c.id];
        const pct = tot > 0 ? Math.round((mast / tot) * 100) : 0;

        const row = document.createElement('div');
        row.className = 'stat-cat-row';
        row.innerHTML = `
          <span class="stat-cat-label">${c.label}</span>
          <div class="stat-cat-right">
            <div class="stat-cat-bar"><div class="stat-cat-fill" style="width: ${pct}%"></div></div>
            <span class="stat-cat-val">${mast} / ${tot}</span>
          </div>
        `;
        el.statsCategoryBreakdown.appendChild(row);
      });
    }
  }

  function updateSettingsStatsUI() {
    const totalInFilter = state.currentFilteredFeatures.length;
    const masteredInFilter = totalInFilter - state.questionPool.length;
    const pctInFilter = totalInFilter > 0 ? Math.round((masteredInFilter / totalInFilter) * 100) : 0;

    if (el.statsCurrentMastered) el.statsCurrentMastered.textContent = masteredInFilter;
    if (el.statsCurrentTotal) el.statsCurrentTotal.textContent = totalInFilter;
    if (el.statsCurrentPct) el.statsCurrentPct.textContent = pctInFilter + '%';

    if (el.statsTotalMastered) el.statsTotalMastered.textContent = state.masteredIds.size;
    if (el.statsGrandTotal) el.statsGrandTotal.textContent = state.allFeatures.length.toLocaleString('nl-NL');

    if (el.selectionCountBadge) {
      const onlyCountries = state.settings.categories.length === 1 && state.settings.categories[0] === 'land';
      const unit = onlyCountries
        ? (totalInFilter === 1 ? 'land' : 'landen')
        : (totalInFilter === 1 ? 'object' : 'objecten');
      el.selectionCountBadge.textContent = `${totalInFilter} ${unit}`;
    }
  }

  function updateContinentCheckboxesCounts() {
    if (!el.continentGrid) return;
    const activeCats = new Set(state.settings.categories || []);
    const counts = {};
    CONTINENTS.forEach(c => { counts[c] = 0; });

    state.allFeatures.forEach(f => {
      const cat = getFeatureCategory(f);
      if (!activeCats.has(cat)) return;
      if (!matchesCategoryTier(f)) return;

      CONTINENTS.forEach(cont => {
        if (featureBelongsToContinent(f, cont)) {
          counts[cont]++;
        }
      });
    });

    CONTINENTS.forEach(cont => {
      const badge = el.continentGrid.querySelector(`[data-cont-count="${cont}"]`);
      if (badge) {
        badge.textContent = `(${counts[cont]})`;
      }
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
     Settings Event Handlers
     -------------------------------------------------------------------------- */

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

  function handleCategoryToggle() {
    const checked = [];
    el.categoryCheckboxes.forEach(cb => {
      if (cb.checked) checked.push(cb.getAttribute('data-category'));
    });

    if (checked.length === 0) {
      checked.push('land');
    }

    state.settings.categories = checked;
    saveStoredSettings();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function selectAllCategories() {
    state.settings.categories = CATEGORIES.map(c => c.id);
    saveStoredSettings();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function selectCountriesOnly() {
    state.settings.categories = ['land'];
    saveStoredSettings();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  function setCategoryTier(categoryId, tierVal) {
    const meta = CATEGORY_MAP[categoryId];
    if (!meta || !meta.hasTiers) return;
    if (tierVal < 1 || tierVal > 3) return;

    if (!state.settings.categoryTiers) {
      state.settings.categoryTiers = { ...DEFAULT_CATEGORY_TIERS };
    }
    state.settings.categoryTiers[categoryId] = tierVal;
    saveStoredSettings();
    rebuildPoolAndUI();
    if (state.settings.categories.includes(categoryId)) {
      nextQuestion(true);
    }
  }

  function toggleSettings() {
    if (state.isSettingsOpen) {
      closeSettings();
    } else {
      openSettings();
    }
  }

  function openSettings() {
    state.isSettingsOpen = true;
    el.settingsPanel.hidden = false;
    el.settingsBackdrop.hidden = false;
    el.btnSettingsToggle.setAttribute('aria-expanded', 'true');
    updateCategoriesUI();
    updateSettingsStatsUI();
  }

  function closeSettings() {
    state.isSettingsOpen = false;
    el.settingsPanel.hidden = true;
    el.settingsBackdrop.hidden = true;
    el.btnSettingsToggle.setAttribute('aria-expanded', 'false');
  }

  function openResetModal() {
    state.isResetModalOpen = true;
    el.resetModal.hidden = false;
    el.resetModal.classList.add('active');
  }

  function closeResetModal() {
    state.isResetModalOpen = false;
    el.resetModal.hidden = true;
    el.resetModal.classList.remove('active');
  }

  function confirmResetProgress() {
    state.masteredIds.clear();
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
    const total = state.currentFilteredFeatures.length;
    if (el.completionMessage) {
      el.completionMessage.innerHTML = `Je hebt alle <strong>${total}</strong> objecten in deze selectie <strong>Beheerst</strong>.`;
    }
    el.completionModal.hidden = false;
    el.completionModal.classList.add('active');
  }

  function closeCompletionModal() {
    state.isCompletionModalOpen = false;
    el.completionModal.hidden = true;
    el.completionModal.classList.remove('active');
  }

  function restartSession() {
    closeCompletionModal();
    state.currentFilteredFeatures.forEach(f => {
      state.masteredIds.delete(getFeatureId(f));
    });
    saveStoredMastered();
    rebuildPoolAndUI();
    nextQuestion(true);
  }

  /* --------------------------------------------------------------------------
     Gameplay: Click -> OK -> Feedback -> Volgende
     -------------------------------------------------------------------------- */

  function handleMapClick(lngLat) {
    if (state.isSettingsOpen || state.isResetModalOpen || state.isCompletionModalOpen) return;
    if (state.isFeedbackPhase || !state.currentTarget) return;

    state.currentGok = [lngLat.lng, lngLat.lat];
    if (globe) {
      globe.setPendingGuess(state.currentGok);
    }
    el.btnOk.disabled = false;
  }

  function formatDistanceKm(km) {
    if (km < 10) {
      return `${km.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
    }
    return `${Math.round(km).toLocaleString('nl-NL')} km`;
  }

  function formatTargetDetails(feature) {
    const p = (feature && feature.properties) || {};
    const cat = getFeatureCategory(feature);

    if (cat === 'land') {
      const parts = [];
      if (p.continent) parts.push(p.continent);
      if (p.capital) parts.push(`Hoofdstad: ${p.capital}`);
      if (typeof p.areaKm2 === 'number' && p.areaKm2 > 0) {
        const areaStr = p.areaKm2 < 10
          ? p.areaKm2.toLocaleString('nl-NL', { maximumFractionDigits: 2 })
          : Math.round(p.areaKm2).toLocaleString('nl-NL');
        parts.push(`${areaStr} km²`);
      }
      return parts.join(' · ');
    }

    if (cat === 'stad') {
      const parts = [];
      if (p.continent) parts.push(p.continent);
      if (p.details) {
        parts.push(p.details);
      } else if (p.countryName) {
        parts.push(p.countryName);
      }
      return parts.join(' · ');
    }

    if (cat === 'rivier' || cat === 'water') {
      const parts = [];
      if (p.continent === 'Wereldwijd') {
        parts.push('Wereldwijd');
      } else if (Array.isArray(p.continents) && p.continents.length > 1) {
        parts.push(p.continents.join(', '));
      } else if (p.continent) {
        parts.push(p.continent);
      }
      if (p.details) parts.push(p.details);
      return parts.join(' · ');
    }

    // gebouw (Belangrijke plaatsen & gebouwen)
    const parts = [];
    if (p.countryName && p.continent) {
      parts.push(`${p.countryName} (${p.continent})`);
    } else if (p.countryName) {
      parts.push(p.countryName);
    } else if (p.continent) {
      parts.push(p.continent);
    }
    if (p.details) parts.push(p.details);
    return parts.join(' · ');
  }

  function nextQuestion(shouldResetCamera) {
    const wasFeedback = state.isFeedbackPhase;
    state.isFeedbackPhase = false;
    state.currentGok = null;

    if (globe) {
      globe.clearRound();
    }

    if (shouldResetCamera || wasFeedback) {
      resetCameraForActiveFilter();
    }

    if (el.promptSubRow) el.promptSubRow.hidden = true;
    el.feedbackBox.className = 'feedback-box';
    el.feedbackBox.style.display = 'none';

    el.btnNext.hidden = true;
    el.btnNext.style.display = 'none';
    el.btnOk.hidden = false;
    el.btnOk.style.display = 'inline-flex';
    el.btnOk.disabled = true;

    if (state.currentFilteredFeatures.length === 0) {
      state.currentTarget = null;
      el.targetName.textContent = 'Geen objecten';
      el.targetBadge.textContent = 'Filter leeg';
      el.targetDetails.textContent = 'Geen objecten gevonden voor deze selectie. Wijzig categorieën of continenten in Instellingen.';
      el.targetDetails.hidden = false;
      return;
    }

    if (state.questionPool.length === 0) {
      state.currentTarget = null;
      el.targetName.textContent = 'Selectie voltooid';
      el.targetBadge.textContent = '100% Beheerst';
      el.targetDetails.textContent = 'Alle objecten in deze selectie zijn beheerst. Open het instellingenmenu voor een nieuwe selectie.';
      el.targetDetails.hidden = false;
      if (el.promptSubRow) el.promptSubRow.hidden = false;
      showCompletionModal();
      return;
    }

    const randomIndex = Math.floor(Math.random() * state.questionPool.length);
    state.currentTarget = state.questionPool[randomIndex];

    const p = state.currentTarget.properties || {};
    const catId = getFeatureCategory(state.currentTarget);
    const catMeta = CATEGORY_MAP[catId];

    // Spoiler-free prompt before OK
    el.targetName.textContent = p.name || 'Onbekend';
    el.targetBadge.textContent = p.subcategory || (catMeta ? catMeta.badge : 'Land');
    el.targetDetails.textContent = '';
    el.targetDetails.hidden = true;
  }

  function submitGuess() {
    if (!state.currentGok || !state.currentTarget || state.isFeedbackPhase) return;

    state.isFeedbackPhase = true;

    el.btnOk.hidden = true;
    el.btnOk.style.display = 'none';
    el.btnNext.hidden = false;
    el.btnNext.style.display = 'inline-flex';

    // Reveal rich details after OK
    el.targetDetails.textContent = formatTargetDetails(state.currentTarget);
    el.targetDetails.hidden = false;

    const result = WorldGeometry.getDistanceToGeometry(state.currentGok, state.currentTarget.geometry);
    const rawDist = typeof result.rawDistanceKm === 'number' ? result.rawDistanceKm : result.distanceKm;
    const distanceKm = result.inside ? 0 : result.distanceKm;
    const marginKm = getAllowedMarginKm(state.currentTarget, state.settings.marginMode);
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
      el.feedbackBox.className = 'feedback-box success';
      if (isDirectHit) {
        el.feedbackText.textContent = 'Precies goed!';
      } else {
        el.feedbackText.textContent = `Goed! (${formatDistanceKm(distanceKm)})`;
      }

      const id = getFeatureId(state.currentTarget);
      state.masteredIds.add(id);
      saveStoredMastered();

      state.questionPool = state.questionPool.filter(f => getFeatureId(f) !== id);
      updateProgressUI();
      updateCategoriesUI();
      updateSettingsStatsUI();
    } else {
      el.feedbackBox.className = 'feedback-box incorrect';
      el.feedbackText.textContent = `Helaas, ${formatDistanceKm(distanceKm)} ernaast`;
    }

    el.feedbackBox.style.display = 'flex';
    if (el.promptSubRow) el.promptSubRow.hidden = false;
    el.btnNext.focus();
  }

  /* --------------------------------------------------------------------------
     Data Loading
     -------------------------------------------------------------------------- */

  async function loadData() {
    const basePath = typeof window.APP_BASE_PATH === 'string' ? window.APP_BASE_PATH : '../';
    try {
      const [countriesRes, citiesRes, waterRes, landmarksRes] = await Promise.all([
        fetch(`${basePath}data/world_countries.topo.json`),
        fetch(`${basePath}data/world_cities.json`),
        fetch(`${basePath}data/world_water_features.topo.json`),
        fetch(`${basePath}data/world_landmarks.json`)
      ]);

      if (!countriesRes.ok) {
        throw new Error(`Kon ${basePath}data/world_countries.topo.json niet laden`);
      }

      const [countriesTopo, citiesGeo, waterTopo, landmarksGeo] = await Promise.all([
        countriesRes.json(),
        citiesRes.ok ? citiesRes.json() : Promise.resolve({ features: [] }),
        waterRes.ok ? waterRes.json() : Promise.resolve(null),
        landmarksRes.ok ? landmarksRes.json() : Promise.resolve({ features: [] })
      ]);

      const countriesGeo = topojson.feature(countriesTopo, countriesTopo.objects.countries);

      // Immediately render countries & microstate dots on the 3D/2D globe
      if (globe) {
        globe.setCountriesSource(countriesGeo);
      }

      const countryFeatures = Array.isArray(countriesGeo.features) ? countriesGeo.features : [];
      const cityFeatures = Array.isArray(citiesGeo.features) ? citiesGeo.features : [];
      const riverFeatures = waterTopo && waterTopo.objects && waterTopo.objects.rivers
        ? topojson.feature(waterTopo, waterTopo.objects.rivers).features || []
        : [];
      const waterFeatures = waterTopo && waterTopo.objects && waterTopo.objects.waters
        ? topojson.feature(waterTopo, waterTopo.objects.waters).features || []
        : [];
      const landmarkFeatures = Array.isArray(landmarksGeo.features) ? landmarksGeo.features : [];

      state.allFeatures = countryFeatures
        .concat(cityFeatures)
        .concat(riverFeatures)
        .concat(waterFeatures)
        .concat(landmarkFeatures);

      renderContinentCheckboxes();
      rebuildPoolAndUI();
      nextQuestion(true);
    } catch (err) {
      console.error('Fout bij het laden van wereld-datasets:', err);
      el.targetName.textContent = 'Fout bij inladen';
      el.targetBadge.textContent = 'Fout';
      el.targetDetails.textContent = 'Controleer netwerkverbinding of databestanden in data/';
      el.targetDetails.hidden = false;
    }
  }

  /* --------------------------------------------------------------------------
     Event Listeners
     -------------------------------------------------------------------------- */

  function setupEventListeners() {
    el.btnOk.addEventListener('click', submitGuess);
    el.btnNext.addEventListener('click', () => nextQuestion(true));

    el.btnSettingsToggle.addEventListener('click', toggleSettings);
    el.btnSettingsClose.addEventListener('click', closeSettings);
    el.settingsBackdrop.addEventListener('click', closeSettings);

    // Projection toggles (top-right + settings)
    if (el.projGlobeBtn) el.projGlobeBtn.addEventListener('click', () => setProjection('globe'));
    if (el.projMercatorBtn) el.projMercatorBtn.addEventListener('click', () => setProjection('mercator'));
    if (el.projectionBtns) {
      el.projectionBtns.forEach(btn => {
        btn.addEventListener('click', function () {
          setProjection(this.getAttribute('data-projection'));
        });
      });
    }

    // Base layer toggles (top-right + settings)
    if (el.styleNormalBtn) el.styleNormalBtn.addEventListener('click', () => setBaseLayer('normal'));
    if (el.styleSatBtn) el.styleSatBtn.addEventListener('click', () => setBaseLayer('satellite'));
    if (el.settingsLayerNormal) el.settingsLayerNormal.addEventListener('click', () => setBaseLayer('normal'));
    if (el.settingsLayerSat) el.settingsLayerSat.addEventListener('click', () => setBaseLayer('satellite'));

    // Margin toggles
    if (el.marginBtns) {
      el.marginBtns.forEach(btn => {
        btn.addEventListener('click', function () {
          setMarginMode(this.getAttribute('data-margin'));
        });
      });
    }

    // Category checkboxes & quick actions
    if (el.categoryCheckboxes) {
      el.categoryCheckboxes.forEach(cb => {
        cb.addEventListener('change', handleCategoryToggle);
      });
    }
    if (el.btnCatAll) el.btnCatAll.addEventListener('click', selectAllCategories);
    if (el.btnCatCountriesOnly) el.btnCatCountriesOnly.addEventListener('click', selectCountriesOnly);

    // Category tier buttons
    if (el.tierBtns) {
      el.tierBtns.forEach(btn => {
        btn.addEventListener('click', function () {
          const catId = this.getAttribute('data-category-tier');
          const tierVal = parseInt(this.getAttribute('data-tier'), 10);
          setCategoryTier(catId, tierVal);
        });
      });
    }

    // Continent quick actions
    if (el.btnContAll) el.btnContAll.addEventListener('click', selectAllContinents);
    if (el.btnContClear) el.btnContClear.addEventListener('click', clearAllContinents);

    // Reset & Completion modals
    if (el.btnResetProgress) el.btnResetProgress.addEventListener('click', openResetModal);
    if (el.btnConfirmReset) el.btnConfirmReset.addEventListener('click', confirmResetProgress);
    if (el.btnCancelReset) el.btnCancelReset.addEventListener('click', closeResetModal);
    if (el.btnRestart) el.btnRestart.addEventListener('click', restartSession);
    if (el.btnOpenSettingsFromModal) {
      el.btnOpenSettingsFromModal.addEventListener('click', function () {
        closeCompletionModal();
        openSettings();
      });
    }

    // Keyboard shortcuts
    window.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      if (e.code === 'Escape') {
        if (state.isResetModalOpen) {
          closeResetModal();
        } else if (state.isCompletionModalOpen) {
          closeCompletionModal();
        } else if (state.isSettingsOpen) {
          closeSettings();
        }
        return;
      }

      if (e.code === 'Enter') {
        if (state.isResetModalOpen || state.isCompletionModalOpen || state.isSettingsOpen) return;
        e.preventDefault();
        if (state.isFeedbackPhase) {
          nextQuestion(true);
        } else if (!el.btnOk.disabled) {
          submitGuess();
        }
      } else if (e.code === 'Space') {
        if (state.isResetModalOpen || state.isCompletionModalOpen || state.isSettingsOpen) return;
        if (state.isFeedbackPhase) {
          e.preventDefault();
          nextQuestion(true);
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    state.settings = loadStoredSettings();
    state.masteredIds = loadStoredMastered();
    initGlobe();
    setupEventListeners();
    loadData();
  });
})();
