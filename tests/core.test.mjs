import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PRESET_REGIONS,
  findMatchingPresetRegion,
  projectLatLngToViewport
} from '../src/regions.js';
import {
  REGION_ANIMALS,
  getBackupAnimalsForRegion,
  getBackupAnimalsInBounds,
  getBackupAnimalsNearBounds
} from '../src/animalsData.js';
import {
  compareByPopularity,
  discoverAnimalsForRegion,
  discoverAnimalsForViewport,
  discoverMoreAnimalsForBounds,
  fetchWikiSummary,
  isDolphinAnimal,
  isKidFriendlyName,
  isMontessoriAnimal,
  isSafeHttpsUrl,
  normalizeInatResponse,
  normalizeNominatimResult,
  normalizeWikiSummary,
  selectRoundAnimals,
  sortAnimalsByPopularity
} from '../src/animalDiscovery.js';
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
  findPrefixMatches,
  formatAnimalLabel,
  matchAnimalGuess,
  normalizeGuess
} from '../src/typingMatcher.js';
import { createAnimalStickerDataUri } from '../src/stickers.js';
import { MAP_TILE_PROVIDERS } from '../src/mapView.js';
import { SoundController, buildSpellingSteps, formatSpelledName } from '../src/audio.js';
import {
  ANIMAL_SENTENCES,
  getReadingSentence,
  splitSentenceWords
} from '../src/readingSentences.js';

const EXPECTED_REGIONS = [
  'United States',
  'Florida',
  'Washington',
  'Amazon Forest',
  'China',
  'North America',
  'South America',
  'Asia',
  'Africa',
  'Europe',
  'Australia',
  'Antarctica',
  'Japan',
  'Brazil',
  'India',
  'Canada',
  'Kenya'
];

test('all 17 preset regions exist with valid bounds and >= 20 unique animals inside bounds', () => {
  assert.equal(PRESET_REGIONS.length, 17);
  assert.equal(PRESET_REGIONS[0].name, 'United States');
  assert.equal(PRESET_REGIONS[1].name, 'Florida');
  assert.equal(PRESET_REGIONS[2].name, 'Washington');
  assert.equal(PRESET_REGIONS[3].name, 'Amazon Forest');
  const names = PRESET_REGIONS.map((r) => r.name);
  for (const expected of EXPECTED_REGIONS) {
    assert.ok(names.includes(expected), `Missing preset region: ${expected}`);
  }

  for (const region of PRESET_REGIONS) {
    const pool = REGION_ANIMALS[region.id];
    assert.ok(Array.isArray(pool), `Missing animal pool for ${region.id}`);
    assert.ok(pool.length >= 20, `${region.id} has ${pool.length} animals, expected >= 20`);

    const [[south, west], [north, east]] = region.bounds;
    const seenKeys = new Set();
    for (const animal of pool) {
      assert.ok(isKidFriendlyName(animal.name), `Unfriendly name in ${region.id}: ${animal.name}`);
      const key = normalizeGuess(animal.name);
      assert.ok(!seenKeys.has(key), `Duplicate animal key "${key}" in ${region.id}`);
      seenKeys.add(key);

      assert.ok(
        animal.lat >= south && animal.lat <= north,
        `${animal.name} lat ${animal.lat} out of bounds [${south}, ${north}] in ${region.id}`
      );
      assert.ok(
        animal.lng >= west && animal.lng <= east,
        `${animal.name} lng ${animal.lng} out of bounds [${west}, ${east}] in ${region.id}`
      );
    }
  }
});

test('typing matcher handles case, extra spaces, hyphens, prefix hints, and duplicate guard', () => {
  const round = [
    { id: '1', name: 'Bald Eagle', matched: false },
    { id: '2', name: 'Red Panda', matched: false },
    { id: '3', name: 'Bison', matched: true }
  ];

  assert.equal(formatAnimalLabel('Bald Eagle', 'upper'), 'BALD EAGLE');
  assert.equal(formatAnimalLabel('Bald Eagle', 'lower'), 'bald eagle');

  const prefix = findPrefixMatches('ba', round);
  assert.deepEqual(
    prefix.map((a) => a.id),
    ['1']
  );

  assert.equal(matchAnimalGuess('  bald-eagle  ', round).status, 'matched');
  assert.equal(matchAnimalGuess('BALD   EAGLE', round).status, 'matched');
  assert.equal(matchAnimalGuess('baldeagle', round).status, 'matched');
  assert.equal(matchAnimalGuess('bison', round).status, 'already-matched');
  assert.equal(matchAnimalGuess('zebra', round).status, 'none');
});

