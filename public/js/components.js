window.WoloUI = (function () {
  const { icon } = window.WoloIcons;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    return String(name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('pl-PL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (diffMin < 1) return 'TERAZ';
    if (diffMin < 60) return `${diffMin} MIN TEMU`;
    const diffH = Math.round(diffMin / 60);
    if (diffH < 24) return `${diffH} GODZ. TEMU`;
    const diffD = Math.round(diffH / 24);
    return `${diffD} DNI TEMU`;
  }

  const LARGE_TEXT_KEY = 'wolontarjuz-duzy-tekst';

  function isLargeText() {
    try {
      return localStorage.getItem(LARGE_TEXT_KEY) === '1';
    } catch {
      return false;
    }
  }

  function setLargeText(enabled) {
    try {
      localStorage.setItem(LARGE_TEXT_KEY, enabled ? '1' : '0');
    } catch {}
    document.documentElement.classList.toggle('duzy-tekst', Boolean(enabled));
  }

  function applyLargeText() {
    document.documentElement.classList.toggle('duzy-tekst', isLargeText());
  }

  applyLargeText();

  function statusMeta(status) {
    const map = {
      oczekujace: { label: 'Oczekuje', cls: 'badge-blue', iconName: 'radio' },
      przyjete: { label: 'Przypisano', cls: 'badge-slate', iconName: 'check' },
      w_drodze: { label: 'W drodze', cls: 'badge-amber', iconName: 'navigation' },
      na_miejscu: { label: 'Na miejscu', cls: 'badge-emerald', iconName: 'activity' },
      do_potwierdzenia: { label: 'Czeka na potwierdzenie', cls: 'badge-amber', iconName: 'clock' },
      zakonczone: { label: 'Zakończone', cls: 'badge-slate', iconName: 'check-circle' },
      sporne: { label: 'Zgłoszono problem', cls: 'badge-red', iconName: 'alert-triangle' },
      anulowane: { label: 'Anulowane', cls: 'badge-red', iconName: 'x' },
    };
    return map[status] || { label: status, cls: 'badge-slate', iconName: 'info' };
  }

  function urgencyMeta(urgency) {
    const map = {
      pilne: { label: 'Pilne', cls: 'badge-red' },
      dzisiaj: { label: 'Dzisiaj', cls: 'badge-amber' },
      zaplanowane: { label: 'Planowane', cls: 'badge-slate' },
    };
    return map[urgency] || map.dzisiaj;
  }

  function roleLabel(role) {
    if (role === 'admin') return 'Admin';
    if (role === 'institution') return 'Instytucja';
    if (role === 'resident') return 'Mieszkaniec';
    return 'Wolontariusz';
  }

  function renderStars(count) {
    const n = Math.max(0, Math.min(5, Math.round(Number(count) || 0)));
    let html = '<span style="display:inline-flex;align-items:center;gap:2px;">';
    for (let i = 1; i <= 5; i++) {
      html += icon('star', 12, '', i <= n ? 'currentColor' : 'none');
    }
    html += '</span>';
    return html;
  }

  function toast(message, type = 'info') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const ic =
      type === 'success'
        ? icon('check-circle', 15)
        : type === 'error'
        ? icon('alert-circle', 15)
        : icon('info', 15);
    el.innerHTML = `${ic}<span>${esc(message)}</span>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function openModal(title, bodyHtml, onMount) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="active-modal-backdrop">
        <div class="modal-box" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3>${esc(title)}</h3>
            <button type="button" class="modal-close" id="modal-close-btn" aria-label="Zamknij">${icon('x', 15)}</button>
          </div>
          <div id="modal-body-content">${bodyHtml}</div>
        </div>
      </div>
    `;
    const close = () => { root.innerHTML = ''; };
    document.getElementById('modal-close-btn').addEventListener('click', close);
    document.getElementById('active-modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'active-modal-backdrop') close();
    });
    if (onMount) onMount(close);
  }

  function openRatingModal(reqObj, targetName, onSubmitted) {
    let selectedStars = 5;
    openModal(
      `Ocena współpracy: ${targetName}`,
      `
        <p style="margin:0 0 14px;color:var(--ink-secondary);font-size:13px;">
          Zadanie: <strong>${esc(reqObj.title)}</strong>
        </p>
        <div class="form-group">
          <label class="form-label">Ocena (1–5)</label>
          <div class="star-picker" id="star-picker">
            ${[1, 2, 3, 4, 5]
              .map(
                (n) =>
                  `<button type="button" class="star-btn active" data-star="${n}" aria-label="${n} z 5">${icon('star', 16, '', 'currentColor')}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Krótka notatka (opcjonalnie)</label>
          <textarea id="rating-comment" class="textarea" placeholder="Jak przebiegła współpraca?"></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
          <button type="button" class="btn btn-outline" id="cancel-rating-btn">Pomiń</button>
          <button type="button" class="btn btn-primary" id="submit-rating-btn">Zapisz ocenę</button>
        </div>
      `,
      (close) => {
        const starBtns = document.querySelectorAll('#star-picker .star-btn');
        const paint = () => {
          starBtns.forEach((b) => {
            const active = Number(b.dataset.star) <= selectedStars;
            b.classList.toggle('active', active);
            b.innerHTML = icon('star', 16, '', active ? 'currentColor' : 'none');
          });
        };
        starBtns.forEach((b) => {
          b.addEventListener('click', () => {
            selectedStars = Number(b.dataset.star);
            paint();
          });
        });
        document.getElementById('cancel-rating-btn').addEventListener('click', close);
        document.getElementById('submit-rating-btn').addEventListener('click', async () => {
          const comment = document.getElementById('rating-comment').value.trim();
          try {
            await WoloAPI.rateRequest(reqObj.id, selectedStars, comment);
            toast('Zapisano ocenę.', 'success');
            close();
            if (onSubmitted) onSubmitted();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }
    );
  }

  function openCertificateModal(user, completedMissions) {
    const today = new Date().toLocaleDateString('pl-PL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const listHtml = completedMissions.length
      ? completedMissions
          .slice(0, 8)
          .map(
            (m) =>
              `<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12.5px;">
                 <span><strong>${esc(m.institution?.name || 'Instytucja')}</strong> — ${esc(m.title)}</span>
                 <span class="mono-text">${m.estimatedHours} H</span>
               </div>`
          )
          .join('')
      : '<div style="font-size:12.5px;color:var(--ink-muted);">Potwierdzenie udziału w działaniach wolontariackich WolontarJuż.</div>';

    openModal(
      'Zaświadczenie o wolontariacie',
      `
        <div class="certificate-paper" id="printable-cert">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border);padding-bottom:12px;margin-bottom:18px;">
            <span class="mono-text" style="font-weight:600;">WOLONTARJUŻ / WARSZAWA</span>
            <span class="mono-text" style="color:var(--ink-muted);">DATA: ${today}</span>
          </div>
          <h2 style="font-size:19px;margin-bottom:8px;">Zaświadczenie o realizacji wolontariatu</h2>
          <p style="font-size:13.5px;color:var(--ink-secondary);line-height:1.6;margin:0 0 18px;">
            Potwierdza się, że <strong>${esc(user.name)}</strong> zrealizował(a) świadczenia wolontariackie na rzecz zweryfikowanych placówek publicznych i organizacji społecznych.
          </p>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:18px;">
            <div style="padding:10px 12px;border-right:1px solid var(--border);">
              <div class="metric-label">Czas łącznie</div>
              <div class="mono-text" style="font-size:17px;font-weight:600;margin-top:2px;">${user.totalHours || 0} H</div>
            </div>
            <div style="padding:10px 12px;border-right:1px solid var(--border);">
              <div class="metric-label">Liczba zleceń</div>
              <div class="mono-text" style="font-size:17px;font-weight:600;margin-top:2px;">${user.completedMissions || 0}</div>
            </div>
            <div style="padding:10px 12px;">
              <div class="metric-label">Średnia ocen</div>
              <div class="mono-text" style="font-size:17px;font-weight:600;margin-top:2px;">${Number(user.rating || 5).toFixed(2)} / 5</div>
            </div>
          </div>
          <div style="margin-bottom:16px;">
            <div class="metric-label" style="margin-bottom:6px;">Wykaz zrealizowanych zadań</div>
            ${listHtml}
          </div>
          <div class="mono-text" style="font-size:10.5px;color:var(--ink-muted);">
            IDENTYFIKATOR: ${esc(user.id).toUpperCase()}
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
          <button type="button" class="btn btn-outline" id="close-cert-btn">Zamknij</button>
          <button type="button" class="btn btn-primary" id="print-cert-btn">${icon('printer', 14)} Drukuj / PDF</button>
        </div>
      `,
      (close) => {
        document.getElementById('close-cert-btn').addEventListener('click', close);
        document.getElementById('print-cert-btn').addEventListener('click', () => window.print());
      }
    );
  }

  async function mountChat(container, requestId, currentUser) {
    if (!container) return;
    container.innerHTML = `
      <div class="chat-box">
        <div class="chat-header">
          <span style="display:inline-flex;align-items:center;gap:7px;">${icon('message-square', 14)} Komunikacja w zleceniu</span>
          <span class="badge badge-emerald"><span class="status-dot"></span>NA ŻYWO</span>
        </div>
        <div class="chat-messages" id="chat-msgs-${requestId}">
          <div class="mono-text" style="text-align:center;color:var(--ink-muted);">WCZYTYWANIE...</div>
        </div>
        <form class="chat-form" id="chat-form-${requestId}">
          <input type="text" class="input" placeholder="Wpisz wiadomość..." autocomplete="off" required />
          <button type="submit" class="btn btn-primary btn-sm">${icon('send', 13)} Wyślij</button>
        </form>
      </div>
    `;

    const listEl = document.getElementById(`chat-msgs-${requestId}`);
    const formEl = document.getElementById(`chat-form-${requestId}`);
    const inputEl = formEl.querySelector('input');

    function renderMessages(messages) {
      if (!messages.length) {
        listEl.innerHTML = `<div style="text-align:center;color:var(--ink-muted);font-size:12.5px;padding:16px 0;">Brak wiadomości. Ustal szczegóły dojazdu lub wejścia.</div>`;
        return;
      }
      listEl.innerHTML = messages
        .map((m) => {
          const mine = m.senderId === currentUser.id;
          return `
            <div class="chat-bubble ${mine ? 'mine' : 'theirs'}">
              ${!mine ? `<div style="font-size:11px;font-weight:600;margin-bottom:2px;color:var(--ink-secondary);">${esc(m.senderName)}</div>` : ''}
              <div>${esc(m.text)}</div>
              <div class="chat-meta">${formatDateTime(m.createdAt)}</div>
            </div>
          `;
        })
        .join('');
      listEl.scrollTop = listEl.scrollHeight;
    }

    async function load() {
      try {
        const { messages } = await WoloAPI.getMessages(requestId);
        renderMessages(messages);
      } catch (err) {
        listEl.innerHTML = `<div style="color:var(--accent-red);font-size:12.5px;">${esc(err.message)}</div>`;
      }
    }

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inputEl.value.trim();
      if (!text) return;
      inputEl.value = '';
      try {
        await WoloAPI.sendMessage(requestId, text);
        await load();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    await load();
    return { reload: load };
  }

  function openReportProblemModal(opts = {}) {
    const requestId = opts.requestId || null;
    const requestTitle = opts.requestTitle || null;
    const topics = ['Problem z aplikacją', 'Problem z wolontariuszem / użytkownikiem', 'Inne'];

    openModal(
      requestId ? 'Zgłoś problem ze zleceniem' : 'Zgłoś problem do administratora',
      `
        ${
          requestTitle
            ? `<p style="margin:0 0 12px;font-size:13px;color:var(--ink-muted);">Dotyczy zlecenia: <strong style="color:var(--ink);">${esc(requestTitle)}</strong></p>`
            : `
              <div class="form-group">
                <label class="form-label">Temat zgłoszenia</label>
                <select id="prob-topic" class="select">
                  ${topics.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
                </select>
              </div>
            `
        }
        <div class="form-group">
          <label class="form-label">${requestId ? 'Opisz problem (np. brak kontaktu z wolontariuszem, zmiana sytuacji)' : 'Treść wiadomości do administratora'}</label>
          <textarea id="prob-desc" class="textarea" rows="4" placeholder="Opisz krótko sytuację..." required></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button type="button" class="btn btn-outline" id="prob-cancel-btn">Anuluj</button>
          <button type="button" class="btn btn-primary" id="prob-send-btn">${icon('send', 13)} Wyślij zgłoszenie</button>
        </div>
      `,
      (close) => {
        document.getElementById('prob-cancel-btn').addEventListener('click', close);
        document.getElementById('prob-send-btn').addEventListener('click', async () => {
          const desc = document.getElementById('prob-desc').value.trim();
          const topicEl = document.getElementById('prob-topic');
          const subject = requestId ? 'Nagły problem ze zleceniem' : (topicEl ? topicEl.value : 'Problem z aplikacją');
          if (desc.length < 3) {
            toast('Opisz krótko problem (min. 3 znaki).', 'error');
            return;
          }
          try {
            await WoloAPI.reportProblem({ subject, description: desc, requestId });
            toast('Zgłoszenie zostało wysłane do administratora.', 'success');
            close();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }
    );
  }

  function mountConfirmationBox(container, reqObj, onConfirmed) {
    if (!container || !reqObj || reqObj.status !== 'do_potwierdzenia') return;
    let mode = null; // null | 'nie' | 'uwagi'

    function draw() {
      const volName = reqObj.volunteer ? reqObj.volunteer.name : 'Wolontariusz';
      container.innerHTML = `
        <div class="confirm-completion-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
            <span class="badge badge-emerald">${icon('check-circle', 12)} Zgłoszono wykonanie pracy</span>
            <button type="button" class="btn btn-ghost btn-sm" id="conf-report-prob-btn">
              ${icon('alert-triangle', 13)} Zgłoś problem
            </button>
          </div>
          <h3 style="font-size:18px;margin-bottom:6px;">Czy zlecenie zostało wykonane pomyślnie?</h3>
          <p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">
            <strong>${esc(volName)}</strong> oznaczył(a) zadanie <em>„${esc(reqObj.title)}”</em> jako wykonane. Wybierz jedną z odpowiedzi:
          </p>

          ${
            mode === null
              ? `
                <div class="confirm-choices-grid">
                  <button type="button" class="btn btn-primary btn-lg" id="conf-yes-btn">
                    ${icon('check', 15)} Tak
                  </button>
                  <button type="button" class="btn btn-outline btn-lg" id="conf-notes-btn">
                    Tak, ale mam uwagi
                  </button>
                  <button type="button" class="btn btn-danger btn-lg" id="conf-no-btn">
                    ${icon('x', 15)} Nie
                  </button>
                </div>
              `
              : `
                <div style="margin-top:14px;">
                  <label class="form-label" style="color:var(--ink);font-weight:600;">
                    ${
                      mode === 'nie'
                        ? 'Wyjaśnij, dlaczego zadanie nie zostało wykonane:'
                        : 'Napisz, jakie masz uwagi do realizacji:'
                    }
                  </label>
                  <textarea id="conf-note-input" class="textarea" rows="3" placeholder="${
                    mode === 'nie' ? 'Opisz powód, aby administrator mógł wyjaśnić sytuację...' : 'Wpisz swoje uwagi...'
                  }"></textarea>
                  <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
                    <button type="button" class="btn ${mode === 'nie' ? 'btn-danger' : 'btn-primary'}" id="conf-submit-note-btn">
                      ${mode === 'nie' ? 'Wyślij do administratora' : 'Wyślij uwagi i potwierdź'}
                    </button>
                    <button type="button" class="btn btn-ghost" id="conf-back-btn">Wróć</button>
                  </div>
                </div>
              `
          }
        </div>
      `;

      document.getElementById('conf-report-prob-btn').addEventListener('click', () => {
        openReportProblemModal({ requestId: reqObj.id, requestTitle: reqObj.title });
      });

      if (mode === null) {
        document.getElementById('conf-yes-btn').addEventListener('click', async () => {
          try {
            const { request } = await WoloAPI.confirmRequest(reqObj.id, 'tak', '');
            toast('Dziękujemy! Zlecenie zostało potwierdzone jako zrealizowane.', 'success');
            if (onConfirmed) onConfirmed(request, 'tak');
          } catch (err) {
            toast(err.message, 'error');
          }
        });
        document.getElementById('conf-notes-btn').addEventListener('click', () => {
          mode = 'uwagi';
          draw();
        });
        document.getElementById('conf-no-btn').addEventListener('click', () => {
          mode = 'nie';
          draw();
        });
      } else {
        document.getElementById('conf-back-btn').addEventListener('click', () => {
          mode = null;
          draw();
        });
        document.getElementById('conf-submit-note-btn').addEventListener('click', async () => {
          const note = document.getElementById('conf-note-input').value.trim();
          if (note.length < 3) {
            toast('Wpisz treść wyjaśnienia lub uwagi (min. 3 znaki).', 'error');
            return;
          }
          try {
            const { request } = await WoloAPI.confirmRequest(reqObj.id, mode, note);
            toast(
              mode === 'uwagi'
                ? 'Potwierdzono zlecenie i zapisano Twoje uwagi.'
                : 'Przekazano zgłoszenie niewykonania do administratora.',
              mode === 'uwagi' ? 'success' : 'info'
            );
            if (onConfirmed) onConfirmed(request, mode);
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }
    }

    draw();
  }

  function mountAccountSettingsExtras(container, user, actions) {
    if (!container) return;
    const largeNow = isLargeText();
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:16px;margin-top:18px;">
        <!-- Tryb większego tekstu -->
        <div class="panel panel-padded" style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px;">
              ${icon('type', 16)} Większy tekst
            </div>
            <div style="font-size:13px;color:var(--ink-muted);margin-top:2px;">
              Powiększa czcionki i przyciski w całej aplikacji dla wygodniejszego czytania.
            </div>
          </div>
          <button type="button" id="toggle-large-text-btn" class="switch ${largeNow ? 'on' : ''}" aria-label="Przełącz tryb większego tekstu"></button>
        </div>

        <!-- Zmiana hasła -->
        <div class="panel panel-padded">
          <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px;margin-bottom:12px;">
            ${icon('lock', 16)} Zmień hasło
          </div>
          <form id="settings-pw-form">
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Nowe hasło (min. 6 znaków)</label>
                <input type="password" name="pw1" class="input" minlength="6" placeholder="••••••••" required />
              </div>
              <div class="form-group">
                <label class="form-label">Powtórz nowe hasło</label>
                <input type="password" name="pw2" class="input" minlength="6" placeholder="••••••••" required />
              </div>
            </div>
            <button type="submit" class="btn btn-outline">Zmień hasło</button>
          </form>
        </div>

        <!-- Zgłoś problem do administratora -->
        <div class="panel panel-padded" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px;">
              ${icon('alert-triangle', 16)} Pomoc i zgłaszanie problemów
            </div>
            <div style="font-size:13px;color:var(--ink-muted);margin-top:2px;">
              Masz problem z działaniem aplikacji lub przebiegiem współpracy? Napisz bezpośrednio do administratora.
            </div>
          </div>
          <button type="button" class="btn btn-outline" id="settings-report-prob-btn">
            Zgłoś problem do administratora
          </button>
        </div>

        ${
          user.role !== 'admin'
            ? `
              <!-- Trwałe usunięcie konta -->
              <div class="panel panel-padded" style="border-color:var(--accent-red-border);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px;color:var(--accent-red);">
                    ${icon('trash', 16)} Usuń trwale konto
                  </div>
                  <div style="font-size:13px;color:var(--ink-muted);margin-top:2px;">
                    Nieodwracalnie usuwa Twoje konto i zamyka aktywną sesję w systemie WolontarJuż.
                  </div>
                </div>
                <button type="button" class="btn btn-danger" id="settings-delete-acc-btn">
                  ${icon('trash', 14)} Usuń trwale konto
                </button>
              </div>
            `
            : ''
        }
      </div>
    `;

    const largeBtn = document.getElementById('toggle-large-text-btn');
    largeBtn.addEventListener('click', () => {
      const next = !isLargeText();
      setLargeText(next);
      largeBtn.classList.toggle('on', next);
      toast(next ? 'Włączono tryb większego tekstu.' : 'Wyłączono tryb większego tekstu.', 'info');
    });

    document.getElementById('settings-pw-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const pw1 = String(fd.get('pw1') || '');
      const pw2 = String(fd.get('pw2') || '');
      if (pw1.length < 6) {
        toast('Hasło musi mieć co najmniej 6 znaków.', 'error');
        return;
      }
      if (pw1 !== pw2) {
        toast('Podane hasła nie są takie same.', 'error');
        return;
      }
      try {
        await WoloAPI.changePassword(pw1);
        e.target.reset();
        toast('Hasło zostało zmienione.', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('settings-report-prob-btn').addEventListener('click', () => {
      openReportProblemModal();
    });

    const delBtn = document.getElementById('settings-delete-acc-btn');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        openModal(
          'Czy na pewno chcesz trwale usunąć konto?',
          `
            <p style="margin:0 0 16px;font-size:14px;color:var(--ink-secondary);line-height:1.55;">
              Tej operacji nie można cofnąć. Twoje konto <strong>${esc(user.name)}</strong> zostanie trwale usunięte z bazy danych.
            </p>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="btn btn-outline" id="cancel-del-acc-btn">Anuluj</button>
              <button type="button" class="btn btn-danger" id="confirm-del-acc-btn">${icon('trash', 14)} Tak, usuń konto</button>
            </div>
          `,
          (close) => {
            document.getElementById('cancel-del-acc-btn').addEventListener('click', close);
            document.getElementById('confirm-del-acc-btn').addEventListener('click', async () => {
              try {
                await WoloAPI.deleteOwnAccount();
                close();
                toast('Twoje konto zostało trwale usunięte.', 'info');
                if (actions && actions.onAccountDeleted) {
                  await actions.onAccountDeleted();
                } else {
                  window.location.reload();
                }
              } catch (err) {
                toast(err.message, 'error');
              }
            });
          }
        );
      });
    }
  }

  return {
    esc,
    initials,
    formatDateTime,
    timeAgo,
    statusMeta,
    urgencyMeta,
    roleLabel,
    renderStars,
    toast,
    openModal,
    openRatingModal,
    openCertificateModal,
    mountChat,
    isLargeText,
    setLargeText,
    openReportProblemModal,
    mountConfirmationBox,
    mountAccountSettingsExtras,
  };
})();
