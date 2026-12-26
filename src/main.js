import {
  PRESET_REGIONS,
  findMatchingPresetRegion,
  getRegionById
} from './regions.js';
import {
  discoverAnimalsForRegion,
  discoverAnimalsForViewport,
  geocodePlace
} from './animalDiscovery.js';
import {
  MAX_ANIMALS,
  MIN_ANIMALS,
  computeTargetAnimalCount
} from './layoutSolver.js';
import {
  compactGuess,
  findPrefixMatches,
  formatAnimalLabel,
  matchAnimalGuess
} from './typingMatcher.js';
import { SoundController } from './audio.js';
import { launchConfetti } from './confetti.js';
import { MapView } from './mapView.js';
import { getReadingSentence, splitSentenceWords } from './readingSentences.js';

const elements = {
  currentRegionName: document.getElementById('current-region-name'),
  btnChangeMap: document.getElementById('btn-change-map'),
  progressCount: document.getElementById('progress-count'),
  starBar: document.getElementById('star-bar'),
  animalInput: document.getElementById('animal-input'),
  typingHint: document.getElementById('typing-hint'),
  btnSoundToggle: document.getElementById('btn-sound-toggle'),
  btnCaseToggle: document.getElementById('btn-case-toggle'),
  btnNewRound: document.getElementById('btn-new-round'),
  foundChips: document.getElementById('found-chips'),
  mapRegionTitle: document.getElementById('map-region-title'),
  mapRegionTagline: document.getElementById('map-region-tagline'),
  btnMapStyle: document.getElementById('btn-map-style'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnZoomReset: document.getElementById('btn-zoom-reset'),
  mapStatusPill: document.getElementById('map-status-pill'),
  mapStage: document.getElementById('map-stage'),
  leafletEl: document.getElementById('leaflet-map'),
  fallbackSvgEl: document.getElementById('fallback-svg-map'),
  connectorsSvgEl: document.getElementById('connectors-svg'),
  cardsLayerEl: document.getElementById('cards-layer'),
  confettiLayerEl: document.getElementById('confetti-layer'),
  loadingBanner: document.getElementById('loading-banner'),
  readingBar: document.getElementById('reading-bar'),
  readingAnimalBadge: document.getElementById('reading-animal-badge'),
  readingSentence: document.getElementById('reading-sentence'),
  btnReadSentence: document.getElementById('btn-read-sentence'),
  btnReadLabel: document.getElementById('btn-read-label'),
  mapPickerModal: document.getElementById('map-picker-modal'),
  btnCloseMapModal: document.getElementById('btn-close-map-modal'),
  placeSearchForm: document.getElementById('place-search-form'),
  placeSearchInput: document.getElementById('place-search-input'),
  placeSearchStatus: document.getElementById('place-search-status'),
  presetRegionsGrid: document.getElementById('preset-regions-grid'),
  completionModal: document.getElementById('completion-modal'),
  celebrateStars: document.getElementById('celebrate-stars'),
  completionHeading: document.getElementById('completion-heading'),
  completionSubtitle: document.getElementById('completion-subtitle'),
  btnNewAnimals: document.getElementById('btn-new-animals'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  btnChangeMapModal: document.getElementById('btn-change-map-modal')
};

const sound = new SoundController();

const state = {
  region: getRegionById('united-states'),
  animals: [],
  displayCase: 'upper',
  roundToken: 0,
  zoomToken: 0,
  isOfflineMap: false,
  mapStyle: 'street',
  readingWords: [],
  isReading: false,
  spotlightTimer: null,
  spellingAnimal: null,
  matchedNames: new Set()
};

const mapView = new MapView(
  {
    stageEl: elements.mapStage,
    leafletEl: elements.leafletEl,
    fallbackSvgEl: elements.fallbackSvgEl,
    connectorsSvgEl: elements.connectorsSvgEl,
    cardsLayerEl: elements.cardsLayerEl
  },
  {
    onCardClick(animal) {
      if (animal.matched) {
        state.spellingAnimal = null;
        showReadingSentence(animal);
        startReadingSentence({ restart: true });
      } else {
        startCardSpelling(animal);
      }
      focusInput();
    },
    onTileStatusChange(isOffline) {
      state.isOfflineMap = isOffline;
      updateMapStatusPill();
    },
    onViewChange(viewInfo) {
      handleMapViewChange(viewInfo);
    }
  }
);

function clearSpeakingHighlights() {
  const spans = elements.readingSentence?.querySelectorAll('.reading-word') || [];
  for (const span of spans) {
    span.classList.remove('is-speaking');
  }
}

function stopReadingSentence() {
  sound.stopReading();
  state.isReading = false;
  clearSpeakingHighlights();
  elements.readingBar?.classList.remove('is-reading');
  if (elements.btnReadLabel) {
    elements.btnReadLabel.textContent = 'Read to Me';
  }
}

function startReadingSentence({ restart = false } = {}) {
  if (!state.readingWords.length) return;
  if (state.isReading) {
    stopReadingSentence();
    if (!restart) return;
  }

  state.isReading = true;
  elements.readingBar?.classList.add('is-reading');
  if (elements.btnReadLabel) {
    elements.btnReadLabel.textContent = 'Stop';
  }

  sound.readSentenceWordByWord(state.readingWords, {
    onWordStart(idx) {
      clearSpeakingHighlights();
      const target = elements.readingSentence?.querySelector(
        `.reading-word[data-word-index="${idx}"]`
      );
      if (target) {
        target.classList.add('is-speaking');
      }
    },
    onComplete() {
      state.isReading = false;
      clearSpeakingHighlights();
      elements.readingBar?.classList.remove('is-reading');
      if (elements.btnReadLabel) {
        elements.btnReadLabel.textContent = 'Read to Me';
      }
    }
  });
}

function showReadingSentence(animal) {
  stopReadingSentence();
  if (state.spotlightTimer) {
    clearTimeout(state.spotlightTimer);
    state.spotlightTimer = null;
  }

  const sentence = getReadingSentence(animal, state.region);
  const words = splitSentenceWords(sentence);
  state.readingWords = words;

  if (elements.readingAnimalBadge) {
    elements.readingAnimalBadge.textContent = formatAnimalLabel(animal.name, state.displayCase);
  }

  if (elements.readingSentence) {
    elements.readingSentence.replaceChildren();
    words.forEach((word, idx) => {
      const span = document.createElement('span');
      span.className = 'reading-word';
      span.dataset.wordIndex = String(idx);
      span.style.setProperty('--word-i', String(idx));
      span.textContent = word;
      elements.readingSentence.appendChild(span);
    });
  }

  if (elements.btnReadSentence) {
    elements.btnReadSentence.disabled = words.length === 0;
  }

  if (elements.readingBar && words.length > 0) {
    elements.readingBar.classList.remove('is-spotlight');
    void elements.readingBar.offsetWidth;
    elements.readingBar.classList.add('has-sentence', 'is-spotlight');
    state.spotlightTimer = setTimeout(() => {
      state.spotlightTimer = null;
      elements.readingBar?.classList.remove('is-spotlight');
    }, 3600);
  }
}

function clearReadingSentence() {
  stopReadingSentence();
  if (state.spotlightTimer) {
    clearTimeout(state.spotlightTimer);
    state.spotlightTimer = null;
  }
  state.readingWords = [];
  elements.readingBar?.classList.remove('has-sentence', 'is-spotlight', 'is-reading');
  if (elements.readingAnimalBadge) {
    elements.readingAnimalBadge.textContent = 'Reading Practice';
  }
  if (elements.readingSentence) {
    elements.readingSentence.replaceChildren();
    const placeholder = document.createElement('span');
    placeholder.className = 'reading-placeholder';
    placeholder.textContent = 'Find an animal on the map to read a fun sentence!';
    elements.readingSentence.appendChild(placeholder);
  }
  if (elements.btnReadSentence) {
    elements.btnReadSentence.disabled = true;
  }
}

function focusInput() {
  if (!elements.mapPickerModal.hidden || !elements.completionModal.hidden) return;
  elements.animalInput?.focus();
}

function setHint(text, mode = '') {
  state.spellingAnimal = null;
  elements.typingHint.textContent = text;
  elements.typingHint.className = 'typing-hint';
  if (mode) {
    elements.typingHint.classList.add(mode);
  }
}

function clearSpellingHighlights() {
  const spans = elements.typingHint?.querySelectorAll('.spell-letter') || [];
  for (const span of spans) {
    span.classList.remove('is-speaking');
  }
}

function renderSpellingHint(animal) {
  state.spellingAnimal = animal;
  elements.typingHint.className = 'typing-hint is-spelling';
  elements.typingHint.replaceChildren();

  const prefix = document.createElement('span');
  prefix.className = 'spell-prefix';
  prefix.textContent = `${formatAnimalLabel(animal.name, state.displayCase)}: `;
  elements.typingHint.appendChild(prefix);

  const words = String(animal.name || '')
    .trim()
    .split(/[\s-]+/)
    .map((part) => part.replace(/[^A-Za-z]/g, ''))
    .filter(Boolean);

  let letterIndex = 0;
  words.forEach((word, wordIdx) => {
    if (wordIdx > 0) {
      elements.typingHint.appendChild(document.createTextNode('  '));
    }
    const wordSpan = document.createElement('span');
    wordSpan.className = 'spell-word';

    for (let i = 0; i < word.length; i += 1) {
      if (i > 0) {
        const dash = document.createElement('span');
        dash.className = 'spell-dash';
        dash.setAttribute('aria-hidden', 'true');
        dash.textContent = '-';
        wordSpan.appendChild(dash);
      }

      const letterSpan = document.createElement('span');
      letterSpan.className = 'spell-letter';
      letterSpan.dataset.letterIndex = String(letterIndex);
      letterSpan.textContent =
        state.displayCase === 'lower' ? word[i].toLowerCase() : word[i].toUpperCase();
      wordSpan.appendChild(letterSpan);
      letterIndex += 1;
    }

    elements.typingHint.appendChild(wordSpan);
  });
}

function startCardSpelling(animal) {
  stopReadingSentence();
  renderSpellingHint(animal);
  sound.speakWordWithSpelling(animal.name, {
    onStepStart(step) {
      clearSpellingHighlights();
      if (step.kind === 'letter') {
        const target = elements.typingHint?.querySelector(
          `.spell-letter[data-letter-index="${step.letterIndex}"]`
        );
        if (target) {
          target.classList.add('is-speaking');
        }
      }
    },
    onComplete() {
      clearSpellingHighlights();
    }
  });
}

function updateMapStatusPill() {
  const count = state.animals.length;
  if (count === 0) {
    elements.mapStatusPill.textContent = 'Finding animals...';
    return;
  }
  elements.mapStatusPill.textContent = state.isOfflineMap
    ? `${count} animals (Storybook Atlas)`
    : `${count} animals ready`;
}

function renderProgress() {
  const total = state.animals.length || MIN_ANIMALS;
  const matched = state.animals.filter((a) => a.matched).length;
  elements.progressCount.textContent = `${matched} / ${total}`;

  elements.starBar.classList.toggle('is-many', total > MIN_ANIMALS);
  elements.starBar.replaceChildren();
  for (let i = 0; i < total; i += 1) {
    const star = document.createElement('span');
    star.className = i < matched ? 'star-pip is-lit' : 'star-pip';
    star.textContent = '★';
    star.setAttribute('aria-hidden', 'true');
    elements.starBar.appendChild(star);
  }

  const foundAnimals = state.animals.filter((a) => a.matched);
  elements.foundChips.replaceChildren();
  if (foundAnimals.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'found-empty';
    empty.textContent = 'Type a name to collect your first star!';
    elements.foundChips.appendChild(empty);
    return;
  }

  for (const animal of foundAnimals) {
    const chip = document.createElement('span');
    chip.className = 'found-chip';
    chip.textContent = `★ ${formatAnimalLabel(animal.name, state.displayCase)}`;
    elements.foundChips.appendChild(chip);
  }
}

function renderRegionPicker() {
  elements.presetRegionsGrid.replaceChildren();
  for (const region of PRESET_REGIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'region-option-btn';
    btn.dataset.regionId = region.id;
    if (region.id === state.region.id) {
      btn.classList.add('is-active');
    }

    const badge = document.createElement('span');
    badge.className = 'region-badge-pill';
    badge.style.backgroundColor = region.color;
    badge.textContent = region.badge;

    const name = document.createElement('span');
    name.className = 'region-option-name';
    name.textContent = region.name;

    const tagline = document.createElement('span');
    tagline.className = 'region-option-tagline';
    tagline.textContent = region.tagline;

    btn.appendChild(badge);
    btn.appendChild(name);
    btn.appendChild(tagline);

    btn.addEventListener('click', () => {
      closeMapPicker();
      loadRegion(region);
    });

    elements.presetRegionsGrid.appendChild(btn);
  }
}

function openMapPicker() {
  renderRegionPicker();
  elements.placeSearchStatus.textContent = '';
  elements.mapPickerModal.hidden = false;
  elements.placeSearchInput.focus();
}

function closeMapPicker() {
  elements.mapPickerModal.hidden = true;
  focusInput();
}

function openCompletionModal() {
  const total = state.animals.length || MIN_ANIMALS;
  if (elements.celebrateStars) {
    elements.celebrateStars.textContent = '★'.repeat(total);
  }
  if (elements.completionHeading) {
    elements.completionHeading.textContent = `Amazing! You Found All ${total}!`;
  }
  elements.completionSubtitle.textContent = `Great typing on ${state.region.name}!`;
  elements.completionModal.hidden = false;
  launchConfetti(elements.confettiLayerEl, { count: 42, originX: 50, originY: 45 });
  sound.playCelebrationFanfare();
}

function closeCompletionModal() {
  elements.completionModal.hidden = true;
}

async function handleMapViewChange({ changeType, zoomDelta, visibleBounds, stageWidth, stageHeight }) {
  if (state.animals.length === 0) return;
  if (!elements.completionModal.hidden || !elements.mapPickerModal.hidden) return;

  const roundAtStart = state.roundToken;
  const zoomAtStart = ++state.zoomToken;
  const targetCount = computeTargetAnimalCount({
    stageWidth,
    stageHeight,
    regionBounds: visibleBounds,
    zoomDelta
  });

  const preferredRegionId = state.region?.isCustom ? null : state.region?.id;
  const result = await discoverAnimalsForViewport(visibleBounds, {
    preferredRegionId,
    count: targetCount
  });

  if (
    roundAtStart !== state.roundToken ||
    zoomAtStart !== state.zoomToken ||
    !elements.completionModal.hidden ||
    !elements.mapPickerModal.hidden
  ) {
    return;
  }

  const [[south, west], [north, east]] = visibleBounds;
  const inBoundsMatched = state.animals.filter(
    (a) =>
      a.matched &&
      a.lat >= south &&
      a.lat <= north &&
      a.lng >= west &&
      a.lng <= east
  );

  const nextMap = new Map();
  for (const animal of result.animals) {
    const key = compactGuess(animal.name);
    if (!key || nextMap.has(key)) continue;
    nextMap.set(key, {
      ...animal,
      matched: state.matchedNames.has(key)
    });
  }

  for (const matchedAnimal of inBoundsMatched) {
    const key = compactGuess(matchedAnimal.name);
    if (nextMap.has(key)) continue;
    if (nextMap.size >= MAX_ANIMALS) {
      const entries = Array.from(nextMap.entries()).reverse();
      const dropCandidate = entries.find(([, val]) => !val.matched);
      if (dropCandidate) {
        nextMap.delete(dropCandidate[0]);
      } else {
        break;
      }
    }
    nextMap.set(key, { ...matchedAnimal, matched: true });
  }

  state.animals = Array.from(nextMap.values()).slice(0, MAX_ANIMALS);
  mapView.renderAnimals(state.animals);
  if (elements.animalInput.value.trim()) {
    const prefixMatches = findPrefixMatches(elements.animalInput.value, state.animals);
    mapView.updateCardStates(state.animals, new Set(prefixMatches.map((a) => a.id)));
  }
  renderProgress();
  updateMapStatusPill();

  if (!elements.animalInput.value.trim() && !state.spellingAnimal) {
    const total = state.animals.length;
    if (changeType === 'zoom-in') {
      setHint(`Zoomed in! Showing ${total} animals in this view.`, 'is-match-preview');
    } else if (changeType === 'zoom-out') {
      setHint(`Zoomed out! Showing ${total} animals on the map.`, 'is-match-preview');
    } else if (changeType === 'pan') {
      setHint(`Moved map! Showing ${total} animals in this area.`, 'is-match-preview');
    } else if (changeType === 'reset') {
      setHint(`Reset map view! Showing ${total} animals.`, 'is-match-preview');
    }
  }
}

async function loadRegion(region, options = {}) {
  const token = ++state.roundToken;
  state.zoomToken += 1;
  state.matchedNames.clear();
  state.region = region;
  closeCompletionModal();
  clearReadingSentence();

  elements.currentRegionName.textContent = region.name;
  elements.mapRegionTitle.textContent = region.name;
  elements.mapRegionTagline.textContent = region.tagline;
  elements.loadingBanner.hidden = false;
  elements.animalInput.value = '';
  setHint('Look at a picture on the map and type its English name!');

  mapView.setRegion(region);

  const stageRect = elements.mapStage?.getBoundingClientRect();
  const targetCount = computeTargetAnimalCount({
    stageWidth: stageRect?.width || 900,
    stageHeight: stageRect?.height || 560,
    regionBounds: region.bounds,
    zoomDelta: 0
  });

  const avoidNames = options.avoidNames || [];
  const result = await discoverAnimalsForRegion(region, {
    avoidNames,
    count: targetCount
  });
  if (token !== state.roundToken) return;

  state.animals = result.animals.map((animal) => ({ ...animal, matched: false }));
  elements.loadingBanner.hidden = true;

  mapView.renderAnimals(state.animals);
  renderProgress();
  updateMapStatusPill();
  focusInput();
}

function resetCurrentRound() {
  state.zoomToken += 1;
  state.matchedNames.clear();
  closeCompletionModal();
  clearReadingSentence();
  state.animals = state.animals.map((animal) => ({ ...animal, matched: false }));
  elements.animalInput.value = '';
  mapView.updateCardStates(state.animals, new Set());
  renderProgress();
  setHint('Fresh round! Type an animal name from the map.');
  focusInput();
}

function handleAnimalMatch(matchedAnimal) {
  matchedAnimal.matched = true;
  state.matchedNames.add(compactGuess(matchedAnimal.name));
  elements.animalInput.value = '';

  const coords = mapView.celebrateCard(matchedAnimal.id);
  mapView.updateCardStates(state.animals, new Set());
  renderProgress();

  launchConfetti(elements.confettiLayerEl, {
    count: 22,
    originX: coords?.xPct ?? 50,
    originY: coords?.yPct ?? 50
  });
  sound.playMatchChime();
  showReadingSentence(matchedAnimal);
  sound.speakWord(matchedAnimal.name);

  const label = formatAnimalLabel(matchedAnimal.name, state.displayCase);
  const doneCount = state.animals.filter((a) => a.matched).length;

  if (doneCount >= state.animals.length) {
    setHint(`Yay! You found ${label} — all ${state.animals.length} stars!`, 'is-positive');
    openCompletionModal();
  } else {
    setHint(
      `Awesome! You found ${label}! Press Enter to read! (${doneCount} / ${state.animals.length})`,
      'is-positive'
    );
    focusInput();
  }
}

function handleTypingInput() {
  const raw = elements.animalInput.value;
  if (!raw.trim()) {
    mapView.updateCardStates(state.animals, new Set());
    setHint('Look at a picture on the map and type its English name!');
    return;
  }

  const exact = matchAnimalGuess(raw, state.animals);
  if (exact.status === 'matched') {
    handleAnimalMatch(exact.animal);
    return;
  }

  const prefixMatches = findPrefixMatches(raw, state.animals);
  const highlightIds = new Set(prefixMatches.map((a) => a.id));
  mapView.updateCardStates(state.animals, highlightIds);

  if (prefixMatches.length === 1) {
    const preview = formatAnimalLabel(prefixMatches[0].name, state.displayCase);
    setHint(`Almost there: ${preview}`, 'is-match-preview');
  } else if (prefixMatches.length > 1) {
    setHint(`${prefixMatches.length} animals start with "${raw.trim()}"`, 'is-match-preview');
  } else if (exact.status === 'already-matched') {
    setHint('Already found! Try another animal on the map.');
  } else {
    setHint('Keep typing! Check the spelling under the picture.');
  }
}

function handleTypingKeydown(event) {
  if (event.key !== 'Enter') return;
  event.preventDefault();

  const raw = elements.animalInput.value;
  if (!raw.trim()) {
    if (
      state.readingWords.length > 0 &&
      elements.mapPickerModal.hidden &&
      elements.completionModal.hidden
    ) {
      startReadingSentence({ restart: true });
      focusInput();
    }
    return;
  }

  const exact = matchAnimalGuess(raw, state.animals);
  if (exact.status === 'matched') {
    handleAnimalMatch(exact.animal);
    return;
  }

  if (exact.status === 'already-matched') {
    setHint('Already found! Try another animal on the map.');
    elements.animalInput.value = '';
    mapView.updateCardStates(state.animals, new Set());
    focusInput();
    return;
  }

  elements.animalInput.classList.remove('is-shake');
  void elements.animalInput.offsetWidth;
  elements.animalInput.classList.add('is-shake');
  setHint('Not quite! Check the letters below a picture.');
  focusInput();
}

async function handlePlaceSearch(event) {
  event.preventDefault();
  const query = elements.placeSearchInput.value.trim();
  if (!query) {
    elements.placeSearchStatus.textContent = 'Type a city, country, or region name.';
    return;
  }

  const matchedPreset = findMatchingPresetRegion(query);
  if (matchedPreset) {
    elements.placeSearchInput.value = '';
    closeMapPicker();
    loadRegion(matchedPreset);
    return;
  }

  elements.placeSearchStatus.textContent = `Searching for "${query}"...`;
  const customRegion = await geocodePlace(query);
  if (!customRegion) {
    elements.placeSearchStatus.textContent =
      'Could not find that place right now. Try another name or pick a preset map!';
    return;
  }

  elements.placeSearchInput.value = '';
  closeMapPicker();
  loadRegion(customRegion);
}

function wireEvents() {
  elements.animalInput.addEventListener('input', handleTypingInput);
  elements.animalInput.addEventListener('keydown', handleTypingKeydown);

  elements.btnSoundToggle.addEventListener('click', () => {
    const next = !sound.isEnabled();
    sound.setEnabled(next);
    elements.btnSoundToggle.setAttribute('aria-pressed', String(next));
    elements.btnSoundToggle.textContent = next ? 'Sound: ON' : 'Sound: OFF';
    if (next) {
      sound.playMatchChime();
    }
    focusInput();
  });

  elements.btnCaseToggle.addEventListener('click', () => {
    state.displayCase = state.displayCase === 'upper' ? 'lower' : 'upper';
    const isUpper = state.displayCase === 'upper';
    elements.btnCaseToggle.setAttribute('aria-pressed', String(isUpper));
    elements.btnCaseToggle.textContent = isUpper ? 'ABC / abc: ABC' : 'ABC / abc: abc';
    mapView.setDisplayCase(state.displayCase);
    if (state.spellingAnimal) {
      const activeIdx = elements.typingHint?.querySelector('.spell-letter.is-speaking')?.dataset.letterIndex;
      renderSpellingHint(state.spellingAnimal);
      if (activeIdx !== undefined) {
        elements.typingHint
          ?.querySelector(`.spell-letter[data-letter-index="${activeIdx}"]`)
          ?.classList.add('is-speaking');
      }
    }
    renderProgress();
    focusInput();
  });

  elements.btnChangeMap.addEventListener('click', openMapPicker);
  elements.btnCloseMapModal.addEventListener('click', closeMapPicker);
  elements.mapPickerModal.addEventListener('click', (event) => {
    if (event.target === elements.mapPickerModal) {
      closeMapPicker();
    }
  });

  elements.placeSearchForm.addEventListener('submit', handlePlaceSearch);

  elements.btnNewRound.addEventListener('click', () => {
    const avoidNames = state.animals.map((a) => a.name);
    loadRegion(state.region, { avoidNames });
  });

  elements.btnNewAnimals.addEventListener('click', () => {
    const avoidNames = state.animals.map((a) => a.name);
    loadRegion(state.region, { avoidNames });
  });

  elements.btnPlayAgain.addEventListener('click', resetCurrentRound);

  elements.btnChangeMapModal.addEventListener('click', () => {
    closeCompletionModal();
    openMapPicker();
  });

  elements.btnMapStyle?.addEventListener('click', () => {
    const nextStyle = state.mapStyle === 'street' ? 'atlas' : 'street';
    state.mapStyle = mapView.setMapStyle(nextStyle);
    elements.btnMapStyle.dataset.mapStyle = state.mapStyle;
    elements.btnMapStyle.textContent =
      state.mapStyle === 'street' ? 'Map: Street / Atlas' : 'Map: Atlas / Street';
    focusInput();
  });

  elements.btnZoomIn?.addEventListener('click', () => {
    mapView.zoomIn();
    focusInput();
  });

  elements.btnZoomOut?.addEventListener('click', () => {
    mapView.zoomOut();
    focusInput();
  });

  elements.btnZoomReset?.addEventListener('click', () => {
    mapView.resetView();
    focusInput();
  });

  document.addEventListener('keydown', (event) => {
    if (
      !elements.mapPickerModal.hidden ||
      !elements.completionModal.hidden ||
      document.activeElement === elements.placeSearchInput
    ) {
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      mapView.panHorizontal(-1);
      focusInput();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      mapView.panHorizontal(1);
      focusInput();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      mapView.zoomIn();
      focusInput();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      mapView.zoomOut();
      focusInput();
    }
  });

  elements.btnReadSentence?.addEventListener('click', () => {
    startReadingSentence();
    focusInput();
  });

  elements.readingSentence?.addEventListener('click', () => {
    if (!state.readingWords.length) return;
    startReadingSentence();
    focusInput();
  });

  elements.readingSentence?.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && state.readingWords.length) {
      event.preventDefault();
      startReadingSentence();
    }
  });

  let rafPending = false;
  const scheduleRelayout = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      mapView.relayout();
    });
  };

  window.addEventListener('resize', scheduleRelayout);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(scheduleRelayout);
    observer.observe(elements.mapStage);
  }
}

wireEvents();
loadRegion(state.region);