test('de-overlap layout solver guarantees 0 overlaps for 10 cards even on identical anchors', () => {
  const viewports = [
    { width: 920, height: 680, cardW: 108, cardH: 114 },
    { width: 690, height: 620, cardW: 94, cardH: 102 }
  ];

  for (const vp of viewports) {
    // Worst-case: all 10 cards share the exact same center anchor.
    const items = Array.from({ length: 10 }, (_, idx) => ({
      id: `card-${idx}`,
      anchorX: vp.width / 2,
      anchorY: vp.height / 2,
      width: vp.cardW,
      height: vp.cardH
    }));

    const placed = solveCardLayout(items, { width: vp.width, height: vp.height, padding: 12 }, { gap: 10 });
    assert.equal(placed.length, 10);
    assert.equal(hasAnyOverlap(placed, 0), false, `Overlap found at ${vp.width}x${vp.height}`);

    for (const card of placed) {
      assert.ok(card.x >= 12 && card.x + card.width <= vp.width - 12);
      assert.ok(card.y >= 12 && card.y + card.height <= vp.height - 12);
    }
    assert.ok(placed.some((card) => card.isNudged), 'At least one clustered card should be nudged');
  }
});

test('API normalizers filter unsafe URLs/names and selectRoundAnimals avoids prior round', async () => {
  assert.equal(isSafeHttpsUrl('https://example.com/a.jpg'), true);
  assert.equal(isSafeHttpsUrl('http://example.com/a.jpg'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);

  const inatNormalized = normalizeInatResponse(
    {
      results: [
        {
          taxon: {
            id: 101,
            preferred_common_name: 'snowy owl',
            iconic_taxon_name: 'Aves',
            wikipedia_url: 'https://en.wikipedia.org/wiki/Snowy_owl',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/1/medium.jpg' }
          }
        },
        {
          taxon: {
            id: 102,
            preferred_common_name: 'Unidentified Hybrid Larva Complex',
            iconic_taxon_name: 'Insecta',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/2/medium.jpg' }
          }
        },
        {
          taxon: {
            id: 103,
            preferred_common_name: 'Red Fox',
            iconic_taxon_name: 'Mammalia',
            default_photo: { medium_url: 'http://insecure.example.com/fox.jpg' }
          }
        }
      ]
    },
    [{ lat: 45, lng: -100 }]
  );

  assert.equal(inatNormalized.length, 1);
  assert.equal(inatNormalized[0].name, 'Snowy Owl');
  assert.equal(inatNormalized[0].category, 'bird');

  const wiki = normalizeWikiSummary({
    title: 'Giant panda',
    thumbnail: { source: 'https://upload.wikimedia.org/panda.jpg' }
  });
  assert.equal(wiki.photoUrl, 'https://upload.wikimedia.org/panda.jpg');

  const nominatim = normalizeNominatimResult([
    {
      lat: '48.8566',
      lon: '2.3522',
      display_name: 'Paris, Ile-de-France, France',
      boundingbox: ['48.815', '48.902', '2.224', '2.469']
    }
  ]);
  assert.equal(nominatim.name, 'Paris');
  assert.equal(nominatim.isCustom, true);

  const backup = getBackupAnimalsForRegion('united-states');
  const firstTen = selectRoundAnimals({ backupAnimals: backup, count: 10, rng: () => 0.25 });
  const nextTen = selectRoundAnimals({
    backupAnimals: backup,
    avoidNames: firstTen.map((a) => a.name),
    count: 10,
    rng: () => 0.5
  });

  assert.equal(firstTen.length, 10);
  assert.equal(nextTen.length, 10);
  const firstSet = new Set(firstTen.map((a) => a.name));
  const overlap = nextTen.filter((a) => firstSet.has(a.name));
  assert.equal(overlap.length, 0, 'Fresh round should avoid previous 10 when 20+ exist');

  const offlineRound = await discoverAnimalsForRegion(PRESET_REGIONS[0], { offlineOnly: true });
  assert.equal(offlineRound.animals.length, 10);
  assert.equal(offlineRound.usedLiveApi, false);

  const stickerUri = createAnimalStickerDataUri(offlineRound.animals[0]);
  assert.ok(stickerUri.startsWith('data:image/svg+xml;charset=utf-8,'));
});

test('custom bounds backup and SVG viewport projection work cleanly', () => {
  const customPool = getBackupAnimalsNearBounds([
    [47.0, 1.5],
    [50.0, 3.5]
  ]);
  assert.ok(customPool.length >= 10);
  const pt = projectLatLngToViewport(48.85, 2.35, [[47.0, 1.5], [50.0, 3.5]], 800, 600);
  assert.ok(pt.x > 0 && pt.x < 800);
  assert.ok(pt.y > 0 && pt.y < 600);
});

test('static relative paths and zero forbidden CORS headers in source', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('href="./styles.css"'));
  assert.ok(indexHtml.includes('src="./src/main.js"'));
  assert.ok(!/href="\/styles\.css"|src="\/src\//.test(indexHtml));

  const srcDir = path.join(root, 'src');
  for (const file of fs.readdirSync(srcDir)) {
    const content = fs.readFileSync(path.join(srcDir, file), 'utf8');
    assert.ok(!/User-Agent/i.test(content), `Forbidden User-Agent header found in ${file}`);
  }
});

