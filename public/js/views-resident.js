window.WoloViewsResident = (function () {
  const { esc, initials, statusMeta, urgencyMeta, timeAgo, formatDateTime, renderStars, toast, openRatingModal, mountChat, openReportProblemModal, mountConfirmationBox, mountAccountSettingsExtras } = window.WoloUI;
  const { icon } = window.WoloIcons;

  function render(root, state, actions) {
    const user = state.user;
    const tab = state.activeTab || 'active';
    const requests = state.requests || [];
    const categories = state.meta?.categories || [];
    const districts = state.meta?.districts || [];

    const activeReqs = requests.filter((r) => ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu', 'do_potwierdzenia', 'sporne'].includes(r.status));
    const historyReqs = requests.filter((r) => ['zakonczone', 'anulowane'].includes(r.status));

    if (tab === 'create') {
      return renderCreateForm(root, user, categories, districts, actions);
    }
    if (tab === 'history') {
      return renderHistory(root, historyReqs, actions);
    }
    if (tab === 'profile') {
      return renderProfile(root, user, districts, actions);
    }

    const pendingConfirm = activeReqs.find((r) => r.status === 'do_potwierdzenia');
    let selectedId = state.selectedResRequestId || pendingConfirm?.id || activeReqs[0]?.id || null;
    const selected = activeReqs.find((r) => r.id === selectedId) || activeReqs[0] || null;
    if (selected) selectedId = selected.id;

    root.innerHTML = `
      <div class="container" style="padding-bottom:8px;">
        <div class="section-bar" style="margin-bottom:12px;">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2>Dzień dobry, ${esc(user.name)}</h2>
              <span class="badge badge-emerald">${icon('check', 11)} Konto potwierdzone</span>
            </div>
            <p>${esc(user.district || 'Warszawa')} · Twój dokładny adres i telefon są ukryte aż do przyjęcia prośby przez wolontariusza.</p>
          </div>
          <button type="button" class="btn btn-primary btn-lg" id="res-create-btn">
            ${icon('plus', 15)} Poproś o pomoc
          </button>
        </div>
      </div>

      <div class="dispatch-layout" style="padding-top:8px;">
        <div class="dispatch-sidebar">
          <div class="request-feed">
            <div class="panel-header" style="background:var(--bg-subtle);">
              <span class="panel-title">${icon('radio', 14)} Twoje aktywne prośby</span>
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
                          <div class="request-item ${r.id === selectedId ? 'selected' : ''}" data-res-req="${r.id}">
                            <div class="request-item-top">
                              <span class="badge ${st.cls}">${icon(st.iconName, 11)} ${st.label}</span>
                              <span class="badge ${urg.cls}">${urg.label}</span>
                            </div>
                            <h4>${esc(r.title)}</h4>
                            <div class="request-meta-line">
                              <span>${r.estimatedHours} godz.</span>
                              <span>·</span>
                              <span>${timeAgo(r.createdAt)}</span>
                            </div>
                            ${
                              r.volunteer
                                ? `<div style="margin-top:10px;padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg-subtle);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;">
                                     <div style="display:flex;align-items:center;gap:8px;">
                                       <div class="avatar">${initials(r.volunteer.name)}</div>
                                       <div>
                                         <strong>${esc(r.volunteer.name)}</strong>
                                         <div style="font-size:11px;color:var(--ink-muted);">Ocena ${Number(r.volunteer.rating || 5).toFixed(1)}</div>
                                       </div>
                                     </div>
                                     <span style="color:var(--accent-emerald);font-weight:600;">
                                       ${r.status === 'w_drodze' ? `Za ~${r.estimatedEta} min` : st.label}
                                     </span>
                                   </div>`
                                : `<div class="radar-line">
                                     <div class="radar-dot"></div>
                                     <span>Szukamy wolontariusza w Twojej okolicy</span>
                                   </div>`
                            }
                          </div>
                        `;
                      })
                      .join('')
                  : `
                    <div class="empty-state">
                      <div class="empty-icon-box">${icon('heart', 16)}</div>
                      <div style="font-weight:600;color:var(--ink);margin-bottom:4px;">Nie masz teraz aktywnych próśb</div>
                      <div style="font-size:13px;margin-bottom:14px;">Potrzebujesz pomocy z zakupami, wizytą u lekarza, komputerem lub spacerem?</div>
                      <button type="button" class="btn btn-primary btn-sm" id="res-empty-create-btn">${icon('plus', 14)} Poproś o pomoc</button>
                    </div>
                  `
              }
            </div>
          </div>
        </div>

        <div class="dispatch-main">
          <div id="res-confirm-box"></div>
          <div id="res-live-map"></div>
          ${selected ? renderSelectedDetails(selected) : ''}
          ${selected && selected.volunteer ? `<div id="res-active-chat"></div>` : ''}
        </div>
      </div>
    `;

    document.getElementById('res-create-btn').addEventListener('click', () => actions.setTab('create'));
    const emptyBtn = document.getElementById('res-empty-create-btn');
    if (emptyBtn) emptyBtn.addEventListener('click', () => actions.setTab('create'));

    root.querySelectorAll('[data-res-req]').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedResRequestId = card.dataset.resReq;
        render(root, state, actions);
      });
    });

    if (selected) {
      if (selected.status === 'do_potwierdzenia') {
        mountConfirmationBox(document.getElementById('res-confirm-box'), selected, async (updatedReq, decision) => {
          await actions.refreshAll();
          if ((decision === 'tak' || decision === 'uwagi') && selected.volunteer) {
            openRatingModal(updatedReq, selected.volunteer.name, () => actions.refreshAll());
          }
        });
      }

      const probBtn = document.getElementById('res-report-prob-btn');
      if (probBtn) {
        probBtn.addEventListener('click', () => {
          openReportProblemModal({ requestId: selected.id, requestTitle: selected.title });
        });
      }

      const completeBtn = document.getElementById('res-complete-btn');
      if (completeBtn) {
        completeBtn.addEventListener('click', async () => {
          try {
            const { request } = await WoloAPI.updateRequestStatus(selected.id, 'zakonczone');
            toast('Dziękujemy! Potwierdzono zakończenie pomocy.', 'success');
            await actions.refreshAll();
            if (selected.volunteer) {
              openRatingModal(request, selected.volunteer.name, () => actions.refreshAll());
            }
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }

      const cancelBtn = document.getElementById('res-cancel-btn');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', async () => {
          try {
            await WoloAPI.updateRequestStatus(selected.id, 'anulowane');
            toast('Prośba została anulowana.', 'info');
            await actions.refreshAll();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }

      if (selected.volunteer) {
        mountChat(document.getElementById('res-active-chat'), selected.id, user);
      }
    }

    const mapEl = document.getElementById('res-live-map');
    const markers = activeReqs.length
      ? activeReqs.map((r) => ({
          id: r.id,
          location: r.location,
          icon: r.categoryMeta?.icon || 'heart',
          urgency: r.urgency,
          status: r.status,
          badgeText: r.title,
        }))
      : [
          {
            id: 'res_home',
            location: user.location,
            icon: 'heart',
            badgeText: user.district || 'Twoja okolica',
          },
        ];

    WoloMap.create(mapEl, {
      compact: true,
      markers,
      selectedId: selected?.id,
      hint: 'Twoja okolica zgłoszenia',
      onSelectMarker: (id) => {
        if (activeReqs.some((r) => r.id === id)) {
          state.selectedResRequestId = id;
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
            <span class="badge ${st.cls}" style="margin-bottom:6px;">${icon(st.iconName, 11)} ${st.label}</span>
            <h3 style="font-size:16px;">${esc(r.title)}</h3>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="res-report-prob-btn">${icon('alert-triangle', 13)} Zgłoś problem</button>
            ${
              r.status === 'na_miejscu' || r.status === 'w_drodze'
                ? `<button type="button" class="btn btn-emerald btn-sm" id="res-complete-btn">${icon('check', 13)} Potwierdź wykonanie</button>`
                : ''
            }
            ${
              r.status !== 'sporne'
                ? `<button type="button" class="btn btn-danger btn-sm" id="res-cancel-btn">Anuluj</button>`
                : ''
            }
          </div>
        </div>
        <p style="margin:0 0 12px;font-size:13.5px;color:var(--ink-secondary);line-height:1.55;">${esc(r.description)}</p>
        ${
          r.volunteer
            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px;">
                 <div style="display:flex;align-items:center;gap:10px;">
                   <div class="avatar">${initials(r.volunteer.name)}</div>
                   <div>
                     <strong>${esc(r.volunteer.name)}</strong>
                     <div style="font-size:12px;color:var(--ink-muted);">Tel. ${esc(r.volunteer.phone)} · Ocena ${Number(r.volunteer.rating || 5).toFixed(1)}</div>
                   </div>
                 </div>
                 <div style="font-weight:600;color:var(--accent-emerald);">
                   ${r.status === 'na_miejscu' ? 'Wolontariusz na miejscu' : `Dojazd za ok. ${r.estimatedEta} min`}
                 </div>
               </div>`
            : `<div style="font-size:12.5px;color:var(--ink-muted);">${esc(r.address)} · Oczekiwanie na przyjęcie przez wolontariusza.</div>`
        }
      </div>
    `;
  }

  function renderCreateForm(root, user, categories, districts, actions) {
    let pickedLocation = user.location ? { ...user.location } : { lat: 52.2297, lng: 21.0122 };

    root.innerHTML = `
      <div class="container">
        <div class="section-bar">
          <div>
            <h2>Poproś o pomoc wolontariusza</h2>
            <p>Opisz prostymi słowami, czego potrzebujesz. Dokładny adres i telefon zobaczy dopiero wolontariusz, który przyjmie prośbę.</p>
          </div>
          <button type="button" class="btn btn-outline" id="res-back-btn">${icon('arrow-left', 14)} Wróć</button>
        </div>

        <div class="dispatch-layout" style="padding:0;">
          <div class="panel panel-padded">
            <form id="res-create-form">
              <div class="form-group">
                <label class="form-label">Czego dotyczy prośba? *</label>
                <input type="text" name="title" class="input" placeholder="np. Pomoc w zrobieniu zakupów spożywczych" required minlength="5" />
              </div>

              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label">Rodzaj pomocy</label>
                  <select name="category" class="select">
                    ${categories.map((c) => `<option value="${c.id}" ${c.id === 'seniorzy' ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Kiedy potrzebna pomoc?</label>
                  <select name="urgency" class="select">
                    <option value="pilne">Pilne (teraz)</option>
                    <option value="dzisiaj" selected>Dzisiaj</option>
                    <option value="zaplanowane">W innym terminie</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Dzielnica</label>
                  <select name="district" class="select">
                    ${districts.map((d) => `<option value="${esc(d.name)}" ${user.district === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Szacowany czas (godziny)</label>
                  <input type="number" name="estimatedHours" class="input" value="1.5" min="0.5" max="8" step="0.5" required />
                </div>
                <div class="form-group full">
                  <label class="form-label">Dokładny adres (widoczny dopiero po przyjęciu)</label>
                  <input type="text" name="address" class="input" value="${esc(user.address || '')}" placeholder="ul. Mokotowska 12 m. 4, Warszawa" required />
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">Szczegóły (np. lista spraw, piętro, domofon) *</label>
                <textarea name="description" class="textarea" placeholder="Napisz spokojnie, w czym dokładnie pomóc…" required minlength="10"></textarea>
              </div>

              <button type="submit" class="btn btn-primary btn-lg btn-block">
                Wyślij prośbę o pomoc
              </button>
            </form>
          </div>

          <div>
            <div id="res-picker-map"></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('res-back-btn').addEventListener('click', () => actions.setTab('active'));

    WoloMap.create(document.getElementById('res-picker-map'), {
      pickMode: true,
      pickedLocation,
      hint: 'Opcjonalnie kliknij na mapie przybliżoną okolicę',
      onPickLocation: (coords) => {
        pickedLocation = coords;
      },
    });

    document.getElementById('res-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { request } = await WoloAPI.createRequest({
          title: fd.get('title'),
          category: fd.get('category'),
          urgency: fd.get('urgency'),
          estimatedHours: Number(fd.get('estimatedHours')),
          district: fd.get('district'),
          address: fd.get('address'),
          description: fd.get('description'),
          location: pickedLocation,
        });
        toast('Prośba o pomoc została wysłana!', 'success');
        state.selectedResRequestId = request.id;
        actions.setTab('active');
        await actions.refreshAll();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function renderHistory(root, historyReqs, actions) {
    root.innerHTML = `
      <div class="container">
        <div class="section-bar">
          <div>
            <h2>Historia Twoich próśb</h2>
            <p>Zakończone oraz anulowane zgłoszenia wraz z ocenami.</p>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <span class="panel-title">${icon('file-text', 15)} Archiwum (${historyReqs.length})</span>
          </div>
          ${
            historyReqs.length
              ? `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Prośba</th>
                        <th>Wolontariusz</th>
                        <th>Status</th>
                        <th>Twoja ocena</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${historyReqs
                        .map((r) => {
                          const st = statusMeta(r.status);
                          return `
                            <tr>
                              <td><strong>${esc(r.title)}</strong><div style="font-size:11.5px;color:var(--ink-muted);">${formatDateTime(r.completedAt || r.updatedAt)}</div></td>
                              <td>${r.volunteer ? esc(r.volunteer.name) : '—'}</td>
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
                                    ? renderStars(r.ratingByInstitution.stars)
                                    : r.status === 'zakonczone' && r.volunteer
                                    ? `<button type="button" class="btn btn-outline btn-sm" data-res-rate="${r.id}">Oceń wolontariusza</button>`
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
              : `<div class="empty-state">Brak zakończonych próśb w historii.</div>`
          }
        </div>
      </div>
    `;

    root.querySelectorAll('[data-res-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const req = historyReqs.find((r) => r.id === btn.dataset.resRate);
        if (req && req.volunteer) {
          openRatingModal(req, req.volunteer.name, () => actions.refreshAll());
        }
      });
    });
  }

  function renderProfile(root, user, districts, actions) {
    root.innerHTML = `
      <div class="container" style="max-width:720px;">
        <div class="panel panel-padded">
          <div style="display:flex;align-items:center;gap:14px;padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid var(--border);">
            <div class="avatar avatar-lg">${initials(user.name)}</div>
            <div>
              <h2 style="font-size:18px;">${esc(user.name)}</h2>
              <div style="font-size:12.5px;color:var(--ink-muted);">${esc(user.email || user.phone || '')}</div>
            </div>
          </div>

          <form id="res-profile-form">
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Imię i nazwisko</label>
                <input type="text" name="name" class="input" value="${esc(user.name)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Numer telefonu</label>
                <input type="tel" name="phone" class="input" value="${esc(user.phone || '')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Dzielnica</label>
                <select name="district" class="select">
                  ${districts.map((d) => `<option value="${esc(d.name)}" ${user.district === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Adres</label>
                <input type="text" name="address" class="input" value="${esc(user.address || '')}" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Zapisz zmiany</button>
          </form>
        </div>
        <div id="res-settings-extras"></div>
      </div>
    `;

    mountAccountSettingsExtras(document.getElementById('res-settings-extras'), user, actions);

    document.getElementById('res-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { user: updated } = await WoloAPI.updateProfile({
          name: fd.get('name'),
          phone: fd.get('phone'),
          district: fd.get('district'),
          address: fd.get('address'),
        });
        toast('Zapisano Twoje dane.', 'success');
        await actions.onUserUpdated(updated);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  return { render };
})();
