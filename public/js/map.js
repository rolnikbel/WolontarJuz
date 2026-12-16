// Minimalistyczna, architektoniczna mapa wektorowa Warszawy (zero emoji, czyste SVG)
window.WoloMap = (function () {
  const BOUNDS = {
    minLat: 52.145,
    maxLat: 52.298,
    minLng: 20.920,
    maxLng: 21.115,
  };

  const VIEW_W = 1000;
  const VIEW_H = 680;

  function project(lat, lng) {
    const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * VIEW_W;
    const y = (1 - (lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * VIEW_H;
    return { x, y };
  }

  function unproject(x, y) {
    const lng = BOUNDS.minLng + (x / VIEW_W) * (BOUNDS.maxLng - BOUNDS.minLng);
    const lat = BOUNDS.minLat + (1 - y / VIEW_H) * (BOUNDS.maxLat - BOUNDS.minLat);
    return {
      lat: +Math.max(BOUNDS.minLat, Math.min(BOUNDS.maxLat, lat)).toFixed(5),
      lng: +Math.max(BOUNDS.minLng, Math.min(BOUNDS.maxLng, lng)).toFixed(5),
    };
  }

  function pointsToPath(coords) {
    return coords
      .map((c, idx) => {
        const p = project(c[0], c[1]);
        return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }

  const WISLA = [
    [52.142, 21.102],
    [52.172, 21.084],
    [52.202, 21.060],
    [52.225, 21.044],
    [52.245, 21.028],
    [52.262, 21.011],
    [52.282, 20.992],
    [52.302, 20.976],
  ];

  const ROADS = [
    [[52.148, 21.026], [52.196, 21.024], [52.228, 21.012], [52.255, 20.999], [52.290, 20.960]],
    [[52.212, 20.928], [52.228, 20.990], [52.231, 21.015], [52.237, 21.055], [52.244, 21.105]],
    [[52.215, 20.955], [52.218, 21.015], [52.223, 21.055], [52.228, 21.105]],
    [[52.226, 20.924], [52.236, 20.972], [52.244, 21.005], [52.253, 21.036], [52.266, 21.078]],
    [[52.170, 21.008], [52.210, 21.005], [52.238, 20.996], [52.268, 20.985]],
    [[52.236, 21.105], [52.246, 21.064], [52.256, 21.037], [52.282, 21.012]],
    [[52.155, 21.084], [52.205, 21.052], [52.240, 21.024], [52.275, 20.990]],
  ];

  const PARKS = [
    { name: 'ŁAZIENKI', lat: 52.215, lng: 21.035, rx: 32, ry: 26 },
    { name: 'POLE MOKOTOWSKIE', lat: 52.213, lng: 20.998, rx: 30, ry: 17 },
    { name: 'PARK PRASKI', lat: 52.256, lng: 21.028, rx: 26, ry: 20 },
    { name: 'SKARYSZEWSKI', lat: 52.242, lng: 21.055, rx: 28, ry: 19 },
    { name: 'OGRÓD SASKI', lat: 52.241, lng: 21.009, rx: 17, ry: 13 },
    { name: 'LAS BIELAŃSKI', lat: 52.290, lng: 20.962, rx: 38, ry: 20 },
  ];

  const DISTRICT_LABELS = [
    { name: 'ŚRÓDMIEŚCIE', lat: 52.233, lng: 21.012 },
    { name: 'MOKOTÓW', lat: 52.189, lng: 21.034 },
    { name: 'WOLA', lat: 52.237, lng: 20.962 },
    { name: 'ŻOLIBORZ', lat: 52.269, lng: 20.985 },
    { name: 'PRAGA-PŁN', lat: 52.262, lng: 21.046 },
    { name: 'PRAGA-PŁD', lat: 52.232, lng: 21.080 },
    { name: 'OCHOTA', lat: 52.214, lng: 20.974 },
    { name: 'URSYNÓW', lat: 52.157, lng: 21.042 },
    { name: 'BIELANY', lat: 52.285, lng: 20.946 },
    { name: 'WILANÓW', lat: 52.164, lng: 21.090 },
  ];

  function create(container, options = {}) {
    if (!container) return null;
    const { icon, PATHS } = window.WoloIcons;

    let zoom = options.zoom || 0.94;
    let panX = 0;
    let panY = 0;
    let isDragging = false;
    let dragStart = { x: 0, y: 0 };
    let moved = false;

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
        ${state.hint ? `<div class="map-banner-hint">${state.hint}</div>` : ''}
        <div class="map-controls">
          <button type="button" class="map-ctrl-btn" data-act="zoom-in" title="Przybliż">${icon('plus', 15)}</button>
          <button type="button" class="map-ctrl-btn" data-act="zoom-out" title="Oddal">${icon('minus', 15)}</button>
          <button type="button" class="map-ctrl-btn" data-act="reset" title="Wyśrodkuj mapę">${icon('crosshair', 14)}</button>
        </div>
        <svg class="map-svg ${state.pickMode ? 'pick-mode' : ''}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid slice"></svg>
        <div class="map-legend">
          <span class="legend-item"><span class="legend-dot" style="background:#F87171"></span>Pilne</span>
          <span class="legend-item"><span class="legend-dot" style="background:#9AA8A0"></span>Instytucja</span>
          <span class="legend-item"><span class="legend-dot" style="background:#34D399"></span>Wolontariusz</span>
        </div>
      </div>
    `;

    const svg = container.querySelector('svg.map-svg');
    const shell = container.querySelector('.map-shell');

    function getViewBox() {
      const w = VIEW_W / zoom;
      const h = VIEW_H / zoom;
      const x = (VIEW_W - w) / 2 - panX;
      const y = (VIEW_H - h) / 2 - panY;
      return { x, y, w, h };
    }

    function applyViewBox() {
      const vb = getViewBox();
      svg.setAttribute('viewBox', `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
    }

    function escapeSvg(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function render() {
      applyViewBox();

      let gridLines = '';
      for (let x = 60; x < VIEW_W; x += 64) {
        gridLines += `<line x1="${x}" y1="0" x2="${x}" y2="${VIEW_H}" stroke="rgba(167,243,208,0.05)" stroke-width="1"/>`;
      }
      for (let y = 50; y < VIEW_H; y += 64) {
        gridLines += `<line x1="0" y1="${y}" x2="${VIEW_W}" y2="${y}" stroke="rgba(167,243,208,0.05)" stroke-width="1"/>`;
      }

      const parksSvg = PARKS.map((p) => {
        const pt = project(p.lat, p.lng);
        return `
          <ellipse cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" rx="${p.rx}" ry="${p.ry}" fill="#142E20" stroke="rgba(167,243,208,0.16)" stroke-width="1"/>
          <text x="${pt.x.toFixed(1)}" y="${pt.y.toFixed(1)}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="7.5" fill="#6FA688" letter-spacing="0.8">${p.name}</text>
        `;
      }).join('');

      const roadsSvg = ROADS.map(
        (r) =>
          `<path d="${pointsToPath(r)}" fill="none" stroke="#182C21" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
           <path d="${pointsToPath(r)}" fill="none" stroke="#244030" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`
      ).join('');

      const wislaPath = pointsToPath(WISLA);
      const wislaSvg = `
        <path d="${wislaPath}" fill="none" stroke="#10252C" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${wislaPath}" fill="none" stroke="#163540" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
        <text x="645" y="420" font-family="ui-monospace, monospace" font-size="9.5" fill="#5D8A99" font-weight="600" letter-spacing="3.5" transform="rotate(-53 645 420)" opacity="0.8">WISŁA</text>
      `;

      const labelsSvg = DISTRICT_LABELS.map((d) => {
        const pt = project(d.lat, d.lng);
        return `<text x="${pt.x.toFixed(1)}" y="${pt.y.toFixed(1)}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" fill="#5F7368" font-weight="600" letter-spacing="1.4">${d.name}</text>`;
      }).join('');

      let routeSvg = '';
      if (state.route && state.route.from && state.route.to) {
        const p1 = project(state.route.from.lat, state.route.from.lng);
        const p2 = project(state.route.to.lat, state.route.to.lng);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2 - 24;
        const dPath = `M${p1.x.toFixed(1)},${p1.y.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
        routeSvg = `
          <path d="${dPath}" fill="none" stroke="#34D399" stroke-width="4" opacity="0.16" stroke-linecap="round"/>
          <path d="${dPath}" fill="none" stroke="#34D399" stroke-width="2.2" class="map-route-line" stroke-linecap="round"/>
          ${
            state.route.label
              ? `<g transform="translate(${mx.toFixed(1)}, ${(my - 8).toFixed(1)})">
                   <rect x="-58" y="-11" width="116" height="20" rx="4" fill="#102319" stroke="rgba(167,243,208,0.3)" stroke-width="1"/>
                   <text x="0" y="2.5" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" font-weight="600" fill="#F3F6F4">${escapeSvg(state.route.label)}</text>
                 </g>`
              : ''
          }
        `;
      }

      const markersSvg = state.markers
        .map((m) => {
          if (!m.location) return '';
          const pt = project(m.location.lat, m.location.lng);
          const isSelected = m.id === state.selectedId;
          const isUrgent = m.urgency === 'pilne' && m.status === 'oczekujace';
          const accent = isSelected ? '#34D399' : isUrgent ? '#F87171' : '#9AA8A0';
          const iconPath = PATHS[m.icon] || PATHS['building'];
          const shortLabel = m.badgeText
            ? m.badgeText.length > 18
              ? m.badgeText.slice(0, 17).trim() + '…'
              : m.badgeText
            : '';

          return `
            <g class="map-marker" data-marker-id="${m.id}" transform="translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})" style="cursor:pointer;">
              ${isUrgent || isSelected ? `<circle cx="0" cy="0" r="16" fill="${accent}" opacity="0.20" class="map-pulse"/>` : ''}
              <circle cx="0" cy="0" r="${isSelected ? 14 : 12.5}" fill="${isSelected ? accent : '#102319'}" stroke="${accent}" stroke-width="1.8"/>
              <g transform="translate(-7, -7) scale(0.583)" fill="none" stroke="${isSelected ? '#071910' : accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                ${iconPath}
              </g>
              ${
                shortLabel
                  ? `<g transform="translate(0, 23)">
                       <rect x="-56" y="-9" width="112" height="17" rx="3" fill="${isSelected ? '#34D399' : 'rgba(16,35,25,0.92)'}" stroke="${isSelected ? '#34D399' : 'rgba(167,243,208,0.22)'}" stroke-width="1"/>
                       <text x="0" y="2.5" text-anchor="middle" font-size="9" font-weight="600" fill="${isSelected ? '#071910' : '#F3F6F4'}">${escapeSvg(shortLabel)}</text>
                     </g>`
                  : ''
              }
            </g>
          `;
        })
        .join('');

      let pickedSvg = '';
      if (state.pickedLocation) {
        const pt = project(state.pickedLocation.lat, state.pickedLocation.lng);
        pickedSvg = `
          <g transform="translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})">
            <circle cx="0" cy="0" r="16" fill="#34D399" opacity="0.2" class="map-pulse"/>
            <circle cx="0" cy="0" r="9" fill="#34D399" stroke="#0B0F0C" stroke-width="2.5"/>
            <g transform="translate(0, -18)">
              <rect x="-48" y="-9" width="96" height="16" rx="3" fill="#102319" stroke="rgba(167,243,208,0.3)" stroke-width="1"/>
              <text x="0" y="2" text-anchor="middle" font-family="ui-monospace, monospace" font-size="8.5" font-weight="600" fill="#F3F6F4">PUNKT ZBIÓRKI</text>
            </g>
          </g>
        `;
      }

      let volSvg = '';
      if (state.volunteerLocation) {
        const pt = project(state.volunteerLocation.lat, state.volunteerLocation.lng);
        volSvg = `
          <g transform="translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})">
            <circle cx="0" cy="0" r="15" fill="#34D399" opacity="0.22" class="map-pulse"/>
            <circle cx="0" cy="0" r="9.5" fill="#34D399" stroke="#0B0F0C" stroke-width="2.5"/>
            <circle cx="0" cy="0" r="3" fill="#071910"/>
            <g transform="translate(0, -19)">
              <rect x="-44" y="-9" width="88" height="16" rx="3" fill="#34D399"/>
              <text x="0" y="2" text-anchor="middle" font-family="ui-monospace, monospace" font-size="8.5" font-weight="600" fill="#071910">${escapeSvg((options.volunteerLabel || 'WOLONTARIUSZ').toUpperCase().slice(0, 14))}</text>
            </g>
          </g>
        `;
      }

      svg.innerHTML = `
        <rect x="0" y="0" width="${VIEW_W}" height="${VIEW_H}" fill="#0D1510"/>
        ${gridLines}
        ${parksSvg}
        ${wislaSvg}
        ${roadsSvg}
        ${labelsSvg}
        ${routeSvg}
        ${markersSvg}
        ${pickedSvg}
        ${volSvg}
      `;
    }

    shell.querySelectorAll('.map-ctrl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'zoom-in') zoom = Math.min(2.5, zoom + 0.22);
        if (act === 'zoom-out') zoom = Math.max(0.82, zoom - 0.22);
        if (act === 'reset') {
          zoom = 0.94;
          panX = 0;
          panY = 0;
        }
        applyViewBox();
      });
    });

    svg.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.map-marker')) return;
      isDragging = true;
      moved = false;
      dragStart = { x: e.clientX, y: e.clientY };
      svg.setPointerCapture(e.pointerId);
    });

    svg.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      const rect = svg.getBoundingClientRect();
      const vb = getViewBox();
      panX += (dx / rect.width) * vb.w;
      panY += (dy / rect.height) * vb.h;
      panX = Math.max(-320, Math.min(320, panX));
      panY = Math.max(-240, Math.min(240, panY));
      dragStart = { x: e.clientX, y: e.clientY };
      applyViewBox();
    });

    svg.addEventListener('pointerup', (e) => {
      const wasMoved = moved;
      isDragging = false;
      try { svg.releasePointerCapture(e.pointerId); } catch {}
      if (!wasMoved && state.pickMode && state.onPickLocation) {
        const rect = svg.getBoundingClientRect();
        const vb = getViewBox();
        const svgX = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
        const svgY = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
        const coords = unproject(svgX, svgY);
        state.pickedLocation = coords;
        render();
        state.onPickLocation(coords);
      }
    });

    svg.addEventListener('click', (e) => {
      const markerEl = e.target.closest('.map-marker');
      if (markerEl && state.onSelectMarker) {
        const id = markerEl.dataset.markerId;
        state.selectedId = id;
        render();
        state.onSelectMarker(id);
      }
    });

    render();

    return {
      update(next = {}) {
        Object.assign(state, next);
        render();
      },
      focusLocation(loc) {
        if (!loc) return;
        const pt = project(loc.lat, loc.lng);
        panX = VIEW_W / 2 - pt.x;
        panY = VIEW_H / 2 - pt.y;
        zoom = Math.max(zoom, 1.3);
        applyViewBox();
      },
    };
  }

  return { create, project, unproject };
})();
