import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PRESET_REGIONS,
  findMatchingPresetRegion,
  getRegionById,
  projectLatLngToViewport
} from '../src/regions.js';
import {
  compareByPopularity,
  discoverAnimalsForRegion,
  discoverAnimalsForViewport,
  discoverMoreAnimalsForBounds,
  fetchWikiSummary,
  geocodePlace,
  isDolphinAnimal,
  isKidFriendlyName,
  isMontessoriAnimal,
  normalizeInatResponse,
  normalizeNominatimResult,
  normalizeWikiSummary,
  selectRoundAnimals,
  sortAnimalsByPopularity
} from '../src/animalDiscovery.js';
import {
  REGION_ANIMALS,
  getBackupAnimalsForRegion,
  getBackupAnimalsInBounds,
  getBackupAnimalsNearBounds
} from '../src/animalsData.js';
import {
  MAX_ANIMALS,
  MIN_ANIMALS,
  computeMaxNonOverlapSlots,
  computeTargetAnimalCount,
  getCardDimensionsForCount,
  hasAnyOverlap,
  solveCardLayout
} from '../src/layoutSolver.js';
import {
  compactGuess,
  findPrefixMatches,
  formatAnimalLabel,
  matchAnimalGuess,
  normalizeGuess
} from '../src/typingMatcher.js';
import { createAnimalStickerDataUri, createAnimalStickerSvg } from '../src/stickers.js';
import { MAP_TILE_PROVIDERS } from '../src/mapView.js';
import {
  SoundController,
  buildSpellingSteps,
  formatSpelledName
} from '../src/audio.js';
import {
  ANIMAL_SENTENCES,
  getReadingSentence,
  splitSentenceWords
} from '../src/readingSentences.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

test('all 17 preset regions (including Florida, Washington, Amazon Forest) have >= 20 animals inside bounds', () => {
  assert.equal(PRESET_REGIONS.length, 17);
  assert.equal(PRESET_REGIONS[0].id, 'united-states');
  assert.equal(PRESET_REGIONS[1].id, 'florida');
  assert.equal(PRESET_REGIONS[2].id, 'washington');
  assert.equal(PRESET_REGIONS[3].id, 'amazon-forest');

  for (const region of PRESET_REGIONS) {
    const pool = getBackupAnimalsForRegion(region.id);
    assert.ok(pool.length >= 22, `${region.id} has only ${pool.length} animals (expected >= 22)`);

    const categories = new Set();
    const [[south, west], [north, east]] = region.bounds;
    for (const animal of pool) {
      assert.ok(animal.id && typeof animal.id === 'string');
      assert.ok(animal.name.length <= 28, `Name too long in ${region.id}: ${animal.name}`);
      assert.ok(isKidFriendlyName(animal.name), `Bad name: ${animal.name}`);
      assert.ok(animal.wikiTitle && typeof animal.wikiTitle === 'string', `Missing wikiTitle: ${animal.name}`);
      assert.ok(animal.lat >= south && animal.lat <= north, `${animal.name} lat out of bounds in ${region.id}`);
      assert.ok(animal.lng >= west && animal.lng <= east, `${animal.name} lng out of bounds in ${region.id}`);
      categories.add(animal.category);
    }
    assert.ok(categories.size >= 2, `${region.id} should span >= 2 animal categories`);
  }

  assert.ok(PRESET_REGIONS[1].boundaryPolygon.length >= 20);
  assert.ok(PRESET_REGIONS[2].boundaryPolygon.length >= 18);
  assert.ok(PRESET_REGIONS[3].boundaryPolygon.length >= 12);
  assert.equal(getRegionById('nonexistent-id').id, 'united-states');
});

