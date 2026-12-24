import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { PRESET_REGIONS, projectLatLngToViewport } from '../src/regions.js';
import { REGION_ANIMALS, getBackupAnimalsForRegion, getBackupAnimalsNearBounds } from '../src/animalsData.js';
import {
  discoverAnimalsForRegion,
  isKidFriendlyName,
  isSafeHttpsUrl,
  normalizeInatResponse,
  normalizeNominatimResult,
  normalizeWikiSummary,
  selectRoundAnimals
} from '../src/animalDiscovery.js';
import { hasAnyOverlap, solveCardLayout } from '../src/layoutSolver.js';
import {
  findPrefixMatches,
  formatAnimalLabel,
  matchAnimalGuess,
  normalizeGuess
} from '../src/typingMatcher.js';
import { createAnimalStickerDataUri } from '../src/stickers.js';

const EXPECTED_REGIONS = [
  'United States',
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

test('all 14 preset regions exist with valid bounds and >= 20 unique animals inside bounds', () => {
  assert.equal(PRESET_REGIONS.length, 14);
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
