(function () {
  const { esc, initials, roleLabel, toast } = window.WoloUI;
  const { icon } = window.WoloIcons;

  const state = {
    user: null,
    meta: null,
    requests: [],
    adminData: null,
    activeTab: null,
    authMode: 'login',
    regRole: 'volunteer',
    selectedRequestId: null,
    selectedInstRequestId: null,
    volFilterCategory: 'all',
    volFilterUrgency: 'all',
    adminUserRole: 'all',
    adminUserSearch: '',
    adminMissionStatus: 'all',
  };

  function defaultTabFor(user) {
    if (!user) return null;
    if (user.role === 'admin') return 'overview';
    if (user.role === 'institution' || user.role === 'resident') return 'active';
    return 'radar';
  }

  function updateTestBarHighlight() {
    document.querySelectorAll('#test-bar [data-quick-login]').forEach((btn) => {
      const role = btn.dataset.quickLogin;
      btn.classList.toggle('active-role', Boolean(state.user && state.user.role === role));
    });
  }

  function renderHeader() {
    const header = document.getElementById('app-header');
    const u = state.user;
    updateTestBarHighlight();

    if (!u) {
      header.innerHTML = `
        <div class="header-inner">
          <div class="brand" id="brand-home">
            <div class="brand-mark">WJ</div>
            <div class="brand-text">
              <strong>WolontarJuż</strong>
              <span>Warszawa</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn-ghost btn-sm" id="hdr-login-btn">Logowanie</button>
            <button type="button" class="btn btn-primary btn-sm" id="hdr-reg-btn">Utwórz konto</button>
          </div>
        </div>
      `;
      document.getElementById('hdr-login-btn').addEventListener('click', () => {
        state.authMode = 'login';
        state.landingPanelTab = 'login';
        renderApp();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      document.getElementById('hdr-reg-btn').addEventListener('click', () => {
        state.authMode = 'register';
        state.landingPanelTab = 'register';
        renderApp();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return;
    }

    let tabs = [];
    if (u.role === 'volunteer') {
      const openCount = state.requests.filter((r) => r.status === 'oczekujace').length;
      tabs = [
        { id: 'radar', iconName: 'compass', label: 'Mapa i zlecenia', badge: openCount || null },
        { id: 'history', iconName: 'award', label: 'Godziny i zaświadczenie' },
        { id: 'profile', iconName: 'settings', label: 'Ustawienia' },
      ];
    } else if (u.role === 'institution') {
      const activeCount = state.requests.filter((r) => ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu', 'do_potwierdzenia', 'sporne'].includes(r.status)).length;
      tabs = [
        { id: 'active', iconName: 'radio', label: 'Aktywne zgłoszenia', badge: activeCount || null },
        { id: 'create', iconName: 'plus', label: 'Nowe zgłoszenie' },
        { id: 'history', iconName: 'file-text', label: 'Archiwum' },
        { id: 'profile', iconName: 'settings', label: 'Ustawienia' },
      ];
    } else if (u.role === 'resident') {
      const activeCount = state.requests.filter((r) => ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu', 'do_potwierdzenia', 'sporne'].includes(r.status)).length;
      tabs = [
        { id: 'active', iconName: 'radio', label: 'Moje prośby', badge: activeCount || null },
        { id: 'create', iconName: 'plus', label: 'Poproś o pomoc' },
        { id: 'history', iconName: 'file-text', label: 'Historia' },
        { id: 'profile', iconName: 'settings', label: 'Ustawienia' },
      ];
    } else if (u.role === 'admin') {
      const pending = state.adminData?.kpis?.pendingInstitutionsCount || 0;
      const openProbs = state.adminData?.kpis?.openProblemsCount || 0;
      tabs = [
        { id: 'overview', iconName: 'activity', label: 'Przegląd', badge: pending || null },
        { id: 'problems', iconName: 'alert-triangle', label: 'Problemy', badge: openProbs || null },
        { id: 'users', iconName: 'users', label: 'Podmioty i konta' },
        { id: 'missions', iconName: 'layers', label: 'Rejestr zleceń' },
        { id: 'logs', iconName: 'terminal', label: 'Dziennik' },
        { id: 'settings', iconName: 'settings', label: 'Ustawienia' },
      ];
    }

    header.innerHTML = `
      <div class="header-inner">
        <div class="brand" id="brand-home">
          <div class="brand-mark">WJ</div>
          <div class="brand-text">
            <strong>WolontarJuż</strong>
            <span>${roleLabel(u.role)}</span>
          </div>
        </div>

        <nav class="header-nav" aria-label="Nawigacja główna">
          ${tabs
            .map(
              (t) => `
              <button type="button" class="nav-tab ${state.activeTab === t.id ? 'active' : ''}" data-nav-tab="${t.id}">
                ${icon(t.iconName, 14)}
                <span>${t.label}</span>
                ${t.badge ? `<span class="nav-count">${t.badge}</span>` : ''}
              </button>
            `
            )
            .join('')}
        </nav>

        <div class="header-user">
          <div class="user-chip">
            <div class="avatar">${initials(u.name)}</div>
            <div class="user-chip-info">
              <strong>${esc(u.name)}</strong>
              <small>${roleLabel(u.role)}</small>
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="logout-btn" title="Wyloguj">
            ${icon('log-out', 13)} Wyloguj
          </button>
        </div>
      </div>
    `;

    header.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => actions.setTab(btn.dataset.navTab));
    });
    document.getElementById('brand-home').addEventListener('click', () => actions.setTab(defaultTabFor(u)));
    document.getElementById('logout-btn').addEventListener('click', async () => {
      window.WoloViewsVolunteer.stopRouteSimulation();
      await WoloAPI.logout();
      state.user = null;
      state.requests = [];
      state.adminData = null;
      state.activeTab = null;
      toast('Sesja zakończona.', 'info');
      await refreshAll();
    });
  }

  function renderApp() {
    renderHeader();
    const root = document.getElementById('app-root');
    if (!state.user) {
      window.WoloViewsVolunteer.stopRouteSimulation();
      window.WoloViewsAuth.render(root, state, actions);
      return;
    }
    if (state.user.role === 'volunteer') {
      window.WoloViewsVolunteer.render(root, state, actions);
    } else if (state.user.role === 'institution') {
      window.WoloViewsVolunteer.stopRouteSimulation();
      window.WoloViewsInstitution.render(root, state, actions);
    } else if (state.user.role === 'resident') {
      window.WoloViewsVolunteer.stopRouteSimulation();
      window.WoloViewsResident.render(root, state, actions);
    } else if (state.user.role === 'admin') {
      window.WoloViewsVolunteer.stopRouteSimulation();
      window.WoloViewsAdmin.render(root, state, actions);
    }
  }

  async function refreshAll() {
    try {
      const [meta, meRes] = await Promise.all([WoloAPI.getMeta(), WoloAPI.me()]);
      state.meta = meta;
      state.user = meRes.user;
      if (state.user) {
        if (!state.activeTab) state.activeTab = defaultTabFor(state.user);
        if (state.user.role === 'admin') {
          state.adminData = await WoloAPI.getAdminOverview();
          state.requests = state.adminData.requests || [];
        } else {
          const reqRes = await WoloAPI.getRequests();
          state.requests = reqRes.requests || [];
          state.adminData = null;
        }
      }
      renderApp();
    } catch (err) {
      toast(err.message || 'Błąd komunikacji z serwerem.', 'error');
    }
  }

  const actions = {
    async quickLogin(role) {
      try {
        window.WoloViewsVolunteer.stopRouteSimulation();
        const { user } = await WoloAPI.quickLogin(role);
        state.user = user;
        state.activeTab = defaultTabFor(user);
        state.selectedRequestId = null;
        state.selectedInstRequestId = null;
        const label =
          role === 'admin'
            ? 'Administrator'
            : role === 'institution'
            ? 'Instytucja (Biblioteka)'
            : role === 'resident'
            ? 'Potrzebujący pomocy (Mieszkaniec)'
            : 'Wolontariusz';
        toast(`Przełączono konto: ${label}`, 'success');
        await refreshAll();
      } catch (err) {
        toast(err.message, 'error');
      }
    },
    async onLoggedIn(user) {
      state.user = user;
      state.activeTab = defaultTabFor(user);
      await refreshAll();
    },
    async onUserUpdated(user) {
      state.user = user;
      await refreshAll();
    },
    async onAccountDeleted() {
      window.WoloViewsVolunteer.stopRouteSimulation();
      state.user = null;
      state.requests = [];
      state.adminData = null;
      state.activeTab = null;
      await refreshAll();
    },
    setTab(tabId) {
      state.activeTab = tabId;
      renderApp();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    refreshAll,
  };

  document.querySelectorAll('#test-bar [data-quick-login]').forEach((btn) => {
    btn.addEventListener('click', () => actions.quickLogin(btn.dataset.quickLogin));
  });

  let refreshDebounce = null;
  WoloAPI.subscribeEvents((eventType) => {
    const activeEl = document.activeElement;
    const isTyping = activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName);
    if (isTyping && eventType !== 'demo_reset') return;
    clearTimeout(refreshDebounce);
    refreshDebounce = setTimeout(() => {
      refreshAll();
    }, 400);
  });

  refreshAll();
})();