test('typing matcher handles edge cases: case, hyphens, extra spaces, compact, prefix, duplicate guard', () => {
  const round = [
    { id: 'a1', name: 'Giant Panda', matched: false },
    { id: 'a2', name: 'Gray Wolf', matched: false },
    { id: 'a3', name: 'Grey Fox', matched: false },
    { id: 'a4', name: 'Sea Otter', matched: true }
  ];

  assert.equal(normalizeGuess('  GIANT---PANDA  '), 'giant panda');
  assert.equal(compactGuess('Sea-Otter!'), 'seaotter');
  assert.equal(formatAnimalLabel('Giant Panda', 'upper'), 'GIANT PANDA');
  assert.equal(formatAnimalLabel('Giant Panda', 'lower'), 'giant panda');
  assert.equal(formatAnimalLabel('Giant Panda', 'title'), 'Giant Panda');

  const grPrefix = findPrefixMatches('gr', round);
  assert.deepEqual(
    grPrefix.map((a) => a.name),
    ['Gray Wolf', 'Grey Fox']
  );

  assert.equal(findPrefixMatches('sea', round).length, 0);
  assert.equal(matchAnimalGuess('  giant  panda ', round).status, 'matched');
  assert.equal(matchAnimalGuess('giant-panda', round).status, 'matched');
  assert.equal(matchAnimalGuess('GIANTPANDA', round).status, 'matched');
  assert.equal(matchAnimalGuess('sea otter', round).status, 'already-matched');
  assert.equal(matchAnimalGuess('SEA-OTTER', round).status, 'already-matched');
  assert.equal(matchAnimalGuess('penguin', round).status, 'none');
  assert.equal(matchAnimalGuess('   ', round).status, 'none');
});

test('de-overlap layout solver guarantees 0 overlaps across all 16 preset regions at desktop and tablet viewports', () => {
  const viewports = [
    { width: 928, height: 610, cardW: 108, cardH: 114 },
    { width: 672, height: 540, cardW: 94, cardH: 102 },
    { width: 520, height: 460, cardW: 94, cardH: 102 }
  ];

  for (const region of PRESET_REGIONS) {
    const animals = getBackupAnimalsForRegion(region.id).slice(0, 10);
    for (const vp of viewports) {
      const items = animals.map((animal) => {
        const pt = projectLatLngToViewport(animal.lat, animal.lng, region.bounds, vp.width, vp.height);
        return {
          id: animal.id,
          anchorX: pt.x,
          anchorY: pt.y,
          width: vp.cardW,
          height: vp.cardH
        };
      });

      const placed = solveCardLayout(items, { width: vp.width, height: vp.height, padding: 12 }, { gap: 10 });
      assert.equal(placed.length, 10);
      assert.equal(
        hasAnyOverlap(placed, 0),
        false,
        `Overlap detected in ${region.id} at ${vp.width}x${vp.height}`
      );
      for (const box of placed) {
        assert.ok(box.x >= 12 && box.x + box.width <= vp.width - 12);
        assert.ok(box.y >= 12 && box.y + box.height <= vp.height - 12);
      }
    }
  }
});

