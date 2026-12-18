window.WoloViewsVolunteer = (function () {
  const { esc, initials, statusMeta, urgencyMeta, timeAgo, formatDateTime, renderStars, toast, openRatingModal, openCertificateModal, mountChat, openReportProblemModal, mountAccountSettingsExtras } = window.WoloUI;
  const { icon } = window.WoloIcons;

  let routeSimTimer = null;

  function stopRouteSimulation() {
    if (routeSimTimer) {
      clearInterval(routeSimTimer);
      routeSimTimer = null;
    }
  }

  function render(root, state, actions) {
    stopRouteSimulation();
    const user = state.user;
    const tab = state.activeTab || 'radar';
    const requests = state.requests || [];
    const categories = state.meta?.categories || [];
    const districts = state.meta?.districts || [];

    const activeMission = requests.find(
      (r) => r.volunteerId === user.id && ['przyjete', 'w_drodze', 'na_miejscu'].includes(r.status)
    );
    const awaitingConfirmMissions = requests.filter(
      (r) => r.volunteerId === user.id && r.status === 'do_potwierdzenia'
    );
    const openRequests = requests.filter((r) => r.status === 'oczekujace');
    const historyRequests = requests.filter(
      (r) => r.volunteerId === user.id && ['do_potwierdzenia', 'zakonczone', 'sporne', 'anulowane'].includes(r.status)
    );

    if (tab === 'history') {
      return renderHistory(root, user, historyRequests, actions);
    }
    if (tab === 'profile') {
      return renderProfile(root, user, categories, districts, actions);
    }

    let filterCategory = state.volFilterCategory || 'all';
    let filterUrgency = state.volFilterUrgency || 'all';
    let selectedId = state.selectedRequestId || (activeMission ? activeMission.id : openRequests[0]?.id || null);

    const filteredOpen = openRequests
      .filter((r) => (filterCategory === 'all' ? true : r.category === filterCategory))
      .filter((r) => (filterUrgency === 'all' ? true : r.urgency === filterUrgency))
      .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));

    const selectedMission =
      activeMission ||
      filteredOpen.find((r) => r.id === selectedId) ||
      filteredOpen[0] ||
      null;

    if (selectedMission) selectedId = selectedMission.id;

    root.innerHTML = `
      <div class="dispatch-layout">
        <!-- LEWA KOLUMNA: DOSTĘPNOŚĆ + REJESTR ZLECEŃ / AKTYWNA MISJA -->
        <div class="dispatch-sidebar">
          <div class="availability-bar ${user.online ? 'is-online' : ''}">
            <div>
              <div class="availability-title">
                <span class="status-dot" style="color:${user.online ? 'var(--accent-emerald)' : 'var(--ink-faint)'}"></span>
                <span>${user.online ? 'Dostępny do przyjmowania zleceń' : 'Status: niedostępny'}</span>
              </div>
              <div class="availability-sub">
                ${user.online ? `${openRequests.length} aktywnych zgłoszeń w zasięgu` : 'Włącz dostępność, aby widzieć powiadomienia'}
              </div>
            </div>
            <button type="button" id="toggle-online-btn" class="switch ${user.online ? 'on' : ''}" aria-label="Przełącz status dostępności"></button>
          </div>

          ${
            awaitingConfirmMissions.length
              ? `<div class="panel" style="padding:13px 15px;border-color:var(--accent-amber-border);background:var(--accent-amber-bg);">
                   <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px;color:var(--accent-amber);margin-bottom:4px;">
                     ${icon('clock', 15)} Oczekuje na potwierdzenie (${awaitingConfirmMissions.length})
                   </div>
                   <div style="font-size:12.5px;color:var(--ink-secondary);">
                     Zgłosiłeś wykonanie pracy przy: <strong>${esc(awaitingConfirmMissions[0].title)}</strong>. Godziny zostaną doliczone po potwierdzeniu przez zgłaszającego.
                   </div>
                 </div>`
              : ''
          }

          ${activeMission ? renderActiveMissionCard(activeMission) : renderNearbyFeed(filteredOpen, categories, filterCategory, filterUrgency, selectedId)}
        </div>

        <!-- PRAWA KOLUMNA: MAPA + SPECYFIKACJA / KOMUNIKACJA -->
        <div class="dispatch-main">
          <div id="volunteer-map"></div>
          ${
            activeMission
              ? `<div id="volunteer-active-chat"></div>`
              : selectedMission
              ? renderSelectedPreviewCard(selectedMission)
              : ''
          }
        </div>
      </div>
    `;

    document.getElementById('toggle-online-btn').addEventListener('click', async () => {
      try {
        const { user: updated } = await WoloAPI.updateVolunteerStatus({ online: !user.online });
        state.user = updated;
        toast(updated.online ? 'Status zmieniony na: dostępny.' : 'Status zmieniony na: niedostępny.', 'info');
        render(root, state, actions);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    if (activeMission) {
      bindActiveMissionEvents(activeMission, root, state, actions);
      mountChat(document.getElementById('volunteer-active-chat'), activeMission.id, user);
    } else {
      const catSel = document.getElementById('vol-filter-cat');
      const urgSel = document.getElementById('vol-filter-urg');
      if (catSel) {
        catSel.addEventListener('change', () => {
          state.volFilterCategory = catSel.value;
          render(root, state, actions);
        });
      }
      if (urgSel) {
        urgSel.addEventListener('change', () => {
          state.volFilterUrgency = urgSel.value;
          render(root, state, actions);
        });
      }
      root.querySelectorAll('.request-item[data-req-id]').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          state.selectedRequestId = card.dataset.reqId;
          render(root, state, actions);
        });
      });
      root.querySelectorAll('[data-accept-req]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await WoloAPI.acceptRequest(btn.dataset.acceptReq);
            toast('Zlecenie przyjęte. Potwierdź wyjazd, gdy będziesz gotowy.', 'success');
            await actions.refreshAll();
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
          }
        });
      });
    }

    const mapContainer = document.getElementById('volunteer-map');
    const markers = (activeMission ? [activeMission] : filteredOpen).map((r) => ({
      id: r.id,
      location: r.location,
      icon: r.categoryMeta?.icon || 'building',
      urgency: r.urgency,
      status: r.status,
      badgeText: r.institution?.name || r.district,
    }));

    WoloMap.create(mapContainer, {
      markers,
      selectedId: selectedMission?.id,
      hint: activeMission
        ? `AKTYWNE ZLECENIE · ${statusMeta(activeMission.status).label.toUpperCase()}`
        : 'WYBIERZ PUNKT NA MAPIE LUB Z LISTY',
      onSelectMarker: (id) => {
        if (!activeMission) {
          state.selectedRequestId = id;
          render(root, state, actions);
        }
      },
    });
  }

  function renderNearbyFeed(list, categories, filterCategory, filterUrgency, selectedId) {
    const catOpts = categories
      .map((c) => `<option value="${c.id}" ${filterCategory === c.id ? 'selected' : ''}>${esc(c.label)}</option>`)
      .join('');

    return `
      <div class="request-feed">
        <div class="panel-header" style="background:var(--bg-subtle);">
          <span class="panel-title">${icon('filter', 14)} Zlecenia w pobliżu</span>
          <span class="mono-tag">${list.length}</span>
        </div>
        <div style="padding:10px 12px;border-bottom:1px solid var(--border);display:flex;gap:8px;">
          <select id="vol-filter-cat" class="select" style="flex:1;padding:6px 9px;font-size:12.5px;">
            <option value="all">Wszystkie kategorie</option>
            ${catOpts}
          </select>
          <select id="vol-filter-urg" class="select" style="width:130px;padding:6px 9px;font-size:12.5px;">
            <option value="all" ${filterUrgency === 'all' ? 'selected' : ''}>Pilność</option>
            <option value="pilne" ${filterUrgency === 'pilne' ? 'selected' : ''}>Pilne</option>
            <option value="dzisiaj" ${filterUrgency === 'dzisiaj' ? 'selected' : ''}>Dzisiaj</option>
            <option value="zaplanowane" ${filterUrgency === 'zaplanowane' ? 'selected' : ''}>Planowane</option>
          </select>
        </div>

        <div class="request-feed-scroll">
          ${
            list.length
              ? list
                  .map((r) => {
                    const urg = urgencyMeta(r.urgency);
                    return `
                      <div class="request-item ${r.id === selectedId ? 'selected' : ''}" data-req-id="${r.id}">
                        <div class="request-item-top">
                          <span class="badge ${urg.cls}">${urg.label}</span>
                          <span class="mono-text" style="color:var(--ink);font-weight:600;">
                            ${r.distanceKm ?? '—'} KM · ${r.estimatedEta} MIN
                          </span>
                        </div>
                        <h4>${esc(r.title)}</h4>
                        <div style="font-size:12.5px;color:var(--ink-secondary);display:flex;align-items:center;gap:6px;">
                          ${icon(r.categoryMeta?.icon || 'building', 13)}
                          <span>${esc(r.institution?.name || 'Instytucja')}</span>
                        </div>
                        <div class="request-meta-line">
                          <span>${esc(r.district).toUpperCase()}</span>
                          <span>·</span>
                          <span>${r.estimatedHours} H</span>
                          <span>·</span>
                          <span>${timeAgo(r.createdAt)}</span>
                        </div>
                        <div style="margin-top:12px;">
                          <button type="button" class="btn btn-primary btn-sm btn-block" data-accept-req="${r.id}">
                            Przyjmij zlecenie
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
              : `
                <div class="empty-state">
                  <div class="empty-icon-box">${icon('search', 16)}</div>
                  <div style="font-weight:600;color:var(--ink);margin-bottom:4px;">Brak pasujących zgłoszeń</div>
                  <div style="font-size:12.5px;">Zmień kryteria filtrowania powyżej.</div>
                </div>
              `
          }
        </div>
      </div>
    `;
  }

  function renderSelectedPreviewCard(r) {
    return `
      <div class="panel panel-padded">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:12px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <span class="mono-tag">${icon(r.categoryMeta?.icon || 'building', 12)} ${esc(r.categoryMeta?.label || '')}</span>
              <span class="mono-text" style="color:var(--ink-muted);">ID: ${esc(r.id).toUpperCase()}</span>
            </div>
            <h3 style="font-size:16px;">${esc(r.title)}</h3>
          </div>
          <button type="button" class="btn btn-primary" data-accept-req="${r.id}">
            Przyjmij zlecenie ${icon('arrow-right', 14)}
          </button>
        </div>

        <p style="margin:0 0 16px;font-size:13.5px;color:var(--ink-secondary);line-height:1.55;">${esc(r.description)}</p>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg-subtle);">
          <div style="padding:10px 12px;border-right:1px solid var(--border);">
            <div class="metric-label">Placówka</div>
            <div style="font-size:12.5px;font-weight:600;margin-top:2px;">${esc(r.institution?.name || '—')}</div>
          </div>
          <div style="padding:10px 12px;border-right:1px solid var(--border);">
            <div class="metric-label">Lokalizacja</div>
            <div style="font-size:12.5px;margin-top:2px;">${esc(r.address)}</div>
          </div>
          <div style="padding:10px 12px;border-right:1px solid var(--border);">
            <div class="metric-label">Kontakt</div>
            <div style="font-size:12.5px;margin-top:2px;">${esc(r.institution?.contactPerson || '—')}</div>
          </div>
          <div style="padding:10px 12px;">
            <div class="metric-label">Czas i dystans</div>
            <div class="mono-text" style="font-size:12.5px;font-weight:600;margin-top:2px;">${r.estimatedHours} H · ${r.distanceKm ?? '—'} KM</div>
          </div>
        </div>

        ${
          r.skillsRequired?.length
            ? `<div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                 <span class="mono-text" style="color:var(--ink-muted);font-size:11px;">WYMAGANIA:</span>
                 ${r.skillsRequired.map((s) => `<span class="mono-tag">${esc(s)}</span>`).join('')}
               </div>`
            : ''
        }
      </div>
    `;
  }

  function renderActiveMissionCard(m) {
    const st = statusMeta(m.status);
    const steps = [
      { key: 'przyjete', label: '01 Przyjęte' },
      { key: 'w_drodze', label: '02 Trasa' },
      { key: 'na_miejscu', label: '03 Realizacja' },
      { key: 'zakonczone', label: '04 Koniec' },
    ];
    const currentIdx = steps.findIndex((s) => s.key === m.status);

    let primaryBtn = '';
    if (m.status === 'przyjete') {
      primaryBtn = `<button type="button" class="btn btn-primary btn-lg btn-block" id="btn-step-next" data-next="w_drodze">${icon('navigation', 14)} Rozpocznij dojazd</button>`;
    } else if (m.status === 'w_drodze') {
      primaryBtn = `<button type="button" class="btn btn-emerald btn-lg btn-block" id="btn-step-next" data-next="na_miejscu">${icon('map-pin', 14)} Potwierdź dotarcie na miejsce</button>`;
    } else if (m.status === 'na_miejscu') {
      primaryBtn = `<button type="button" class="btn btn-primary btn-lg btn-block" id="btn-step-next" data-next="do_potwierdzenia">${icon('check-circle', 14)} Zgłoś wykonanie pracy (do potwierdzenia)</button>`;
    }

    return `
      <div class="active-mission-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span class="badge ${st.cls}">${icon(st.iconName, 12)} ${st.label}</span>
          <span class="mono-text" style="font-weight:600;color:var(--ink);">
            ${m.status === 'na_miejscu' ? 'W TRAKCIE REALIZACJI' : `ETA ${m.estimatedEta} MIN`}
          </span>
        </div>

        <h3 style="margin:12px 0 6px;font-size:16px;">${esc(m.title)}</h3>
        <p style="margin:0;font-size:13px;color:var(--ink-secondary);line-height:1.5;">${esc(m.description)}</p>

        <div class="status-stepper">
          ${steps
            .map((s, idx) => {
              const cls = idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
              return `<div class="step-pill ${cls}">${s.label}</div>`;
            })
            .join('')}
        </div>

        <div style="border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg-subtle);padding:12px;margin-bottom:14px;font-size:12.5px;display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;align-items:center;gap:8px;">${icon('building', 14)} <strong>${esc(m.institution?.name)}</strong></div>
          <div style="display:flex;align-items:center;gap:8px;color:var(--ink-secondary);">${icon('map-pin', 14)} <span>${esc(m.address)} (${esc(m.district)})</span></div>
          <div style="display:flex;align-items:center;gap:8px;color:var(--ink-secondary);">${icon('phone', 14)} <span>${esc(m.institution?.contactPerson || '—')} · <span class="mono-text">${esc(m.institution?.phone || '—')}</span></span></div>
          <div style="display:flex;align-items:center;gap:8px;color:var(--ink-secondary);">${icon('clock', 14)} <span class="mono-text">${m.estimatedHours} H · +${Math.round(m.estimatedHours * 50)} PKT</span></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${primaryBtn}
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${
              m.status === 'przyjete' || m.status === 'w_drodze'
                ? `<button type="button" class="btn btn-danger btn-sm" style="flex:1;" id="btn-release-mission">Zrezygnuj ze zlecenia</button>`
                : ''
            }
            <button type="button" class="btn btn-outline btn-sm" style="flex:1;" id="btn-vol-report-problem">${icon('alert-triangle', 13)} Zgłoś problem</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindActiveMissionEvents(m, root, state, actions) {
    const nextBtn = document.getElementById('btn-step-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', async () => {
        const nextStatus = nextBtn.dataset.next;
        nextBtn.disabled = true;
        stopRouteSimulation();
        try {
          const { request } = await WoloAPI.updateRequestStatus(m.id, nextStatus);
          if (nextStatus === 'w_drodze') {
            toast('Status: w drodze.', 'info');
          } else if (nextStatus === 'na_miejscu') {
            toast('Potwierdzono obecność na miejscu.', 'success');
          } else if (nextStatus === 'do_potwierdzenia') {
            toast('Zgłoszono wykonanie pracy! Czekamy na potwierdzenie przez zgłaszającego.', 'success');
          }
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
          nextBtn.disabled = false;
        }
      });
    }

    const releaseBtn = document.getElementById('btn-release-mission');
    if (releaseBtn) {
      releaseBtn.addEventListener('click', async () => {
        stopRouteSimulation();
        try {
          await WoloAPI.updateRequestStatus(m.id, 'oczekujace');
          toast('Zlecenie wróciło do otwartej puli.', 'info');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
    const probBtn = document.getElementById('btn-vol-report-problem');
    if (probBtn) {
      probBtn.addEventListener('click', () => {
        openReportProblemModal({ requestId: m.id, requestTitle: m.title });
      });
    }
  }
  function startRouteSimulation() {}

  function renderHistory(root, user, historyRequests, actions) {
    const completed = historyRequests.filter((r) => r.status === 'zakonczone');
    root.innerHTML = `
      <div class="container">
        <div class="section-bar">
          <div>
            <h2>Rejestr godzin i zaświadczenia</h2>
            <p>Podsumowanie zrealizowanych zadań wolontariackich oraz wystawionych ocen.</p>
          </div>
          <button type="button" class="btn btn-primary" id="open-cert-btn">
            ${icon('file-text', 14)} Generuj zaświadczenie PDF
          </button>
        </div>

        <div class="metric-strip">
          <div class="metric-cell">
            <span class="metric-label">Rozliczony czas</span>
            <span class="metric-value">${user.totalHours || 0} h</span>
            <span class="metric-note">Potwierdzone przez placówki</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Ukończone zadania</span>
            <span class="metric-value">${user.completedMissions || 0}</span>
            <span class="metric-note">Warszawa</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Średnia ocena</span>
            <span class="metric-value">${Number(user.rating || 5).toFixed(2)}</span>
            <span class="metric-note">Z ${user.ratingsCount || 0} recenzji</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Wyróżnienia</span>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px;">
              ${(user.badges || ['Aktywny']).map((b) => `<span class="mono-tag">${esc(b)}</span>`).join('')}
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('clock', 15)} Historia zleceń</span>
            <span class="mono-tag">${historyRequests.length} POZYCJI</span>
          </div>
          ${
            historyRequests.length
              ? `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Zadanie</th>
                        <th>Instytucja</th>
                        <th>Wymiar</th>
                        <th>Status</th>
                        <th>Ocena od instytucji</th>
                        <th>Twoja ocena</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${historyRequests
                        .map((r) => {
                          const st = statusMeta(r.status);
                          return `
                            <tr>
                              <td>
                                <strong>${esc(r.title)}</strong>
                                <div class="mono-text" style="color:var(--ink-muted);font-size:11px;margin-top:2px;">${formatDateTime(r.completedAt || r.updatedAt)}</div>
                              </td>
                              <td>${esc(r.institution?.name || '—')}</td>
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
                                    : '<span class="mono-text" style="color:var(--ink-muted);">OCZEKUJE</span>'
                                }
                              </td>
                              <td>
                                ${
                                  r.ratingByVolunteer
                                    ? renderStars(r.ratingByVolunteer.stars)
                                    : r.status === 'zakonczone'
                                    ? `<button type="button" class="btn btn-outline btn-sm" data-rate-inst="${r.id}">Wystaw ocenę</button>`
                                    : '—'
                                }
                              </td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : `<div class="empty-state"><div class="empty-icon-box">${icon('file-text', 16)}</div><div>Brak zakończonych zleceń w historii.</div></div>`
          }
        </div>
      </div>
    `;

    document.getElementById('open-cert-btn').addEventListener('click', () => {
      openCertificateModal(user, completed);
    });
    root.querySelectorAll('[data-rate-inst]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const req = historyRequests.find((r) => r.id === btn.dataset.rateInst);
        if (req) openRatingModal(req, req.institution?.name || 'Instytucja', () => actions.refreshAll());
      });
    });
  }

  function renderProfile(root, user, categories, districts, actions) {
    let skills = [...(user.skills || [])];
    root.innerHTML = `
      <div class="container" style="max-width:760px;">
        <div class="panel panel-padded">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:18px;margin-bottom:18px;border-bottom:1px solid var(--border);flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:14px;">
              <div class="avatar avatar-lg">${initials(user.name)}</div>
              <div>
                <h2 style="font-size:18px;">${esc(user.name)}</h2>
                <div class="mono-text" style="color:var(--ink-muted);margin-top:2px;">${esc(user.email)}</div>
              </div>
            </div>
            <span class="badge badge-emerald">${icon('check', 12)} Konto aktywne</span>
          </div>

          <form id="vol-profile-form">
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Imię i nazwisko</label>
                <input type="text" name="name" class="input" value="${esc(user.name)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Telefon kontaktowy</label>
                <input type="tel" name="phone" class="input" value="${esc(user.phone || '')}" />
              </div>
              <div class="form-group full">
                <label class="form-label">Dzielnica bazowa</label>
                <select name="district" class="select">
                  ${districts.map((d) => `<option value="${esc(d.name)}" ${user.district === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group full">
                <label class="form-label">Kategorie wsparcia</label>
                <div class="skill-chips">
                  ${categories
                    .map(
                      (c) => `<button type="button" class="skill-chip ${skills.includes(c.id) ? 'selected' : ''}" data-prof-skill="${c.id}">${icon(c.icon, 13)} ${esc(c.label)}</button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="form-group full">
                <label class="form-label">Opis doświadczenia</label>
                <textarea name="bio" class="textarea">${esc(user.bio || '')}</textarea>
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Zapisz zmiany</button>
          </form>
        </div>
        <div id="vol-settings-extras"></div>
      </div>
    `;

    mountAccountSettingsExtras(document.getElementById('vol-settings-extras'), user, actions);

    root.querySelectorAll('[data-prof-skill]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const id = chip.dataset.profSkill;
        skills = skills.includes(id) ? skills.filter((s) => s !== id) : [...skills, id];
        chip.classList.toggle('selected');
      });
    });

    document.getElementById('vol-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { user: updated } = await WoloAPI.updateProfile({
          name: fd.get('name'),
          phone: fd.get('phone'),
          district: fd.get('district'),
          bio: fd.get('bio'),
          skills,
        });
        toast('Zaktualizowano profil wolontariusza.', 'success');
        await actions.onUserUpdated(updated);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  return { render, stopRouteSimulation };
})();
