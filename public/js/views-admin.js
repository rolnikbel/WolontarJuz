window.WoloViewsAdmin = (function () {
  const { esc, initials, statusMeta, urgencyMeta, roleLabel, formatDateTime, timeAgo, toast, openModal, mountChat, mountAccountSettingsExtras } = window.WoloUI;
  const { icon } = window.WoloIcons;

  function render(root, state, actions) {
    const data = state.adminData;
    if (!data) {
      root.innerHTML = `<div class="loading-screen"><div class="spinner"></div><p class="mono-text">WCZYTYWANIE PANELU...</p></div>`;
      return;
    }

    const tab = state.activeTab || 'overview';
    if (tab === 'users') return renderUsers(root, data, state, actions);
    if (tab === 'missions') return renderMissions(root, data, state, actions);
    if (tab === 'problems') return renderProblems(root, data, state, actions);
    if (tab === 'settings') return renderAdminSettings(root, state.user, actions);
    if (tab === 'logs') return renderLogs(root, data, actions);

    const { kpis, categoryCounts, pendingInstitutions, requests } = data;
    const maxCat = Math.max(1, ...categoryCounts.map((c) => c.count));

    root.innerHTML = `
      <div class="container">
        <div class="section-bar">
          <div>
            <h2>Nadzór operacyjny WolontarJuż</h2>
            <p>Weryfikacja podmiotów publicznych, monitoring otwartych zadań i statystyki miejskie.</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="admin-reset-demo-btn">
            ${icon('refresh-cw', 13)} Przywróć stan początkowy demo
          </button>
        </div>

        <div class="metric-strip">
          <div class="metric-cell">
            <span class="metric-label">Konta w systemie</span>
            <span class="metric-value">${kpis.totalUsers}</span>
            <span class="metric-note">${kpis.volunteersCount} wolontariuszy (${kpis.onlineVolunteers} online)</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Instytucje</span>
            <span class="metric-value">${kpis.institutionsCount}</span>
            <span class="metric-note">${kpis.verifiedInstitutions} zweryfikowanych · ${kpis.pendingInstitutionsCount} oczekuje</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Zlecenia w toku</span>
            <span class="metric-value">${kpis.activeMissions}</span>
            <span class="metric-note">${kpis.completedMissions} zamkniętych</span>
          </div>
          <div class="metric-cell">
            <span class="metric-label">Suma godzin</span>
            <span class="metric-value">${kpis.totalHours} h</span>
            <span class="metric-note">Rozliczony wolontariat</span>
          </div>
        </div>

        <div class="admin-split">
          <!-- Kolejka weryfikacji instytucji -->
          <div class="panel">
            <div class="panel-header">
              <span class="panel-title">${icon('shield', 15)} Wnioski weryfikacyjne instytucji</span>
              <span class="mono-tag">${pendingInstitutions.length} OCZEKUJE</span>
            </div>
            ${
              pendingInstitutions.length
                ? `<div class="ledger-rows">
                    ${pendingInstitutions
                      .map(
                        (inst) => `
                        <div class="ledger-row" style="justify-content:space-between;align-items:flex-start;flex-wrap:wrap;">
                          <div style="flex:1;min-width:240px;">
                            <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;">
                              <strong style="font-size:14px;">${esc(inst.name)}</strong>
                              <span class="mono-tag">${esc(inst.district)}</span>
                            </div>
                            <div class="mono-text" style="font-size:11px;color:var(--ink-muted);margin-bottom:4px;">
                              ${esc(inst.institutionType)} · NIP/KRS: ${esc(inst.nip || '—')}
                            </div>
                            <div style="font-size:12.5px;color:var(--ink-secondary);">
                              ${esc(inst.address)} · Kontakt: ${esc(inst.contactPerson)} (${esc(inst.phone)})
                            </div>
                            ${inst.bio ? `<p style="margin:6px 0 0;font-size:12px;color:var(--ink-muted);">${esc(inst.bio)}</p>` : ''}
                          </div>
                          <div style="display:flex;gap:6px;">
                            <button type="button" class="btn btn-primary btn-sm" data-verify-id="${inst.id}" data-decision="approved">${icon('check', 13)} Zatwierdź</button>
                            <button type="button" class="btn btn-danger btn-sm" data-verify-id="${inst.id}" data-decision="rejected">Odrzuć</button>
                          </div>
                        </div>
                      `
                      )
                      .join('')}
                  </div>`
                : `<div class="empty-state" style="padding:28px;">Brak oczekujących wniosków weryfikacyjnych.</div>`
            }
          </div>

          <!-- Rozkład kategorii -->
          <div class="panel">
            <div class="panel-header">
              <span class="panel-title">${icon('activity', 15)} Struktura zgłoszeń wg kategorii</span>
            </div>
            <div class="panel-padded">
              <div class="bar-chart">
                ${categoryCounts
                  .map(
                    (c) => `
                    <div class="bar-row">
                      <span style="display:inline-flex;align-items:center;gap:7px;color:var(--ink-secondary);">
                        ${icon(c.icon, 13)} ${esc(c.label)}
                      </span>
                      <div class="bar-track">
                        <div class="bar-fill" style="width:${Math.round((c.count / maxCat) * 100)}%;"></div>
                      </div>
                      <span class="mono-text" style="text-align:right;font-weight:600;">${c.count}</span>
                    </div>
                  `
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('compass', 15)} Mapa dyspozytorska Warszawy</span>
            <button type="button" class="btn btn-outline btn-sm" id="admin-goto-missions">Pełny rejestr zleceń ${icon('arrow-right', 13)}</button>
          </div>
          <div style="padding:12px;">
            <div id="admin-dispatch-map"></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('admin-goto-missions').addEventListener('click', () => actions.setTab('missions'));
    document.getElementById('admin-reset-demo-btn').addEventListener('click', async () => {
      try {
        await WoloAPI.resetDemo();
        toast('Przywrócono początkowe dane demonstracyjne.', 'success');
        await actions.refreshAll();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-verify-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.verifyUser(btn.dataset.verifyId, btn.dataset.decision);
          toast(
            btn.dataset.decision === 'approved' ? 'Zatwierdzono instytucję.' : 'Odrzucono wniosek instytucji.',
            'success'
          );
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    const activeReqs = requests.filter((r) => ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu'].includes(r.status));
    WoloMap.create(document.getElementById('admin-dispatch-map'), {
      compact: true,
      markers: activeReqs.map((r) => ({
        id: r.id,
        location: r.location,
        icon: r.categoryMeta?.icon || 'building',
        urgency: r.urgency,
        status: r.status,
        badgeText: r.institution?.name || r.district,
      })),
      hint: `AKTYWNE ZADANIA W MIEŚCIE: ${activeReqs.length}`,
      onSelectMarker: (id) => {
        const found = requests.find((r) => r.id === id);
        if (found) inspectMissionModal(found, state.user);
      },
    });
  }

  function renderUsers(root, data, state, actions) {
    let roleFilter = state.adminUserRole || 'all';
    let search = state.adminUserSearch || '';

    const filtered = data.users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (search) {
        const hay = `${u.name} ${u.email} ${u.district || ''} ${u.institutionType || ''}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });

    root.innerHTML = `
      <div class="container">
        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('users', 15)} Katalog użytkowników i instytucji (${filtered.length})</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input type="search" id="admin-user-search" class="input" style="width:230px;padding:6px 10px;font-size:12.5px;" placeholder="Szukaj nazwy lub e-maila..." value="${esc(search)}" />
              <select id="admin-user-role" class="select" style="width:160px;padding:6px 10px;font-size:12.5px;">
                <option value="all" ${roleFilter === 'all' ? 'selected' : ''}>Wszystkie role</option>
                <option value="volunteer" ${roleFilter === 'volunteer' ? 'selected' : ''}>Wolontariusze</option>
                <option value="institution" ${roleFilter === 'institution' ? 'selected' : ''}>Instytucje</option>
                <option value="admin" ${roleFilter === 'admin' ? 'selected' : ''}>Administratorzy</option>
              </select>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Podmiot / Użytkownik</th>
                  <th>Rola</th>
                  <th>Dzielnica / Profil</th>
                  <th>Status</th>
                  <th>Aktywność</th>
                  <th>Operacje</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map(
                    (u) => `
                    <tr>
                      <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                          <div class="avatar">${initials(u.name)}</div>
                          <div>
                            <strong>${esc(u.name)}</strong>
                            <div class="mono-text" style="font-size:11px;color:var(--ink-muted);">${esc(u.email)}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span class="mono-tag">${roleLabel(u.role)}</span>
                      </td>
                      <td>
                        ${esc(u.district || '—')}
                        ${u.institutionType ? `<div style="font-size:11.5px;color:var(--ink-muted);">${esc(u.institutionType)}</div>` : ''}
                      </td>
                      <td>
                        ${
                          u.blocked
                            ? '<span class="badge badge-red">Zablokowane</span>'
                            : u.role === 'institution' && !u.verified
                            ? `<span class="badge badge-amber">${u.verificationStatus === 'rejected' ? 'Odrzucono' : 'Do weryfikacji'}</span>`
                            : '<span class="badge badge-emerald">Aktywne</span>'
                        }
                      </td>
                      <td class="mono-text" style="font-size:11.5px;color:var(--ink-secondary);">
                        ${
                          u.role === 'volunteer'
                            ? `${u.completedMissions || 0} ZLECEŃ · ${u.totalHours || 0} H · OCENA ${Number(u.rating || 5).toFixed(1)}`
                            : u.role === 'institution'
                            ? `OCENA: ${u.rating ? Number(u.rating).toFixed(1) : 'BRAK'}`
                            : 'UPRAWNIENIA SYSTEMOWE'
                        }
                      </td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          ${
                            u.role === 'institution' && !u.verified
                              ? `<button type="button" class="btn btn-primary btn-sm" data-adm-verify="${u.id}">Zatwierdź</button>`
                              : ''
                          }
                          ${
                            u.role !== 'admin'
                              ? `<button type="button" class="btn btn-outline btn-sm" data-adm-block="${u.id}">${u.blocked ? 'Odblokuj' : 'Zablokuj'}</button>`
                              : ''
                          }
                          ${
                            u.role !== 'admin' && !['usr_vol_1', 'usr_inst_1'].includes(u.id)
                              ? `<button type="button" class="btn btn-danger btn-sm" data-adm-del="${u.id}">Usuń</button>`
                              : ''
                          }
                        </div>
                      </td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('admin-user-search').addEventListener('input', (e) => {
      state.adminUserSearch = e.target.value;
      renderUsers(root, data, state, actions);
    });
    document.getElementById('admin-user-role').addEventListener('change', (e) => {
      state.adminUserRole = e.target.value;
      renderUsers(root, data, state, actions);
    });
    root.querySelectorAll('[data-adm-verify]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.verifyUser(btn.dataset.admVerify, 'approved');
          toast('Zatwierdzono konto instytucji.', 'success');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
    root.querySelectorAll('[data-adm-block]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.toggleBlockUser(btn.dataset.admBlock);
          toast('Zmieniono status dostępu konta.', 'info');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
    root.querySelectorAll('[data-adm-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.deleteUser(btn.dataset.admDel);
          toast('Konto usunięte.', 'info');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function renderMissions(root, data, state, actions) {
    let statusFilter = state.adminMissionStatus || 'all';
    const filtered = data.requests.filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter));

    root.innerHTML = `
      <div class="container">
        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('layers', 15)} Rejestr wszystkich zleceń (${filtered.length})</span>
            <select id="admin-mission-status" class="select" style="width:200px;padding:6px 10px;font-size:12.5px;">
              <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>Wszystkie statusy</option>
              <option value="oczekujace" ${statusFilter === 'oczekujace' ? 'selected' : ''}>Oczekujące</option>
              <option value="przyjete" ${statusFilter === 'przyjete' ? 'selected' : ''}>Przypisane</option>
              <option value="w_drodze" ${statusFilter === 'w_drodze' ? 'selected' : ''}>W drodze</option>
              <option value="na_miejscu" ${statusFilter === 'na_miejscu' ? 'selected' : ''}>Na miejscu</option>
              <option value="do_potwierdzenia" ${statusFilter === 'do_potwierdzenia' ? 'selected' : ''}>Czeka na potwierdzenie</option>
              <option value="sporne" ${statusFilter === 'sporne' ? 'selected' : ''}>Zgłoszono problem</option>
              <option value="zakonczone" ${statusFilter === 'zakonczone' ? 'selected' : ''}>Zakończone</option>
              <option value="anulowane" ${statusFilter === 'anulowane' ? 'selected' : ''}>Anulowane</option>
            </select>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Zadanie</th>
                  <th>Placówka</th>
                  <th>Wolontariusz</th>
                  <th>Tryb</th>
                  <th>Status</th>
                  <th>Operacje</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map((r) => {
                    const st = statusMeta(r.status);
                    const urg = urgencyMeta(r.urgency);
                    return `
                      <tr>
                        <td>
                          <strong>${esc(r.title)}</strong>
                          <div class="mono-text" style="font-size:11px;color:var(--ink-muted);margin-top:2px;">${esc(r.district).toUpperCase()} · ${timeAgo(r.createdAt)}</div>
                        </td>
                        <td>${esc(r.institution?.name || '—')}</td>
                        <td>${r.volunteer ? esc(r.volunteer.name) : '<span class="mono-text" style="color:var(--ink-muted);">BRAK</span>'}</td>
                        <td><span class="badge ${urg.cls}">${urg.label}</span></td>
                        <td><span class="badge ${st.cls}">${st.label}</span></td>
                        <td>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-outline btn-sm" data-inspect-req="${r.id}">Szczegóły</button>
                            ${
                              ['do_potwierdzenia', 'sporne'].includes(r.status)
                                ? `<button type="button" class="btn btn-emerald btn-sm" data-force-complete="${r.id}">Zatwierdź godziny</button>`
                                : ''
                            }
                            ${
                              !['zakonczone', 'anulowane'].includes(r.status)
                                ? `<button type="button" class="btn btn-danger btn-sm" data-cancel-req="${r.id}">Anuluj</button>`
                                : ''
                            }
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('admin-mission-status').addEventListener('change', (e) => {
      state.adminMissionStatus = e.target.value;
      renderMissions(root, data, state, actions);
    });

    root.querySelectorAll('[data-inspect-req]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const req = data.requests.find((r) => r.id === btn.dataset.inspectReq);
        if (req) inspectMissionModal(req, state.user);
      });
    });

    root.querySelectorAll('[data-cancel-req]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.updateRequestStatus(btn.dataset.cancelReq, 'anulowane');
          toast('Zlecenie anulowane administracyjnie.', 'info');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-force-complete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.updateRequestStatus(btn.dataset.forceComplete, 'zakonczone');
          toast('Zlecenie oznaczone jako zrealizowane — naliczono godziny wolontariuszowi.', 'success');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function renderProblems(root, data, state, actions) {
    const problems = data.problems || [];
    root.innerHTML = `
      <div class="container">
        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('alert-triangle', 15)} Zgłoszone problemy i uwagi (${problems.length})</span>
            <span class="badge ${problems.some((p) => p.status === 'otwarty') ? 'badge-amber' : 'badge-emerald'}">
              ${problems.filter((p) => p.status === 'otwarty').length} otwartych
            </span>
          </div>
          ${
            problems.length
              ? `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Zgłaszający</th>
                        <th>Temat / Powiązane zadanie</th>
                        <th>Opis problemu / uwagi</th>
                        <th>Status</th>
                        <th>Operacje</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${problems
                        .map(
                          (p) => `
                          <tr>
                            <td style="white-space:nowrap;color:var(--ink-muted);font-size:12px;">${formatDateTime(p.createdAt)}</td>
                            <td>
                              <strong>${esc(p.authorName)}</strong>
                              <div><span class="mono-tag">${roleLabel(p.authorRole)}</span></div>
                            </td>
                            <td>
                              <strong>${esc(p.subject)}</strong>
                              ${
                                p.requestId
                                  ? `<div style="margin-top:4px;">
                                       <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;" data-prob-req="${p.requestId}">
                                         Zadanie: ${esc(p.requestTitle || p.requestId)} →
                                       </button>
                                     </div>`
                                  : ''
                              }
                            </td>
                            <td style="max-width:340px;line-height:1.5;">${esc(p.description)}</td>
                            <td>
                              <span class="badge ${p.status === 'otwarty' ? 'badge-amber' : 'badge-emerald'}">
                                ${p.status === 'otwarty' ? 'Otwarte' : 'Rozwiązane'}
                              </span>
                            </td>
                            <td>
                              <button type="button" class="btn ${p.status === 'otwarty' ? 'btn-primary' : 'btn-outline'} btn-sm" data-resolve-prob="${p.id}">
                                ${p.status === 'otwarty' ? 'Oznacz jako rozwiązane' : 'Otwórz ponownie'}
                              </button>
                            </td>
                          </tr>
                        `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : `<div class="empty-state">Brak zgłoszonych problemów.</div>`
          }
        </div>
      </div>
    `;

    root.querySelectorAll('[data-resolve-prob]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await WoloAPI.resolveProblem(btn.dataset.resolveProb);
          toast('Zaktualizowano status zgłoszenia problemu.', 'success');
          await actions.refreshAll();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-prob-req]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const req = data.requests.find((r) => r.id === btn.dataset.probReq);
        if (req) inspectMissionModal(req, state.user);
      });
    });
  }

  function renderAdminSettings(root, user, actions) {
    root.innerHTML = `
      <div class="container" style="max-width:740px;">
        <div class="section-bar">
          <div>
            <h2>Ustawienia konta administratora</h2>
            <p>Dostępność interfejsu, zmiana hasła oraz pomoc techniczna.</p>
          </div>
        </div>
        <div id="admin-settings-extras"></div>
      </div>
    `;
    mountAccountSettingsExtras(document.getElementById('admin-settings-extras'), user, actions);
  }

  function inspectMissionModal(req, adminUser) {
    const st = statusMeta(req.status);
    openModal(
      `Karta zlecenia ${req.id.toUpperCase()}`,
      `
        <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;">
          <span class="badge ${st.cls}">${st.label}</span>
          <span class="mono-tag">${esc(req.categoryMeta?.label || '')}</span>
          <span class="mono-tag">${req.estimatedHours} H</span>
        </div>
        <h4 style="font-size:15px;margin-bottom:8px;">${esc(req.title)}</h4>
        <p style="margin:0 0 14px;font-size:13px;color:var(--ink-secondary);line-height:1.55;">${esc(req.description)}</p>
        <div style="background:var(--bg-subtle);border:1px solid var(--border);padding:12px;border-radius:var(--radius-sm);font-size:12.5px;line-height:1.7;margin-bottom:14px;">
          <div><strong>Placówka:</strong> ${esc(req.institution?.name || '—')} (${esc(req.address)})</div>
          <div><strong>Wolontariusz:</strong> ${req.volunteer ? esc(req.volunteer.name) : 'Nieprzypisany'}</div>
          <div><strong>Utworzono:</strong> <span class="mono-text">${formatDateTime(req.createdAt)}</span></div>
        </div>
        <div id="admin-modal-chat"></div>
      `,
      () => {
        mountChat(document.getElementById('admin-modal-chat'), req.id, adminUser);
      }
    );
  }

  function renderLogs(root, data, actions) {
    root.innerHTML = `
      <div class="container">
        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('terminal', 15)} Dziennik zdarzeń systemowych (${data.auditLogs.length})</span>
            <button type="button" class="btn btn-outline btn-sm" id="logs-reset-btn">${icon('refresh-cw', 13)} Przywróć dane demo</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Znacznik czasu</th>
                  <th>Podmiot</th>
                  <th>Typ zdarzenia</th>
                  <th>Opis operacji</th>
                </tr>
              </thead>
              <tbody>
                ${data.auditLogs
                  .map(
                    (l) => `
                    <tr>
                      <td class="mono-text" style="white-space:nowrap;color:var(--ink-muted);font-size:11.5px;">${formatDateTime(l.createdAt)}</td>
                      <td><strong>${esc(l.actorName)}</strong></td>
                      <td><span class="mono-tag">${esc(l.action)}</span></td>
                      <td style="font-size:12.5px;color:var(--ink-secondary);">${esc(l.details)}</td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('logs-reset-btn').addEventListener('click', async () => {
      try {
        await WoloAPI.resetDemo();
        toast('Przywrócono dane demonstracyjne.', 'success');
        await actions.refreshAll();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  return { render };
})();