test('API discovery requests polygon_geojson, avoids forbidden headers, and falls back gracefully', async () => {
  const seenFetchCalls = [];
  const mockFetchSuccess = async (url, opts) => {
    seenFetchCalls.push({ url, opts });
    if (url.includes('inaturalist.org')) {
      return {
        ok: true,
        async json() {
          return {
            results: [
              {
                taxon: {
                  id: 901,
                  preferred_common_name: 'bald eagle',
                  iconic_taxon_name: 'Aves',
                  wikipedia_url: 'https://en.wikipedia.org/wiki/Bald_eagle',
                  default_photo: { medium_url: 'https://static.inaturalist.org/photos/901/medium.jpg' }
                }
              },
              {
                taxon: {
                  id: 902,
                  preferred_common_name: 'xss<script>alert(1)</script>',
                  iconic_taxon_name: 'Mammalia',
                  default_photo: { medium_url: 'https://static.inaturalist.org/photos/902/medium.jpg' }
                }
              }
            ]
          };
        }
      };
    }
    if (url.includes('wikipedia.org')) {
      return {
        ok: true,
        async json() {
          return {
            title: 'Bison',
            thumbnail: { source: 'https://upload.wikimedia.org/bison.jpg' }
          };
        }
      };
    }
    if (url.includes('nominatim.openstreetmap.org')) {
      return {
        ok: true,
        async json() {
          return [
            {
              lat: '35.6762',
              lon: '139.6503',
              display_name: 'Tokyo, Japan',
              boundingbox: ['35.5', '35.8', '139.5', '139.9'],
              geojson: {
                type: 'Polygon',
                coordinates: [[[139.5, 35.5], [139.9, 35.5], [139.9, 35.8], [139.5, 35.8], [139.5, 35.5]]]
              }
            }
          ];
        }
      };
    }
    return { ok: false, async json() { return null; } };
  };

  const region = getRegionById('united-states');
  const liveRound = await discoverAnimalsForRegion(region, {
    fetchImpl: mockFetchSuccess,
    rng: () => 0.1
  });
  assert.equal(liveRound.animals.length, 10);
  assert.equal(liveRound.usedLiveApi, true);
  assert.ok(liveRound.animals.every((a) => isKidFriendlyName(a.name)));

  const place = await geocodePlace('Tokyo', { fetchImpl: mockFetchSuccess });
  assert.equal(place.name, 'Tokyo');
  assert.equal(place.isCustom, true);
  assert.equal(place.geojson?.type, 'Polygon');
  assert.ok(
    seenFetchCalls.some((c) => c.url.includes('polygon_geojson=1') && c.url.includes('polygon_threshold=0.02'))
  );

  for (const call of seenFetchCalls) {
    const headers = call.opts?.headers || {};
    assert.equal('User-Agent' in headers, false);
    assert.equal('user-agent' in headers, false);
  }

  const mockFetchFail = async () => {
    throw new Error('Network unreachable');
  };
  const fallbackRound = await discoverAnimalsForRegion(region, {
    fetchImpl: mockFetchFail,
    rng: () => 0.4
  });
  assert.equal(fallbackRound.animals.length, 10);

  const failedGeo = await geocodePlace('Nowhere', { fetchImpl: mockFetchFail });
  assert.equal(failedGeo, null);

  assert.equal(normalizeWikiSummary(null), null);
  assert.equal(normalizeNominatimResult([]), null);
  assert.deepEqual(normalizeInatResponse(null), []);
});

test('v1.1 Esri tile providers, branding, and watermark detector removal', () => {
  assert.equal(
    MAP_TILE_PROVIDERS.street.url,
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
  );
  assert.equal(
    MAP_TILE_PROVIDERS.atlas.url,
    'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}'
  );
  assert.equal(MAP_TILE_PROVIDERS.osm.url, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');

  const mapViewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/mapView.js'), 'utf8');
  assert.equal(mapViewSrc.includes('isGrayscaleWatermarkTile'), false);

  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes("<h1>Alan's Map ABC</h1>"));
  assert.ok(indexHtml.includes("<title>Alan's Map ABC — Animal Map Typing Game</title>"));
});

test('v1.1 readingSentences covers every animal across all 16 regions with clean 4-8 word sentences', () => {
  for (const region of PRESET_REGIONS) {
    const pool = getBackupAnimalsForRegion(region.id);
    for (const animal of pool) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(ANIMAL_SENTENCES, animal.name),
        `Missing sentence for ${animal.name}`
      );
      const sentence = getReadingSentence(animal, region);
      const words = splitSentenceWords(sentence);
      assert.ok(words.length >= 4 && words.length <= 8, `"${sentence}" has ${words.length} words`);
      assert.ok(/^[A-Z].*[.!]$/.test(sentence), `Sentence punctuation check failed: ${sentence}`);
      assert.ok(!/\s{2,}/.test(sentence), `Extra whitespace in sentence: ${sentence}`);
    }
  }

  assert.equal(getReadingSentence({ name: 'American Alligator' }, { id: 'florida', name: 'Florida' }), 'American Alligator lives in Florida.');
  assert.equal(getReadingSentence({ name: 'Orca' }, { id: 'washington', name: 'Washington' }), 'Orca swims near Washington.');
});