test('v1.1 Esri map providers, state boundary polygons, and watermark detector removal', () => {
  assert.ok(MAP_TILE_PROVIDERS.street.url.includes('World_Street_Map/MapServer/tile/{z}/{y}/{x}'));
  assert.ok(MAP_TILE_PROVIDERS.atlas.url.includes('NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}'));
  assert.ok(MAP_TILE_PROVIDERS.osm.url.includes('openstreetmap.org/{z}/{x}/{y}.png'));

  const florida = PRESET_REGIONS.find((r) => r.id === 'florida');
  const washington = PRESET_REGIONS.find((r) => r.id === 'washington');
  assert.ok(Array.isArray(florida?.boundaryPolygon) && florida.boundaryPolygon.length >= 20);
  assert.ok(Array.isArray(washington?.boundaryPolygon) && washington.boundaryPolygon.length >= 18);

  const root = path.resolve(import.meta.dirname, '..');
  const mapViewSrc = fs.readFileSync(path.join(root, 'src/mapView.js'), 'utf8');
  assert.equal(mapViewSrc.includes('isGrayscaleWatermarkTile'), false);

  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes("<h1>Alan's Map ABC</h1>"));
  assert.ok(indexHtml.includes("<title>Alan's Map ABC — Animal Map Typing Game</title>"));
});

test('v1.1 readingSentences covers every built-in animal across all 16 regions (4-8 words)', () => {
  for (const region of PRESET_REGIONS) {
    const pool = REGION_ANIMALS[region.id];
    for (const animal of pool) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(ANIMAL_SENTENCES, animal.name),
        `Missing sentence in ANIMAL_SENTENCES for ${animal.name}`
      );
      const sentence = getReadingSentence(animal, region);
      const words = splitSentenceWords(sentence);
      assert.ok(
        words.length >= 4 && words.length <= 8,
        `Sentence "${sentence}" has ${words.length} words (expected 4..8)`
      );
      assert.ok(/^[A-Z].*[.!]$/.test(sentence), `Sentence formatting check failed: ${sentence}`);
    }
  }

  const liveFallback = getReadingSentence(
    { name: 'Painted Turtle', category: 'reptile' },
    { id: 'custom-paris', name: 'Paris' }
  );
  const liveWords = splitSentenceWords(liveFallback);
  assert.ok(liveWords.length >= 4 && liveWords.length <= 8);
});

test('v1.1 Nominatim GeoJSON boundary preservation and word-by-word reading highlights', async () => {
  const nominatim = normalizeNominatimResult([
    {
      lat: '27.9944',
      lon: '-81.7602',
      display_name: 'Florida, United States',
      boundingbox: ['24.39', '31.00', '-87.63', '-79.97'],
      geojson: {
        type: 'Polygon',
        coordinates: [[[-87.6, 30.9], [-80.1, 30.7], [-80.4, 25.2], [-87.6, 30.9]]]
      }
    }
  ]);
  assert.equal(nominatim.geojson?.type, 'Polygon');

  const sound = new SoundController();
  const seenWords = [];
  let completed = false;
  await new Promise((resolve) => {
    sound.readSentenceWordByWord(['Panda', 'lives', 'in', 'China.'], {
      onWordStart(idx) {
        seenWords.push(idx);
      },
      onComplete(info) {
        completed = !info?.cancelled;
        resolve();
      }
    });
  });

  assert.deepEqual(seenWords, [0, 1, 2, 3]);
  assert.equal(completed, true);

  const cancelledEvents = [];
  sound.readSentenceWordByWord(['Orca', 'swims', 'in', 'sea.'], {
    onComplete(info) {
      cancelledEvents.push(Boolean(info?.cancelled));
    }
  });
  sound.stopReading();
  assert.deepEqual(cancelledEvents, [true]);
});

