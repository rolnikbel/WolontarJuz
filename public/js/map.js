// Minimalistyczna, prawdziwa mapa wektorowa Warszawy (MapLibre GL + OpenFreeMap, 5 kolorów, bez klucza API)
window.WoloMap = (function () {
  const WARSAW_CENTER = [21.0122, 52.2297]; // [lng, lat]
  let cachedStylePromise = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getMinimalStyle() {
    if (cachedStylePromise) return cachedStylePromise;
    cachedStylePromise = fetch('https://tiles.openfreemap.org/styles/dark')
      .then((res) => res.json())
      .then((style) => {
        // Zostawiamy wyłącznie czyste tło, rzekę, parki, drogi i dyskretne etykiety dzielnic/głównych ulic
        const cleanLayers = [];
        for (const layer of style.layers || []) {
          const id = layer.id || '';
          const srcLayer = layer['source-layer'] || '';

          if (layer.type === 'background') {
            cleanLayers.push({
              ...layer,
              paint: { 'background-color': '#0D1510' },
            });
            continue;
          }

          if (srcLayer === 'water' && layer.type === 'fill') {
            cleanLayers.push({
              ...layer,
              paint: { 'fill-color': '#102930' },
            });
            continue;
          }

          if (srcLayer === 'waterway' && layer.type === 'line') {
            cleanLayers.push({
              ...layer,
              paint: {
                ...layer.paint,
                'line-color': '#102930',
              },
            });
            continue;
          }

          if ((id === 'landuse_park' || id === 'landcover_wood') && layer.type === 'fill') {
            cleanLayers.push({
              ...layer,
              paint: {
                'fill-color': '#11241A',
                'fill-opacity': 0.85,
              },
            });
            continue;
          }

          if (srcLayer === 'transportation' && layer.type === 'line') {
            if (id.includes('casing') || id.includes('pier') || id.includes('path')) continue;
            const isMajor = id.includes('major') || id.includes('motorway');
            cleanLayers.push({
              ...layer,
              paint: {
                ...layer.paint,
                'line-color': isMajor ? '#284D39' : '#1B3526',
              },
            });
            continue;
          }

          if (
            layer.type === 'symbol' &&
            (srcLayer === 'place' || srcLayer === 'water_name' || id.includes('highway_name_major'))
          ) {
            cleanLayers.push({
              ...layer,
              paint: {
                ...(layer.paint || {}),
                'text-color': '#6F8578',
                'text-halo-color': '#0D1510',
                'text-halo-width': 1.4,
              },
            });
          }
        }

        return {
          ...style,
          layers: cleanLayers,
        };
      });
    return cachedStylePromise;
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

    container.innerHTML = `
      <div class="map-shell ${options.compact ? 'compact' : ''}">
        <div class="leaflet-map-canvas ${state.pickMode ? 'pick-mode' : ''}"></div>
        ${state.hint ? `<div class="map-banner-hint" style="z-index:500;">${escapeHtml(state.hint)}</div>` : ''}
        <div class="map-controls" style="z-index:500;">
          <button type="button" class="map-ctrl-btn" data-act="zoom-in" title="Przybliż">${icon('plus', 15)}</button>
          <button type="button" class="map-ctrl-btn" data-act="zoom-out" title="Oddal">${icon('minus', 15)}</button>
          <button type="button" class="map-ctrl-btn" data-act="reset" title="Wyśrodkuj mapę">${icon('crosshair', 14)}</button>
        </div>
        <div class="map-legend" style="z-index:500;">
          <span class="legend-item"><span class="legend-dot" style="background:#F87171"></span>Pilne</span>
          <span class="legend-item"><span class="legend-dot" style="background:#9AA8A0"></span>Instytucja</span>
          <span class="legend-item"><span class="legend-dot" style="background:#34D399"></span>Wolontariusz</span>
        </div>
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
        const circleCls = isSelected ? 'selected' : isUrgent ? 'urgent' : '';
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

      // 4. Pozycja wolontariusza
      if (state.volunteerLocation) {
        const pt = [state.volunteerLocation.lng, state.volunteerLocation.lat];
        boundsPoints.push(pt);
        const el = document.createElement('div');
        el.className = 'wolo-vol-wrap';
        el.innerHTML = `
          <div class="wolo-vol-tag">${escapeHtml(options.volunteerLabel || 'Wolontariusz')}</div>
          <div class="wolo-vol-dot"></div>
        `;
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, 9] })
          .setLngLat(pt)
          .addTo(map);
        marker.getElement().style.zIndex = '7';
        activeMarkers.push(marker);
      }

      if (fitInitial && boundsPoints.length > 0) {
        if (boundsPoints.length === 1) {
          map.jumpTo({ center: boundsPoints[0], zoom: 13.5 });
        } else {
          const bounds = new maplibregl.LngLatBounds(boundsPoints[0], boundsPoints[0]);
          boundsPoints.forEach((p) => bounds.extend(p));
          map.fitBounds(bounds, { padding: 54, maxZoom: 13.5, duration: 0 });
        }
      }
    }

    getMinimalStyle()
      .then((cleanStyle) => {
        if (destroyed || !canvasEl.isConnected) return;
        map = new maplibregl.Map({
          container: canvasEl,
          style: cleanStyle,
          center: WARSAW_CENTER,
          zoom: options.compact ? 11.4 : 12.2,
          attributionControl: true,
        });

        map.on('load', () => {
          if (destroyed) return;
          map.addSource('wolo-route', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
          map.addLayer({
            id: 'wolo-route-line',
            type: 'line',
            source: 'wolo-route',
            paint: {
              'line-color': '#34D399',
              'line-width': 2.5,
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
      })
      .catch(() => {
        canvasEl.innerHTML =
          '<div style="display:grid;place-items:center;height:100%;color:var(--ink-muted);font-size:13px;">Nie udało się wczytać mapy.</div>';
      });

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