test('v1.1 SoundController readSentenceWordByWord highlights sequentially and cancels cleanly', async () => {
  const sound = new SoundController();
  const seen = [];
  let finishedCleanly = false;

  await new Promise((resolve) => {
    sound.readSentenceWordByWord(['Alligator', 'lives', 'in', 'Florida.'], {
      onWordStart(idx) {
        seen.push(idx);
      },
      onComplete(info) {
        finishedCleanly = !info?.cancelled;
        resolve();
      }
    });
  });

  assert.deepEqual(seen, [0, 1, 2, 3]);
  assert.equal(finishedCleanly, true);

  let cancelFlag = null;
  sound.readSentenceWordByWord(['Orca', 'swims', 'near', 'Washington.'], {
    onComplete(info) {
      cancelFlag = Boolean(info?.cancelled);
    }
  });
  sound.stopReading();
  assert.equal(cancelFlag, true);
});

test('SVG sticker generator sanitizes unsafe characters and handles all categories', () => {
  const categories = ['mammal', 'bird', 'sea', 'reptile'];
  for (const category of categories) {
    const svg = createAnimalStickerSvg({ name: 'Test <Animal> & "1"', category });
    assert.ok(svg.startsWith('<svg '));
    assert.ok(!svg.includes('<Animal>'));
    const uri = createAnimalStickerDataUri({ name: 'Panda', category });
    assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'));
  }
});

test('v1.2 perimeter twinkling lights, CSS animations, reduced-motion, and Enter-to-read checks', () => {
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const stylesCss = fs.readFileSync(path.join(REPO_ROOT, 'styles.css'), 'utf8');
  const mainJs = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');

  assert.ok(indexHtml.includes('class="reading-lights"'));
  const bulbs = indexHtml.match(/class="reading-bulb\b[^"]*"/g) || [];
  assert.ok(bulbs.length >= 16 && bulbs.length <= 20, `Expected 16..20 bulbs, got ${bulbs.length}`);

  for (const colorClass of ['bulb-coral', 'bulb-gold', 'bulb-mint', 'bulb-sky', 'bulb-tangerine', 'bulb-pink']) {
    assert.ok(indexHtml.includes(colorClass), `Missing bulb color class ${colorClass}`);
  }
  assert.ok(indexHtml.includes('<kbd class="key-hint">Enter</kbd>'));
  assert.ok(indexHtml.includes('id="btn-read-label"'));

  for (const rule of [
    'pointer-events: none',
    '@keyframes bulb-twinkle',
    '@keyframes reading-bar-pop',
    '@keyframes word-pop-in',
    '@media (prefers-reduced-motion: reduce)',
    '.reading-bar.is-spotlight',
    '.reading-bar.has-sentence',
    '.reading-bar.is-reading'
  ]) {
    assert.ok(stylesCss.includes(rule), `Missing CSS rule: ${rule}`);
  }

  assert.ok(mainJs.includes('Press Enter to read!'));
  assert.ok(mainJs.includes('startReadingSentence({ restart: true })'));
  assert.ok(mainJs.includes('elements.mapPickerModal.hidden'));
  assert.ok(mainJs.includes('elements.completionModal.hidden'));
});