test('v1.2 perimeter twinkling lights, CSS animations, reduced-motion, and Enter-to-read markup', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const stylesCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const mainJs = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');

  assert.ok(indexHtml.includes('class="reading-lights"'));
  const bulbMatches = indexHtml.match(/class="reading-bulb\b/g) || [];
  assert.ok(
    bulbMatches.length >= 16 && bulbMatches.length <= 20,
    `Expected 16..20 reading-bulb spans, found ${bulbMatches.length}`
  );
  assert.ok(indexHtml.includes('<kbd class="key-hint">Enter</kbd>'));
  assert.ok(indexHtml.includes('id="btn-read-label"'));

  for (const token of [
    'pointer-events: none',
    '@keyframes bulb-twinkle',
    '@keyframes reading-bar-pop',
    '@keyframes word-pop-in',
    '@media (prefers-reduced-motion: reduce)',
    '.reading-bar.is-spotlight',
    '.reading-bar.has-sentence',
    '.reading-bar.is-reading'
  ]) {
    assert.ok(stylesCss.includes(token), `Missing CSS rule/keyframe: ${token}`);
  }

  assert.ok(mainJs.includes('Press Enter to read!'));
  assert.ok(mainJs.includes('startReadingSentence({ restart: true })'));
  assert.ok(mainJs.includes('elements.mapPickerModal.hidden &&'));
  assert.ok(mainJs.includes('elements.completionModal.hidden'));
});

test('v1.3.1 buildSpellingSteps emits lowercase TTS letters, formatSpelledName, and speakWordWithSpelling', async () => {
  const single = buildSpellingSteps('Panda');
  assert.equal(single.length, 6);
  assert.deepEqual(single[0], { kind: 'word', text: 'Panda' });
  assert.deepEqual(single.slice(1), [
    { kind: 'letter', text: 'p', letterIndex: 0, wordPauseBefore: false },
    { kind: 'letter', text: 'a', letterIndex: 1, wordPauseBefore: false },
    { kind: 'letter', text: 'n', letterIndex: 2, wordPauseBefore: false },
    { kind: 'letter', text: 'd', letterIndex: 3, wordPauseBefore: false },
    { kind: 'letter', text: 'a', letterIndex: 4, wordPauseBefore: false }
  ]);

  const multi = buildSpellingSteps('Mule Deer');
  assert.equal(multi.length, 9);
  assert.equal(multi[4].text, 'e');
  assert.equal(multi[4].wordPauseBefore, false);
  assert.equal(multi[5].text, 'd');
  assert.equal(multi[5].letterIndex, 4);
  assert.equal(multi[5].wordPauseBefore, true);

  const hyphenated = buildSpellingSteps('Red-Fox');
  assert.equal(hyphenated.length, 7);
  assert.equal(hyphenated[4].text, 'f');
  assert.equal(hyphenated[4].wordPauseBefore, true);
  for (const step of [...single, ...multi, ...hyphenated].filter((s) => s.kind === 'letter')) {
    assert.match(step.text, /^[a-z]$/);
  }

  assert.equal(formatSpelledName('Mule Deer', 'upper'), 'M-U-L-E  D-E-E-R');
  assert.equal(formatSpelledName('Mule Deer', 'lower'), 'm-u-l-e  d-e-e-r');
  assert.equal(formatSpelledName('Red-Fox', 'upper'), 'R-E-D  F-O-X');

  const sound = new SoundController();
  const seenSteps = [];
  let completed = false;
  await new Promise((resolve) => {
    sound.speakWordWithSpelling('Yak', {
      onStepStart(step) {
        seenSteps.push(step.kind === 'word' ? `word:${step.text}` : `letter:${step.letterIndex}:${step.text}`);
      },
      onComplete(info) {
        completed = !info?.cancelled;
        resolve();
      }
    });
  });

  assert.deepEqual(seenSteps, ['word:Yak', 'letter:0:y', 'letter:1:a', 'letter:2:k']);
  assert.equal(completed, true);

  // Cancellation when starting a second card spelling immediately.
  const firstOutcome = [];
  sound.speakWordWithSpelling('Mule Deer', {
    onComplete(info) {
      firstOutcome.push(Boolean(info?.cancelled));
    }
  });
  sound.speakWordWithSpelling('Lion', {});
  sound.stopReading();
  assert.deepEqual(firstOutcome, [true]);
});

