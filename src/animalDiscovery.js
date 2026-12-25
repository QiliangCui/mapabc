import { getBackupAnimalsForRegion, getBackupAnimalsNearBounds } from './animalsData.js';
import { normalizeGuess, compactGuess } from './typingMatcher.js';

const BLOCKED_NAME_TERMS = new Set([
  'hybrid',
  'unknown',
  'unidentified',
  'complex',
  'group',
  'subspecies',
  'parasite',
  'larva'
]);

export function isSafeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isKidFriendlyName(name) {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.length > 16) return false;
  if (!/^[A-Za-z]+(?:[ -][A-Za-z]+){0,1}$/.test(trimmed)) return false;

  const words = trimmed.toLowerCase().split(/[ -]+/);
  return words.every((word) => word.length >= 2 && !BLOCKED_NAME_TERMS.has(word));
}

function mapIconicTaxonToCategory(iconicTaxon) {
  switch (String(iconicTaxon || '').toLowerCase()) {
    case 'aves':
      return 'bird';
    case 'reptilia':
    case 'amphibia':
      return 'reptile';
    case 'actinopterygii':
    case 'mollusca':
      return 'sea';
    default:
      return 'mammal';
  }
}

function extractWikiTitle(wikipediaUrl) {
  if (!isSafeHttpsUrl(wikipediaUrl)) return '';
  try {
    const url = new URL(wikipediaUrl);
    if (!url.hostname.endsWith('wikipedia.org')) return '';
    const idx = url.pathname.indexOf('/wiki/');
    if (idx === -1) return '';
    return url.pathname.slice(idx + 6);
  } catch {
    return '';
  }
}

export function isDolphinAnimal(animal) {
  return Boolean(/\bdolphin\b/i.test(String(animal?.name || '')) && !animal?.isBorrowedFallback);
}

export function compareByPopularity(a, b) {
  const dolphinDiff = Number(isDolphinAnimal(b)) - Number(isDolphinAnimal(a));
  if (dolphinDiff !== 0) return dolphinDiff;
  const popDiff = (Number(b?.popularity) || 0) - (Number(a?.popularity) || 0);
  if (popDiff !== 0) return popDiff;
  const obsDiff = (Number(b?.observationCount) || 0) - (Number(a?.observationCount) || 0);
  if (obsDiff !== 0) return obsDiff;
  return String(a?.name || '').localeCompare(String(b?.name || ''));
}

export function sortAnimalsByPopularity(animals) {
  return [...(animals || [])].sort(compareByPopularity);
}

export function normalizeInatResponse(payload, habitatAnchors = []) {
  const results = Array.isArray(payload?.results) ? payload.results : [];
  const normalized = [];
  const seen = new Set();

  for (const item of results) {
    const taxon = item?.taxon;
    if (!taxon) continue;

    const rawName = String(taxon.preferred_common_name || '').trim();
    if (!isKidFriendlyName(rawName)) continue;

    const key = compactGuess(rawName);
    if (!key || seen.has(key)) continue;

    const photoCandidate =
      taxon.default_photo?.medium_url || taxon.default_photo?.square_url || '';
    const photoUrl = isSafeHttpsUrl(photoCandidate) ? photoCandidate : '';
    if (!photoUrl) continue;

    seen.add(key);

    const anchor =
      habitatAnchors.length > 0
        ? habitatAnchors[normalized.length % habitatAnchors.length]
        : { lat: 0, lng: 0 };

    const titleCaseName = rawName
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    const observationCount = Math.max(0, Number(item?.count) || 0);
    const globalObservationCount = Math.max(0, Number(taxon?.observations_count) || 0);
    const popularity =
      observationCount > 0 ? observationCount : Math.round(globalObservationCount * 0.1);

    normalized.push({
      id: `inat-${taxon.id || key}`,
      name: titleCaseName,
      category: mapIconicTaxonToCategory(taxon.iconic_taxon_name),
      wikiTitle: extractWikiTitle(taxon.wikipedia_url),
      photoUrl,
      lat: anchor.lat,
      lng: anchor.lng,
      observationCount,
      popularity,
      source: 'inaturalist'
    });
  }

  return sortAnimalsByPopularity(normalized);
}

export function normalizeWikiSummary(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const thumb = payload.thumbnail?.source || payload.originalimage?.source || '';
  const photoUrl = isSafeHttpsUrl(thumb) ? thumb : '';
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  if (!photoUrl && !title) return null;
  return { title, photoUrl };
}

