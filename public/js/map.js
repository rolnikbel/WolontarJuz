// Prawdziwa mapa ulic Warszawy oparta o Leaflet + OpenStreetMap (CartoDB Dark Matter)
window.WoloMap = (function () {
  const WARSAW_CENTER = [52.2297, 21.0122];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

    if (typeof window.L === 'undefined') {
      canvasEl.innerHTML =
        '<div style="display:grid;place-items:center;height:100%;color:var(--ink-muted);font-size:13px;">Nie udało się załadować biblioteki mapy (brak połączenia).</div>';
      return { update() {}, focusLocation() {} };
    }

    const L = window.L;
    const map = L.map(canvasEl, {
      center: WARSAW_CENTER,
      zoom: options.compact ? 12 : 13,
      zoomControl: false,
      attributionControl: true,
    });

    // Prawdziwe kafelki OpenStreetMap (w 100% darmowe, bez klucza API)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);

    function renderLayers(fitInitial = false) {
      layerGroup.clearLayers();
      const boundsPoints = [];

      // 1. Trasa między wolontariuszem a instytucją
      if (state.route && state.route.from && state.route.to) {
        const fromPt = [state.route.from.lat, state.route.from.lng];
        const toPt = [state.route.to.lat, state.route.to.lng];
        L.polyline([fromPt, toPt], {
          color: '#34D399',
          weight: 3,
          opacity: 0.9,
          dashArray: '7 6',
        }).addTo(layerGroup);

        if (state.route.label) {
          const midLat = (fromPt[0] + toPt[0]) / 2;
          const midLng = (fromPt[1] + toPt[1]) / 2;
          L.marker([midLat, midLng], {
            interactive: false,
            icon: L.divIcon({
              className: 'wolo-div-icon',
              html: `<div class="wolo-route-pill">${escapeHtml(state.route.label)}</div>`,
              iconSize: [0, 0],
            }),
          }).addTo(layerGroup);
        }
      }

      // 2. Markery instytucji / zleceń
      state.markers.forEach((m) => {
        if (!m.location) return;
        const pt = [m.location.lat, m.location.lng];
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

        const marker = L.marker(pt, {
          zIndexOffset: isSelected ? 500 : isUrgent ? 250 : 100,
          icon: L.divIcon({
            className: 'wolo-div-icon',
            html: `
              <div class="wolo-pin-wrap">
                <div class="wolo-pin-circle ${circleCls}">
                  ${icon(m.icon || 'building', isSelected ? 15 : 13)}
                </div>
                ${shortLabel ? `<div class="wolo-pin-label ${labelCls}">${escapeHtml(shortLabel)}</div>` : ''}
              </div>
            `,
            iconSize: [0, 0],
          }),
        }).addTo(layerGroup);

        if (state.onSelectMarker) {
          marker.on('click', () => {
            state.selectedId = m.id;
            renderLayers(false);
            state.onSelectMarker(m.id);
          });
        }
      });

      // 3. Wybrana lokalizacja w trybie pickMode
      if (state.pickedLocation) {
        const pt = [state.pickedLocation.lat, state.pickedLocation.lng];
        boundsPoints.push(pt);
        L.marker(pt, {
          zIndexOffset: 600,
          icon: L.divIcon({
            className: 'wolo-div-icon',
            html: `
              <div class="wolo-vol-wrap">
                <div class="wolo-vol-tag">Punkt zbiórki</div>
                <div class="wolo-vol-dot"></div>
              </div>
            `,
            iconSize: [0, 0],
          }),
        }).addTo(layerGroup);
      }

      // 4. Pozycja wolontariusza
      if (state.volunteerLocation) {
        const pt = [state.volunteerLocation.lat, state.volunteerLocation.lng];
        boundsPoints.push(pt);
        L.marker(pt, {
          zIndexOffset: 700,
          icon: L.divIcon({
            className: 'wolo-div-icon',
            html: `
              <div class="wolo-vol-wrap">
                <div class="wolo-vol-tag">${escapeHtml(options.volunteerLabel || 'Wolontariusz')}</div>
                <div class="wolo-vol-dot"></div>
              </div>
            `,
            iconSize: [0, 0],
          }),
        }).addTo(layerGroup);
      }

      if (fitInitial && boundsPoints.length > 0) {
        if (boundsPoints.length === 1) {
          map.setView(boundsPoints[0], 14, { animate: false });
        } else {
          map.fitBounds(boundsPoints, { padding: [46, 46], maxZoom: 14, animate: false });
        }
      }
    }

    if (state.pickMode) {
      map.on('click', (e) => {
        const coords = {
          lat: +e.latlng.lat.toFixed(5),
          lng: +e.latlng.lng.toFixed(5),
        };
        state.pickedLocation = coords;
        renderLayers(false);
        if (state.onPickLocation) state.onPickLocation(coords);
      });
    }

    shell.querySelectorAll('.map-ctrl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'zoom-in') map.zoomIn();
        if (act === 'zoom-out') map.zoomOut();
        if (act === 'reset') {
          map.setView(WARSAW_CENTER, options.compact ? 12 : 13);
        }
      });
    });

    renderLayers(true);

    // Upewnij się, że kafelki wypełniają kontener po wyrenderowaniu DOM
    setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {}
    }, 120);

    return {
      update(next = {}) {
        Object.assign(state, next);
        renderLayers(false);
      },
      focusLocation(loc) {
        if (!loc) return;
        map.setView([loc.lat, loc.lng], Math.max(map.getZoom(), 14));
      },
    };
  }

  return { create };
})();