test('v1.3.1 buildSpellingSteps emits lowercase /a-z/, formatSpelledName preserves ABC/abc, and cancellation works', async () => {
  assert.deepEqual(buildSpellingSteps(''), []);
  assert.equal(formatSpelledName(''), '');

  const steps = buildSpellingSteps('Sea Otter');
  assert.equal(steps[0].kind, 'word');
  assert.equal(steps[0].text, 'Sea Otter');
  assert.equal(steps.length, 1 + 8);
  assert.equal(steps[4].text, 'o');
  assert.equal(steps[4].letterIndex, 3);
  assert.equal(steps[4].wordPauseBefore, true);
  for (const letterStep of steps.filter((s) => s.kind === 'letter')) {
    assert.match(letterStep.text, /^[a-z]$/);
  }

  assert.equal(formatSpelledName('Sea Otter', 'upper'), 'S-E-A  O-T-T-E-R');
  assert.equal(formatSpelledName('Sea Otter', 'lower'), 's-e-a  o-t-t-e-r');
  assert.equal(formatSpelledName('Nine-Banded', 'upper'), 'N-I-N-E  B-A-N-D-E-D');

  const sound = new SoundController();
  const events = [];
  let done = false;
  await new Promise((resolve) => {
    sound.speakWordWithSpelling('Owl', {
      onStepStart(step) {
        events.push(step.kind === 'word' ? 'W' : step.text);
      },
      onComplete(info) {
        done = !info?.cancelled;
        resolve();
      }
    });
  });
  assert.deepEqual(events, ['W', 'o', 'w', 'l']);
  assert.equal(done, true);

  // Starting sentence reading cancels active spelling cleanly.
  const outcomes = [];
  sound.speakWordWithSpelling('Bison', {
    onComplete(info) {
      outcomes.push(Boolean(info?.cancelled));
    }
  });
  sound.readSentenceWordByWord(['Bison', 'runs', 'on', 'grass.'], {});
  sound.stopReading();
  assert.deepEqual(outcomes, [true]);
});

test('v1.4 dynamic target counts, dense card sizing, 20-card zero-overlap solver, and zoom expansion dedup', async () => {
  assert.equal(MIN_ANIMALS, 10);
  assert.equal(MAX_ANIMALS, 20);

  for (const region of PRESET_REGIONS) {
    const desktopTarget = computeTargetAnimalCount({
      stageWidth: 900,
      stageHeight: 560,
      regionBounds: region.bounds,
      zoomDelta: 0
    });
    const tabletTarget = computeTargetAnimalCount({
      stageWidth: 680,
      stageHeight: 500,
      regionBounds: region.bounds,
      zoomDelta: 0
    });
    assert.ok(desktopTarget >= 10 && desktopTarget <= 20, `${region.id} desktop target ${desktopTarget}`);
    assert.ok(tabletTarget >= 10 && tabletTarget <= 20, `${region.id} tablet target ${tabletTarget}`);
  }

  const australia = getRegionById('australia');
  const ausTarget = computeTargetAnimalCount({
    stageWidth: 900,
    stageHeight: 560,
    regionBounds: australia.bounds,
    zoomDelta: 0
  });
  assert.ok(ausTarget > 10 && ausTarget <= 20, `Australia target was ${ausTarget}`);
  assert.ok(computeMaxNonOverlapSlots(900, 560, getCardDimensionsForCount(900, 20)) >= 20);
  assert.ok(computeMaxNonOverlapSlots(680, 500, getCardDimensionsForCount(680, 20)) >= 20);

  // 20-card stress test across both desktop and tablet dense card sizes
  for (const vp of [
    { width: 900, height: 560, dims: getCardDimensionsForCount(900, 20) },
    { width: 680, height: 500, dims: getCardDimensionsForCount(680, 20) }
  ]) {
    assert.equal(vp.dims.dense, true);
    const items = Array.from({ length: 20 }, (_, i) => ({
      id: `stress-${i}`,
      anchorX: vp.width / 2 + (i % 5) * 3,
      anchorY: vp.height / 2 + Math.floor(i / 5) * 3,
      width: vp.dims.width,
      height: vp.dims.height
    }));
    const placed = solveCardLayout(items, { width: vp.width, height: vp.height, padding: 12 }, { gap: 10 });
    assert.equal(placed.length, 20);
    assert.equal(hasAnyOverlap(placed, 0), false);
  }

  let seenPerPage = null;
  const mockInat = async (url) => {
    if (url.includes('per_page=60')) seenPerPage = 60;
    return { ok: false, async json() { return null; } };
  };
  const initial = await discoverAnimalsForRegion(australia, { offlineOnly: true, count: 14 });
  const expanded = await discoverMoreAnimalsForBounds([[-36, 122], [-18, 146]], {
    existingAnimals: initial.animals,
    region: australia,
    count: 5,
    fetchImpl: mockInat
  });
  assert.equal(seenPerPage, 60);
  assert.equal(expanded.length, 5);
  const initialSet = new Set(initial.animals.map((a) => compactGuess(a.name)));
  for (const item of expanded) {
    assert.equal(initialSet.has(compactGuess(item.name)), false);
  }
});

