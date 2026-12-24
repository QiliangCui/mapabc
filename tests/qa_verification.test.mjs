import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { PRESET_REGIONS, getRegionById, projectLatLngToViewport } from '../src/regions.js';
import { REGION_ANIMALS, getBackupAnimalsForRegion, getBackupAnimalsNearBounds } from '../src/animalsData.js';
import {
  discoverAnimalsForRegion,
  fetchInatSpecies,
  fetchWikiSummary,
  geocodePlace,
  isKidFriendlyName,
  isSafeHttpsUrl,
  normalizeInatResponse,
  normalizeNominatimResult,
  normalizeWikiSummary,
  selectRoundAnimals
} from '../src/animalDiscovery.js';
import { hasAnyOverlap, solveCardLayout } from '../src/layoutSolver.js';
import {
  compactGuess,
  findPrefixMatches,
  formatAnimalLabel,
  matchAnimalGuess,
  normalizeGuess
} from '../src/typingMatcher.js';
import { createAnimalStickerDataUri, createAnimalStickerSvg } from '../src/stickers.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

test('all 14 preset regions have >= 20 animals with valid coords and category diversity', () => {
  assert.equal(PRESET_REGIONS.length, 14);
  for (const region of PRESET_REGIONS) {
    const pool = getBackupAnimalsForRegion(region.id);
    assert.ok(pool.length >= 20, `${region.id} has only ${pool.length} animals`);

    const categories = new Set();
    const [[south, west], [north, east]] = region.bounds;
    for (const animal of pool) {
      assert.ok(animal.id && typeof animal.id === 'string');
      assert.ok(isKidFriendlyName(animal.name), `Bad name: ${animal.name}`);
      assert.ok(animal.lat >= south && animal.lat <= north, `${animal.name} lat out of bounds`);
      assert.ok(animal.lng >= west && animal.lng <= east, `${animal.name} lng out of bounds`);
      categories.add(animal.category);
    }
    assert.ok(categories.size >= 2, `${region.id} should span >= 2 animal categories`);
  }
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

  // Already matched should not appear in prefix hints.
  assert.equal(findPrefixMatches('sea', round).length, 0);

  assert.equal(matchAnimalGuess('  giant  panda ', round).status, 'matched');
  assert.equal(matchAnimalGuess('giant-panda', round).status, 'matched');
  assert.equal(matchAnimalGuess('GIANTPANDA', round).status, 'matched');
  assert.equal(matchAnimalGuess('sea otter', round).status, 'already-matched');
  assert.equal(matchAnimalGuess('SEA-OTTER', round).status, 'already-matched');
  assert.equal(matchAnimalGuess('penguin', round).status, 'none');
  assert.equal(matchAnimalGuess('   ', round).status, 'none');
});

test('de-overlap layout solver guarantees 0 overlaps across all 14 preset regions at desktop and tablet viewports', () => {
  const viewports = [
    { width: 928, height: 680, cardW: 108, cardH: 114 },
    { width: 672, height: 600, cardW: 94, cardH: 102 },
    { width: 520, height: 480, cardW: 94, cardH: 102 }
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

test('API discovery normalizes live results, avoids forbidden headers, and falls back gracefully on errors', async () => {
  const seenFetchOptions = [];
  const mockFetchSuccess = async (url, opts) => {
    seenFetchOptions.push({ url, opts });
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
              boundingbox: ['35.5', '35.8', '139.5', '139.9']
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

  // Verify zero forbidden headers (like User-Agent) in fetch calls.
  for (const call of seenFetchOptions) {
    const headers = call.opts?.headers || {};
    assert.equal('User-Agent' in headers, false);
    assert.equal('user-agent' in headers, false);
  }

  // Verify graceful fallback when APIs fail or throw.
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