test('v1.4 dynamic animal count (10..20), dense card sizing, and 20-card zero-overlap solver', () => {
  assert.equal(MIN_ANIMALS, 10);
  assert.equal(MAX_ANIMALS, 20);

  assert.deepEqual(getCardDimensionsForCount(900, 10), { width: 114, height: 120, dense: false });
  assert.deepEqual(getCardDimensionsForCount(900, 14), { width: 102, height: 112, dense: true });
  assert.deepEqual(getCardDimensionsForCount(680, 10), { width: 98, height: 108, dense: false });
  assert.deepEqual(getCardDimensionsForCount(680, 16), { width: 88, height: 98, dense: true });

  const desktopSlots = computeMaxNonOverlapSlots(900, 560, getCardDimensionsForCount(900, 20));
  const tabletSlots = computeMaxNonOverlapSlots(680, 500, getCardDimensionsForCount(680, 20));
  assert.ok(desktopSlots >= 20, `Expected >= 20 desktop slots, got ${desktopSlots}`);
  assert.ok(tabletSlots >= 20, `Expected >= 20 tablet slots, got ${tabletSlots}`);

  const australia = PRESET_REGIONS.find((r) => r.id === 'australia');
  const florida = PRESET_REGIONS.find((r) => r.id === 'florida');

  const ausCount = computeTargetAnimalCount({
    stageWidth: 900,
    stageHeight: 560,
    regionBounds: australia.bounds,
    zoomDelta: 0
  });
  assert.ok(ausCount > 10 && ausCount <= 20, `Expected Australia > 10 & <= 20, got ${ausCount}`);

  const ausZoomed = computeTargetAnimalCount({
    stageWidth: 900,
    stageHeight: 560,
    regionBounds: australia.bounds,
    zoomDelta: 2
  });
  assert.ok(ausZoomed > ausCount && ausZoomed <= 20);

  const flCount = computeTargetAnimalCount({
    stageWidth: 900,
    stageHeight: 560,
    regionBounds: florida.bounds,
    zoomDelta: 0
  });
  assert.equal(flCount, 10);

  for (const vp of [
    { width: 900, height: 560, dims: getCardDimensionsForCount(900, 20) },
    { width: 680, height: 500, dims: getCardDimensionsForCount(680, 20) }
  ]) {
    const items = Array.from({ length: 20 }, (_, i) => ({
      id: `dense-${i}`,
      anchorX: vp.width / 2 + (i % 4) * 5,
      anchorY: vp.height / 2 + Math.floor(i / 4) * 5,
      width: vp.dims.width,
      height: vp.dims.height
    }));
    const placed = solveCardLayout(items, { width: vp.width, height: vp.height, padding: 12 }, { gap: 10 });
    assert.equal(placed.length, 20);
    assert.equal(hasAnyOverlap(placed, 0), false, `20-card overlap at ${vp.width}x${vp.height}`);
  }
});

test('v1.4 discoverMoreAnimalsForBounds deduplicates against existing animals and respects count', async () => {
  const australia = PRESET_REGIONS.find((r) => r.id === 'australia');
  const initial = await discoverAnimalsForRegion(australia, { offlineOnly: true, count: 14 });
  assert.equal(initial.animals.length, 14);

  const zoomedBounds = [
    [-38, 125],
    [-18, 148]
  ];
  const more = await discoverMoreAnimalsForBounds(zoomedBounds, {
    existingAnimals: initial.animals,
    region: australia,
    count: 4,
    offlineOnly: true
  });

  assert.equal(more.length, 4);
  const existingNames = new Set(initial.animals.map((a) => a.name.toLowerCase()));
  for (const added of more) {
    assert.equal(existingNames.has(added.name.toLowerCase()), false);
  }
});