export function normalizeNominatimResult(results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const first = results[0];
  const lat = Number(first?.lat);
  const lng = Number(first?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  let bounds;
  if (Array.isArray(first?.boundingbox) && first.boundingbox.length === 4) {
    const south = Number(first.boundingbox[0]);
    const north = Number(first.boundingbox[1]);
    const west = Number(first.boundingbox[2]);
    const east = Number(first.boundingbox[3]);
    if (
      Number.isFinite(south) &&
      Number.isFinite(north) &&
      Number.isFinite(west) &&
      Number.isFinite(east)
    ) {
      // Ensure minimum readable span for city-scale places.
      const latPad = Math.max(0, 2.5 - (north - south)) / 2;
      const lngPad = Math.max(0, 3.5 - (east - west)) / 2;
      bounds = [
        [Math.max(-82, south - latPad), Math.max(-175, west - lngPad)],
        [Math.min(82, north + latPad), Math.min(175, east + lngPad)]
      ];
    }
  }
  if (!bounds) {
    bounds = [
      [Math.max(-82, lat - 4), Math.max(-175, lng - 6)],
      [Math.min(82, lat + 4), Math.min(175, lng + 6)]
    ];
  }

  const displayName = String(first.display_name || first.name || 'Custom Place')
    .split(',')[0]
    .trim();

  const geojson =
    first?.geojson &&
    (first.geojson.type === 'Polygon' || first.geojson.type === 'MultiPolygon') &&
    Array.isArray(first.geojson.coordinates)
      ? first.geojson
      : null;

  return {
    id: `custom-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'place'}`,
    name: displayName || 'Custom Place',
    badge: 'MAP',
    color: '#0EA5E9',
    tagline: 'Custom explorer map',
    bounds,
    center: [lat, lng],
    zoom: 5,
    geojson,
    isCustom: true
  };
}

export function selectRoundAnimals({
  liveAnimals = [],
  backupAnimals = [],
  avoidNames = [],
  count = 10
}) {
  const avoidSet = new Set(avoidNames.map((n) => compactGuess(n)));
  const byKey = new Map();

  for (const animal of backupAnimals) {
    const key = compactGuess(animal.name);
    if (!key) continue;
    if (!byKey.has(key)) {
      byKey.set(key, {
        ...animal,
        observationCount: Number(animal.observationCount) || 0,
        popularity: Number(animal.popularity) || 0,
        matched: false
      });
    }
  }

  for (const animal of liveAnimals) {
    const key = compactGuess(animal.name);
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...animal,
        observationCount: Number(animal.observationCount) || 0,
        popularity: Number(animal.popularity) || 0,
        matched: false
      });
    } else {
      byKey.set(key, {
        ...existing,
        photoUrl: animal.photoUrl || existing.photoUrl,
        wikiTitle: existing.wikiTitle || animal.wikiTitle,
        observationCount: Math.max(
          Number(existing.observationCount) || 0,
          Number(animal.observationCount) || 0
        ),
        popularity: Math.max(
          Number(existing.popularity) || 0,
          Number(animal.popularity) || 0
        ),
        isBorrowedFallback: Boolean(existing.isBorrowedFallback && animal.isBorrowedFallback),
        source: animal.photoUrl ? animal.source || existing.source : existing.source
      });
    }
  }

  const allCandidates = Array.from(byKey.values());
  const freshPool = sortAnimalsByPopularity(
    allCandidates.filter((a) => !avoidSet.has(compactGuess(a.name)))
  );
  const fallbackPool = sortAnimalsByPopularity(
    allCandidates.filter((a) => avoidSet.has(compactGuess(a.name)))
  );

  return [...freshPool, ...fallbackPool].slice(0, count);
}

async function fetchJsonWithTimeout(url, timeoutMs, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) {
      return null;
    }
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchInatSpecies(bounds, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs ?? 2400;
  const habitatAnchors = options.habitatAnchors || [];

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return [];
  }

  const [[south, west], [north, east]] = bounds;
  const perPage = Number(options.perPage) || 60;
  const params = new URLSearchParams({
    verifiable: 'true',
    quality_grade: 'research',
    iconic_taxa: 'Mammalia,Aves,Reptilia,Amphibia',
    per_page: String(perPage),
    locale: 'en',
    swlat: String(south),
    swlng: String(west),
    nelat: String(north),
    nelng: String(east)
  });

  const url = `https://api.inaturalist.org/v1/observations/species_counts?${params.toString()}`;
  const json = await fetchJsonWithTimeout(url, timeoutMs, fetchImpl);
  return normalizeInatResponse(json, habitatAnchors);
}

