// Prawdziwa mapa wektorowa Warszawy (MapLibre GL + OpenFreeMap Positron w ciepłej tonacji)
window.WoloMap = (function () {
  const WARSAW_CENTER = [21.0122, 52.2297]; // [lng, lat] Śródmieście
  const WARSAW_CITY_BOUNDS = [
    [20.8517, 52.0979], // SW granica Warszawy
    [21.2710, 52.3682], // NE granica Warszawy
  ];
  const WARSAW_GEOM_CENTER = [21.06135, 52.23305];
  const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function resolvePinVariant(m) {
    const label = String(m.badgeText || '').toLowerCase();
    const isUrgent = m.urgency === 'pilne' && m.status === 'oczekujace';
    if (m.category === 'zwierzeta' || label.includes('schronisko') || label.includes('łapa') || m.icon === 'heart') {
      return 'pin-schronisko';
    }
    if (m.category === 'biblioteka' || label.includes('biblioteka') || m.icon === 'book-open') {
      return 'pin-biblioteka';
    }
    if (['kultura', 'wydarzenia', 'edukacja'].includes(m.category) || label.includes('kultury') || label.includes('świetlica') || m.icon === 'calendar') {
      return 'pin-kultura';
    }
    if (m.category === 'seniorzy' || label.includes('seniora') || label.includes('dps') || m.icon === 'users') {
      return 'pin-seniora';
    }
    if (isUrgent) {
      return 'pin-schronisko';
    }
    return 'pin-biblioteka';
  }

  function buildWarsawBorderGeoJson() {
    const geo = window.WarsawGeo;
    if (!geo || !geo.outerPath || !geo.bounds) return null;
    const b = geo.bounds;
    const coords = [];
    const re = /[ML]\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g;
    let match;
    while ((match = re.exec(geo.outerPath)) !== null) {
      const x = parseFloat(match[1]);
      const y = parseFloat(match[2]);
      const lng = +(b.minLng + (x - b.offsetX) / (b.cosLat * b.scale)).toFixed(5);
      const lat = +(b.maxLat - (y - b.offsetY) / b.scale).toFixed(5);
      coords.push([lng, lat]);
    }
    if (coords.length < 4) return null;
    coords.push(coords[0]);
    return {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
    };
  }

  function create(container, options = {}) {
    if (!container) return null;
    const { icon } = window.WoloIcons;

    const state = {
      markers: options.markers || [],
      volunteerLocation: options.volunteerLocation || null,
      route: options.route || null,
      selectedId: options.selectedId || null,
      pickMode: Boolean(options.pickMode),
      pickedLocation: options.pickedLocation || null,
      hint: options.hint || '',
      onSelectMarker: options.onSelectMarker || null,
      onPickLocation: options.onPickLocation || null,
    };

    const isStatic = Boolean(options.staticMode);

    container.innerHTML = `
      <div class="map-shell ${options.compact ? 'compact' : ''} ${isStatic ? 'static-mini' : ''}">
        <div class="leaflet-map-canvas ${state.pickMode ? 'pick-mode' : ''}"></div>
        ${!isStatic && state.hint ? `<div class="map-banner-hint" style="z-index:500;">${escapeHtml(state.hint)}</div>` : ''}
        ${
          !isStatic
            ? `<div class="map-controls" style="z-index:500;">
                 <button type="button" class="map-ctrl-btn" data-act="zoom-in" title="Przybliż">${icon('plus', 15)}</button>
                 <button type="button" class="map-ctrl-btn" data-act="zoom-out" title="Oddal">${icon('minus', 15)}</button>
                 <button type="button" class="map-ctrl-btn" data-act="reset" title="Wyśrodkuj mapę">${icon('crosshair', 14)}</button>
               </div>
               <div class="map-legend" style="z-index:500;">
                 <span class="legend-item"><span class="legend-dot" style="background:#DC4C3E"></span>Pilne / Schronisko</span>
                 <span class="legend-item"><span class="legend-dot" style="background:#15803D"></span>Biblioteka</span>
                 <span class="legend-item"><span class="legend-dot" style="background:#0D9488"></span>Dom Kultury</span>
                 <span class="legend-item"><span class="legend-dot" style="background:#439678"></span>Dom Seniora</span>
               </div>`
            : ''
        }
      </div>
    `;

    const shell = container.querySelector('.map-shell');
    const canvasEl = container.querySelector('.leaflet-map-canvas');

    if (typeof window.maplibregl === 'undefined') {
      canvasEl.innerHTML =
        '<div style="display:grid;place-items:center;height:100%;color:var(--ink-muted);font-size:13px;">Nie udało się załadować biblioteki mapy.</div>';
      return { update() {}, focusLocation() {} };
    }

    const maplibregl = window.maplibregl;
    let map = null;
    let mapReady = false;
    let activeMarkers = [];
    let destroyed = false;

    function clearDomMarkers() {
      activeMarkers.forEach((m) => m.remove());
      activeMarkers = [];
    }

    function renderOverlays(fitInitial = false) {
      if (!map || !mapReady || destroyed) return;
      clearDomMarkers();
      const boundsPoints = [];

      // 1. Trasa GeoJSON (linia przerywana)
      const routeSource = map.getSource('wolo-route');
      if (state.route && state.route.from && state.route.to) {
        const fromPt = [state.route.from.lng, state.route.from.lat];
        const toPt = [state.route.to.lng, state.route.to.lat];
        const geojson = {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [fromPt, toPt],
          },
        };
        if (routeSource) {
          routeSource.setData(geojson);
        }

        if (state.route.label) {
          const midLng = (fromPt[0] + toPt[0]) / 2;
          const midLat = (fromPt[1] + toPt[1]) / 2;
          const pillEl = document.createElement('div');
          pillEl.className = 'wolo-route-pill';
          pillEl.textContent = state.route.label;
          const pillMarker = new maplibregl.Marker({ element: pillEl, anchor: 'center' })
            .setLngLat([midLng, midLat])
            .addTo(map);
          activeMarkers.push(pillMarker);
        }
      } else if (routeSource) {
        routeSource.setData({ type: 'FeatureCollection', features: [] });
      }

      // 2. Markery instytucji / zleceń
      state.markers.forEach((m) => {
        if (!m.location) return;
        const pt = [m.location.lng, m.location.lat];
        boundsPoints.push(pt);

        const isSelected = m.id === state.selectedId;
        const isUrgent = m.urgency === 'pilne' && m.status === 'oczekujace';
        const pinVariant = resolvePinVariant(m);
        const circleCls = `${pinVariant}${isSelected ? ' selected' : ''}`;
        const labelCls = isSelected ? 'selected' : '';
        const shortLabel = m.badgeText
          ? m.badgeText.length > 22
            ? m.badgeText.slice(0, 21).trim() + '…'
            : m.badgeText
          : '';

        const el = document.createElement('div');
        el.className = 'wolo-pin-wrap';
        el.style.cursor = 'pointer';
        el.innerHTML = `
          <div class="wolo-pin-circle ${circleCls}">
            ${icon(m.icon || 'building', isSelected ? 15 : 13)}
          </div>
          ${shortLabel ? `<div class="wolo-pin-label ${labelCls}">${escapeHtml(shortLabel)}</div>` : ''}
        `;

        if (state.onSelectMarker) {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            state.selectedId = m.id;
            renderOverlays(false);
            state.onSelectMarker(m.id);
          });
        }

        const marker = new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, -14] })
          .setLngLat(pt)
          .addTo(map);
        marker.getElement().style.zIndex = isSelected ? '5' : isUrgent ? '3' : '2';
        activeMarkers.push(marker);
      });

      // 3. Wybrana lokalizacja w trybie pickMode
      if (state.pickedLocation) {
        const pt = [state.pickedLocation.lng, state.pickedLocation.lat];
        boundsPoints.push(pt);
        const el = document.createElement('div');
        el.className = 'wolo-vol-wrap';
        el.innerHTML = `
          <div class="wolo-vol-tag">Punkt zbiórki</div>
          <div class="wolo-vol-dot"></div>
        `;
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, 9] })
          .setLngLat(pt)
          .addTo(map);
        marker.getElement().style.zIndex = '6';
        activeMarkers.push(marker);
      }

      if (fitInitial && boundsPoints.length > 0) {
        if (boundsPoints.length === 1) {
          map.jumpTo({ center: boundsPoints[0], zoom: isStatic ? 10.3 : 13.5 });
        } else {
          const bounds = new maplibregl.LngLatBounds(boundsPoints[0], boundsPoints[0]);
          boundsPoints.forEach((p) => bounds.extend(p));
          map.fitBounds(bounds, {
            padding: isStatic ? { top: 46, bottom: 56, left: 56, right: 56 } : 54,
            maxZoom: isStatic ? 10.2 : 13.5,
            duration: 0,
          });
        }
      }
    }

    map = new maplibregl.Map({
      container: canvasEl,
      style: MAP_STYLE_URL,
      center: WARSAW_CENTER,
      zoom: options.zoom ?? (options.compact ? 11.2 : 11.8),
      maxZoom: 17.5,
      dragRotate: false,
      pitchWithRotate: false,
      interactive: !isStatic,
      attributionControl: isStatic ? false : { compact: true },
    });

    if (!isStatic && map.touchZoomRotate) {
      map.touchZoomRotate.disableRotation();
    }

    function applyWarsawConstraints() {
      if (!map || destroyed || isStatic) return;
      const w = canvasEl.clientWidth || 800;
      const h = canvasEl.clientHeight || (options.compact ? 390 : 520);

      // Zdejmij chwilowo ograniczenia, aby wyliczyć dokładny kadr mieszczący całą Warszawę z oddechem góra/dół
      map.setMaxBounds(null);
      map.setMinZoom(7);

      const padY = Math.round(Math.min(46, Math.max(26, h * 0.085)));
      const padX = Math.round(Math.min(54, Math.max(28, w * 0.06)));
      let minZoom = options.compact ? 9.25 : 9.65;
      try {
        const cam = map.cameraForBounds(WARSAW_CITY_BOUNDS, {
          padding: { top: padY, bottom: padY, left: padX, right: padX },
        });
        if (cam && typeof cam.zoom === 'number' && Number.isFinite(cam.zoom)) {
          minZoom = Math.max(8.6, Math.min(11.2, +cam.zoom.toFixed(2)));
        }
      } catch (_) {}

      map.setMinZoom(minZoom);

      // Rozmiar widocznego kadru przy maksymalnym oddaleniu (MapLibre: 512px na świat przy zoom=0) + niewielki zapas przesuwania w boki i góra/dół
      const worldPx = 512 * Math.pow(2, minZoom);
      const viewLngSpan = (w / worldPx) * 360;
      const cosLat = Math.cos((WARSAW_GEOM_CENTER[1] * Math.PI) / 180);
      const viewLatSpan = (h / worldPx) * 360 * cosLat;

      const panBufferLat = 0.042; // ok. 4.5 km luzu góra/dół poza pełny widok Warszawy
      const panBufferLng = 0.068; // ok. 4.5 km luzu lewo/prawo poza pełny widok Warszawy

      const halfLat = Math.max((52.3682 - 52.0979) / 2, viewLatSpan / 2) + panBufferLat;
      const halfLng = Math.max((21.2710 - 20.8517) / 2, viewLngSpan / 2) + panBufferLng;

      map.setMaxBounds([
        [+(WARSAW_GEOM_CENTER[0] - halfLng).toFixed(4), +(WARSAW_GEOM_CENTER[1] - halfLat).toFixed(4)],
        [+(WARSAW_GEOM_CENTER[0] + halfLng).toFixed(4), +(WARSAW_GEOM_CENTER[1] + halfLat).toFixed(4)],
      ]);
    }

    applyWarsawConstraints();
    map.on('resize', applyWarsawConstraints);

    map.on('load', () => {
      if (destroyed) return;
      const borderFeature = buildWarsawBorderGeoJson();
      if (borderFeature) {
        map.addSource('wolo-warsaw-border', {
          type: 'geojson',
          data: borderFeature,
        });
        map.addLayer({
          id: 'wolo-warsaw-border-line',
          type: 'line',
          source: 'wolo-warsaw-border',
          paint: {
            'line-color': '#15803D',
            'line-width': 1.8,
            'line-opacity': 0.55,
          },
        });
      }
      map.addSource('wolo-route', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'wolo-route-line',
        type: 'line',
        source: 'wolo-route',
        paint: {
          'line-color': '#15803D',
          'line-width': 3,
          'line-dasharray': [2.5, 2],
        },
      });
      mapReady = true;
      renderOverlays(true);
    });

    if (state.pickMode) {
      map.on('click', (e) => {
        const coords = {
          lat: +e.lngLat.lat.toFixed(5),
          lng: +e.lngLat.lng.toFixed(5),
        };
        state.pickedLocation = coords;
        renderOverlays(false);
        if (state.onPickLocation) state.onPickLocation(coords);
      });
    }

    shell.querySelectorAll('.map-ctrl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!map) return;
        const act = btn.dataset.act;
        if (act === 'zoom-in') map.zoomIn({ duration: 200 });
        if (act === 'zoom-out') map.zoomOut({ duration: 200 });
        if (act === 'reset') {
          map.easeTo({ center: WARSAW_CENTER, zoom: options.compact ? 11.4 : 12.2, duration: 300 });
        }
      });
    });

    return {
      update(next = {}) {
        Object.assign(state, next);
        renderOverlays(false);
      },
      focusLocation(loc) {
        if (!map || !loc) return;
        map.easeTo({ center: [loc.lng, loc.lat], zoom: Math.max(map.getZoom(), 13.5), duration: 300 });
      },
    };
  }

  return { create };
})();