test('v1.5 Amazon Forest preset, smart search matching, and reading sentence', () => {
  const amazon = PRESET_REGIONS[3];
  assert.equal(amazon.id, 'amazon-forest');
  assert.equal(amazon.badge, 'AMZ');
  assert.equal(amazon.color, '#16A34A');
  assert.deepEqual(amazon.bounds, [[-14.5, -76.0], [5.0, -48.5]]);
  assert.deepEqual(amazon.center, [-4.5, -62.5]);
  assert.equal(amazon.zoom, 5);
  assert.ok(Array.isArray(amazon.boundaryPolygon) && amazon.boundaryPolygon.length >= 12);

  assert.equal(findMatchingPresetRegion('amazon forest')?.id, 'amazon-forest');
  assert.equal(findMatchingPresetRegion('  the  Amazon  Rainforest! ')?.id, 'amazon-forest');
  assert.equal(findMatchingPresetRegion('AMZ')?.id, 'amazon-forest');
  assert.equal(findMatchingPresetRegion('usa')?.id, 'united-states');
  assert.equal(findMatchingPresetRegion('America')?.id, 'united-states');
  assert.equal(findMatchingPresetRegion('us')?.id, 'united-states');
  assert.equal(findMatchingPresetRegion('Paris'), null);
  assert.equal(findMatchingPresetRegion('Yellowstone'), null);

  assert.equal(
    getReadingSentence({ name: 'Jaguar', category: 'mammal' }, amazon),
    'Jaguar lives in the Amazon Forest.'
  );

  const root = path.resolve(import.meta.dirname, '..');
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('Amazon Forest'));
});

test('v1.5 popularity metadata, live/backup merge, and deterministic selection order', async () => {
  const usPool = getBackupAnimalsForRegion('united-states');
  assert.equal(usPool[0].popularity, 10_000_000);
  assert.equal(usPool[1].popularity, 9_900_000);

  // Far-away bounds (Antarctica ocean/Paris) test custom bounds ranking
  const parisBounds = [[48.8, 2.3], [48.9, 2.4]];
  const nearParis = getBackupAnimalsNearBounds(parisBounds);
  assert.ok(nearParis.some((a) => a.popularity <= 1_000 && a.popularity >= 100));

  const inatSorted = normalizeInatResponse(
    {
      results: [
        {
          count: 15,
          taxon: {
            id: 1,
            observations_count: 2000,
            preferred_common_name: 'House Sparrow',
            iconic_taxon_name: 'Aves',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/1/medium.jpg' }
          }
        },
        {
          count: 90,
          taxon: {
            id: 2,
            observations_count: 500,
            preferred_common_name: 'Mallard',
            iconic_taxon_name: 'Aves',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/2/medium.jpg' }
          }
        },
        {
          count: 0,
          taxon: {
            id: 3,
            observations_count: 400,
            preferred_common_name: 'Barn Owl',
            iconic_taxon_name: 'Aves',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/3/medium.jpg' }
          }
        }
      ]
    },
    [{ lat: 48.85, lng: 2.35 }]
  );
  assert.deepEqual(
    inatSorted.map((a) => a.name),
    ['Mallard', 'Barn Owl', 'House Sparrow']
  );
  assert.equal(inatSorted[0].popularity, 90);
  assert.equal(inatSorted[1].popularity, 40);
  assert.equal(inatSorted[2].popularity, 15);

  // Merge preserves live photo + curated coordinates + Math.max popularity
  const merged = selectRoundAnimals({
    liveAnimals: [
      {
        id: 'inat-99',
        name: 'Red Kangaroo',
        category: 'mammal',
        photoUrl: 'https://static.inaturalist.org/photos/99/medium.jpg',
        lat: 0,
        lng: 0,
        observationCount: 500,
        popularity: 500
      }
    ],
    backupAnimals: getBackupAnimalsForRegion('australia'),
    count: 5
  });
  assert.deepEqual(
    merged.map((a) => a.name),
    ['Bottlenose Dolphin', 'Red Kangaroo', 'Koala', 'Platypus', 'Tasmanian Devil']
  );
  assert.equal(merged[1].photoUrl, 'https://static.inaturalist.org/photos/99/medium.jpg');
  assert.equal(merged[1].lat, -25.2);
  assert.equal(merged[1].popularity, 10_000_000);

  const amazonInit = await discoverAnimalsForRegion(PRESET_REGIONS[3], {
    offlineOnly: true,
    count: 6
  });
  assert.deepEqual(
    amazonInit.animals.map((a) => a.name),
    [
      'Amazon River Dolphin',
      'Jaguar',
      'Three-Toed Sloth',
      'Toco Toucan',
      'Scarlet Macaw',
      'Capybara'
    ]
  );

  const usInit = await discoverAnimalsForRegion(PRESET_REGIONS[0], {
    offlineOnly: true,
    count: 4
  });
  assert.deepEqual(
    usInit.animals.map((a) => a.name),
    ['Bottlenose Dolphin', 'Bald Eagle', 'American Bison', 'Grizzly Bear']
  );

  // New Animals / zoom-in picks next most popular unseen animals strictly in popularity order
  const amazonMore = await discoverMoreAnimalsForBounds(PRESET_REGIONS[3].bounds, {
    existingAnimals: amazonInit.animals,
    region: PRESET_REGIONS[3],
    count: 3,
    offlineOnly: true
  });
  assert.deepEqual(
    amazonMore.map((a) => a.name),
    ['Green Anaconda', 'Poison Dart Frog', 'Giant Otter']
  );

  const sortedCustom = sortAnimalsByPopularity([
    { name: 'B', popularity: 100, observationCount: 10 },
    { name: 'A', popularity: 100, observationCount: 10 },
    { name: 'C', popularity: 200, observationCount: 1 }
  ]);
  assert.deepEqual(
    sortedCustom.map((a) => a.name),
    ['C', 'A', 'B']
  );
  assert.ok(compareByPopularity({ name: 'A', popularity: 2 }, { name: 'B', popularity: 1 }) < 0);
});

