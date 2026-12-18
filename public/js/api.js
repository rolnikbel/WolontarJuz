window.WoloAPI = (function () {
  async function request(url, options = {}) {
    const opts = {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    };
    if (opts.body && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Błąd serwera (${res.status})`);
    }
    return data;
  }

  return {
    getMeta: () => request('/api/meta'),
    me: () => request('/api/auth/me'),
    login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
    register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
    verifyOtp: (payload) => request('/api/auth/verify-otp', { method: 'POST', body: payload }),
    requestLoginOtp: (payload) => request('/api/auth/request-login-otp', { method: 'POST', body: payload }),
    resendOtp: (payload) => request('/api/auth/resend-otp', { method: 'POST', body: payload }),
    requestPasswordReset: (email) =>
      request('/api/auth/request-password-reset', { method: 'POST', body: { email } }),
    resetPassword: (payload) => request('/api/auth/reset-password', { method: 'POST', body: payload }),
    changePassword: (newPassword) =>
      request('/api/auth/change-password', { method: 'POST', body: { newPassword } }),
    deleteOwnAccount: () => request('/api/account', { method: 'DELETE' }),
    quickLogin: (role) => request('/api/auth/quick-login', { method: 'POST', body: { role } }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),

    updateProfile: (payload) => request('/api/profile', { method: 'PATCH', body: payload }),
    updateVolunteerStatus: (payload) => request('/api/volunteer/status', { method: 'PATCH', body: payload }),

    getRequests: () => request('/api/requests'),
    createRequest: (payload) => request('/api/requests', { method: 'POST', body: payload }),
    acceptRequest: (id) => request(`/api/requests/${id}/accept`, { method: 'POST' }),
    updateRequestStatus: (id, status) =>
      request(`/api/requests/${id}/status`, { method: 'POST', body: { status } }),
    confirmRequest: (id, decision, note = '') =>
      request(`/api/requests/${id}/confirm`, { method: 'POST', body: { decision, note } }),
    updateRequestLocation: (id, location) =>
      request(`/api/requests/${id}/location`, { method: 'POST', body: { location } }),
    rateRequest: (id, stars, comment) =>
      request(`/api/requests/${id}/rate`, { method: 'POST', body: { stars, comment } }),

    getMessages: (id) => request(`/api/requests/${id}/messages`),
    sendMessage: (id, text) => request(`/api/requests/${id}/messages`, { method: 'POST', body: { text } }),

    reportProblem: (payload) => request('/api/problems', { method: 'POST', body: payload }),

    getAdminOverview: () => request('/api/admin/overview'),
    resolveProblem: (id) => request(`/api/admin/problems/${id}/resolve`, { method: 'POST' }),
    verifyUser: (id, decision) =>
      request(`/api/admin/users/${id}/verify`, { method: 'POST', body: { decision } }),
    toggleBlockUser: (id) => request(`/api/admin/users/${id}/block`, { method: 'POST' }),
    deleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
    resetDemo: () => request('/api/admin/reset-demo', { method: 'POST' }),

    subscribeEvents(onEvent) {
      if (typeof EventSource === 'undefined') return null;
      const es = new EventSource('/api/events');
      const types = ['request_created', 'request_updated', 'message_created', 'problem_created', 'admin_updated', 'user_registered', 'volunteer_status', 'demo_reset'];
      types.forEach((t) => {
        es.addEventListener(t, (e) => {
          try {
            onEvent(t, JSON.parse(e.data));
          } catch {
            onEvent(t, {});
          }
        });
      });
      return es;
    },
  };
})();