test('v1.5 Amazon Forest, smart preset search, popularity sorting, and AC-37 dolphin high priority', async () => {
  const amazon = PRESET_REGIONS[3];
  assert.equal(amazon.id, 'amazon-forest');
  assert.equal(amazon.badge, 'AMZ');
  assert.equal(amazon.color, '#16A34A');
  assert.deepEqual(amazon.bounds, [[-14.5, -76.0], [5.0, -48.5]]);
  assert.deepEqual(amazon.center, [-4.5, -62.5]);
  assert.equal(amazon.zoom, 5);
  assert.equal(getReadingSentence({ name: 'Jaguar' }, amazon), 'Jaguar lives in the Amazon Forest.');

  for (const q of ['amazon forest', 'Amazon Rainforest', 'the amazon jungle', 'AMZ', 'amazonia']) {
    assert.equal(findMatchingPresetRegion(q)?.id, 'amazon-forest', `Failed alias: ${q}`);
  }
  assert.equal(findMatchingPresetRegion('usa')?.id, 'united-states');
  assert.equal(findMatchingPresetRegion('Paris'), null);
  assert.equal(findMatchingPresetRegion('Yellowstone'), null);

  // Popularity scores & deterministic sorting
  const amzPool = getBackupAnimalsForRegion('amazon-forest');
  assert.equal(amzPool[0].popularity, 10_000_000);
  assert.equal(amzPool[1].popularity, 9_900_000);

  const farFallback = getBackupAnimalsNearBounds([[48.8, 2.3], [48.9, 2.4]]);
  const borrowed = farFallback.filter((a) => a.isBorrowedFallback);
  assert.ok(borrowed.length > 0);
  assert.ok(borrowed.every((a) => a.popularity <= 1_000 && a.popularity >= 100 && !isDolphinAnimal(a)));

  // Live iNaturalist low-count dolphin outranks high-count non-dolphin
  const inat = normalizeInatResponse(
    {
      results: [
        {
          count: 800,
          taxon: {
            id: 1,
            preferred_common_name: 'Red Fox',
            iconic_taxon_name: 'Mammalia',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/1/medium.jpg' }
          }
        },
        {
          count: 3,
          taxon: {
            id: 2,
            preferred_common_name: 'Spinner Dolphin',
            iconic_taxon_name: 'Mammalia',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/2/medium.jpg' }
          }
        }
      ]
    },
    [{ lat: 27.6, lng: -82.8 }]
  );
  assert.deepEqual(inat.map((a) => a.name), ['Spinner Dolphin', 'Red Fox']);

  // Top deterministic orders with Dolphin #0 + Montessori priority
  const us = await discoverAnimalsForRegion(PRESET_REGIONS[0], { offlineOnly: true, count: 4 });
  assert.deepEqual(us.animals.map((a) => a.name), ['Bottlenose Dolphin', 'Bald Eagle', 'American Bison', 'Grizzly Bear']);

  const aus = await discoverAnimalsForRegion(getRegionById('australia'), { offlineOnly: true, count: 5 });
  assert.deepEqual(aus.animals.map((a) => a.name), ['Bottlenose Dolphin', 'Red Kangaroo', 'Koala', 'Platypus', 'Tasmanian Devil']);

  const amz = await discoverAnimalsForRegion(amazon, { offlineOnly: true, count: 5 });
  assert.deepEqual(amz.animals.map((a) => a.name), ['Amazon River Dolphin', 'Jaguar', 'Three-Toed Sloth', 'Toco Toucan', 'Scarlet Macaw']);

  // Coastal pools have Dolphin inside bounds; non-dolphin pools stay clean
  for (const coastalId of ['united-states', 'north-america', 'europe', 'africa', 'asia']) {
    assert.ok(REGION_ANIMALS[coastalId].some((a) => /\bdolphin\b/i.test(a.name)), `Missing Dolphin in ${coastalId}`);
  }
  for (const nonDolphinId of ['antarctica', 'canada', 'washington', 'kenya']) {
    assert.equal(REGION_ANIMALS[nonDolphinId].some((a) => /\bdolphin\b/i.test(a.name)), false);
  }

  // avoidNames in selectRoundAnimals advances to next unseen popular animals
  const nextAmz = selectRoundAnimals({
    backupAnimals: amzPool,
    avoidNames: amz.animals.map((a) => a.name),
    count: 3
  });
  assert.deepEqual(nextAmz.map((a) => a.name), ['Capybara', 'Green Anaconda', 'Poison Dart Frog']);
  assert.ok(compareByPopularity({ name: 'Dolphin' }, { name: 'Lion', popularity: 999999 }) < 0);
  assert.equal(sortAnimalsByPopularity([{ name: 'Dolphin', isBorrowedFallback: true }, { name: 'Fox', popularity: 500 }])[0].name, 'Fox');
});

