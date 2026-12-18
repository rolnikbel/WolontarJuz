window.WoloViewsAuth = (function () {
  const { esc, urgencyMeta, toast } = window.WoloUI;
  const { icon } = window.WoloIcons;

  function render(root, state, actions) {
    const meta = state.meta || { categories: [], institutionTypes: [], districts: [], stats: {}, previewRequests: [] };
    const stats = meta.stats || {};
    let panelTab = state.landingPanelTab || 'preview'; // 'preview' | 'login' | 'register'
    let loginMethod = 'password'; // 'password' | 'otp'
    let regRole = state.regRole || 'resident'; // 'resident' | 'volunteer' | 'institution'
    let otpPending = null; // { pendingUserId, channel: 'email', target, purpose, delivered, demoCode }
    let resetMode = null; // null | { step: 'request' } | { step: 'confirm', pendingUserId, target, demoCode }
    let selectedSkills = ['biblioteka', 'seniorzy'];
    let previewSelectedId = meta.previewRequests?.[0]?.id || null;

    function draw() {
      const previewList = meta.previewRequests || [];
      const topLiveTasks = previewList.slice(0, 2);

      root.innerHTML = `
        <section class="editorial-hero">
          <div class="editorial-hero-inner">
            <div>
              <div class="eyebrow-line">
                <span class="badge badge-emerald"><span class="status-dot"></span>Warszawa · na żywo</span>
                <span style="font-size:13px;color:var(--ink-muted);">Miejska sieć wsparcia lokalnego</span>
              </div>

              <h1 class="hero-display">Pomoc wolontariuszy dla placówek w Twojej dzielnicy, dokładnie wtedy gdy jej potrzebują.</h1>
              <p class="hero-lead">
                WolontarJuż łączy biblioteki, domy seniora, schroniska i ośrodki kultury ze sprawdzonymi wolontariuszami w okolicy. Dodanie zgłoszenia zajmuje chwilę, a dojazd widać na mapie w czasie rzeczywistym.
              </p>

              <!-- 4 osobne karty statystyk z ikonami w półprzezroczystych podłożach -->
              <div class="stat-cards-grid">
                <div class="stat-card">
                  <div class="stat-card-head">
                    <span class="stat-card-label">Wolontariusze</span>
                    <span class="icon-badge icon-badge-emerald" style="width:28px;height:28px;border-radius:8px;">${icon('users', 14)}</span>
                  </div>
                  <div class="stat-card-value">${stats.volunteersCount ?? 0}</div>
                  <div class="stat-card-note">${stats.onlineVolunteersCount ?? 0} dostępnych teraz</div>
                </div>

                <div class="stat-card">
                  <div class="stat-card-head">
                    <span class="stat-card-label">Placówki</span>
                    <span class="icon-badge icon-badge-blue" style="width:28px;height:28px;border-radius:8px;">${icon('building', 14)}</span>
                  </div>
                  <div class="stat-card-value">${stats.institutionsCount ?? 0}</div>
                  <div class="stat-card-note">Zweryfikowane NIP/KRS</div>
                </div>

                <div class="stat-card">
                  <div class="stat-card-head">
                    <span class="stat-card-label">Otwarte zlecenia</span>
                    <span class="icon-badge icon-badge-amber" style="width:28px;height:28px;border-radius:8px;">${icon('radio', 14)}</span>
                  </div>
                  <div class="stat-card-value">${stats.openRequestsCount ?? 0}</div>
                  <div class="stat-card-note">Czekają na pomoc</div>
                </div>

                <div class="stat-card">
                  <div class="stat-card-head">
                    <span class="stat-card-label">Czas pomocy</span>
                    <span class="icon-badge icon-badge-teal" style="width:28px;height:28px;border-radius:8px;">${icon('clock', 14)}</span>
                  </div>
                  <div class="stat-card-value">${stats.totalHours ?? 0} h</div>
                  <div class="stat-card-note">Rozliczone godziny</div>
                </div>
              </div>
            </div>

            <!-- Prawa kolumna: Podgląd na żywo / Logowanie / Rejestracja -->
            <div class="showcase-panel">
              <div class="showcase-tabs">
                <button type="button" class="seg-tab ${panelTab === 'preview' ? 'active' : ''}" data-panel-tab="preview">Podgląd na żywo</button>
                <button type="button" class="seg-tab ${panelTab === 'login' ? 'active' : ''}" data-panel-tab="login">Logowanie</button>
                <button type="button" class="seg-tab ${panelTab === 'register' ? 'active' : ''}" data-panel-tab="register">Rejestracja</button>
              </div>
              <div id="auth-error-box"></div>
              ${
                resetMode
                  ? renderResetPasswordStep(resetMode)
                  : otpPending
                  ? renderOtpStep(otpPending)
                  : panelTab === 'preview'
                  ? renderLiveShowcase(topLiveTasks, stats)
                  : panelTab === 'login'
                  ? renderLoginForm()
                  : renderRegisterForm(meta, regRole, selectedSkills)
              }
            </div>
          </div>
        </section>

        <!-- Asymetryczna siatka Bento poniżej -->
        <section class="bento-section">
          <div class="section-bar">
            <div>
              <h2>Aktualna sytuacja w Warszawie</h2>
              <p>Otwarte zgłoszenia od zweryfikowanych instytucji oraz krótki opis działania platformy.</p>
            </div>
            <span class="badge badge-emerald"><span class="status-dot"></span>Aktualizacja na żywo</span>
          </div>

          <div class="bento-grid">
            <div class="panel bento-span-8" style="overflow:hidden;">
              <div class="panel-header">
                <span class="panel-title">${icon('compass', 16)} Interaktywna mapa zgłoszeń</span>
                <span style="font-size:12px;color:var(--ink-muted);">Warszawa · wszystkie dzielnice</span>
              </div>
              <div style="padding:14px;">
                <div id="landing-preview-map"></div>
              </div>
            </div>

            <div class="panel bento-span-4" style="display:flex;flex-direction:column;">
              <div class="panel-header">
                <span class="panel-title">${icon('radio', 16)} Bieżące prośby o pomoc</span>
                <span class="badge">${previewList.length} aktywne</span>
              </div>
              <div class="ledger-rows" style="flex:1;">
                ${
                  previewList.length
                    ? previewList
                        .slice(0, 4)
                        .map((r, idx) => {
                          const urg = urgencyMeta(r.urgency);
                          return `
                            <div class="ledger-row clickable" data-preview-req="${r.id}">
                              <span class="ledger-index">${idx + 1}.</span>
                              <div style="flex:1;min-width:0;">
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                                  <span style="color:var(--ink-muted);font-size:12px;">${esc(r.district)}</span>
                                  <span class="badge ${urg.cls}">${urg.label}</span>
                                </div>
                                <div style="font-weight:600;font-size:13.5px;line-height:1.35;margin-bottom:4px;">${esc(r.title)}</div>
                                <div style="font-size:12px;color:var(--ink-muted);display:flex;justify-content:space-between;gap:8px;">
                                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.institution?.name || '')}</span>
                                  <span style="font-weight:600;color:var(--ink-secondary);">${r.estimatedHours} godz.</span>
                                </div>
                              </div>
                            </div>
                          `;
                        })
                        .join('')
                    : `<div class="empty-state">Brak otwartych zgłoszeń.</div>`
                }
              </div>
            </div>

            <div class="panel bento-span-5">
              <div class="panel-header">
                <span class="panel-title">${icon('layers', 16)} Jak przebiega współpraca</span>
                <span style="font-size:12px;color:var(--ink-muted);">3 proste kroki</span>
              </div>
              <div class="ledger-rows">
                <div class="ledger-row">
                  <span class="icon-badge icon-badge-blue" style="width:30px;height:30px;border-radius:8px;">${icon('plus', 14)}</span>
                  <div>
                    <div style="font-weight:600;font-size:13.5px;margin-bottom:3px;">Placówka zgłasza zadanie</div>
                    <div style="font-size:13px;color:var(--ink-muted);">Instytucja opisuje krótką potrzebę, szacowany czas i wskazuje punkt na mapie.</div>
                  </div>
                </div>
                <div class="ledger-row">
                  <span class="icon-badge icon-badge-emerald" style="width:30px;height:30px;border-radius:8px;">${icon('navigation', 14)}</span>
                  <div>
                    <div style="font-weight:600;font-size:13.5px;margin-bottom:3px;">Wolontariusz w pobliżu akceptuje</div>
                    <div style="font-size:13px;color:var(--ink-muted);">Dostępna osoba przyjmuje zlecenie, wyrusza w drogę i rozmawia z placówką na czacie.</div>
                  </div>
                </div>
                <div class="ledger-row">
                  <span class="icon-badge icon-badge-teal" style="width:30px;height:30px;border-radius:8px;">${icon('award', 14)}</span>
                  <div>
                    <div style="font-weight:600;font-size:13.5px;margin-bottom:3px;">Ocena i zaświadczenie o godzinach</div>
                    <div style="font-size:13px;color:var(--ink-muted);">Po wykonaniu zadania obie strony wystawiają ocenę, a godziny zapisują się do zaświadczenia.</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="panel bento-span-7">
              <div class="panel-header">
                <span class="panel-title">${icon('building', 16)} Kto korzysta z WolontarJuż</span>
                <span style="font-size:12px;color:var(--ink-muted);">Zweryfikowane podmioty</span>
              </div>
              <div class="spec-matrix">
                <div class="spec-cell">
                  <div style="display:flex;align-items:center;gap:9px;font-weight:600;font-size:14px;margin-bottom:5px;">
                    <span class="icon-badge icon-badge-blue" style="width:28px;height:28px;border-radius:8px;">${icon('book-open', 14)}</span>
                    Biblioteki i czytelnie
                  </div>
                  <div style="font-size:13px;color:var(--ink-muted);">Katalogowanie dostaw, skanowanie archiwaliów i przygotowanie sal na spotkania autorskie.</div>
                </div>
                <div class="spec-cell">
                  <div style="display:flex;align-items:center;gap:9px;font-weight:600;font-size:14px;margin-bottom:5px;">
                    <span class="icon-badge icon-badge-emerald" style="width:28px;height:28px;border-radius:8px;">${icon('users', 14)}</span>
                    Domy seniora i DPS
                  </div>
                  <div style="font-size:13px;color:var(--ink-muted);">Indywidualna pomoc w obsłudze smartfonów, wspólne czytanie i towarzyszenie podczas spacerów.</div>
                </div>
                <div class="spec-cell" style="border-bottom:none;">
                  <div style="display:flex;align-items:center;gap:9px;font-weight:600;font-size:14px;margin-bottom:5px;">
                    <span class="icon-badge icon-badge-amber" style="width:28px;height:28px;border-radius:8px;">${icon('heart', 14)}</span>
                    Schroniska i punkty adopcyjne
                  </div>
                  <div style="font-size:13px;color:var(--ink-muted);">Popołudniowe spacery z psami, porządkowanie magazynów oraz miejski transport karmy.</div>
                </div>
                <div class="spec-cell" style="border-bottom:none;">
                  <div style="display:flex;align-items:center;gap:9px;font-weight:600;font-size:14px;margin-bottom:5px;">
                    <span class="icon-badge icon-badge-teal" style="width:28px;height:28px;border-radius:8px;">${icon('calendar', 14)}</span>
                    Domy kultury i świetlice
                  </div>
                  <div style="font-size:13px;color:var(--ink-muted);">Obsługa punktów informacyjnych, pomoc w odrabianiu lekcji oraz wsparcie wydarzeń sąsiedzkich.</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      `;

      bindEvents();
      mountPreviewMap();
    }

    function shortInstLabel(req) {
      const name = req.institution?.name || req.district || 'Zgłoszenie';
      if (name.toLowerCase().includes('biblioteka')) return 'Biblioteka';
      if (name.toLowerCase().includes('seniora')) return 'Dom Seniora';
      if (name.toLowerCase().includes('łapa') || req.category === 'zwierzeta') return 'Schronisko';
      if (name.toLowerCase().includes('kultury')) return 'Dom Kultury';
      return name.length > 16 ? name.slice(0, 15).trim() + '…' : name;
    }

    function pinStyleForRequest(req, shortTxt) {
      const txt = (shortTxt || '').toLowerCase();
      if (req.category === 'zwierzeta' || txt.includes('schronisko')) {
        return {
          color: '#DC4C3E',
          // Mini serce (10x10 viewBox)
          svgIcon: '<path d="M5 8.6C5 8.6 1.2 6.1 1.2 3.4C1.2 2.2 2.1 1.3 3.2 1.3C3.9 1.3 4.6 1.7 5 2.3C5.4 1.7 6.1 1.3 6.8 1.3C7.9 1.3 8.8 2.2 8.8 3.4C8.8 6.1 5 8.6 5 8.6Z" fill="none" stroke="#FFFFFF" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>',
        };
      }
      if (txt.includes('biblioteka') || req.category === 'biblioteka') {
        return {
          color: '#15803D',
          // Mini otwarta książka / biblioteka (10x10)
          svgIcon: '<path d="M5 2.4C4.2 1.9 2.8 1.8 1.4 2.1V7.9C2.8 7.6 4.2 7.7 5 8.2M5 2.4C5.8 1.9 7.2 1.8 8.6 2.1V7.9C7.2 7.6 5.8 7.7 5 8.2M5 2.4V8.2" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>',
        };
      }
      if (txt.includes('kultury') || ['kultura', 'wydarzenia', 'edukacja'].includes(req.category)) {
        return {
          color: '#0D9488',
          // Mini budynek kultury / kolumny (10x10)
          svgIcon: '<path d="M1.3 3.8L5 1.5L8.7 3.8M2.3 3.8V8.2M5 3.8V8.2M7.7 3.8V8.2M1.3 8.4H8.7" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>',
        };
      }
      if (txt.includes('seniora') || req.category === 'seniorzy') {
        return {
          color: '#439678',
          // Mini dom seniora (10x10)
          svgIcon: '<path d="M1.4 4.6L5 1.6L8.6 4.6M2.5 4.2V8.5H7.5V4.2" fill="none" stroke="#FFFFFF" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>',
        };
      }
      if (req.urgency === 'pilne') {
        return {
          color: '#DC4C3E',
          svgIcon: '<circle cx="5" cy="5" r="3.2" fill="none" stroke="#FFFFFF" stroke-width="1.3"/>',
        };
      }
      return {
        color: '#15803D',
        svgIcon: '<circle cx="5" cy="5" r="3.2" fill="none" stroke="#FFFFFF" stroke-width="1.3"/>',
      };
    }

    function renderLiveShowcase(tasks, stats) {
      const allPreview = meta.previewRequests || [];
      const fallbackTasks = [
        {
          id: 'req_101',
          title: 'Pomoc w rozpakowaniu i skatalogowaniu 12 kartonów książek',
          district: 'Śródmieście',
          estimatedHours: 2,
          institution: { name: 'Biblioteka Publiczna im. A. Mickiewicza' },
        },
        {
          id: 'req_103',
          title: 'Popołudniowy spacer z 3 łagodnymi psami w parku Praskim',
          district: 'Praga-Północ',
          estimatedHours: 2.5,
          institution: { name: 'Punkt Adopcyjny „Łapa w Łapę”' },
        },
      ];
      const list = tasks.length ? tasks : fallbackTasks;
      const geo = window.WarsawGeo;

      const districtsSvg = geo
        ? geo.districts
            .map((d) => {
              // Drobne korekty etykiet dla małych dzielnic w centrum
              let lx = d.cx;
              let ly = d.cy;
              if (d.name === 'Praga-Północ') { lx -= 4; ly -= 4; }
              if (d.name === 'Praga-Południe') { lx += 6; ly += 4; }
              if (d.name === 'Śródmieście') { lx -= 6; ly -= 3; }
              return `
                <path d="${d.path}" fill="#EAE6DC" stroke="#D3CFC4" stroke-width="0.9" stroke-linejoin="round"/>
                <text x="${lx}" y="${ly}" text-anchor="middle" font-size="6.4" font-weight="600" fill="#636A64" letter-spacing="0.05em">${esc(d.name.toUpperCase())}</text>
              `;
            })
            .join('')
        : '';

      const pinsSvg = geo
        ? allPreview
            .filter((r) => r.location && r.location.lat && r.location.lng)
            .map((r) => {
              const pt = geo.project(r.location.lat, r.location.lng);
              const shortTxt = shortInstLabel(r);
              const st = pinStyleForRequest(r, shortTxt);
              const pillW = Math.max(68, shortTxt.length * 5.5 + 26);
              // Jeśli punkt jest na zachód od Śródmieścia (Wola/Ochota/Ursus), etykietę daj w lewo, a Śródmieście i Pragę w prawo
              const placeLeft = pt.x < 180;
              const pillX = placeLeft ? -(pillW + 10) : 10;

              return `
                <g class="hero-geo-pin" data-showcase-task="${r.id}" transform="translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})" style="cursor:pointer;">
                  <circle r="11" fill="${st.color}" opacity="0.18" class="map-pulse"/>
                  <circle r="5.2" fill="${st.color}" stroke="#FFFFFF" stroke-width="2"/>
                  <g transform="translate(${pillX}, -9)">
                    <rect width="${pillW}" height="18" rx="5" fill="${st.color}" stroke="#FFFFFF" stroke-width="1"/>
                    <g transform="translate(6, 4)">${st.svgIcon}</g>
                    <text x="${(pillW + 11) / 2}" y="12" text-anchor="middle" font-size="7.8" font-weight="700" fill="#FFFFFF">${esc(shortTxt)}</text>
                  </g>
                </g>
              `;
            })
            .join('')
        : '';

      return `
        <div>
          <!-- Dokładna mapa administracyjna Warszawy (18 dzielnic) w ciepłej jasnej tonacji -->
          <div class="live-mini-map-wrap">
            <svg class="live-mini-map-svg" viewBox="0 0 ${geo ? geo.width : 460} ${geo ? geo.height : 380}" preserveAspectRatio="xMidYMid meet" aria-label="Mapa 18 dzielnic Warszawy">
              <defs>
                <radialGradient id="warsawGlow" cx="50%" cy="52%" r="60%">
                  <stop offset="0%" stop-color="#F7F5F0" stop-opacity="1"/>
                  <stop offset="100%" stop-color="#EFECE4" stop-opacity="1"/>
                </radialGradient>
                ${geo ? `<clipPath id="warsawClip"><path d="${geo.outerPath}"/></clipPath>` : ''}
              </defs>
              <rect width="${geo ? geo.width : 460}" height="${geo ? geo.height : 380}" fill="url(#warsawGlow)"/>

              <!-- Nagłówek mapy -->
              <text x="${geo ? geo.width / 2 : 230}" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#181A18" letter-spacing="0.14em">WARSZAWA</text>

              <!-- 18 dzielnic Warszawy -->
              ${districtsSvg}

              <!-- Wisła przycięta dokładnie do granic Warszawy (#BBD4DE) -->
              ${
                geo
                  ? `<g clip-path="url(#warsawClip)">
                       <path d="${geo.wislaPath}" fill="none" stroke="#A7C4D0" stroke-width="11.5" stroke-linecap="butt" stroke-linejoin="round"/>
                       <path d="${geo.wislaPath}" fill="none" stroke="#BBD4DE" stroke-width="8.5" stroke-linecap="butt" stroke-linejoin="round"/>
                     </g>`
                  : ''
              }

              <!-- Zewnętrzna granica Warszawy w leśnej zieleni -->
              ${
                geo
                  ? `<path d="${geo.outerPath}" fill="none" stroke="#15803D" stroke-width="1.75" stroke-linejoin="round"/>`
                  : ''
              }

              <!-- Dynamiczne punkty instytucji na prawdziwych współrzędnych -->
              ${pinsSvg}
            </svg>
          </div>

          <!-- Dwie aktualne karty zadań ze statusem "Aktywne teraz" -->
          <div class="live-tasks-stack">
            ${list
              .map(
                (t) => `
              <div class="live-task-card" data-showcase-task="${t.id}">
                <div class="live-task-top">
                  <span style="font-size:12px;color:var(--ink-muted);display:inline-flex;align-items:center;gap:5px;">
                    ${icon('map-pin', 12)} ${esc(t.district)}
                  </span>
                  <span class="badge badge-emerald"><span class="status-dot"></span>Aktywne teraz</span>
                </div>
                <div class="live-task-title">${esc(t.title)}</div>
                <div class="live-task-meta">
                  <span>${esc(t.institution?.name || 'Placówka miejska')}</span>
                  <span style="font-weight:600;color:var(--ink-secondary);">${t.estimatedHours} godz.</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>

          <div class="showcase-footer">
            <span style="font-size:12.5px;color:var(--ink-muted);">Chcesz przyjąć zlecenie lub dodać potrzebę?</span>
            <button type="button" class="btn btn-primary btn-sm" id="showcase-open-login">
              Zaloguj się lub dołącz ${icon('arrow-right', 13)}
            </button>
          </div>
        </div>
      `;
    }

    function renderOtpStep(otp) {
      return `
        <div>
          <div style="margin-bottom:14px;">
            <div style="font-size:16px;font-weight:600;margin-bottom:4px;">Wpisz kod potwierdzający</div>
            <div style="font-size:13px;color:var(--ink-muted);">
              Wysłaliśmy 6-cyfrowy kod na adres <strong style="color:var(--ink);">${esc(otp.target)}</strong>.
            </div>
          </div>

          ${
            otp.demoCode
              ? `<div style="margin-bottom:14px;padding:12px 14px;background:var(--accent-emerald-bg);border:1px solid var(--accent-emerald-border);border-radius:var(--radius-sm);font-size:13px;color:var(--ink);">
                   <div style="font-weight:600;color:var(--accent);margin-bottom:2px;">Tryb testowy (bez klucza e-mail Resend)</div>
                   <div>Twój wygenerowany kod to: <strong style="font-size:16px;letter-spacing:0.12em;">${esc(otp.demoCode)}</strong></div>
                 </div>`
              : ''
          }

          <form id="otp-verify-form">
            <div class="form-group">
              <label class="form-label">6-cyfrowy kod</label>
              <input type="text" name="code" class="input otp-code-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" autocomplete="one-time-code" required />
            </div>
            <button type="submit" class="btn btn-primary btn-lg btn-block">
              Potwierdź i zaloguj się
            </button>
          </form>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-ghost btn-sm" id="otp-back-btn">${icon('arrow-left', 13)} Wróć</button>
            <button type="button" class="btn btn-outline btn-sm" id="otp-resend-btn">${icon('refresh-cw', 13)} Wyślij kod ponownie</button>
          </div>
        </div>
      `;
    }

    function renderResetPasswordStep(rm) {
      if (rm.step === 'request') {
        return `
          <div>
            <div style="margin-bottom:14px;">
              <div style="font-size:16px;font-weight:600;margin-bottom:4px;">Zresetuj hasło</div>
              <div style="font-size:13px;color:var(--ink-muted);">
                Podaj adres e-mail swojego konta. Wyślemy na niego 6-cyfrowy kod do ustawienia nowego hasła.
              </div>
            </div>
            <form id="pw-reset-request-form">
              <div class="form-group">
                <label class="form-label">Adres e-mail *</label>
                <input type="email" name="email" class="input" placeholder="twoj@email.pl" required />
              </div>
              <button type="submit" class="btn btn-primary btn-lg btn-block">Wyślij kod resetujący</button>
            </form>
            <div style="margin-top:12px;">
              <button type="button" class="btn btn-ghost btn-sm" id="pw-reset-cancel-btn">${icon('arrow-left', 13)} Wróć do logowania</button>
            </div>
          </div>
        `;
      }
      return `
        <div>
          <div style="margin-bottom:14px;">
            <div style="font-size:16px;font-weight:600;margin-bottom:4px;">Ustaw nowe hasło</div>
            <div style="font-size:13px;color:var(--ink-muted);">
              Wpisz 6-cyfrowy kod wysłany na <strong style="color:var(--ink);">${esc(rm.target)}</strong> oraz nowe hasło.
            </div>
          </div>
          ${
            rm.demoCode
              ? `<div style="margin-bottom:14px;padding:12px 14px;background:var(--accent-emerald-bg);border:1px solid var(--accent-emerald-border);border-radius:var(--radius-sm);font-size:13px;color:var(--ink);">
                   <div style="font-weight:600;color:var(--accent);margin-bottom:2px;">Tryb testowy (bez klucza e-mail Resend)</div>
                   <div>Kod resetujący hasło: <strong style="font-size:16px;letter-spacing:0.12em;">${esc(rm.demoCode)}</strong></div>
                 </div>`
              : ''
          }
          <form id="pw-reset-confirm-form">
            <div class="form-group">
              <label class="form-label">6-cyfrowy kod *</label>
              <input type="text" name="code" class="input otp-code-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required />
            </div>
            <div class="form-group">
              <label class="form-label">Nowe hasło (min. 6 znaków) *</label>
              <input type="password" name="pw1" class="input" minlength="6" placeholder="••••••••" required />
            </div>
            <div class="form-group">
              <label class="form-label">Powtórz nowe hasło *</label>
              <input type="password" name="pw2" class="input" minlength="6" placeholder="••••••••" required />
            </div>
            <button type="submit" class="btn btn-primary btn-lg btn-block">Zapisz nowe hasło i zaloguj</button>
          </form>
          <div style="margin-top:12px;">
            <button type="button" class="btn btn-ghost btn-sm" id="pw-reset-cancel-btn">${icon('arrow-left', 13)} Anuluj</button>
          </div>
        </div>
      `;
    }

    function renderLoginForm() {
      return `
        <div>
          <div class="role-selector" style="grid-template-columns:1fr 1fr;margin-bottom:14px;">
            <button type="button" class="role-option ${loginMethod === 'password' ? 'active' : ''}" data-login-method="password">
              <strong>Hasłem</strong>
              <small>E-mail i hasło</small>
            </button>
            <button type="button" class="role-option ${loginMethod === 'otp' ? 'active' : ''}" data-login-method="otp">
              <strong>Kodem na e-mail</strong>
              <small>Bez pamiętania hasła</small>
            </button>
          </div>

          ${
            loginMethod === 'password'
              ? `
                <form id="login-form">
                  <div class="form-group">
                    <label class="form-label">Adres e-mail</label>
                    <input type="email" name="email" class="input" placeholder="marek@wolontariusz.pl" required />
                  </div>
                  <div class="form-group">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <label class="form-label">Hasło</label>
                      <button type="button" id="forgot-pw-link" style="background:none;border:none;color:var(--accent);font-size:12px;cursor:pointer;padding:0;margin-bottom:5px;">Nie pamiętasz hasła?</button>
                    </div>
                    <input type="password" name="password" class="input" placeholder="••••••••" required />
                  </div>
                  <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:6px;">
                    Zaloguj się
                  </button>
                </form>
              `
              : `
                <form id="login-otp-request-form">
                  <div class="form-group">
                    <label class="form-label">Adres e-mail, na który wyślemy kod *</label>
                    <input type="email" name="identifier" class="input" placeholder="zofia@mieszkaniec.pl" required />
                  </div>
                  <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:6px;">
                    Wyślij jednorazowy kod na e-mail
                  </button>
                </form>
              `
          }

          <div style="margin-top:16px;padding:12px 14px;background:#FAF9F6;border:1px solid var(--border);border-radius:var(--radius-sm);font-size:12.5px;color:var(--ink-muted);line-height:1.65;">
            <div style="color:var(--ink);font-weight:600;margin-bottom:4px;">Konta testowe</div>
            <div>Mieszkaniec (senior): <span style="color:var(--ink-secondary);">zofia@mieszkaniec.pl</span> / <span style="color:var(--ink-secondary);">pomoc123</span> (tel. <span style="color:var(--ink-secondary);">+48 501 222 333</span>)</div>
            <div>Administrator: <span style="color:var(--ink-secondary);">admin@wologo.pl</span> / <span style="color:var(--ink-secondary);">admin123</span></div>
            <div>Wolontariusz: <span style="color:var(--ink-secondary);">marek@wolontariusz.pl</span> / <span style="color:var(--ink-secondary);">wolo123</span></div>
            <div>Biblioteka: <span style="color:var(--ink-secondary);">kontakt@biblioteka-mickiewicza.pl</span> / <span style="color:var(--ink-secondary);">inst123</span></div>
          </div>
        </div>
      `;
    }

    function renderRegisterForm(meta, role, skills) {
      const districtOptions = (meta.districts || [])
        .map((d) => `<option value="${esc(d.name)}">${esc(d.name)}</option>`)
        .join('');
      const instTypeOptions = (meta.institutionTypes || [])
        .map((t) => `<option value="${esc(t)}">${esc(t)}</option>`)
        .join('');
      const skillChips = (meta.categories || [])
        .map(
          (c) => `
          <button type="button" class="skill-chip ${skills.includes(c.id) ? 'selected' : ''}" data-skill="${c.id}">
            ${icon(c.icon, 13)} ${esc(c.label)}
          </button>`
        )
        .join('');

      return `
        <div class="role-selector">
          <button type="button" class="role-option ${role === 'resident' ? 'active' : ''}" data-reg-role="resident">
            <strong>Potrzebuję pomocy</strong>
            <small>Dla seniorów i mieszkańców</small>
          </button>
          <button type="button" class="role-option ${role === 'volunteer' ? 'active' : ''}" data-reg-role="volunteer">
            <strong>Wolontariusz</strong>
            <small>Chcę pomagać w okolicy</small>
          </button>
          <button type="button" class="role-option ${role === 'institution' ? 'active' : ''}" data-reg-role="institution">
            <strong>Instytucja</strong>
            <small>Biblioteka, DPS, szkoła</small>
          </button>
        </div>

        <form id="register-form">
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label">${role === 'institution' ? 'Nazwa instytucji *' : 'Imię i nazwisko *'}</label>
              <input type="text" name="name" class="input" placeholder="${role === 'institution' ? 'Biblioteka Dzielnicowa nr 7' : role === 'resident' ? 'np. Janina Nowak' : 'Jan Kowalski'}" required />
            </div>

            ${
              role === 'resident'
                ? `
              <div class="form-group">
                <label class="form-label">Adres e-mail (wyślemy na niego kod) *</label>
                <input type="email" name="email" class="input" placeholder="janina@poczta.pl" required />
              </div>
              <div class="form-group">
                <label class="form-label">Numer telefonu (do kontaktu)</label>
                <input type="tel" name="phone" class="input" placeholder="+48 501 222 333" />
              </div>
              <div class="form-group">
                <label class="form-label">Dzielnica</label>
                <select name="district" class="select">${districtOptions}</select>
              </div>
              <div class="form-group">
                <label class="form-label">Hasło (opcjonalnie)</label>
                <input type="password" name="password" class="input" placeholder="Możesz logować się samym kodem" />
              </div>
              <div class="form-group full">
                <label class="form-label">Dokładny adres (ukryty do czasu przyjęcia pomocy)</label>
                <input type="text" name="address" class="input" placeholder="np. ul. Mokotowska 12 m. 4, Warszawa" />
              </div>
            `
                : `
              ${
                role === 'institution'
                  ? `
                <div class="form-group">
                  <label class="form-label">Typ placówki *</label>
                  <select name="institutionType" class="select">${instTypeOptions}</select>
                </div>
                <div class="form-group">
                  <label class="form-label">NIP lub KRS</label>
                  <input type="text" name="nip" class="input" placeholder="525-000-11-22" />
                </div>
                <div class="form-group">
                  <label class="form-label">Osoba kontaktowa *</label>
                  <input type="text" name="contactPerson" class="input" placeholder="Anna Zielińska" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Adres placówki *</label>
                  <input type="text" name="address" class="input" placeholder="ul. Marszałkowska 10, Warszawa" required />
                </div>
              `
                  : ''
              }

              <div class="form-group">
                <label class="form-label">Adres e-mail *</label>
                <input type="email" name="email" class="input" placeholder="adres@domena.pl" required />
              </div>
              <div class="form-group">
                <label class="form-label">Hasło (min. 6 znaków) *</label>
                <input type="password" name="password" class="input" placeholder="Min. 6 znaków" minlength="6" required />
              </div>
              <div class="form-group">
                <label class="form-label">Telefon</label>
                <input type="tel" name="phone" class="input" placeholder="+48 600 123 456" />
              </div>
              <div class="form-group">
                <label class="form-label">Dzielnica</label>
                <select name="district" class="select">${districtOptions}</select>
              </div>

              ${
                role === 'volunteer'
                  ? `
                <div class="form-group full">
                  <label class="form-label">Obszary wsparcia</label>
                  <div class="skill-chips">${skillChips}</div>
                </div>
              `
                  : `
                <div class="form-group full">
                  <label class="form-label">Opis placówki</label>
                  <textarea name="bio" class="textarea" placeholder="Krótki opis działalności i rodzaju potrzebnej pomocy"></textarea>
                </div>
              `
              }
            `
            }
          </div>

          <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:6px;">
            ${
              role === 'resident'
                ? 'Wyślij kod i utwórz konto'
                : role === 'institution'
                ? 'Utwórz konto instytucji'
                : 'Utwórz konto wolontariusza'
            }
          </button>
        </form>
      `;
    }

    function bindEvents() {
      root.querySelectorAll('[data-panel-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          otpPending = null;
          resetMode = null;
          panelTab = btn.dataset.panelTab;
          state.landingPanelTab = panelTab;
          draw();
        });
      });

      const forgotPwLink = document.getElementById('forgot-pw-link');
      if (forgotPwLink) {
        forgotPwLink.addEventListener('click', () => {
          resetMode = { step: 'request' };
          draw();
        });
      }

      const resetCancelBtn = document.getElementById('pw-reset-cancel-btn');
      if (resetCancelBtn) {
        resetCancelBtn.addEventListener('click', () => {
          resetMode = null;
          draw();
        });
      }

      const pwResetReqForm = document.getElementById('pw-reset-request-form');
      if (pwResetReqForm) {
        pwResetReqForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBoxEl = document.getElementById('auth-error-box');
          if (errBoxEl) errBoxEl.innerHTML = '';
          const fd = new FormData(pwResetReqForm);
          try {
            const res = await WoloAPI.requestPasswordReset(fd.get('email'));
            resetMode = {
              step: 'confirm',
              pendingUserId: res.pendingUserId,
              target: res.target,
              demoCode: res.demoCode,
            };
            toast('Wysłaliśmy kod do zresetowania hasła.', 'info');
            draw();
          } catch (err) {
            if (errBoxEl) errBoxEl.innerHTML = `<div class="form-error">${icon('alert-circle', 15)}<span>${esc(err.message)}</span></div>`;
          }
        });
      }

      const pwResetConfirmForm = document.getElementById('pw-reset-confirm-form');
      if (pwResetConfirmForm && resetMode) {
        pwResetConfirmForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBoxEl = document.getElementById('auth-error-box');
          if (errBoxEl) errBoxEl.innerHTML = '';
          const fd = new FormData(pwResetConfirmForm);
          const pw1 = String(fd.get('pw1') || '');
          const pw2 = String(fd.get('pw2') || '');
          if (pw1 !== pw2) {
            if (errBoxEl) errBoxEl.innerHTML = `<div class="form-error">${icon('alert-circle', 15)}<span>Hasła nie są takie same.</span></div>`;
            return;
          }
          try {
            const { user } = await WoloAPI.resetPassword({
              pendingUserId: resetMode.pendingUserId,
              code: fd.get('code'),
              newPassword: pw1,
            });
            resetMode = null;
            toast('Hasło zostało zresetowane. Zalogowano.', 'success');
            await actions.onLoggedIn(user);
          } catch (err) {
            if (errBoxEl) errBoxEl.innerHTML = `<div class="form-error">${icon('alert-circle', 15)}<span>${esc(err.message)}</span></div>`;
          }
        });
      }

      root.querySelectorAll('[data-login-method]').forEach((btn) => {
        btn.addEventListener('click', () => {
          loginMethod = btn.dataset.loginMethod;
          draw();
        });
      });

      const openLoginBtn = document.getElementById('showcase-open-login');
      if (openLoginBtn) {
        openLoginBtn.addEventListener('click', () => {
          panelTab = 'login';
          state.landingPanelTab = 'login';
          draw();
        });
      }

      root.querySelectorAll('[data-showcase-task]').forEach((card) => {
        card.addEventListener('click', () => {
          toast('Zaloguj się lub utwórz konto wolontariusza, aby przyjąć to zadanie.', 'info');
        });
      });

      root.querySelectorAll('[data-reg-role]').forEach((btn) => {
        btn.addEventListener('click', () => {
          regRole = btn.dataset.regRole;
          state.regRole = regRole;
          draw();
        });
      });

      root.querySelectorAll('[data-skill]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const id = chip.dataset.skill;
          selectedSkills = selectedSkills.includes(id)
            ? selectedSkills.filter((s) => s !== id)
            : [...selectedSkills, id];
          chip.classList.toggle('selected');
        });
      });

      root.querySelectorAll('[data-quick-login]').forEach((btn) => {
        btn.addEventListener('click', () => actions.quickLogin(btn.dataset.quickLogin));
      });

      root.querySelectorAll('[data-preview-req]').forEach((row) => {
        row.addEventListener('click', () => {
          previewSelectedId = row.dataset.previewReq;
          const found = (meta.previewRequests || []).find((r) => r.id === previewSelectedId);
          if (found) {
            toast(`${found.institution?.name}: ${found.title}`, 'info');
          }
          draw();
        });
      });

      const errBox = document.getElementById('auth-error-box');
      const showError = (msg) => {
        if (!errBox) return;
        errBox.innerHTML = `<div class="form-error">${icon('alert-circle', 15)}<span>${esc(msg)}</span></div>`;
      };

      const loginForm = document.getElementById('login-form');
      if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.innerHTML = '';
          const fd = new FormData(loginForm);
          try {
            const { user } = await WoloAPI.login(fd.get('email'), fd.get('password'));
            toast(`Zalogowano: ${user.name}`, 'success');
            await actions.onLoggedIn(user);
          } catch (err) {
            showError(err.message);
          }
        });
      }

      const loginOtpForm = document.getElementById('login-otp-request-form');
      if (loginOtpForm) {
        loginOtpForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.innerHTML = '';
          const fd = new FormData(loginOtpForm);
          try {
            const res = await WoloAPI.requestLoginOtp({
              identifier: fd.get('identifier'),
            });
            otpPending = { ...res, purpose: 'login' };
            toast('Kod weryfikacyjny został wysłany.', 'info');
            draw();
          } catch (err) {
            showError(err.message);
          }
        });
      }

      const otpVerifyForm = document.getElementById('otp-verify-form');
      if (otpVerifyForm && otpPending) {
        otpVerifyForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.innerHTML = '';
          const fd = new FormData(otpVerifyForm);
          try {
            const { user } = await WoloAPI.verifyOtp({
              pendingUserId: otpPending.pendingUserId,
              code: fd.get('code'),
              purpose: otpPending.purpose,
            });
            otpPending = null;
            toast(`Potwierdzono kod i zalogowano: ${user.name}`, 'success');
            await actions.onLoggedIn(user);
          } catch (err) {
            showError(err.message);
          }
        });
      }

      const otpBackBtn = document.getElementById('otp-back-btn');
      if (otpBackBtn) {
        otpBackBtn.addEventListener('click', () => {
          otpPending = null;
          draw();
        });
      }

      const otpResendBtn = document.getElementById('otp-resend-btn');
      if (otpResendBtn && otpPending) {
        otpResendBtn.addEventListener('click', async () => {
          try {
            const res = await WoloAPI.resendOtp({
              pendingUserId: otpPending.pendingUserId,
              channel: otpPending.channel,
              purpose: otpPending.purpose,
            });
            otpPending.demoCode = res.demoCode;
            otpPending.delivered = res.delivered;
            toast('Wysłano nowy 6-cyfrowy kod.', 'info');
            draw();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }

      const regForm = document.getElementById('register-form');
      if (regForm) {
        regForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          errBox.innerHTML = '';
          const fd = new FormData(regForm);
          const payload = {
            role: regRole,
            name: fd.get('name'),
            email: fd.get('email'),
            password: fd.get('password'),
            phone: fd.get('phone'),
            district: fd.get('district'),
            skills: selectedSkills,
            institutionType: fd.get('institutionType'),
            nip: fd.get('nip'),
            contactPerson: fd.get('contactPerson'),
            address: fd.get('address'),
            bio: fd.get('bio'),
          };
          try {
            const res = await WoloAPI.register(payload);
            if (res.requiresOtp) {
              otpPending = { ...res, purpose: 'register' };
              toast('Wysłaliśmy 6-cyfrowy kod potwierdzający.', 'info');
              draw();
              return;
            }
            const { user } = res;
            toast(
              regRole === 'institution'
                ? 'Konto instytucji utworzone. Wniosek trafił do weryfikacji administratora.'
                : `Konto utworzone: ${user.name}`,
              'success'
            );
            await actions.onLoggedIn(user);
          } catch (err) {
            showError(err.message);
          }
        });
      }
    }

    function mountPreviewMap() {
      const mapEl = document.getElementById('landing-preview-map');
      if (!mapEl) return;
      const markers = (meta.previewRequests || []).map((r) => ({
        id: r.id,
        location: r.location,
        category: r.category,
        icon: r.categoryMeta?.icon || 'building',
        urgency: r.urgency,
        status: r.status,
        badgeText: r.institution?.name || r.district,
      }));
      WoloMap.create(mapEl, {
        compact: true,
        selectedId: previewSelectedId,
        markers,
        hint: 'Kliknij punkt na mapie, aby zobaczyć szczegóły',
        onSelectMarker: (id) => {
          previewSelectedId = id;
          const found = (meta.previewRequests || []).find((r) => r.id === id);
          if (found) {
            toast(`${found.institution?.name}: ${found.title}`, 'info');
          }
        },
      });
    }

    draw();
  }

  return { render };
})();