test('v1.5 AC-37 dolphin high priority and non-promotion on borrowed fallbacks', async () => {
  assert.equal(isDolphinAnimal({ name: 'Dolphin' }), true);
  assert.equal(isDolphinAnimal({ name: 'River Dolphin' }), true);
  assert.equal(isDolphinAnimal({ name: 'Bottlenose Dolphin' }), true);
  assert.equal(isDolphinAnimal({ name: 'Spinner Dolphin' }), true);
  assert.equal(isDolphinAnimal({ name: 'Dolphin', isBorrowedFallback: true }), false);
  assert.equal(isDolphinAnimal({ name: 'Panda' }), false);

  // Even a low-count live iNaturalist dolphin ranks #1 ahead of high-count animals
  const liveDolphinFirst = normalizeInatResponse(
    {
      results: [
        {
          count: 5000,
          taxon: {
            id: 1,
            preferred_common_name: 'Red Fox',
            iconic_taxon_name: 'Mammalia',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/1/medium.jpg' }
          }
        },
        {
          count: 2,
          taxon: {
            id: 2,
            preferred_common_name: 'Spinner Dolphin',
            iconic_taxon_name: 'Mammalia',
            default_photo: { medium_url: 'https://static.inaturalist.org/photos/2/medium.jpg' }
          }
        }
      ]
    },
    [{ lat: 20, lng: -156 }]
  );
  assert.equal(liveDolphinFirst[0].name, 'Spinner Dolphin');

  // Florida starts with Bottlenose Dolphin at #0, followed by Montessori American Alligator
  const flInit = await discoverAnimalsForRegion(PRESET_REGIONS[1], {
    offlineOnly: true,
    count: 4
  });
  assert.equal(flInit.animals[0].name, 'Bottlenose Dolphin');
  assert.equal(flInit.animals[1].name, 'American Alligator');

  // Non-dolphin regions do not inject hardcoded Dolphin
  for (const id of ['washington', 'canada', 'kenya', 'antarctica']) {
    assert.equal(
      REGION_ANIMALS[id].some((a) => /\bdolphin\b/i.test(a.name)),
      false,
      `Unexpected Dolphin in ${id}`
    );
  }

  // Borrowed fallback dolphin in landlocked custom bounds is not promoted
  const sortedWithBorrowed = sortAnimalsByPopularity([
    { name: 'Red Fox', popularity: 5000 },
    { name: 'Dolphin', popularity: 1000, isBorrowedFallback: true }
  ]);
  assert.equal(sortedWithBorrowed[0].name, 'Red Fox');
});

