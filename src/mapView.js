import { WORLD_LAND_POLYGONS, projectLatLngToViewport } from './regions.js';
import { getCardDimensionsForCount, solveCardLayout } from './layoutSolver.js';
import { createAnimalStickerDataUri } from './stickers.js';
import { isSafeHttpsUrl } from './animalDiscovery.js';
import { compactGuess, formatAnimalLabel } from './typingMatcher.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const MAP_TILE_PROVIDERS = {
  street: {
    id: 'street',
    label: 'Street',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18
  },
  atlas: {
    id: 'atlas',
    label: 'Atlas',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16
  },
  osm: {
    id: 'osm',
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 18
  }
};

export class MapView {
  constructor(elements, handlers = {}) {
    this.stageEl = elements.stageEl;
    this.leafletEl = elements.leafletEl;
    this.fallbackSvgEl = elements.fallbackSvgEl;
    this.connectorsSvgEl = elements.connectorsSvgEl;
    this.cardsLayerEl = elements.cardsLayerEl;
    this.onCardClick = handlers.onCardClick || (() => {});
    this.onTileStatusChange = handlers.onTileStatusChange || (() => {});
    this.onViewChange = handlers.onViewChange || (() => {});

    this.leafletMap = null;
    this.tileLayer = null;
    this.boundaryLayer = null;
    this.mapStyle = 'street';
    this.providerChain = ['street', 'atlas', 'osm'];
    this.providerIndex = 0;
    this.tileErrors = 0;
    this.tileLoadedCount = 0;
    this.useFallbackTiles = false;
    this.currentRegion = null;
    this.currentAnimals = [];
    this.displayCase = 'upper';
    this.cardElements = new Map();
    this.lastPlacements = new Map();
    this.tileFallbackTimer = null;
    this.baseZoom = null;
    this._prevZoom = null;
    this.viewportBounds = null;
    this.fallbackZoomDelta = 0;
    this._suppressViewEvents = false;
    this._viewChangeTimer = null;
    this._pendingChangeType = null;
    this._lastWheelAt = 0;

    this._initMap();
    this._bindStageControls();
  }

  _buildProviderChain(preferredStyle) {
    return preferredStyle === 'atlas'
      ? ['atlas', 'street', 'osm']
      : ['street', 'atlas', 'osm'];
  }