export async function fetchWikiSummary(wikiTitle, options = {}) {
  if (!wikiTitle) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs ?? 1800;
  let decoded = wikiTitle;
  try {
    decoded = decodeURIComponent(wikiTitle);
  } catch {
    decoded = wikiTitle;
  }
  const safeTitle = encodeURIComponent(decoded);
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${safeTitle}`;
  const json = await fetchJsonWithTimeout(url, timeoutMs, fetchImpl);
  return normalizeWikiSummary(json);
}

export async function geocodePlace(query, options = {}) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return null;
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs ?? 4000;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&polygon_geojson=1&polygon_threshold=0.02&q=${encodeURIComponent(
    trimmed
  )}`;
  const json = await fetchJsonWithTimeout(url, timeoutMs, fetchImpl);
  return normalizeNominatimResult(json);
}

export async function discoverAnimalsForRegion(region, options = {}) {
  const avoidNames = options.avoidNames || [];
  const count = options.count ?? 10;
  const backupAnimals = region.isCustom
    ? getBackupAnimalsNearBounds(region.bounds)
    : getBackupAnimalsForRegion(region.id);

  let liveAnimals = [];
  if (!options.offlineOnly) {
    liveAnimals = await fetchInatSpecies(region.bounds, {
      fetchImpl: options.fetchImpl,
      timeoutMs: options.inatTimeoutMs ?? 2200,
      habitatAnchors: backupAnimals
    });
  }

  const selected = selectRoundAnimals({
    liveAnimals,
    backupAnimals,
    avoidNames,
    count,
    rng: options.rng
  });

  // Enrich any backup animals that lack a live photo with Wikipedia REST thumbnails in parallel.
  if (!options.offlineOnly && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    const enrichTasks = selected.map(async (animal) => {
      if (animal.photoUrl || !animal.wikiTitle) return animal;
      const summary = await fetchWikiSummary(animal.wikiTitle, {
        fetchImpl: options.fetchImpl,
        timeoutMs: options.wikiTimeoutMs ?? 1800
      });
      if (summary?.photoUrl) {
        return { ...animal, photoUrl: summary.photoUrl };
      }
      return animal;
    });
    const enriched = await Promise.all(enrichTasks);
    return {
      animals: enriched,
      usedLiveApi: liveAnimals.length > 0 || enriched.some((a) => Boolean(a.photoUrl))
    };
  }

  return {
    animals: selected,
    usedLiveApi: false
  };
}

export async function discoverMoreAnimalsForBounds(bounds, options = {}) {
  const existingAnimals = Array.isArray(options.existingAnimals) ? options.existingAnimals : [];
  const count = Math.max(0, Number(options.count) || 0);
  if (count === 0 || !Array.isArray(bounds) || bounds.length !== 2) {
    return [];
  }

  const existingKeys = new Set(existingAnimals.map((a) => compactGuess(a.name)));
  const hasPresetRegion = Boolean(options.region && !options.region.isCustom);
  const regionBackup = hasPresetRegion
    ? getBackupAnimalsForRegion(options.region.id)
    : [];

  const backupMap = new Map();
  for (const animal of regionBackup) {
    const key = compactGuess(animal.name);
    if (!key || existingKeys.has(key) || backupMap.has(key)) continue;
    backupMap.set(key, animal);
  }

  let nearBackup = [];
  if (!hasPresetRegion || backupMap.size < count) {
    nearBackup = getBackupAnimalsNearBounds(bounds);
    for (const animal of nearBackup) {
      const key = compactGuess(animal.name);
      if (!key || existingKeys.has(key) || backupMap.has(key)) continue;
      backupMap.set(key, animal);
    }
  }
  const unusedBackup = Array.from(backupMap.values());

  let unusedLive = [];
  if (!options.offlineOnly) {
    const anchors =
      unusedBackup.length > 0
        ? unusedBackup
        : nearBackup.length > 0
          ? nearBackup
          : getBackupAnimalsNearBounds(bounds);
    const live = await fetchInatSpecies(bounds, {
      fetchImpl: options.fetchImpl,
      timeoutMs: options.inatTimeoutMs ?? 2200,
      perPage: 60,
      habitatAnchors: anchors
    });
    unusedLive = live.filter((a) => !existingKeys.has(compactGuess(a.name)));
  }

  const selected = selectRoundAnimals({
    liveAnimals: unusedLive,
    backupAnimals: unusedBackup,
    avoidNames: existingAnimals.map((a) => a.name),
    count,
    rng: options.rng
  }).filter((a) => !existingKeys.has(compactGuess(a.name)));

  if (!options.offlineOnly && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    return Promise.all(
      selected.map(async (animal) => {
        if (animal.photoUrl || !animal.wikiTitle) return animal;
        const summary = await fetchWikiSummary(animal.wikiTitle, {
          fetchImpl: options.fetchImpl,
          timeoutMs: options.wikiTimeoutMs ?? 1800
        });
        return summary?.photoUrl ? { ...animal, photoUrl: summary.photoUrl } : animal;
      })
    );
  }

  return selected;
}