test('v1.6 Montessori priority, full species names, Wiki cache, and map/viewport controls', async () => {
  assert.equal(isKidFriendlyName('Sulphur-Crested Cockatoo'), true);
  assert.equal(isKidFriendlyName('Japanese Giant Salamander'), true);
  assert.equal(isKidFriendlyName('A'.repeat(29)), false);

  assert.equal(isMontessoriAnimal({ name: 'Tasmanian Devil', montessori: true }), true);
  assert.equal(isMontessoriAnimal({ name: 'Orca' }), true);
  assert.equal(isMontessoriAnimal({ name: 'Koala', isBorrowedFallback: true }), false);
  assert.equal(isMontessoriAnimal({ name: 'Random Beetle' }), false);

  // Ranking: Dolphin -> Montessori -> Popularity
  const ranked = sortAnimalsByPopularity([
    { name: 'Random Beetle', popularity: 999999, observationCount: 999 },
    { name: 'Red Kangaroo', montessori: true, popularity: 100, observationCount: 10 },
    { name: 'Bottlenose Dolphin', popularity: 1, observationCount: 1 }
  ]);
  assert.deepEqual(
    ranked.map((a) => a.name),
    ['Bottlenose Dolphin', 'Red Kangaroo', 'Random Beetle']
  );

  // Montessori staples present in upgraded regions
  assert.ok(REGION_ANIMALS.australia.some((a) => a.name === 'Tasmanian Devil' && a.montessori));
  assert.ok(REGION_ANIMALS['united-states'].some((a) => a.name === 'Pronghorn' && a.montessori));
  assert.ok(REGION_ANIMALS.washington.some((a) => a.name === 'Raccoon' && a.montessori));
  assert.ok(REGION_ANIMALS['south-america'].some((a) => a.name === 'Spectacled Bear' && a.montessori));
  assert.ok(REGION_ANIMALS.europe.some((a) => a.name === 'Eurasian Eagle-Owl' && a.montessori));

  assert.equal(
    getReadingSentence({ name: 'American Alligator' }, PRESET_REGIONS[1]),
    'American Alligator lives in Florida.'
  );
  assert.equal(
    getReadingSentence({ name: 'Giant Panda' }, PRESET_REGIONS.find((r) => r.id === 'china')),
    'Giant Panda lives in China.'
  );

  // Wiki summary cache prevents duplicate fetches for the same wikiTitle
  let wikiCalls = 0;
  const mockFetch = async () => {
    wikiCalls += 1;
    return {
      ok: true,
      json: async () => ({
        title: 'Test Koala',
        thumbnail: { source: 'https://upload.wikimedia.org/koala_cache_test.jpg' }
      })
    };
  };
  const w1 = await fetchWikiSummary('Koala_Cache_Test', { fetchImpl: mockFetch });
  const w2 = await fetchWikiSummary('Koala_Cache_Test', { fetchImpl: mockFetch });
  assert.equal(wikiCalls, 1);
  assert.equal(w1.photoUrl, w2.photoUrl);

  // getBackupAnimalsInBounds deduplicates by compactGuess(name) and wikiTitle
  const amazonInBounds = getBackupAnimalsInBounds(PRESET_REGIONS[3].bounds, 'amazon-forest');
  const seenNames = new Set();
  const seenWikis = new Set();
  for (const a of amazonInBounds) {
    assert.ok(!seenNames.has(a.name.toLowerCase()));
    assert.ok(!seenWikis.has(a.wikiTitle.toLowerCase()));
    seenNames.add(a.name.toLowerCase());
    seenWikis.add(a.wikiTitle.toLowerCase());
  }

  // discoverAnimalsForViewport refreshes animals cleanly
  const vpRes = await discoverAnimalsForViewport(PRESET_REGIONS[2].bounds, {
    preferredRegionId: 'washington',
    count: 10,
    offlineOnly: true
  });
  assert.equal(vpRes.animals.length, 10);
  assert.equal(vpRes.animals[0].name, 'Orca');

  // Verify scrollWheelZoom: false, 2-step no-cors -> CORS retry loader, wheel/auxclick/panHorizontal/Arrow keys wired
  const root = path.resolve(import.meta.dirname, '..');
  const mapViewSrc = fs.readFileSync(path.join(root, 'src/mapView.js'), 'utf8');
  const mainJsSrc = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.ok(mapViewSrc.includes('scrollWheelZoom: false'));
  assert.ok(mapViewSrc.includes('retryWithCors'));
  assert.ok(mapViewSrc.includes("img.crossOrigin = 'anonymous'"));
  assert.ok(mapViewSrc.includes('panHorizontal('));
  assert.ok(mapViewSrc.includes("'auxclick'"));
  assert.ok(mainJsSrc.includes("'ArrowLeft'") && mainJsSrc.includes("'ArrowRight'"));
  assert.ok(mainJsSrc.includes("'ArrowUp'") && mainJsSrc.includes("'ArrowDown'"));
});