  _initMap() {
    const hasLeaflet =
      typeof window !== 'undefined' &&
      typeof window.L !== 'undefined' &&
      this.leafletEl;

    if (!hasLeaflet) {
      this._activateFallbackMap();
      return;
    }

    try {
      this.leafletMap = window.L.map(this.leafletEl, {
        minZoom: 2,
        maxZoom: 16,
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        dragging: true,
        keyboard: false,
        boxZoom: false,
        touchZoom: true,
        worldCopyJump: false
      });

      this.boundaryLayer = window.L.layerGroup().addTo(this.leafletMap);
      this._attachTileLayer(this.providerChain[this.providerIndex]);

      this.leafletMap.on('zoomend', () => {
        this.relayout();
        if (this._suppressViewEvents) return;
        const currentZoom = this.leafletMap.getZoom();
        if (!this._pendingChangeType && Number.isFinite(this._prevZoom) && Number.isFinite(currentZoom)) {
          if (currentZoom > this._prevZoom) this._pendingChangeType = 'zoom-in';
          else if (currentZoom < this._prevZoom) this._pendingChangeType = 'zoom-out';
        }
      });

      this.leafletMap.on('moveend', () => {
        this.relayout();
        if (this._suppressViewEvents) return;
        const currentZoom = this.leafletMap.getZoom();
        let changeType = this._pendingChangeType;
        if (!changeType) {
          if (Number.isFinite(this._prevZoom) && Number.isFinite(currentZoom)) {
            if (currentZoom > this._prevZoom) changeType = 'zoom-in';
            else if (currentZoom < this._prevZoom) changeType = 'zoom-out';
            else changeType = 'pan';
          } else {
            changeType = 'pan';
          }
        }
        this._prevZoom = currentZoom;
        this._pendingChangeType = null;
        this._scheduleViewChange(changeType);
      });

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this._activateFallbackMap();
      }
    } catch {
      this.leafletMap = null;
      this._activateFallbackMap();
    }
  }

  _bindStageControls() {
    if (!this.stageEl) return;

    this.stageEl.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const now = Date.now();
        if (now - this._lastWheelAt < 140) return;
        this._lastWheelAt = now;
        if (event.deltaY < 0) {
          this.zoomIn();
        } else if (event.deltaY > 0) {
          this.zoomOut();
        }
      },
      { passive: false }
    );

    this.stageEl.addEventListener('mousedown', (event) => {
      if (event.button === 1) {
        event.preventDefault();
        return;
      }
      if (!this.leafletMap && event.button === 0 && !event.target.closest('.animal-card')) {
        this._startFallbackDrag(event);
      }
    });

    this.stageEl.addEventListener('auxclick', (event) => {
      if (event.button !== 1) return;
      event.preventDefault();
      if (event.shiftKey) {
        this.zoomOut();
      } else {
        this.zoomIn();
      }
    });
  }

  _startFallbackDrag(startEvent) {
    if (!this.viewportBounds || !this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    const width = Math.max(320, rect.width || 800);
    const height = Math.max(300, rect.height || 560);
    const startX = startEvent.clientX;
    const startY = startEvent.clientY;
    const startBounds = this.viewportBounds.map((pair) => [...pair]);
    let moved = false;

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      const [[s, w], [n, e]] = startBounds;
      const lngDelta = -((dx / width) * (e - w));
      const latDelta = (dy / height) * (n - s);
      const nextW = Math.max(-178, Math.min(178 - (e - w), w + lngDelta));
      const nextE = nextW + (e - w);
      const nextS = Math.max(-82, Math.min(82 - (n - s), s + latDelta));
      const nextN = nextS + (n - s);
      this.viewportBounds = [
        [nextS, nextW],
        [nextN, nextE]
      ];
      this.relayout();
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved) {
        this._scheduleViewChange('pan');
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  _scaleViewportBounds(factor) {
    const base = this.viewportBounds || this.currentRegion?.bounds || [
      [-60, -160],
      [70, 160]
    ];
    const [[south, west], [north, east]] = base;
    const centerLat = (south + north) / 2;
    const centerLng = (west + east) / 2;
    const halfLat = Math.max(0.75, Math.min(70, ((north - south) / 2) * factor));
    const halfLng = Math.max(1.0, Math.min(150, ((east - west) / 2) * factor));
    this.viewportBounds = [
      [Math.max(-82, centerLat - halfLat), Math.max(-178, centerLng - halfLng)],
      [Math.min(82, centerLat + halfLat), Math.min(178, centerLng + halfLng)]
    ];
  }

  _scheduleViewChange(changeType = 'pan') {
    if (this._suppressViewEvents) return;
    if (this._viewChangeTimer) {
      clearTimeout(this._viewChangeTimer);
    }
    this._viewChangeTimer = setTimeout(() => {
      this._viewChangeTimer = null;
      this._emitViewChange(changeType);
    }, 280);
  }

  _emitViewChange(changeType = 'pan') {
    if (!this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    const stageWidth = Math.max(320, Math.round(rect.width || 800));
    const stageHeight = Math.max(300, Math.round(rect.height || 560));

    let zoomDelta = this.fallbackZoomDelta;
    let visibleBounds = this.viewportBounds ||
      this.currentRegion?.bounds || [
        [-60, -160],
        [70, 160]
      ];

    if (this.leafletMap) {
      const currentZoom = this.leafletMap.getZoom();
      if (Number.isFinite(this.baseZoom) && Number.isFinite(currentZoom)) {
        zoomDelta = currentZoom - this.baseZoom;
      }
      const b = this.leafletMap.getBounds();
      if (b) {
        visibleBounds = [
          [b.getSouth(), b.getWest()],
          [b.getNorth(), b.getEast()]
        ];
        this.viewportBounds = visibleBounds;
      }
    }

    this.onViewChange({
      changeType,
      zoomDelta,
      visibleBounds,
      stageWidth,
      stageHeight
    });
  }

  _attachTileLayer(providerId) {
    if (!this.leafletMap || typeof window === 'undefined' || !window.L) return;
    const provider = MAP_TILE_PROVIDERS[providerId] || MAP_TILE_PROVIDERS.street;

    if (this.tileLayer) {
      this.tileLayer.off('tileload tileerror');
      this.leafletMap.removeLayer(this.tileLayer);
      this.tileLayer = null;
    }

    this.tileErrors = 0;
    this.tileLoadedCount = 0;
    this.tileLayer = window.L.tileLayer(provider.url, {
      maxZoom: provider.maxZoom,
      crossOrigin: true
    });

    this.tileLayer.on('tileload', () => {
      this.tileLoadedCount += 1;
      if (this.tileFallbackTimer) {
        clearTimeout(this.tileFallbackTimer);
        this.tileFallbackTimer = null;
      }
      if (this.useFallbackTiles) {
        this.useFallbackTiles = false;
        this.fallbackSvgEl?.classList.remove('is-visible');
        this.onTileStatusChange(false, providerId);
      }
    });

    this.tileLayer.on('tileerror', () => {
      this.tileErrors += 1;
      if (this.tileErrors >= 3 && this.tileLoadedCount === 0) {
        this._advanceTileProvider();
      }
    });

    this.tileLayer.addTo(this.leafletMap);
  }

  _advanceTileProvider() {
    if (this.providerIndex + 1 < this.providerChain.length) {
      this.providerIndex += 1;
      this._attachTileLayer(this.providerChain[this.providerIndex]);
      return;
    }
    this._activateFallbackMap();
  }

  _activateFallbackMap() {
    this.useFallbackTiles = true;
    this.fallbackSvgEl?.classList.add('is-visible');
    this._renderFallbackSvg();
    this.onTileStatusChange(true, 'offline');
  }

  getMapStyle() {
    return this.mapStyle;
  }

  setMapStyle(style) {
    const next = style === 'atlas' ? 'atlas' : 'street';
    this.mapStyle = next;
    this.providerChain = this._buildProviderChain(next);
    this.providerIndex = 0;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this._activateFallbackMap();
      return next;
    }

    if (this.leafletMap) {
      this.useFallbackTiles = false;
      this.fallbackSvgEl?.classList.remove('is-visible');
      this._attachTileLayer(this.providerChain[0]);
      this._scheduleTileSafetyTimer();
      this.onTileStatusChange(false, next);
    }
    return next;
  }

  _scheduleTileSafetyTimer() {
    if (this.tileFallbackTimer) {
      clearTimeout(this.tileFallbackTimer);
      this.tileFallbackTimer = null;
    }
    if (!this.leafletMap) return;
    this.tileFallbackTimer = setTimeout(() => {
      if (this.tileLoadedCount === 0 && !this.useFallbackTiles) {
        this._activateFallbackMap();
      }
    }, 4500);
  }

  _renderBoundaryOverlay(region) {
    if (!this.boundaryLayer || typeof window === 'undefined' || !window.L) return;
    this.boundaryLayer.clearLayers();

    const strokeColor = region?.color || '#0284c7';
    if (Array.isArray(region?.boundaryPolygon) && region.boundaryPolygon.length >= 3) {
      window.L.polygon(region.boundaryPolygon, {
        color: strokeColor,
        weight: 3,
        opacity: 0.9,
        fillColor: strokeColor,
        fillOpacity: 0.09,
        interactive: false
      }).addTo(this.boundaryLayer);
      return;
    }

    if (region?.geojson) {
      try {
        window.L.geoJSON(region.geojson, {
          style: {
            color: strokeColor,
            weight: 3,
            opacity: 0.9,
            fillColor: strokeColor,
            fillOpacity: 0.09
          },
          interactive: false
        }).addTo(this.boundaryLayer);
      } catch {
        // Ignore malformed external GeoJSON polygons.
      }
    }
  }

  setRegion(region) {
    this.currentRegion = region;
    this.viewportBounds = region.bounds.map((pair) => [...pair]);
    this.fallbackZoomDelta = 0;
    this._pendingChangeType = null;
    this.providerChain = this._buildProviderChain(this.mapStyle);
    this.providerIndex = 0;

    if (this._viewChangeTimer) {
      clearTimeout(this._viewChangeTimer);
      this._viewChangeTimer = null;
    }

    if (this.leafletMap) {
      this._suppressViewEvents = true;
      try {
        this.leafletMap.invalidateSize({ animate: false });
        this.leafletMap.fitBounds(region.bounds, {
          padding: [28, 28],
          animate: false
        });
        this.baseZoom = this.leafletMap.getZoom();
        this._prevZoom = this.baseZoom;
      } finally {
        this._suppressViewEvents = false;
      }
      this._renderBoundaryOverlay(region);
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        this._attachTileLayer(this.providerChain[0]);
        this._scheduleTileSafetyTimer();
      } else {
        this._activateFallbackMap();
      }
    }

    if (this.useFallbackTiles || !this.leafletMap) {
      this._renderFallbackSvg();
    }
  }

  zoomIn() {
    this._pendingChangeType = 'zoom-in';
    if (this.leafletMap) {
      const current = this.leafletMap.getZoom();
      const maxZoom = this.leafletMap.getMaxZoom ? this.leafletMap.getMaxZoom() : 16;
      if (current >= maxZoom) {
        this._pendingChangeType = null;
        return;
      }
      this.leafletMap.zoomIn(1, { animate: false });
      return;
    }

    this.fallbackZoomDelta = Math.min(8, this.fallbackZoomDelta + 1);
    this._scaleViewportBounds(0.72);
    this.relayout();
    this._scheduleViewChange('zoom-in');
  }

  zoomOut() {
    this._pendingChangeType = 'zoom-out';
    if (this.leafletMap) {
      const current = this.leafletMap.getZoom();
      const minZoom = this.leafletMap.getMinZoom ? this.leafletMap.getMinZoom() : 2;
      if (current <= minZoom) {
        this._pendingChangeType = null;
        return;
      }
      this.leafletMap.zoomOut(1, { animate: false });
      return;
    }

    this.fallbackZoomDelta = Math.max(-4, this.fallbackZoomDelta - 1);
    this._scaleViewportBounds(1.38);
    this.relayout();
    this._scheduleViewChange('zoom-out');
  }

  panHorizontal(direction) {
    const dir = direction < 0 ? -1 : 1;
    this._pendingChangeType = 'pan';

    if (this.leafletMap) {
      const width = Math.max(320, this.stageEl?.getBoundingClientRect().width || 800);
      this.leafletMap.panBy([Math.round(width * 0.22) * dir, 0], { animate: false });
      return;
    }

    const base = this.viewportBounds || this.currentRegion?.bounds || [
      [-60, -160],
      [70, 160]
    ];
    const [[south, west], [north, east]] = base;
    const span = east - west;
    const shift = span * 0.22 * dir;
    const nextWest = Math.max(-178, Math.min(178 - span, west + shift));
    this.viewportBounds = [
      [south, nextWest],
      [north, nextWest + span]
    ];
    this.relayout();
    this._scheduleViewChange('pan');
  }

  resetView() {
    if (this._viewChangeTimer) {
      clearTimeout(this._viewChangeTimer);
      this._viewChangeTimer = null;
    }
    this.fallbackZoomDelta = 0;
    if (this.currentRegion?.bounds) {
      this.viewportBounds = this.currentRegion.bounds.map((pair) => [...pair]);
    }

    if (this.leafletMap && this.currentRegion) {
      this._suppressViewEvents = true;
      try {
        this.leafletMap.invalidateSize({ animate: false });
        this.leafletMap.fitBounds(this.currentRegion.bounds, {
          padding: [28, 28],
          animate: false
        });
        this.baseZoom = this.leafletMap.getZoom();
        this._prevZoom = this.baseZoom;
      } finally {
        this._suppressViewEvents = false;
      }
    }
    this.relayout();
    this._scheduleViewChange('reset');
  }

  setDisplayCase(displayCase) {
    this.displayCase = displayCase;
    for (const animal of this.currentAnimals) {
      const card = this.cardElements.get(animal.id);
      if (!card) continue;
      const label = card.querySelector('.card-label');
      if (label) {
        label.textContent = formatAnimalLabel(animal.name, this.displayCase);
      }
    }
  }

  _projectPoint(lat, lng) {
    const rect = this.stageEl.getBoundingClientRect();
    const width = Math.max(320, rect.width || 800);
    const height = Math.max(300, rect.height || 560);

    if (this.leafletMap) {
      const pt = this.leafletMap.latLngToContainerPoint([lat, lng]);
      if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        return { x: pt.x, y: pt.y };
      }
    }

    const bounds = this.viewportBounds ||
      this.currentRegion?.bounds || [
        [-60, -160],
        [70, 160]
      ];
    return projectLatLngToViewport(lat, lng, bounds, width, height);
  }

  _renderFallbackSvg() {
    if (!this.fallbackSvgEl || !this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width || 800));
    const height = Math.max(300, Math.round(rect.height || 560));

    this.fallbackSvgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.fallbackSvgEl.replaceChildren();

    const bg = document.createElementNS(SVG_NS, 'rect');
    bg.setAttribute('width', String(width));
    bg.setAttribute('height', String(height));
    bg.setAttribute('fill', '#DFF4FF');
    this.fallbackSvgEl.appendChild(bg);

    for (let i = 1; i <= 4; i += 1) {
      const y = Math.round((height * i) / 5);
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', '0');
      line.setAttribute('y1', String(y));
      line.setAttribute('x2', String(width));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', '#CBEAFD');
      line.setAttribute('stroke-width', '1');
      line.setAttribute('stroke-dasharray', '6 6');
      this.fallbackSvgEl.appendChild(line);
    }

    for (const poly of WORLD_LAND_POLYGONS) {
      const points = poly
        .map(([lng, lat]) => {
          const pt = this._projectPoint(lat, lng);
          return `${Math.round(pt.x)},${Math.round(pt.y)}`;
        })
        .join(' ');
      const polygon = document.createElementNS(SVG_NS, 'polygon');
      polygon.setAttribute('points', points);
      polygon.setAttribute('fill', '#E9F7D4');
      polygon.setAttribute('stroke', '#B8DFA0');
      polygon.setAttribute('stroke-width', '2');
      polygon.setAttribute('stroke-linejoin', 'round');
      this.fallbackSvgEl.appendChild(polygon);
    }

    if (Array.isArray(this.currentRegion?.boundaryPolygon)) {
      const points = this.currentRegion.boundaryPolygon
        .map(([lat, lng]) => {
          const pt = this._projectPoint(lat, lng);
          return `${Math.round(pt.x)},${Math.round(pt.y)}`;
        })
        .join(' ');
      const statePoly = document.createElementNS(SVG_NS, 'polygon');
      statePoly.setAttribute('points', points);
      statePoly.setAttribute('fill', this.currentRegion.color || '#38BDF8');
      statePoly.setAttribute('fill-opacity', '0.14');
      statePoly.setAttribute('stroke', this.currentRegion.color || '#0284C7');
      statePoly.setAttribute('stroke-width', '3');
      statePoly.setAttribute('stroke-linejoin', 'round');
      this.fallbackSvgEl.appendChild(statePoly);
    }
  }

  _getCardDimensions() {
    const stageWidth = this.stageEl?.getBoundingClientRect().width || 800;
    return getCardDimensionsForCount(stageWidth, this.currentAnimals.length);
  }

  _createCardElement(animal) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'animal-card';
    card.dataset.animalId = animal.id;
    card.dataset.matched = animal.matched ? 'true' : 'false';
    card.setAttribute('aria-label', animal.name);
    if (animal.matched) {
      card.classList.add('is-matched');
    }

    const photoWrap = document.createElement('div');
    photoWrap.className = 'card-photo-wrap';

    const img = document.createElement('img');
    img.className = 'card-photo';
    img.alt = animal.name;
    img.loading = 'eager';
    img.referrerPolicy = 'no-referrer';
    img.setAttribute('referrerpolicy', 'no-referrer');

    const stickerUri = createAnimalStickerDataUri(animal);
    let loadTimer = null;
    let retriedWithCors = false;
    let usedSecondaryPhoto = false;
    let activeUrl = isSafeHttpsUrl(animal.photoUrl)
      ? animal.photoUrl
      : isSafeHttpsUrl(animal.fallbackPhotoUrl)
        ? animal.fallbackPhotoUrl
        : '';

    const applyStickerFallback = () => {
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      if (img.dataset.fallbackApplied === '1') return;
      img.dataset.fallbackApplied = '1';
      img.removeAttribute('crossorigin');
      img.crossOrigin = null;
      img.src = stickerUri;
      card.classList.add('is-sticker-photo');
    };

    const retryWithCors = () => {
      if (img.dataset.fallbackApplied === '1') return;
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      if (retriedWithCors) {
        if (!usedSecondaryPhoto && isSafeHttpsUrl(animal.fallbackPhotoUrl) && animal.fallbackPhotoUrl !== activeUrl) {
          usedSecondaryPhoto = true;
          activeUrl = animal.fallbackPhotoUrl;
          img.crossOrigin = 'anonymous';
          img.src = '';
          img.src = activeUrl;
          loadTimer = setTimeout(() => {
            if (!img.complete || img.naturalWidth === 0) {
              applyStickerFallback();
            }
          }, 4500);
          return;
        }
        applyStickerFallback();
        return;
      }
      if (!activeUrl) {
        applyStickerFallback();
        return;
      }
      retriedWithCors = true;
      img.crossOrigin = 'anonymous';
      img.src = '';
      img.src = activeUrl;
      loadTimer = setTimeout(() => {
        if (!img.complete || img.naturalWidth === 0) {
          retryWithCors();
        }
      }, 4500);
    };

    img.addEventListener('load', () => {
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
    });
    img.addEventListener('error', retryWithCors);

    if (activeUrl) {
      img.src = activeUrl;
      loadTimer = setTimeout(() => {
        if (!img.complete || img.naturalWidth === 0) {
          retryWithCors();
        }
      }, 2000);
    } else {
      applyStickerFallback();
    }

    const badge = document.createElement('span');
    badge.className = 'card-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = '★';

    photoWrap.appendChild(img);
    photoWrap.appendChild(badge);

    const label = document.createElement('span');
    label.className = 'card-label';
    if (String(animal.name || '').trim().length >= 16) {
      label.classList.add('is-long-name');
    }
    label.textContent = formatAnimalLabel(animal.name, this.displayCase);

    card.appendChild(photoWrap);
    card.appendChild(label);

    card.addEventListener('click', () => {
      card.classList.remove('is-nudged-bounce');
      void card.offsetWidth;
      card.classList.add('is-nudged-bounce');
      this.onCardClick(animal);
    });

    return card;
  }

  renderAnimals(animals) {
    this.currentAnimals = [...animals];
    this.cardElements.clear();
    this.cardsLayerEl.replaceChildren();

    const dims = this._getCardDimensions();
    this.stageEl.style.setProperty('--card-w', `${dims.width}px`);
    this.stageEl.style.setProperty('--card-h', `${dims.height}px`);
    this.stageEl.classList.toggle('is-dense', dims.dense);

    const fragment = document.createDocumentFragment();
    for (const animal of this.currentAnimals) {
      const card = this._createCardElement(animal);
      this.cardElements.set(animal.id, card);
      fragment.appendChild(card);
    }

    this.cardsLayerEl.appendChild(fragment);
    this.relayout();
  }

  appendAnimals(newAnimals) {
    if (!Array.isArray(newAnimals) || newAnimals.length === 0) return [];
    const existingKeys = new Set(this.currentAnimals.map((a) => compactGuess(a.name)));
    const added = [];
    const fragment = document.createDocumentFragment();

    for (const animal of newAnimals) {
      const key = compactGuess(animal.name);
      if (!key || existingKeys.has(key) || this.cardElements.has(animal.id)) {
        continue;
      }
      existingKeys.add(key);
      const card = this._createCardElement(animal);
      this.cardElements.set(animal.id, card);
      fragment.appendChild(card);
      this.currentAnimals.push(animal);
      added.push(animal);
    }

    if (added.length > 0) {
      this.cardsLayerEl.appendChild(fragment);
      this.relayout();
    }
    return added;
  }

  relayout() {
    if (!this.stageEl || this.currentAnimals.length === 0) return;

    if (this.leafletMap) {
      this.leafletMap.invalidateSize({ animate: false });
    }

    if (this.useFallbackTiles || !this.leafletMap) {
      this._renderFallbackSvg();
    }

    const rect = this.stageEl.getBoundingClientRect();
    const stageWidth = Math.max(320, Math.round(rect.width || 800));
    const stageHeight = Math.max(300, Math.round(rect.height || 560));
    const dims = this._getCardDimensions();

    this.stageEl.style.setProperty('--card-w', `${dims.width}px`);
    this.stageEl.style.setProperty('--card-h', `${dims.height}px`);
    this.stageEl.classList.toggle('is-dense', dims.dense);

    const items = this.currentAnimals.map((animal) => {
      const pt = this._projectPoint(animal.lat, animal.lng);
      return {
        id: animal.id,
        anchorX: pt.x,
        anchorY: pt.y,
        width: dims.width,
        height: dims.height
      };
    });

    const placed = solveCardLayout(
      items,
      { width: stageWidth, height: stageHeight, padding: 12 },
      { gap: 10 }
    );

    this.lastPlacements.clear();
    this.connectorsSvgEl.setAttribute('viewBox', `0 0 ${stageWidth} ${stageHeight}`);
    this.connectorsSvgEl.replaceChildren();

    for (const pos of placed) {
      this.lastPlacements.set(pos.id, pos);
      const card = this.cardElements.get(pos.id);
      if (card) {
        card.style.left = `${pos.x}px`;
        card.style.top = `${pos.y}px`;
      }

      if (pos.isNudged) {
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', String(pos.anchorX));
        line.setAttribute('y1', String(pos.anchorY));
        line.setAttribute('x2', String(pos.centerX));
        line.setAttribute('y2', String(pos.centerY));
        line.setAttribute('stroke', '#38BDF8');
        line.setAttribute('stroke-width', '2');
        line.setAttribute('stroke-dasharray', '4 4');
        line.setAttribute('stroke-opacity', '0.7');
        this.connectorsSvgEl.appendChild(line);

        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', String(pos.anchorX));
        dot.setAttribute('cy', String(pos.anchorY));
        dot.setAttribute('r', '4.5');
        dot.setAttribute('fill', '#F59E0B');
        dot.setAttribute('stroke', '#FFFFFF');
        dot.setAttribute('stroke-width', '2');
        this.connectorsSvgEl.appendChild(dot);
      }
    }
  }

  updateCardStates(animals, highlightedIds = new Set()) {
    for (const animal of animals) {
      const card = this.cardElements.get(animal.id);
      if (!card) continue;
      card.dataset.matched = animal.matched ? 'true' : 'false';
      card.classList.toggle('is-matched', Boolean(animal.matched));
      card.classList.toggle('is-prefix-hint', !animal.matched && highlightedIds.has(animal.id));
    }
  }

  celebrateCard(animalId) {
    const card = this.cardElements.get(animalId);
    if (!card) return null;
    card.dataset.matched = 'true';
    card.classList.add('is-matched', 'is-just-matched');
    card.classList.remove('is-prefix-hint');

    setTimeout(() => {
      card.classList.remove('is-just-matched');
    }, 900);

    const pos = this.lastPlacements.get(animalId);
    if (!pos || !this.stageEl) return null;
    const rect = this.stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      xPct: (pos.centerX / rect.width) * 100,
      yPct: (pos.centerY / rect.height) * 100
    };
  }
}
