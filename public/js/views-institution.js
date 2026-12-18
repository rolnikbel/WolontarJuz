window.WoloViewsInstitution = (function () {
  const { esc, initials, statusMeta, urgencyMeta, timeAgo, formatDateTime, renderStars, toast, openRatingModal, mountChat, openReportProblemModal, mountConfirmationBox, mountAccountSettingsExtras } = window.WoloUI;
  const { icon } = window.WoloIcons;

  function render(root, state, actions) {
    const user = state.user;
    const tab = state.activeTab || 'active';
    const requests = state.requests || [];
    const categories = state.meta?.categories || [];
    const districts = state.meta?.districts || [];
    const institutionTypes = state.meta?.institutionTypes || [];

    const activeReqs = requests.filter((r) => ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu', 'do_potwierdzenia', 'sporne'].includes(r.status));
    const historyReqs = requests.filter((r) => ['zakonczone', 'anulowane'].includes(r.status));

    if (tab === 'create') {
      return renderCreateForm(root, user, categories, districts, actions);
    }
    if (tab === 'history') {
      return renderHistory(root, historyReqs, actions);
    }
    if (tab === 'profile') {
      return renderProfile(root, user, districts, institutionTypes, actions);
    }

    const pendingConfirm = activeReqs.find((r) => r.status === 'do_potwierdzenia');
    let selectedId = state.selectedInstRequestId || pendingConfirm?.id || activeReqs[0]?.id || null;
    const selected = activeReqs.find((r) => r.id === selectedId) || activeReqs[0] || null;
    if (selected) selectedId = selected.id;

    const verifyNotice = !user.verified
      ? `
        <div class="panel" style="background:var(--accent-amber-bg);border-color:var(--accent-amber-border);padding:12px 16px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;font-size:13px;">
            ${icon('clock', 16)}
            <span><strong>Konto oczekuje na weryfikację administratora.</strong> Możesz już publikować zgłoszenia testowe.</span>
          </div>
          <span class="badge badge-amber">${user.verificationStatus === 'rejected' ? 'ODRZUCONO' : 'WERYFIKACJA W TOKU'}</span>
        </div>
      `
      : '';

    root.innerHTML = `
      <div class="container" style="padding-bottom:8px;">
        ${verifyNotice}
        <div class="section-bar" style="margin-bottom:12px;">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2>${esc(user.name)}</h2>
              ${user.verified ? `<span class="badge badge-emerald">${icon('check', 11)} Zweryfikowana placówka</span>` : ''}
            </div>
            <p>${esc(user.institutionType || 'Instytucja')} · ${esc(user.address || user.district)}</p>
          </div>
          <button type="button" class="btn btn-primary btn-lg" id="go-create-req-btn">
            ${icon('plus', 15)} Nowe zgłoszenie
          </button>
        </div>
      </div>

      <div class="dispatch-layout" style="padding-top:8px;">
        <!-- LEWA KOLUMNA: STRUKTURALNA LISTA AKTYWNYCH ZGŁOSZEŃ -->
        <div class="dispatch-sidebar">
          <div class="request-feed">
            <div class="panel-header" style="background:var(--bg-subtle);">
              <span class="panel-title">${icon('radio', 14)} Aktywne zgłoszenia</span>
              <span class="mono-tag">${activeReqs.length}</span>
            </div>

            <div class="request-feed-scroll">
              ${
                activeReqs.length
                  ? activeReqs
                      .map((r) => {
                        const st = statusMeta(r.status);
                        const urg = urgencyMeta(r.urgency);
                        return `
                          <div class="request-item ${r.id === selectedId ? 'selected' : ''}" data-inst-req="${r.id}">
                            <div class="request-item-top">
                              <span class="badge ${st.cls}">${icon(st.iconName, 11)} ${st.label}</span>
                              <span class="badge ${urg.cls}">${urg.label}</span>
                            </div>
                            <h4>${esc(r.title)}</h4>
                            <div class="request-meta-line">
                              <span>${r.estimatedHours} H</span>
                              <span>·</span>
                              <span>${timeAgo(r.createdAt)}</span>
                              ${r.messagesCount ? `<span>·</span><span>CZAT (${r.messagesCount})</span>` : ''}
                            </div>
                            ${
                              r.volunteer
                                ? `<div style="margin-top:10px;padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg-subtle);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;">
                                     <div style="display:flex;align-items:center;gap:8px;">
                                       <div class="avatar">${initials(r.volunteer.name)}</div>
                                       <div>
                                         <strong>${esc(r.volunteer.name)}</strong>
                                         <div class="mono-text" style="font-size:10.5px;color:var(--ink-muted);">OCENA ${Number(r.volunteer.rating || 5).toFixed(1)}</div>
                                       </div>
                                     </div>
                                     <span class="mono-text" style="color:var(--accent-emerald);font-weight:600;">
                                       ${r.status === 'w_drodze' ? `ETA ${r.estimatedEta} MIN` : st.label.toUpperCase()}
                                     </span>
                                   </div>`
                                : `<div class="radar-line">
                                     <div class="radar-dot"></div>
                                     <span>Oczekiwanie na wolontariusza w okolicy</span>
                                   </div>`
                            }
                          </div>
                        `;
                      })
                      .join('')
                  : `
                    <div class="empty-state">
                      <div class="empty-icon-box">${icon('book-open', 16)}</div>
                      <div style="font-weight:600;color:var(--ink);margin-bottom:4px;">Brak otwartych zgłoszeń</div>
                      <div style="font-size:12.5px;margin-bottom:14px;">Opublikuj zapotrzebowanie, aby powiadomić wolontariuszy w dzielnicy.</div>
                      <button type="button" class="btn btn-primary btn-sm" id="empty-create-btn">${icon('plus', 14)} Dodaj zgłoszenie</button>
                    </div>
                  `
              }
            </div>
          </div>
        </div>

        <!-- PRAWA KOLUMNA: POTWIERDZENIE / MAPA NA ŻYWO + SZCZEGÓŁY + CZAT -->
        <div class="dispatch-main">
          <div id="inst-confirm-box"></div>
          <div id="inst-live-map"></div>
          ${selected ? renderSelectedDetails(selected) : ''}
          ${selected && selected.volunteer ? `<div id="inst-active-chat"></div>` : ''}
        </div>
      </div>
    `;

    document.getElementById('go-create-req-btn').addEventListener('click', () => actions.setTab('create'));
    const emptyCreate = document.getElementById('empty-create-btn');
    if (emptyCreate) emptyCreate.addEventListener('click', () => actions.setTab('create'));

    root.querySelectorAll('[data-inst-req]').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedInstRequestId = card.dataset.instReq;
        render(root, state, actions);
      });
    });

    if (selected) {
      if (selected.status === 'do_potwierdzenia') {
        mountConfirmationBox(document.getElementById('inst-confirm-box'), selected, async (updatedReq, decision) => {
          await actions.refreshAll();
          if ((decision === 'tak' || decision === 'uwagi') && selected.volunteer) {
            openRatingModal(updatedReq, selected.volunteer.name, () => actions.refreshAll());
          }
        });
      }

      const probBtn = document.getElementById('inst-report-prob-btn');
      if (probBtn) {
        probBtn.addEventListener('click', () => {
          openReportProblemModal({ requestId: selected.id, requestTitle: selected.title });
        });
      }

      const completeBtn = document.getElementById('inst-complete-btn');
      if (completeBtn) {
        completeBtn.addEventListener('click', async () => {
          try {
            const { request } = await WoloAPI.updateRequestStatus(selected.id, 'zakonczone');
            toast('Potwierdzono realizację zadania.', 'success');
            await actions.refreshAll();
            if (selected.volunteer) {
              openRatingModal(request, selected.volunteer.name, () => actions.refreshAll());
            }
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }

      const cancelBtn = document.getElementById('inst-cancel-btn');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', async () => {
          try {
            await WoloAPI.updateRequestStatus(selected.id, 'anulowane');
            toast('Zgłoszenie anulowane.', 'info');
            await actions.refreshAll();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }

      if (selected.volunteer) {
        mountChat(document.getElementById('inst-active-chat'), selected.id, user);
      }
    }

    const mapEl = document.getElementById('inst-live-map');
    const markers = activeReqs.length
      ? activeReqs.map((r) => ({
          id: r.id,
          location: r.location,
          icon: r.categoryMeta?.icon || 'building',
          urgency: r.urgency,
          status: r.status,
          badgeText: r.title,
        }))
      : [
          {
            id: 'inst_home',
            location: user.location,
            icon: 'building',
            badgeText: user.name,
          },
        ];

    WoloMap.create(mapEl, {
      compact: true,
      markers,
      selectedId: selected?.id,
      hint: 'LOKALIZACJA PLACÓWKI I ZGŁOSZEŃ',
      onSelectMarker: (id) => {
        if (activeReqs.some((r) => r.id === id)) {
          state.selectedInstRequestId = id;
          render(root, state, actions);
        }
      },
    });
  }

  function renderSelectedDetails(r) {
    const st = statusMeta(r.status);
    return `
      <div class="panel panel-padded">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:10px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <span class="badge ${st.cls}">${icon(st.iconName, 11)} ${st.label}</span>
              <span class="mono-text" style="color:var(--ink-muted);">ID: ${esc(r.id).toUpperCase()}</span>
            </div>
            <h3 style="font-size:16px;">${esc(r.title)}</h3>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="inst-report-prob-btn">${icon('alert-triangle', 13)} Zgłoś problem</button>
            ${
              r.status === 'na_miejscu' || r.status === 'w_drodze'
                ? `<button type="button" class="btn btn-emerald btn-sm" id="inst-complete-btn">${icon('check', 13)} Potwierdź wykonanie</button>`
                : ''
            }
            ${
              r.status !== 'sporne'
                ? `<button type="button" class="btn btn-danger btn-sm" id="inst-cancel-btn">Anuluj</button>`
                : ''
            }
          </div>
        </div>
        <p style="margin:0 0 14px;font-size:13px;color:var(--ink-secondary);line-height:1.55;">${esc(r.description)}</p>
        ${
          r.volunteer
            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px;">
                 <div style="display:flex;align-items:center;gap:10px;">
                   <div class="avatar">${initials(r.volunteer.name)}</div>
                   <div>
                     <strong style="font-size:13.5px;">${esc(r.volunteer.name)}</strong>
                     <div class="mono-text" style="font-size:11px;color:var(--ink-muted);">
                       OCENA ${Number(r.volunteer.rating || 5).toFixed(1)} · ${r.volunteer.completedMissions || 0} ZLECEŃ · TEL. ${esc(r.volunteer.phone)}
                     </div>
                   </div>
                 </div>
                 <div class="mono-text" style="font-weight:600;color:var(--accent-emerald);">
                   ${r.status === 'na_miejscu' ? 'NA MIEJSCU' : `DOJAZD ~${r.estimatedEta} MIN`}
                 </div>
               </div>`
            : `<div class="mono-text" style="font-size:11.5px;color:var(--ink-muted);">${esc(r.address)} · SZACOWANY CZAS: ${r.estimatedHours} H</div>`
        }
      </div>
    `;
  }

  function renderCreateForm(root, user, categories, districts, actions) {
    let pickedLocation = user.location ? { ...user.location } : { lat: 52.2232, lng: 21.0118 };

    root.innerHTML = `
      <div class="container">
        <div class="section-bar">
          <div>
            <h2>Nowe zgłoszenie zapotrzebowania</h2>
            <p>Uzupełnij parametry zadania i wskaż punkt zbiórki na mapie.</p>
          </div>
          <button type="button" class="btn btn-outline" id="back-to-active-btn">${icon('arrow-left', 14)} Wróć do listy</button>
        </div>

        <div class="dispatch-layout" style="padding:0;">
          <div class="panel panel-padded">
            <form id="create-request-form">
              <div class="form-group">
                <label class="form-label">Tytuł zadania *</label>
                <input type="text" name="title" class="input" placeholder="Rozpakowanie i katalogowanie dostawy książek" required minlength="5" />
              </div>

              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label">Kategoria</label>
                  <select name="category" class="select">
                    ${categories.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Tryb realizacji</label>
                  <select name="urgency" class="select">
                    <option value="pilne">Pilne (teraz)</option>
                    <option value="dzisiaj" selected>Dzisiaj</option>
                    <option value="zaplanowane">Planowane</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Czas trwania (godziny)</label>
                  <input type="number" name="estimatedHours" class="input" value="2" min="0.5" max="10" step="0.5" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Liczba osób</label>
                  <input type="number" name="volunteersNeeded" class="input" value="1" min="1" max="10" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Dzielnica</label>
                  <select name="district" class="select">
                    ${districts.map((d) => `<option value="${esc(d.name)}" ${user.district === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Adres spotkania</label>
                  <input type="text" name="address" class="input" value="${esc(user.address || '')}" required />
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">Przydatne umiejętności (oddzielone przecinkiem)</label>
                <input type="text" name="skillsRequired" class="input" placeholder="Dokładność, obsługa skanera" />
              </div>

              <div class="form-group">
                <label class="form-label">Opis zakresu pomocy *</label>
                <textarea name="description" class="textarea" placeholder="Opisz krótko zadania na miejscu, wejście do budynku oraz osobę odbierającą." required minlength="10"></textarea>
              </div>

              <div class="mono-text" style="color:var(--ink-muted);margin-bottom:14px;font-size:11px;" id="picked-coords-label">
                WSPÓŁRZĘDNE: ${pickedLocation.lat}, ${pickedLocation.lng}
              </div>

              <button type="submit" class="btn btn-primary btn-lg btn-block">
                Opublikuj zgłoszenie
              </button>
            </form>
          </div>

          <div>
            <div id="create-picker-map"></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('back-to-active-btn').addEventListener('click', () => actions.setTab('active'));

    WoloMap.create(document.getElementById('create-picker-map'), {
      pickMode: true,
      pickedLocation,
      hint: 'KLIKNIJ NA MAPIE, ABY USTAWIĆ PUNKT SPOTKANIA',
      onPickLocation: (coords) => {
        pickedLocation = coords;
        const lbl = document.getElementById('picked-coords-label');
        if (lbl) {
          lbl.textContent = `WSPÓŁRZĘDNE: ${coords.lat}, ${coords.lng}`;
        }
      },
    });

    document.getElementById('create-request-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { request } = await WoloAPI.createRequest({
          title: fd.get('title'),
          category: fd.get('category'),
          urgency: fd.get('urgency'),
          estimatedHours: Number(fd.get('estimatedHours')),
          volunteersNeeded: Number(fd.get('volunteersNeeded')),
          district: fd.get('district'),
          address: fd.get('address'),
          skillsRequired: fd.get('skillsRequired'),
          description: fd.get('description'),
          location: pickedLocation,
        });
        toast('Zgłoszenie opublikowane.', 'success');
        state.selectedInstRequestId = request.id;
        actions.setTab('active');
        await actions.refreshAll();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function renderHistory(root, historyReqs, actions) {
    const completed = historyReqs.filter((r) => r.status === 'zakonczone');
    const totalHours = completed.reduce((sum, r) => sum + (r.estimatedHours || 0), 0);

    root.innerHTML = `
      <div class="container">
        <div class="section-bar">
          <div>
            <h2>Archiwum zgłoszeń placówki</h2>
            <p>Wykaz zakończonych oraz anulowanych zadań wraz z ocenami wolontariuszy.</p>
          </div>
        </div>

        <div class="metric-strip">
          <div class="metric-cell">
            <span class="metric-label">Zrealizowane zadania</span>
            <span class="metric-value">${completed.length}</span>
            <span class="metric-note">Zamknięte potwierdzeniem</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Otrzymany czas wsparcia</span>
            <span class="metric-value">${totalHours} h</span>
            <span class="metric-note">Łączny wymiar godzin</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Wszystkie wpisy</span>
            <span class="metric-value">${historyReqs.length}</span>
            <span class="metric-note">W tym anulowane</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Oceny wystawione</span>
            <span class="metric-value">${completed.filter((r) => r.ratingByInstitution).length}</span>
            <span class="metric-note">Po zakończeniu zadań</span>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('file-text', 15)} Rejestr archiwalny</span>
            <span class="mono-tag">${historyReqs.length}</span>
          </div>
          ${
            historyReqs.length
              ? `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Zadanie</th>
                        <th>Wolontariusz</th>
                        <th>Czas</th>
                        <th>Status</th>
                        <th>Ocena dla wolontariusza</th>
                        <th>Ocena od wolontariusza</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${historyReqs
                        .map((r) => {
                          const st = statusMeta(r.status);
                          return `
                            <tr>
                              <td>
                                <strong>${esc(r.title)}</strong>
                                <div class="mono-text" style="color:var(--ink-muted);font-size:11px;margin-top:2px;">${formatDateTime(r.completedAt || r.updatedAt)}</div>
                              </td>
                              <td>${r.volunteer ? esc(r.volunteer.name) : '—'}</td>
                              <td class="mono-text">${r.estimatedHours} H</td>
                              <td>
                                <span class="badge ${st.cls}">${st.label}</span>
                                ${
                                  r.confirmation && r.confirmation.note
                                    ? `<div style="font-size:11.5px;color:var(--ink-muted);margin-top:4px;">Uwaga: ${esc(r.confirmation.note)}</div>`
                                    : ''
                                }
                              </td>
                              <td>
                                ${
                                  r.ratingByInstitution
                                    ? `<div>${renderStars(r.ratingByInstitution.stars)}</div><div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">${esc(r.ratingByInstitution.comment)}</div>`
                                    : r.status === 'zakonczone' && r.volunteer
                                    ? `<button type="button" class="btn btn-outline btn-sm" data-rate-vol="${r.id}">Oceń współpracę</button>`
                                    : '—'
                                }
                              </td>
                              <td>
                                ${
                                  r.ratingByVolunteer
                                    ? `<div>${renderStars(r.ratingByVolunteer.stars)}</div><div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">${esc(r.ratingByVolunteer.comment)}</div>`
                                    : '<span class="mono-text" style="color:var(--ink-muted);">BRAK</span>'
                                }
                              </td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : `<div class="empty-state">Brak archiwalnych zgłoszeń.</div>`
          }
        </div>
      </div>
    `;

    root.querySelectorAll('[data-rate-vol]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const req = historyReqs.find((r) => r.id === btn.dataset.rateVol);
        if (req && req.volunteer) {
          openRatingModal(req, req.volunteer.name, () => actions.refreshAll());
        }
      });
    });
  }

  function renderProfile(root, user, districts, institutionTypes, actions) {
    root.innerHTML = `
      <div class="container" style="max-width:820px;">
        <div class="panel panel-padded">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:18px;margin-bottom:18px;border-bottom:1px solid var(--border);">
            <div style="display:flex;align-items:center;gap:14px;">
              <div class="avatar avatar-lg">${initials(user.name)}</div>
              <div>
                <h2 style="font-size:18px;">${esc(user.name)}</h2>
                <div class="mono-text" style="color:var(--ink-muted);margin-top:2px;">${esc(user.email)} · NIP/KRS: ${esc(user.nip || '—')}</div>
              </div>
            </div>
            <span class="badge ${user.verified ? 'badge-emerald' : 'badge-amber'}">
              ${user.verified ? 'ZWERYFIKOWANA' : 'OCZEKUJE NA WERYFIKACJĘ'}
            </span>
          </div>

          <form id="inst-profile-form">
            <div class="form-grid">
              <div class="form-group full">
                <label class="form-label">Nazwa placówki</label>
                <input type="text" name="name" class="input" value="${esc(user.name)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Typ placówki</label>
                <select name="institutionType" class="select">
                  ${institutionTypes.map((t) => `<option value="${esc(t)}" ${user.institutionType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">NIP / KRS</label>
                <input type="text" name="nip" class="input" value="${esc(user.nip || '')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Osoba kontaktowa</label>
                <input type="text" name="contactPerson" class="input" value="${esc(user.contactPerson || '')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Telefon</label>
                <input type="tel" name="phone" class="input" value="${esc(user.phone || '')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Dzielnica</label>
                <select name="district" class="select">
                  ${districts.map((d) => `<option value="${esc(d.name)}" ${user.district === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Godziny pracy</label>
                <input type="text" name="openingHours" class="input" value="${esc(user.openingHours || '')}" />
              </div>
              <div class="form-group full">
                <label class="form-label">Adres</label>
                <input type="text" name="address" class="input" value="${esc(user.address || '')}" />
              </div>
              <div class="form-group full">
                <label class="form-label">Opis działalności</label>
                <textarea name="bio" class="textarea">${esc(user.bio || '')}</textarea>
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Zapisz dane placówki</button>
          </form>
        </div>
        <div id="inst-settings-extras"></div>
      </div>
    `;

    mountAccountSettingsExtras(document.getElementById('inst-settings-extras'), user, actions);

    document.getElementById('inst-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { user: updated } = await WoloAPI.updateProfile({
          name: fd.get('name'),
          institutionType: fd.get('institutionType'),
          nip: fd.get('nip'),
          contactPerson: fd.get('contactPerson'),
          phone: fd.get('phone'),
          district: fd.get('district'),
          openingHours: fd.get('openingHours'),
          address: fd.get('address'),
          bio: fd.get('bio'),
        });
        toast('Zapisano dane placówki.', 'success');
        await actions.onUserUpdated(updated);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  return { render };
})();
