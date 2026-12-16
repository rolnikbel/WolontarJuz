window.WoloViewsAuth = (function () {
  const { esc, urgencyMeta, toast } = window.WoloUI;
  const { icon } = window.WoloIcons;

  function render(root, state, actions) {
    const meta = state.meta || { categories: [], institutionTypes: [], districts: [], stats: {}, previewRequests: [] };
    const stats = meta.stats || {};
    let panelTab = state.landingPanelTab || 'preview'; // 'preview' | 'login' | 'register'
    let regRole = state.regRole || 'volunteer';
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
                panelTab === 'preview'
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

    function renderLiveShowcase(tasks, stats) {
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

      return `
        <div>
          <!-- Widżet podglądu żywej mapy Warszawy z zielonymi znacznikami wolontariuszy -->
          <div class="live-mini-map-wrap">
            <svg class="live-mini-map-svg" viewBox="0 0 460 210" preserveAspectRatio="xMidYMid slice" aria-label="Podgląd mapy Warszawy">
              <rect width="460" height="210" fill="#0D1510"/>
              <g stroke="rgba(167,243,208,0.05)" stroke-width="1">
                <line x1="75" y1="0" x2="75" y2="210"/>
                <line x1="150" y1="0" x2="150" y2="210"/>
                <line x1="225" y1="0" x2="225" y2="210"/>
                <line x1="300" y1="0" x2="300" y2="210"/>
                <line x1="375" y1="0" x2="375" y2="210"/>
                <line x1="0" y1="55" x2="460" y2="55"/>
                <line x1="0" y1="110" x2="460" y2="110"/>
                <line x1="0" y1="165" x2="460" y2="165"/>
              </g>
              <!-- Parki -->
              <ellipse cx="195" cy="142" rx="28" ry="15" fill="#142E20" stroke="rgba(167,243,208,0.14)"/>
              <ellipse cx="295" cy="84" rx="24" ry="14" fill="#142E20" stroke="rgba(167,243,208,0.14)"/>
              <!-- Wisła -->
              <path d="M 325 210 Q 290 120 250 0" fill="none" stroke="#10252C" stroke-width="20" stroke-linecap="round"/>
              <path d="M 325 210 Q 290 120 250 0" fill="none" stroke="#163540" stroke-width="10" stroke-linecap="round"/>
              <!-- Główne ulice -->
              <path d="M 55 112 L 420 96" fill="none" stroke="#1A2E23" stroke-width="3.5" stroke-linecap="round"/>
              <path d="M 215 10 L 215 198" fill="none" stroke="#1A2E23" stroke-width="3.5" stroke-linecap="round"/>
              <path d="M 110 40 L 370 160" fill="none" stroke="#1A2E23" stroke-width="2.5" stroke-linecap="round"/>
              <!-- Trasa dojazdu -->
              <path d="M 176 92 Q 198 112 224 128" fill="none" stroke="#34D399" stroke-width="1.8" class="map-route-line" stroke-linecap="round"/>
              <!-- Zielone znaczniki dostępnych wolontariuszy -->
              <g transform="translate(176, 92)">
                <circle r="13" fill="#34D399" opacity="0.22" class="map-pulse"/>
                <circle r="6" fill="#34D399" stroke="#0D1510" stroke-width="2"/>
              </g>
              <g transform="translate(248, 148)">
                <circle r="11" fill="#34D399" opacity="0.18" class="map-pulse"/>
                <circle r="5.5" fill="#34D399" stroke="#0D1510" stroke-width="2"/>
              </g>
              <g transform="translate(308, 66)">
                <circle r="11" fill="#34D399" opacity="0.18" class="map-pulse"/>
                <circle r="5.5" fill="#34D399" stroke="#0D1510" stroke-width="2"/>
              </g>
              <!-- Znaczniki instytucji -->
              <g transform="translate(224, 128)">
                <circle r="7" fill="#102319" stroke="#60A5FA" stroke-width="2"/>
                <rect x="11" y="-9" width="70" height="17" rx="5" fill="#102319" stroke="rgba(167,243,208,0.22)"/>
                <text x="46" y="3" text-anchor="middle" font-size="9" font-weight="600" fill="#F3F6F4">Biblioteka</text>
              </g>
              <g transform="translate(332, 88)">
                <circle r="7" fill="#102319" stroke="#FBBF24" stroke-width="2"/>
                <rect x="11" y="-9" width="72" height="17" rx="5" fill="#102319" stroke="rgba(167,243,208,0.22)"/>
                <text x="47" y="3" text-anchor="middle" font-size="9" font-weight="600" fill="#F3F6F4">Schronisko</text>
              </g>
              <!-- Etykiety dzielnic -->
              <text x="118" y="88" font-size="9" fill="#66786E" font-weight="600">Wola</text>
              <text x="205" y="72" font-size="9" fill="#66786E" font-weight="600">Śródmieście</text>
              <text x="348" y="138" font-size="9" fill="#66786E" font-weight="600">Praga</text>
            </svg>
            <div class="live-mini-overlay">
              <span class="live-pill">
                <span class="status-dot" style="color:#34D399"></span>
                <span>Warszawa · mapa na żywo</span>
              </span>
              <span class="live-pill">
                <span>${stats.onlineVolunteersCount ?? 2} wolontariuszy online</span>
              </span>
            </div>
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

    function renderLoginForm() {
      return `
        <form id="login-form">
          <div class="form-group">
            <label class="form-label">Adres e-mail</label>
            <input type="email" name="email" class="input" placeholder="marek@wolontariusz.pl" required />
          </div>
          <div class="form-group">
            <label class="form-label">Hasło</label>
            <input type="password" name="password" class="input" placeholder="••••••••" required />
          </div>
          <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:6px;">
            Zaloguj się
          </button>
          <div style="margin-top:16px;padding:12px 14px;background:rgba(11,15,12,0.55);border:1px solid var(--border);border-radius:var(--radius-sm);font-size:12.5px;color:var(--ink-muted);line-height:1.65;">
            <div style="color:var(--ink);font-weight:600;margin-bottom:4px;">Konta testowe do logowania ręcznego</div>
            <div>Administrator: <span style="color:var(--ink-secondary);">admin@wologo.pl</span> / <span style="color:var(--ink-secondary);">admin123</span></div>
            <div>Wolontariusz: <span style="color:var(--ink-secondary);">marek@wolontariusz.pl</span> / <span style="color:var(--ink-secondary);">wolo123</span></div>
            <div>Biblioteka: <span style="color:var(--ink-secondary);">kontakt@biblioteka-mickiewicza.pl</span> / <span style="color:var(--ink-secondary);">inst123</span></div>
          </div>
        </form>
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
          <button type="button" class="role-option ${role === 'volunteer' ? 'active' : ''}" data-reg-role="volunteer">
            <strong>Wolontariusz</strong>
            <small>Pomoc dla placówek w okolicy</small>
          </button>
          <button type="button" class="role-option ${role === 'institution' ? 'active' : ''}" data-reg-role="institution">
            <strong>Instytucja</strong>
            <small>Biblioteka, DPS, szkoła, NGO</small>
          </button>
        </div>

        <form id="register-form">
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label">${role === 'institution' ? 'Nazwa instytucji *' : 'Imię i nazwisko *'}</label>
              <input type="text" name="name" class="input" placeholder="${role === 'institution' ? 'Biblioteka Dzielnicowa nr 7' : 'Jan Kowalski'}" required />
            </div>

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
          </div>

          <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:6px;">
            ${role === 'institution' ? 'Utwórz konto instytucji' : 'Utwórz konto wolontariusza'}
          </button>
        </form>
      `;
    }

    function bindEvents() {
      root.querySelectorAll('[data-panel-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          panelTab = btn.dataset.panelTab;
          state.landingPanelTab = panelTab;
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
          toast('Zaloguj się jako Wolontariusz na pasku testowym, aby przyjąć to zadanie.', 'info');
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
            const { user } = await WoloAPI.register(payload);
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