test('v1.6 Montessori priority, full species names, Wiki cache, wheel/arrow controls, and viewport refresh', async () => {
  assert.deepEqual(getCardDimensionsForCount(900, 10), { width: 114, height: 120, dense: false });
  assert.deepEqual(getCardDimensionsForCount(900, 14), { width: 102, height: 112, dense: true });
  assert.deepEqual(getCardDimensionsForCount(680, 10), { width: 98, height: 108, dense: false });
  assert.deepEqual(getCardDimensionsForCount(680, 16), { width: 88, height: 98, dense: true });

  assert.equal(isKidFriendlyName('Sulphur-Crested Cockatoo'), true);
  assert.equal(isKidFriendlyName('Japanese Giant Salamander'), true);
  assert.equal(isKidFriendlyName('X'.repeat(29)), false);

  assert.equal(isMontessoriAnimal({ name: 'Tasmanian Devil', montessori: true }), true);
  assert.equal(isMontessoriAnimal({ name: 'Pronghorn' }), true);
  assert.equal(isMontessoriAnimal({ name: 'Koala', isBorrowedFallback: true }), false);
  assert.equal(isMontessoriAnimal({ name: 'Unlisted Beetle' }), false);

  const ranked = sortAnimalsByPopularity([
    { name: 'Unlisted Beetle', popularity: 999999, observationCount: 999 },
    { name: 'Red Kangaroo', montessori: true, popularity: 100, observationCount: 10 },
    { name: 'Bottlenose Dolphin', popularity: 1, observationCount: 1 }
  ]);
  assert.deepEqual(ranked.map((a) => a.name), ['Bottlenose Dolphin', 'Red Kangaroo', 'Unlisted Beetle']);

  assert.ok(REGION_ANIMALS.australia.some((a) => a.name === 'Tasmanian Devil' && a.montessori));
  assert.ok(REGION_ANIMALS['united-states'].some((a) => a.name === 'Pronghorn' && a.montessori));
  assert.ok(REGION_ANIMALS.washington.some((a) => a.name === 'Raccoon' && a.montessori));
  assert.ok(REGION_ANIMALS['south-america'].some((a) => a.name === 'Spectacled Bear' && a.montessori));
  assert.ok(REGION_ANIMALS.europe.some((a) => a.name === 'Eurasian Eagle-Owl' && a.montessori));

  assert.equal(
    getReadingSentence({ name: 'American Alligator' }, getRegionById('florida')),
    'American Alligator lives in Florida.'
  );

  // Wiki cache deduplication
  let calls = 0;
  const mockWikiFetch = async () => {
    calls += 1;
    return {
      ok: true,
      async json() {
        return { title: 'Test', thumbnail: { source: 'https://upload.wikimedia.org/test_cache.jpg' } };
      }
    };
  };
  const r1 = await fetchWikiSummary('Cache_Verify_Animal', { fetchImpl: mockWikiFetch });
  const r2 = await fetchWikiSummary('Cache_Verify_Animal', { fetchImpl: mockWikiFetch });
  assert.equal(calls, 1);
  assert.equal(r1.photoUrl, r2.photoUrl);

  // getBackupAnimalsInBounds deduplication by name and wikiTitle
  const inBounds = getBackupAnimalsInBounds(PRESET_REGIONS[3].bounds, 'amazon-forest');
  const seenN = new Set();
  const seenW = new Set();
  for (const a of inBounds) {
    assert.ok(!seenN.has(compactGuess(a.name)));
    assert.ok(!seenW.has(a.wikiTitle.toLowerCase()));
    seenN.add(compactGuess(a.name));
    seenW.add(a.wikiTitle.toLowerCase());
  }

  const vp = await discoverAnimalsForViewport(PRESET_REGIONS[2].bounds, {
    preferredRegionId: 'washington',
    count: 10,
    offlineOnly: true
  });
  assert.equal(vp.animals.length, 10);
  assert.equal(vp.animals[0].name, 'Orca');

  // Verify scrollWheelZoom: false, 2-step image loader, wheel/auxclick/panHorizontal, and Arrow keys
  const mapViewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/mapView.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
  const stylesSrc = fs.readFileSync(path.join(REPO_ROOT, 'styles.css'), 'utf8');
  assert.ok(mapViewSrc.includes('scrollWheelZoom: false'));
  assert.ok(mapViewSrc.includes('retryWithCors'));
  assert.ok(mapViewSrc.includes("img.crossOrigin = 'anonymous'"));
  assert.ok(mapViewSrc.includes('panHorizontal('));
  assert.ok(mapViewSrc.includes("'auxclick'"));
  assert.ok(mainSrc.includes("'ArrowLeft'") && mainSrc.includes("'ArrowRight'"));
  assert.ok(mainSrc.includes("'ArrowUp'") && mainSrc.includes("'ArrowDown'"));
  assert.ok(stylesSrc.includes('.card-label.is-long-name'));
});

test('static hygiene: relative paths, no XSS sinks, and no forbidden headers', () => {
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('href="./styles.css"'));
  assert.ok(indexHtml.includes('src="./src/main.js"'));
  assert.ok(!/(href|src)="\/(src|styles\.css)/.test(indexHtml));

  const filesToScan = [
    path.join(REPO_ROOT, 'index.html'),
    path.join(REPO_ROOT, 'styles.css'),
    path.join(REPO_ROOT, 'package.json'),
    path.join(REPO_ROOT, 'README.md'),
    ...fs.readdirSync(path.join(REPO_ROOT, 'src')).map((f) => path.join(REPO_ROOT, 'src', f))
  ];

  const xssRe = /(innerHTML|outerHTML|insertAdjacentHTML|document\.write)/;

  for (const file of filesToScan) {
    const text = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.js') || file.endsWith('.html')) {
      assert.equal(xssRe.test(text), false, `XSS sink in ${file}`);
      assert.equal(/User-Agent/i.test(text), false, `Forbidden User-Agent in ${file}`);
    }
  }
});
