/**
 * Reusable MapLibre GL JS (v5.24.1) 3D/2D World Globe component
 * for Topografie Trainer (maps.meijssen.com — shared by /wereld and /vlaggen).
 *
 * Key design choices:
 * - Single inline MapLibre style (never calls setStyle() on basemap switch,
 *   preserving globe projection and all runtime GeoJSON overlays).
 * - GPU-rendered GeoJSON layers only (no DOM Markers, ensuring true 3D globe
 *   backface occlusion).
 * - Instant, offline-safe Normal basemap rendered from local country polygons
 *   plus Esri World Imagery raster layer for Satellite mode.
 * - Safe camera framing (clamped padding against MapLibre v5.24.1 bug #8538).
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.WorldGlobe = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const EMPTY_FC = { type: 'FeatureCollection', features: [] };

  const CONTINENT_VIEWS = {
    'all': { center: [14, 18], zoom: 1.55 },
    'Europa': { center: [15, 53], zoom: 3.25 },
    'Azië': { center: [88, 34], zoom: 2.35 },
    'Afrika': { center: [20, 2], zoom: 2.55 },
    'Noord-Amerika': { center: [-96, 40], zoom: 2.35 },
    'Zuid-Amerika': { center: [-60, -18], zoom: 2.65 },
    'Oceanië': { center: [142, -20], zoom: 2.85 }
  };

  const NORMAL_LAYERS = [
    'basemap-normal-ocean',
    'basemap-normal-land-fill',
    'basemap-normal-land-border'
  ];

  const SATELLITE_LAYERS = [
    'basemap-satellite-bg',
    'basemap-satellite-raster'
  ];

  const MICROSTATE_LAYERS = [
    'microstates-halo',
    'microstates-core'
  ];

  function normalizeLngLatInput(input) {
    if (!input) return null;
    if (Array.isArray(input) && input.length >= 2) {
      const lon = root.WorldGeometry ? root.WorldGeometry.normalizeLon(input[0]) : input[0];
      return [lon, input[1]];
    }
    if (typeof input === 'object' && Number.isFinite(input.lng) && Number.isFinite(input.lat)) {
      const lon = root.WorldGeometry ? root.WorldGeometry.normalizeLon(input.lng) : input.lng;
      return [lon, input.lat];
    }
    return null;
  }

  function buildInitialStyle(initialProjection, initialBaseLayer, showMicrostateDots) {
    const normalVis = initialBaseLayer === 'satellite' ? 'none' : 'visible';
    const satVis = initialBaseLayer === 'satellite' ? 'visible' : 'none';
    const microVis = showMicrostateDots ? 'visible' : 'none';

    return {
      version: 8,
      projection: { type: initialProjection === 'mercator' ? 'mercator' : 'globe' },
      sky: {
        'atmosphere-blend': [
          'interpolate',
          ['linear'],
          ['zoom'],
          0, 1,
          5, 1,
          7, 0
        ]
      },
      sources: {
        'esri-satellite': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Kaartgegevens &copy; Esri, Maxar, Earthstar Geographics'
        },
        'countries-base': {
          type: 'geojson',
          data: EMPTY_FC
        },
        'microstates-points': {
          type: 'geojson',
          data: EMPTY_FC
        },
        'target-feature': {
          type: 'geojson',
          data: EMPTY_FC
        },
        'target-point-ring': {
          type: 'geojson',
          data: EMPTY_FC
        },
        'error-arc': {
          type: 'geojson',
          data: EMPTY_FC
        },
        'guess-point': {
          type: 'geojson',
          data: EMPTY_FC
        }
      },
      layers: [
        // --- Normal blind basemap (instant, label-free, self-hosted polygons) ---
        {
          id: 'basemap-normal-ocean',
          type: 'background',
          layout: { visibility: normalVis },
          paint: {
            'background-color': '#cbe1f4'
          }
        },
        {
          id: 'basemap-normal-land-fill',
          type: 'fill',
          source: 'countries-base',
          layout: { visibility: normalVis },
          paint: {
            'fill-color': '#f4f1ea',
            'fill-opacity': 1
          }
        },
        {
          id: 'basemap-normal-land-border',
          type: 'line',
          source: 'countries-base',
          layout: {
            visibility: normalVis,
            'line-join': 'round',
            'line-cap': 'round'
          },
          paint: {
            'line-color': '#9fb2c5',
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              1, 0.55,
              4, 0.95,
              8, 1.4
            ]
          }
        },

        // --- Satellite blind basemap (Esri World Imagery + dark fallback) ---
        {
          id: 'basemap-satellite-bg',
          type: 'background',
          layout: { visibility: satVis },
          paint: {
            'background-color': '#0b1628'
          }
        },
        {
          id: 'basemap-satellite-raster',
          type: 'raster',
          source: 'esri-satellite',
          layout: { visibility: satVis },
          paint: {
            'raster-opacity': 1,
            'raster-fade-duration': 200
          }
        },

        // --- Subtle GPU indicators for the 25 microstates (< 1,000 km²) ---
        {
          id: 'microstates-halo',
          type: 'circle',
          source: 'microstates-points',
          layout: { visibility: microVis },
          paint: {
            'circle-radius': [
              'interpolate', ['linear'], ['zoom'],
              1, 4.5,
              4, 6.5,
              6, 8,
              8, 10
            ],
            'circle-color': 'rgba(37, 99, 235, 0.16)',
            'circle-opacity': [
              'interpolate', ['linear'], ['zoom'],
              0, 0.85,
              5.5, 0.75,
              7.5, 0
            ],
            'circle-stroke-width': 1,
            'circle-stroke-color': 'rgba(37, 99, 235, 0.45)',
            'circle-stroke-opacity': [
              'interpolate', ['linear'], ['zoom'],
              0, 0.75,
              5.5, 0.6,
              7.5, 0
            ]
          }
        },
        {
          id: 'microstates-core',
          type: 'circle',
          source: 'microstates-points',
          layout: { visibility: microVis },
          paint: {
            'circle-radius': [
              'interpolate', ['linear'], ['zoom'],
              1, 2.2,
              4, 3.0,
              6, 3.5,
              8, 2.0
            ],
            'circle-color': '#2563eb',
            'circle-opacity': [
              'interpolate', ['linear'], ['zoom'],
              0, 0.8,
              5.5, 0.7,
              7.5, 0
            ],
            'circle-stroke-width': 1,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-opacity': [
              'interpolate', ['linear'], ['zoom'],
              0, 0.85,
              5.5, 0.7,
              7.5, 0
            ]
          }
        },

        // --- Revealed target GeoFeature overlays (green = correct, orange = incorrect) ---
        {
          id: 'target-fill',
          type: 'fill',
          source: 'target-feature',
          filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
          paint: {
            'fill-color': [
              'match', ['get', '_resultStatus'],
              'correct', '#22c55e',
              '#f97316'
            ],
            'fill-opacity': 0.4
          }
        },
        {
          id: 'target-outline',
          type: 'line',
          source: 'target-feature',
          filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
          layout: {
            'line-join': 'round',
            'line-cap': 'round'
          },
          paint: {
            'line-color': [
              'match', ['get', '_resultStatus'],
              'correct', '#15803d',
              '#ea580c'
            ],
            'line-width': 2.5
          }
        },
        {
          id: 'target-line-casing',
          type: 'line',
          source: 'target-feature',
          filter: ['in', ['geometry-type'], ['literal', ['LineString', 'MultiLineString']]],
          layout: {
            'line-join': 'round',
            'line-cap': 'round'
          },
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.88)',
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              1, 5.5,
              6, 7.5
            ]
          }
        },
        {
          id: 'target-line',
          type: 'line',
          source: 'target-feature',
          filter: ['in', ['geometry-type'], ['literal', ['LineString', 'MultiLineString']]],
          layout: {
            'line-join': 'round',
            'line-cap': 'round'
          },
          paint: {
            'line-color': [
              'match', ['get', '_resultStatus'],
              'correct', '#16a34a',
              '#ea580c'
            ],
            'line-width': [
              'interpolate', ['linear'], ['zoom'],
              1, 3.2,
              6, 4.8
            ]
          }
        },
        {
          id: 'target-point-halo',
          type: 'circle',
          source: 'target-point-ring',
          paint: {
            'circle-radius': 15,
            'circle-color': [
              'match', ['get', '_resultStatus'],
              'correct', 'rgba(34, 197, 94, 0.28)',
              'rgba(249, 115, 22, 0.28)'
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': [
              'match', ['get', '_resultStatus'],
              'correct', '#16a34a',
              '#ea580c'
            ]
          }
        },
        {
          id: 'target-point-core',
          type: 'circle',
          source: 'target-point-ring',
          paint: {
            'circle-radius': 6,
            'circle-color': [
              'match', ['get', '_resultStatus'],
              'correct', '#16a34a',
              '#ea580c'
            ],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff'
          }
        },

        // --- Geodesic SLERP error arc (dashed line from Gok to nearestPoint) ---
        {
          id: 'error-arc-casing',
          type: 'line',
          source: 'error-arc',
          layout: {
            'line-cap': 'round',
            'line-join': 'round'
          },
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.72)',
            'line-width': 4.2
          }
        },
        {
          id: 'error-arc-line',
          type: 'line',
          source: 'error-arc',
          layout: {
            'line-cap': 'round',
            'line-join': 'round'
          },
          paint: {
            'line-color': '#dc2626',
            'line-width': 2.4,
            'line-dasharray': [2.5, 2.2]
          }
        },

        // --- Player Gok marker (GPU circle layer for proper 3D globe occlusion) ---
        {
          id: 'guess-point-halo',
          type: 'circle',
          source: 'guess-point',
          paint: {
            'circle-radius': 14,
            'circle-color': 'rgba(239, 68, 68, 0.26)',
            'circle-stroke-width': 1.5,
            'circle-stroke-color': 'rgba(239, 68, 68, 0.55)'
          }
        },
        {
          id: 'guess-point-core',
          type: 'circle',
          source: 'guess-point',
          paint: {
            'circle-radius': 6.5,
            'circle-color': '#ef4444',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff'
          }
        }
      ]
    };
  }

  /**
   * Create a new reusable WorldGlobe instance bound to a DOM container id or element.
   */
  function create(containerId, options) {
    if (typeof maplibregl === 'undefined') {
      throw new Error('WorldGlobe vereist vendor/maplibre-gl.js (maplibregl niet geladen).');
    }

    const opts = options || {};
    let currentProjection = opts.initialProjection === 'mercator' ? 'mercator' : 'globe';
    let currentBaseLayer = opts.initialBaseLayer === 'satellite' ? 'satellite' : 'normal';
    let showMicrostateDots = opts.showMicrostateDots !== false;
    let isStyleLoaded = false;
    let pendingCountriesGeojson = null;
    let clickHandler = typeof opts.onClick === 'function' ? opts.onClick : null;

    const initialCenter = Array.isArray(opts.center) ? opts.center : CONTINENT_VIEWS.all.center;
    const initialZoom = Number.isFinite(opts.zoom) ? opts.zoom : CONTINENT_VIEWS.all.zoom;

    const map = new maplibregl.Map({
      container: containerId,
      style: buildInitialStyle(currentProjection, currentBaseLayer, showMicrostateDots),
      center: initialCenter,
      zoom: initialZoom,
      minZoom: Number.isFinite(opts.minZoom) ? opts.minZoom : 0.8,
      maxZoom: Number.isFinite(opts.maxZoom) ? opts.maxZoom : 16,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false
    });

    // Compact attribution bottom-left, zoom controls bottom-right (matching /nl/)
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    if (opts.showNavigationControl !== false) {
      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }),
        'bottom-right'
      );
    }

    function applyCountriesData(geojson) {
      if (!geojson || !isStyleLoaded) return;
      const countriesSrc = map.getSource('countries-base');
      if (countriesSrc) {
        countriesSrc.setData(geojson);
      }

      // Extract the 25 microstates (< 1,000 km²) as GPU point indicators
      const microFeatures = [];
      const list = Array.isArray(geojson.features) ? geojson.features : [];
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const p = f && f.properties;
        if (p && p.isMicrostate && Array.isArray(p.labelPoint) && p.labelPoint.length >= 2) {
          microFeatures.push({
            type: 'Feature',
            properties: {
              id: p.id,
              name: p.name
            },
            geometry: {
              type: 'Point',
              coordinates: [p.labelPoint[0], p.labelPoint[1]]
            }
          });
        }
      }

      const microSrc = map.getSource('microstates-points');
      if (microSrc) {
        microSrc.setData({ type: 'FeatureCollection', features: microFeatures });
      }
    }

    function applyBaseLayerVisibility(layerType) {
      if (!isStyleLoaded) return;
      const normalVis = layerType === 'satellite' ? 'none' : 'visible';
      const satVis = layerType === 'satellite' ? 'visible' : 'none';

      NORMAL_LAYERS.forEach(id => {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', normalVis);
      });
      SATELLITE_LAYERS.forEach(id => {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', satVis);
      });
    }

    function applyMicrostateVisibility(visible) {
      if (!isStyleLoaded) return;
      const vis = visible ? 'visible' : 'none';
      MICROSTATE_LAYERS.forEach(id => {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
      });
    }

    function setGeoJsonSource(sourceId, data) {
      if (!isStyleLoaded) return;
      const src = map.getSource(sourceId);
      if (src) {
        src.setData(data || EMPTY_FC);
      }
    }

    map.on('style.load', function () {
      isStyleLoaded = true;
      try {
        map.setProjection({ type: currentProjection });
      } catch (err) {
        console.warn('WorldGlobe: kon projectie niet toepassen bij style.load:', err);
      }
      applyBaseLayerVisibility(currentBaseLayer);
      applyMicrostateVisibility(showMicrostateDots);

      if (pendingCountriesGeojson) {
        applyCountriesData(pendingCountriesGeojson);
        pendingCountriesGeojson = null;
      }

      if (typeof opts.onReady === 'function') {
        opts.onReady(instance);
      }
    });

    // Always normalize click coordinates via e.lngLat.wrap() for 2D world copies
    map.on('click', function (e) {
      if (typeof clickHandler !== 'function') return;
      const wrapped = e.lngLat.wrap();
      clickHandler({ lng: wrapped.lng, lat: wrapped.lat }, e);
    });

    // Subtle pointer cursor over microstate dots
    map.on('mouseenter', 'microstates-halo', function () {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'microstates-halo', function () {
      map.getCanvas().style.cursor = '';
    });

    /**
     * Clamp padding safely against MapLibre v5.24.1 bug #8538
     * (cameraForBoxAndBearing crash when top+bottom >= height or left+right >= width).
     */
    function clampPadding(requestedPadding) {
      const canvas = map.getCanvas();
      const width = canvas ? canvas.clientWidth : window.innerWidth;
      const height = canvas ? canvas.clientHeight : window.innerHeight;
      const maxH = Math.max(12, Math.floor(width * 0.28));
      const maxV = Math.max(12, Math.floor(height * 0.28));

      if (typeof requestedPadding === 'number') {
        return {
          top: Math.min(requestedPadding, maxV),
          bottom: Math.min(requestedPadding, maxV),
          left: Math.min(requestedPadding, maxH),
          right: Math.min(requestedPadding, maxH)
        };
      }

      const p = requestedPadding || {};
      return {
        top: Math.min(Number.isFinite(p.top) ? p.top : 80, maxV),
        bottom: Math.min(Number.isFinite(p.bottom) ? p.bottom : 60, maxV),
        left: Math.min(Number.isFinite(p.left) ? p.left : 60, maxH),
        right: Math.min(Number.isFinite(p.right) ? p.right : 60, maxH)
      };
    }

    /**
     * Safely fit bounds [[west, south], [east, north]] with clamped padding and fallback.
     */
    function safeFitBounds(bounds, fitOpts) {
      const fOpts = fitOpts || {};
      if (!Array.isArray(bounds) || bounds.length !== 2) return;

      const sw = bounds[0];
      const ne = bounds[1];
      if (!Array.isArray(sw) || !Array.isArray(ne)) return;

      const west = sw[0];
      const south = Math.max(-84, Math.min(84, sw[1]));
      const east = ne[0];
      const north = Math.max(-84, Math.min(84, ne[1]));

      const lonSpan = Math.abs(east - west);
      const latSpan = Math.abs(north - south);

      if (!Number.isFinite(lonSpan) || !Number.isFinite(latSpan)) return;

      // If bounds span nearly the whole globe, flyTo center instead of distorted fitBounds
      if (lonSpan > 155 || latSpan > 125) {
        const centerLon = root.WorldGeometry
          ? root.WorldGeometry.normalizeLon((west + east) / 2)
          : (west + east) / 2;
        const centerLat = (south + north) / 2;
        map.flyTo({
          center: [centerLon, centerLat],
          zoom: Math.min(fOpts.maxZoom || 2.1, 2.0),
          duration: Number.isFinite(fOpts.duration) ? fOpts.duration : 700,
          essential: true
        });
        return;
      }

      // If degenerate point-like bounds, flyTo center cleanly
      if (lonSpan < 0.05 && latSpan < 0.05) {
        const centerLon = root.WorldGeometry ? root.WorldGeometry.normalizeLon(west) : west;
        map.flyTo({
          center: [centerLon, south],
          zoom: Number.isFinite(fOpts.pointZoom) ? fOpts.pointZoom : Math.min(fOpts.maxZoom || 6.5, 6.5),
          duration: Number.isFinite(fOpts.duration) ? fOpts.duration : 700,
          essential: true
        });
        return;
      }

      const padding = clampPadding(fOpts.padding || { top: 110, bottom: 60, left: 60, right: 60 });
      try {
        map.fitBounds([[west, south], [east, north]], {
          padding,
          maxZoom: Number.isFinite(fOpts.maxZoom) ? fOpts.maxZoom : 7,
          duration: Number.isFinite(fOpts.duration) ? fOpts.duration : 700,
          essential: true
        });
      } catch (err) {
        const centerLon = root.WorldGeometry
          ? root.WorldGeometry.normalizeLon((west + east) / 2)
          : (west + east) / 2;
        map.flyTo({
          center: [centerLon, (south + north) / 2],
          zoom: 3,
          duration: 600,
          essential: true
        });
      }
    }

    /**
     * Safely fit a GeoJSON Feature (plus optional extra points such as the player's Gok).
     * Handles anti-meridian features (e.g. Fiji, Russia, Pacific Ocean) and tiny Point targets.
     */
    function safeFitFeature(feature, fitOpts) {
      const fOpts = fitOpts || {};
      const extraPoints = [];
      if (Array.isArray(fOpts.includePoints)) {
        fOpts.includePoints.forEach(pt => {
          const norm = normalizeLngLatInput(pt);
          if (norm) extraPoints.push(norm);
        });
      }

      if (!root.WorldGeometry) return;
      const b = root.WorldGeometry.getFeatureBounds(feature, extraPoints);
      if (!b) return;

      const isPointTarget = feature && feature.geometry && feature.geometry.type === 'Point';
      const isMicrostate = Boolean(feature && feature.properties && feature.properties.isMicrostate);
      const defaultMaxZoom = (isPointTarget || isMicrostate) ? 6.5 : 6.0;

      // For very small features when guessed accurately, keep a comfortable regional zoom
      if (b.lonSpan < 0.8 && b.latSpan < 0.8) {
        map.flyTo({
          center: b.center,
          zoom: Number.isFinite(fOpts.pointZoom) ? fOpts.pointZoom : defaultMaxZoom,
          duration: Number.isFinite(fOpts.duration) ? fOpts.duration : 700,
          essential: true
        });
        return;
      }

      safeFitBounds(
        [[b.west, b.south], [b.east, b.north]],
        {
          padding: fOpts.padding || { top: 115, bottom: 65, left: 65, right: 65 },
          maxZoom: Number.isFinite(fOpts.maxZoom) ? fOpts.maxZoom : defaultMaxZoom,
          duration: Number.isFinite(fOpts.duration) ? fOpts.duration : 700
        }
      );
    }

    /**
     * Smoothly fly camera to a continent key ('all', 'Europa', 'Azië', ...) or array of continents.
     */
    function flyToContinent(continentOrList, flyOpts) {
      const optsObj = flyOpts || {};
      const duration = Number.isFinite(optsObj.duration) ? optsObj.duration : 650;

      let targetView = CONTINENT_VIEWS.all;

      if (typeof continentOrList === 'string' && CONTINENT_VIEWS[continentOrList]) {
        targetView = CONTINENT_VIEWS[continentOrList];
      } else if (Array.isArray(continentOrList)) {
        const valid = continentOrList.filter(c => CONTINENT_VIEWS[c]);
        if (valid.length === 1) {
          targetView = CONTINENT_VIEWS[valid[0]];
        } else if (valid.length > 1 && valid.length < 6) {
          // Average 3D vectors of selected continent centers for anti-meridian-safe midpoint
          if (root.WorldGeometry) {
            let sx = 0, sy = 0, sz = 0;
            valid.forEach(c => {
              const v = root.WorldGeometry.toVec3(CONTINENT_VIEWS[c].center);
              sx += v[0];
              sy += v[1];
              sz += v[2];
            });
            const len = Math.hypot(sx, sy, sz);
            if (len > 1e-6) {
              const mid = root.WorldGeometry.fromVec3([sx / len, sy / len, sz / len]);
              targetView = { center: mid, zoom: 1.75 };
            }
          }
        }
      }

      map.flyTo({
        center: targetView.center,
        zoom: targetView.zoom,
        duration,
        essential: true
      });
    }

    const instance = {
      getMap() {
        return map;
      },

      isReady() {
        return isStyleLoaded;
      },

      setProjection(type) {
        const next = type === 'mercator' ? 'mercator' : 'globe';
        if (next === currentProjection && isStyleLoaded) return;
        currentProjection = next;

        if (isStyleLoaded) {
          try {
            map.setProjection({ type: next });
          } catch (err) {
            console.warn('WorldGlobe: fout bij setProjection:', err);
          }
        }

        if (typeof opts.onProjectionChange === 'function') {
          opts.onProjectionChange(next);
        }
      },

      getProjection() {
        return currentProjection;
      },

      setBaseLayer(type) {
        const next = type === 'satellite' ? 'satellite' : 'normal';
        if (next === currentBaseLayer && isStyleLoaded) return;
        currentBaseLayer = next;
        applyBaseLayerVisibility(next);

        if (typeof opts.onBaseLayerChange === 'function') {
          opts.onBaseLayerChange(next);
        }
      },

      getBaseLayer() {
        return currentBaseLayer;
      },

      setCountriesSource(geojson) {
        if (!isStyleLoaded) {
          pendingCountriesGeojson = geojson;
          return;
        }
        applyCountriesData(geojson);
      },

      setMicrostateDotsVisible(visible) {
        showMicrostateDots = Boolean(visible);
        applyMicrostateVisibility(showMicrostateDots);
      },

      setPendingGuess(lngLat) {
        const coord = normalizeLngLatInput(lngLat);
        if (!coord) {
          setGeoJsonSource('guess-point', EMPTY_FC);
          return;
        }
        setGeoJsonSource('guess-point', {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Point',
                coordinates: coord
              }
            }
          ]
        });
      },

      /**
       * Render round result on the globe/map:
       * - Highlights targetFeature (green if isCorrect, orange otherwise)
       * - Draws highlight ring for Point targets and microstates
       * - Draws SLERP great-circle dashed error arc when !isCorrect
       * - Smoothly frames camera around target + guess
       */
      showRoundResult(params) {
        const p = params || {};
        const target = p.targetFeature;
        const guess = normalizeLngLatInput(p.guessLngLat);
        const nearest = normalizeLngLatInput(p.nearestPoint);
        const isCorrect = Boolean(p.isCorrect);
        const status = isCorrect ? 'correct' : 'incorrect';

        if (guess) {
          instance.setPendingGuess(guess);
        }

        if (target && target.geometry) {
          const styledFeature = {
            type: 'Feature',
            properties: Object.assign({}, target.properties || {}, { _resultStatus: status }),
            geometry: target.geometry
          };
          setGeoJsonSource('target-feature', {
            type: 'FeatureCollection',
            features: [styledFeature]
          });

          // Show unmistakable GPU highlight ring for Point targets and microstates
          let ringPoint = null;
          if (target.geometry.type === 'Point') {
            ringPoint = target.geometry.coordinates;
          } else if (target.properties && target.properties.isMicrostate && Array.isArray(target.properties.labelPoint)) {
            ringPoint = target.properties.labelPoint;
          }

          if (ringPoint) {
            setGeoJsonSource('target-point-ring', {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { _resultStatus: status },
                  geometry: {
                    type: 'Point',
                    coordinates: ringPoint
                  }
                }
              ]
            });
          } else {
            setGeoJsonSource('target-point-ring', EMPTY_FC);
          }
        }

        // Draw SLERP great-circle arc when guess missed the margin
        if (!isCorrect && guess && nearest && root.WorldGeometry) {
          const arcFeature = root.WorldGeometry.buildGreatCircleArc(guess, nearest, 48);
          setGeoJsonSource('error-arc', {
            type: 'FeatureCollection',
            features: [arcFeature]
          });
        } else {
          setGeoJsonSource('error-arc', EMPTY_FC);
        }

        if (p.fitCamera !== false && target) {
          const includePts = guess ? [guess] : [];
          safeFitFeature(target, {
            includePoints: includePts,
            maxZoom: p.maxZoom
          });
        }
      },

      clearRound() {
        setGeoJsonSource('guess-point', EMPTY_FC);
        setGeoJsonSource('target-feature', EMPTY_FC);
        setGeoJsonSource('target-point-ring', EMPTY_FC);
        setGeoJsonSource('error-arc', EMPTY_FC);
      },

      flyToContinent,
      safeFitBounds,
      safeFitFeature,

      onClick(handler) {
        clickHandler = typeof handler === 'function' ? handler : null;
      },

      resize() {
        map.resize();
      },

      destroy() {
        map.remove();
      }
    };

    return instance;
  }

  return {
    CONTINENT_VIEWS,
    create
  };
}));
