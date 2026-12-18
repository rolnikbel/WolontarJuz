const { db, CATEGORIES, INSTITUTION_TYPES, DISTRICTS } = require('./db');
const { OTP_TTL_MS, generateOtpCode, sendOtp } = require('./otp');
const {
  SESSION_COOKIE,
  hashPassword,
  verifyPassword,
  generateToken,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  sanitizeUser,
} = require('./auth');

function haversineKm(loc1, loc2) {
  if (!loc1 || !loc2) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(loc2.lat - loc1.lat);
  const dLng = toRad(loc2.lng - loc1.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(loc1.lat)) * Math.cos(toRad(loc2.lat)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function estimateEtaMinutes(km) {
  if (km == null) return 12;
  // Średnia prędkość miejska (pieszo/komunikacja/rower) ok. 18 km/h + 3 min zapasu
  return Math.max(3, Math.round((km / 18) * 60 + 3));
}

function enrichRequest(reqObj, viewer = null) {
  const inst = db.data.users.find((u) => u.id === reqObj.institutionId);
  const vol = reqObj.volunteerId
    ? db.data.users.find((u) => u.id === reqObj.volunteerId)
    : null;
  const msgCount = db.data.messages.filter((m) => m.requestId === reqObj.id).length;
  const cat = CATEGORIES.find((c) => c.id === reqObj.category) || CATEGORIES[0];

  let distanceKm = null;
  if (viewer && viewer.role === 'volunteer' && viewer.location && reqObj.location) {
    distanceKm = haversineKm(viewer.location, reqObj.location);
  } else if (vol && (reqObj.volunteerLocation || vol.location) && reqObj.location) {
    distanceKm = haversineKm(reqObj.volunteerLocation || vol.location, reqObj.location);
  }

  const hidePrivateDetails =
    inst &&
    inst.role === 'resident' &&
    viewer &&
    viewer.role === 'volunteer' &&
    reqObj.volunteerId !== viewer.id;

  return {
    ...reqObj,
    address: hidePrivateDetails
      ? `Dzielnica ${reqObj.district} (dokładny adres po przyjęciu)`
      : reqObj.address,
    categoryMeta: cat,
    distanceKm,
    estimatedEta: reqObj.etaMinutes ?? estimateEtaMinutes(distanceKm),
    messagesCount: msgCount,
    institution: inst
      ? {
          id: inst.id,
          role: inst.role,
          isResident: inst.role === 'resident',
          name: inst.name,
          institutionType: inst.role === 'resident' ? 'Osoba prywatna' : inst.institutionType,
          contactPerson: inst.contactPerson || inst.name,
          phone: hidePrivateDetails ? 'Widoczny po przyjęciu zlecenia' : inst.phone,
          address: hidePrivateDetails ? `Dzielnica ${reqObj.district}` : inst.address,
          district: inst.district,
          rating: inst.rating,
          ratingsCount: inst.ratingsCount,
          verified: inst.verified,
          avatarColor: inst.avatarColor,
        }
      : null,
    volunteer: vol
      ? {
          id: vol.id,
          name: vol.name,
          phone: vol.phone,
          district: vol.district,
          rating: vol.rating,
          ratingsCount: vol.ratingsCount,
          completedMissions: vol.completedMissions,
          totalHours: vol.totalHours,
          badges: vol.badges || [],
          verified: vol.verified,
          avatarColor: vol.avatarColor,
          location: reqObj.volunteerLocation || vol.location,
        }
      : null,
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return Promise.resolve(req.body.trim() ? JSON.parse(req.body) : {});
      } catch {
        return Promise.reject(new Error('Nieprawidłowy format JSON'));
      }
    }
    return Promise.resolve(req.body || {});
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Zbyt duży rozmiar żądania'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Nieprawidłowy format JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getCurrentUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  const user = db.getUserBySession(token);
  if (user && user.blocked) {
    db.deleteSession(token);
    return null;
  }
  return user;
}

function recalculateUserRating(userId) {
  const user = db.data.users.find((u) => u.id === userId);
  if (!user) return;
  const scores = [];
  for (const r of db.data.requests) {
    if (user.role === 'volunteer' && r.volunteerId === userId && r.ratingByInstitution) {
      scores.push(r.ratingByInstitution.stars);
    }
    if ((user.role === 'institution' || user.role === 'resident') && r.institutionId === userId && r.ratingByVolunteer) {
      scores.push(r.ratingByVolunteer.stars);
    }
  }
  if (scores.length > 0) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    user.rating = Math.round(avg * 100) / 100;
    user.ratingsCount = Math.max(user.ratingsCount || 0, scores.length);
  }
}

function awardVolunteerHours(targetReq, nowIso) {
  targetReq.status = 'zakonczone';
  targetReq.completedAt = nowIso;
  targetReq.startedAt = targetReq.startedAt || nowIso;
  targetReq.etaMinutes = 0;
  targetReq.updatedAt = nowIso;
  const vol = db.data.users.find((u) => u.id === targetReq.volunteerId);
  if (vol) {
    vol.completedMissions = (vol.completedMissions || 0) + 1;
    vol.totalHours = Math.round(((vol.totalHours || 0) + (targetReq.estimatedHours || 1)) * 10) / 10;
    vol.points = (vol.points || 0) + Math.round((targetReq.estimatedHours || 1) * 50);
    vol.badges = vol.badges || [];
    if (targetReq.category === 'biblioteka' && !vol.badges.includes('Przyjaciel Bibliotek')) {
      vol.badges.push('Przyjaciel Bibliotek');
    }
    if (vol.completedMissions >= 1 && !vol.badges.includes('Pierwsza Misja')) {
      vol.badges.push('Pierwsza Misja');
    }
    if (vol.totalHours >= 45 && !vol.badges.includes('Złote Serce 45h+')) {
      vol.badges.push('Złote Serce 45h+');
    }
  }
}

async function issueOtpForUser(user, targetEmail, purpose) {
  db.data.otpCodes = (db.data.otpCodes || []).filter(
    (o) => !(o.userId === user.id && o.purpose === purpose)
  );
  const code = generateOtpCode();
  db.data.otpCodes.push({
    id: db.newId('otp'),
    userId: user.id,
    channel: 'email',
    target: targetEmail,
    purpose,
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });
  db.save();
  return sendOtp(targetEmail, code);
}

async function handleApi(req, res, urlObj, broadcast) {
  const method = req.method.toUpperCase();
  const pathname = urlObj.pathname;
  const user = getCurrentUser(req);

  try {
    // 1. META & PUBLIC STATS
    if (method === 'GET' && pathname === '/api/meta') {
      const volunteers = db.data.users.filter((u) => u.role === 'volunteer' && !u.blocked);
      const institutions = db.data.users.filter((u) => u.role === 'institution' && !u.blocked);
      const completed = db.data.requests.filter((r) => r.status === 'zakonczone');
      const openReqs = db.data.requests.filter((r) => r.status === 'oczekujace');
      const totalHours = volunteers.reduce((sum, v) => sum + (v.totalHours || 0), 0);

      return sendJson(res, 200, {
        categories: CATEGORIES,
        institutionTypes: INSTITUTION_TYPES,
        districts: DISTRICTS,
        stats: {
          volunteersCount: volunteers.length,
          onlineVolunteersCount: volunteers.filter((v) => v.online).length,
          institutionsCount: institutions.filter((i) => i.verified).length,
          openRequestsCount: openReqs.length,
          completedMissionsCount: completed.length + 24,
          totalHours: Math.round(totalHours * 10) / 10,
        },
        previewRequests: openReqs.slice(0, 15).map((r) => enrichRequest(r)),
      });
    }

    // 2. AUTH: ME
    if (method === 'GET' && pathname === '/api/auth/me') {
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    // 3. AUTH: REGISTER
    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const role = ['institution', 'resident'].includes(body.role) ? body.role : 'volunteer';
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const name = String(body.name || '').trim();
      const rawPhone = String(body.phone || '').trim();
      const districtName = String(body.district || 'Śródmieście').trim();

      if (!name || name.length < 2) {
        return sendJson(res, 400, { error: 'Podaj imię i nazwisko lub nazwę instytucji (min. 2 znaki).' });
      }
      if (!email || !email.includes('@')) {
        return sendJson(res, 400, { error: 'Podaj poprawny adres e-mail.' });
      }
      if (db.data.users.some((u) => u.email && u.email.toLowerCase() === email)) {
        return sendJson(res, 409, { error: 'Konto z tym adresem e-mail już istnieje.' });
      }

      if (role === 'resident') {
        if (password && password.length < 6) {
          return sendJson(res, 400, { error: 'Hasło musi mieć co najmniej 6 znaków (lub zostaw puste, aby logować się kodem na e-mail).' });
        }
      } else if (password.length < 6) {
        return sendJson(res, 400, { error: 'Hasło musi mieć co najmniej 6 znaków.' });
      }

      const districtObj = DISTRICTS.find((d) => d.name === districtName) || DISTRICTS[0];
      const jitterLat = (Math.random() - 0.5) * 0.012;
      const jitterLng = (Math.random() - 0.5) * 0.018;
      const location = body.location && body.location.lat && body.location.lng
        ? { lat: Number(body.location.lat), lng: Number(body.location.lng) }
        : { lat: +(districtObj.lat + jitterLat).toFixed(5), lng: +(districtObj.lng + jitterLng).toFixed(5) };

      const colors = ['#059669', '#2563EB', '#7C3AED', '#0891B2', '#D97706', '#4F46E5'];
      const avatarColor = colors[Math.floor(Math.random() * colors.length)];

      if (role === 'resident') {
        const effectivePassword = password || generateOtpCode() + generateOtpCode();
        const residentUser = {
          id: db.newId('usr_res'),
          role: 'resident',
          name,
          email,
          passwordHash: hashPassword(effectivePassword),
          phone: rawPhone || '',
          address: String(body.address || `Warszawa (${districtObj.name})`).trim(),
          district: districtObj.name,
          location,
          bio: String(body.bio || 'Mieszkaniec korzystający ze wsparcia wolontariuszy WolontarJuż.').trim(),
          rating: 5.0,
          ratingsCount: 0,
          verified: false,
          otpVerified: false,
          verificationChannel: 'email',
          verificationStatus: 'pending_otp',
          blocked: false,
          avatarColor,
          createdAt: new Date().toISOString(),
        };
        db.data.users.push(residentUser);
        const otpRes = await issueOtpForUser(residentUser, email, 'register');
        db.addAuditLog(
          residentUser,
          'Rejestracja mieszkańca (oczekuje na kod)',
          `Wysłano kod weryfikacyjny na e-mail dla ${residentUser.name}.`
        );
        return sendJson(res, 201, {
          requiresOtp: true,
          pendingUserId: residentUser.id,
          channel: 'email',
          target: email,
          delivered: otpRes.delivered,
          demoCode: otpRes.demoCode,
        });
      }

      const newUser =
        role === 'volunteer'
          ? {
              id: db.newId('usr_vol'),
              role: 'volunteer',
              name,
              email,
              passwordHash: hashPassword(password),
              phone: rawPhone || '+48 600 000 000',
              district: districtObj.name,
              bio: String(body.bio || 'Nowy wolontariusz gotowy do niesienia pomocy w Warszawie.').trim(),
              skills: Array.isArray(body.skills) && body.skills.length ? body.skills : ['biblioteka', 'seniorzy'],
              online: true,
              location,
              rating: 5.0,
              ratingsCount: 0,
              completedMissions: 0,
              totalHours: 0,
              points: 50,
              badges: ['Nowy Wolontariusz'],
              verified: true,
              verificationStatus: 'approved',
              blocked: false,
              avatarColor,
              createdAt: new Date().toISOString(),
            }
          : {
              id: db.newId('usr_inst'),
              role: 'institution',
              name,
              institutionType: String(body.institutionType || INSTITUTION_TYPES[0]),
              nip: String(body.nip || '').trim() || 'W trakcie uzupełniania',
              contactPerson: String(body.contactPerson || name).trim(),
              email,
              passwordHash: hashPassword(password),
              phone: rawPhone || '+48 22 000 00 00',
              address: String(body.address || `ul. Przykładowa 1, Warszawa (${districtObj.name})`).trim(),
              district: districtObj.name,
              location,
              bio: String(body.bio || 'Instytucja zarejestrowana w systemie WolontarJuż.').trim(),
              openingHours: String(body.openingHours || 'Pon–Pt 9:00–17:00').trim(),
              rating: 0,
              ratingsCount: 0,
              verified: false,
              verificationStatus: 'pending',
              blocked: false,
              avatarColor,
              createdAt: new Date().toISOString(),
            };

      db.data.users.push(newUser);
      const token = generateToken();
      db.createSession(newUser.id, token);
      db.addAuditLog(
        newUser,
        role === 'institution' ? 'Rejestracja instytucji' : 'Rejestracja wolontariusza',
        role === 'institution'
          ? `Nowa instytucja „${newUser.name}” (${newUser.institutionType}) oczekuje na weryfikację.`
          : `Dołączył nowy wolontariusz: ${newUser.name} (${newUser.district}).`
      );
      setSessionCookie(res, token);
      broadcast('user_registered', { role, name: newUser.name });
      return sendJson(res, 201, { user: sanitizeUser(newUser) });
    }

    // 3b. AUTH: VERIFY OTP (rejestracja lub logowanie kodem)
    if (method === 'POST' && pathname === '/api/auth/verify-otp') {
      const body = await readJsonBody(req);
      const pendingUserId = String(body.pendingUserId || '').trim();
      const code = String(body.code || '').trim();
      const purpose = body.purpose === 'login' ? 'login' : 'register';

      if (!code || code.length !== 6) {
        return sendJson(res, 400, { error: 'Wpisz 6-cyfrowy kod weryfikacyjny.' });
      }

      const otpList = db.data.otpCodes || [];
      const idx = otpList.findIndex((o) => o.userId === pendingUserId && o.purpose === purpose);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Kod wygasł lub nie istnieje. Wyślij nowy kod.' });
      }
      const otpRecord = otpList[idx];
      if (otpRecord.expiresAt < Date.now()) {
        otpList.splice(idx, 1);
        db.save();
        return sendJson(res, 400, { error: 'Kod wygasł. Kliknij „Wyślij kod ponownie”.' });
      }
      if (otpRecord.code !== code) {
        otpRecord.attempts = (otpRecord.attempts || 0) + 1;
        if (otpRecord.attempts >= 5) {
          otpList.splice(idx, 1);
          db.save();
          return sendJson(res, 400, { error: 'Za dużo błędnych prób. Wyślij nowy kod.' });
        }
        db.save();
        return sendJson(res, 400, { error: `Nieprawidłowy kod (pozostało prób: ${5 - otpRecord.attempts}).` });
      }

      const found = db.data.users.find((u) => u.id === pendingUserId);
      if (!found) {
        return sendJson(res, 404, { error: 'Nie znaleziono konta użytkownika.' });
      }

      otpList.splice(idx, 1);
      found.otpVerified = true;
      found.verified = true;
      found.verificationStatus = 'approved';

      const token = generateToken();
      db.createSession(found.id, token);
      db.addAuditLog(
        found,
        purpose === 'register' ? 'Potwierdzono konto kodem' : 'Logowanie kodem jednorazowym',
        `${found.name} potwierdził(a) tożsamość (${otpRecord.channel}).`
      );
      setSessionCookie(res, token);
      if (purpose === 'register') {
        broadcast('user_registered', { role: found.role, name: found.name });
      }
      return sendJson(res, 200, { user: sanitizeUser(found) });
    }

    // 3c. AUTH: REQUEST LOGIN OTP (logowanie kodem na e-mail)
    if (method === 'POST' && pathname === '/api/auth/request-login-otp') {
      const body = await readJsonBody(req);
      const emailLower = String(body.identifier || '').trim().toLowerCase();

      if (!emailLower || !emailLower.includes('@')) {
        return sendJson(res, 400, { error: 'Podaj poprawny adres e-mail.' });
      }
      const found = db.data.users.find((u) => u.email && u.email.toLowerCase() === emailLower);

      if (!found) {
        return sendJson(res, 404, { error: 'Nie znaleziono konta z tym adresem e-mail.' });
      }
      if (found.blocked) {
        return sendJson(res, 403, { error: 'To konto zostało zablokowane przez administratora.' });
      }

      const otpRes = await issueOtpForUser(found, emailLower, 'login');
      return sendJson(res, 200, {
        requiresOtp: true,
        pendingUserId: found.id,
        channel: 'email',
        target: emailLower,
        delivered: otpRes.delivered,
        demoCode: otpRes.demoCode,
      });
    }

    // 3d. AUTH: RESEND OTP
    if (method === 'POST' && pathname === '/api/auth/resend-otp') {
      const body = await readJsonBody(req);
      const pendingUserId = String(body.pendingUserId || '').trim();
      const purpose = ['login', 'reset_password'].includes(body.purpose) ? body.purpose : 'register';
      const found = db.data.users.find((u) => u.id === pendingUserId);
      if (!found) {
        return sendJson(res, 404, { error: 'Nie znaleziono konta.' });
      }
      const otpRes = await issueOtpForUser(found, found.email, purpose);
      return sendJson(res, 200, { ok: true, delivered: otpRes.delivered, demoCode: otpRes.demoCode });
    }

    // 3e. AUTH: REQUEST PASSWORD RESET (kod na e-mail)
    if (method === 'POST' && pathname === '/api/auth/request-password-reset') {
      const body = await readJsonBody(req);
      const emailLower = String(body.email || '').trim().toLowerCase();
      if (!emailLower || !emailLower.includes('@')) {
        return sendJson(res, 400, { error: 'Podaj poprawny adres e-mail.' });
      }
      const found = db.data.users.find((u) => u.email && u.email.toLowerCase() === emailLower);
      if (!found) {
        return sendJson(res, 404, { error: 'Nie znaleziono konta z takim adresem e-mail.' });
      }
      if (found.blocked) {
        return sendJson(res, 403, { error: 'To konto jest zablokowane.' });
      }
      const otpRes = await issueOtpForUser(found, emailLower, 'reset_password');
      return sendJson(res, 200, {
        ok: true,
        pendingUserId: found.id,
        target: emailLower,
        delivered: otpRes.delivered,
        demoCode: otpRes.demoCode,
      });
    }

    // 3f. AUTH: RESET PASSWORD WITH CODE
    if (method === 'POST' && pathname === '/api/auth/reset-password') {
      const body = await readJsonBody(req);
      const pendingUserId = String(body.pendingUserId || '').trim();
      const code = String(body.code || '').trim();
      const newPassword = String(body.newPassword || '');

      if (!code || code.length !== 6) {
        return sendJson(res, 400, { error: 'Wpisz 6-cyfrowy kod z wiadomości e-mail.' });
      }
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: 'Nowe hasło musi mieć co najmniej 6 znaków.' });
      }

      const otpList = db.data.otpCodes || [];
      const idx = otpList.findIndex((o) => o.userId === pendingUserId && o.purpose === 'reset_password');
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Kod wygasł lub nie istnieje. Wyślij nowy kod.' });
      }
      const otpRecord = otpList[idx];
      if (otpRecord.expiresAt < Date.now()) {
        otpList.splice(idx, 1);
        db.save();
        return sendJson(res, 400, { error: 'Kod wygasł. Wyślij kod ponownie.' });
      }
      if (otpRecord.code !== code) {
        otpRecord.attempts = (otpRecord.attempts || 0) + 1;
        if (otpRecord.attempts >= 5) {
          otpList.splice(idx, 1);
          db.save();
          return sendJson(res, 400, { error: 'Za dużo błędnych prób. Wyślij nowy kod.' });
        }
        db.save();
        return sendJson(res, 400, { error: `Nieprawidłowy kod (pozostało prób: ${5 - otpRecord.attempts}).` });
      }

      const found = db.data.users.find((u) => u.id === pendingUserId);
      if (!found) {
        return sendJson(res, 404, { error: 'Nie znaleziono konta użytkownika.' });
      }

      otpList.splice(idx, 1);
      found.passwordHash = hashPassword(newPassword);
      found.otpVerified = true;

      const token = generateToken();
      db.createSession(found.id, token);
      db.addAuditLog(found, 'Zresetowano hasło', `Użytkownik ${found.name} ustawił nowe hasło kodem e-mail.`);
      setSessionCookie(res, token);
      return sendJson(res, 200, { user: sanitizeUser(found) });
    }

    // 4. AUTH: LOGIN
    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      const found = db.data.users.find((u) => u.email.toLowerCase() === email);
      if (!found || !verifyPassword(password, found.passwordHash)) {
        return sendJson(res, 401, { error: 'Nieprawidłowy adres e-mail lub hasło.' });
      }
      if (found.blocked) {
        return sendJson(res, 403, { error: 'Twoje konto zostało zablokowane przez administratora.' });
      }

      const token = generateToken();
      db.createSession(found.id, token);
      setSessionCookie(res, token);
      return sendJson(res, 200, { user: sanitizeUser(found) });
    }

    // 5. AUTH: QUICK TEST LOGIN (tymczasowe przyciski testowe)
    if (method === 'POST' && pathname === '/api/auth/quick-login') {
      const body = await readJsonBody(req);
      const roleMap = {
        admin: 'usr_admin',
        volunteer: 'usr_vol_1',
        institution: 'usr_inst_1',
        resident: 'usr_res_1',
      };
      const targetId = roleMap[body.role];
      if (!targetId) {
        return sendJson(res, 400, { error: 'Nieznana rola testowa.' });
      }
      const found = db.data.users.find((u) => u.id === targetId);
      if (!found) {
        return sendJson(res, 404, { error: 'Konto testowe nie istnieje. Zresetuj dane demo.' });
      }
      found.blocked = false;
      const token = generateToken();
      db.createSession(found.id, token);
      setSessionCookie(res, token);
      return sendJson(res, 200, { user: sanitizeUser(found) });
    }

    // 6. AUTH: LOGOUT
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const cookies = parseCookies(req);
      db.deleteSession(cookies[SESSION_COOKIE]);
      clearSessionCookie(res);
      return sendJson(res, 200, { ok: true });
    }

    // Wymagane zalogowanie poniżej
    if (!user) {
      return sendJson(res, 401, { error: 'Wymagane zalogowanie.' });
    }

    // 7. PROFILE UPDATE
    if (method === 'PATCH' && pathname === '/api/profile') {
      const body = await readJsonBody(req);
      const allowed = ['name', 'phone', 'district', 'bio', 'address', 'openingHours', 'contactPerson', 'institutionType', 'nip'];
      for (const field of allowed) {
        if (typeof body[field] === 'string' && body[field].trim()) {
          user[field] = body[field].trim();
        }
      }
      if (Array.isArray(body.skills) && user.role === 'volunteer') {
        user.skills = body.skills;
      }
      if (body.location && typeof body.location.lat === 'number' && typeof body.location.lng === 'number') {
        user.location = { lat: body.location.lat, lng: body.location.lng };
      }
      db.save();
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    // 7b. CHANGE PASSWORD (zalogowany użytkownik)
    if (method === 'POST' && pathname === '/api/auth/change-password') {
      const body = await readJsonBody(req);
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: 'Nowe hasło musi mieć co najmniej 6 znaków.' });
      }
      user.passwordHash = hashPassword(newPassword);
      db.addAuditLog(user, 'Zmieniono hasło', `Użytkownik ${user.name} zmienił hasło w ustawieniach.`);
      return sendJson(res, 200, { ok: true });
    }

    // 7c. PERMANENT ACCOUNT DELETION (zalogowany użytkownik)
    if (method === 'DELETE' && pathname === '/api/account') {
      if (['usr_admin', 'usr_vol_1', 'usr_inst_1', 'usr_res_1'].includes(user.id)) {
        return sendJson(res, 400, {
          error: 'To konto demonstracyjne jest chronione przed usunięciem. Załóż nowe konto, aby przetestować trwałe usunięcie.',
        });
      }
      // Zwolnij przyjęte misje wolontariusza lub anuluj otwarte zgłoszenia twórcy
      for (const r of db.data.requests) {
        if (r.volunteerId === user.id && ['przyjete', 'w_drodze', 'na_miejscu'].includes(r.status)) {
          r.status = 'oczekujace';
          r.volunteerId = null;
          r.volunteerLocation = null;
          r.etaMinutes = null;
        }
        if (r.institutionId === user.id && ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu', 'do_potwierdzenia', 'sporne'].includes(r.status)) {
          r.status = 'anulowane';
        }
      }
      // Usuń sesje użytkownika
      for (const [tok, sess] of Object.entries(db.data.sessions || {})) {
        if (sess && sess.userId === user.id) {
          delete db.data.sessions[tok];
        }
      }
      const idx = db.data.users.findIndex((u) => u.id === user.id);
      if (idx !== -1) db.data.users.splice(idx, 1);
      db.addAuditLog({ name: user.name, role: user.role }, 'Trwale usunięto konto', `Użytkownik ${user.name} usunął własne konto.`);
      clearSessionCookie(res);
      broadcast('admin_updated', { deletedUserId: user.id });
      return sendJson(res, 200, { ok: true });
    }

    // 7d. REPORT PROBLEM TO ADMIN
    if (method === 'POST' && pathname === '/api/problems') {
      const body = await readJsonBody(req);
      const description = String(body.description || '').trim();
      const requestId = body.requestId ? String(body.requestId).trim() : null;
      const subject = String(body.subject || (requestId ? 'Problem ze zleceniem' : 'Problem z aplikacją')).trim();

      if (description.length < 3) {
        return sendJson(res, 400, { error: 'Opisz krótko problem (min. 3 znaki).' });
      }

      db.data.problems = db.data.problems || [];
      const prob = {
        id: db.newId('prb'),
        type: requestId ? 'problem_zadanie' : 'ogolne',
        subject,
        description: description.slice(0, 2000),
        requestId,
        authorId: user.id,
        authorName: user.name,
        authorRole: user.role,
        status: 'otwarty',
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      db.data.problems.unshift(prob);
      db.addAuditLog(user, 'Zgłoszono problem', `${subject}: ${description.slice(0, 90)}`);
      broadcast('problem_created', { problem: prob });
      return sendJson(res, 201, { problem: prob });
    }

    // 8. VOLUNTEER ONLINE/OFFLINE STATUS
    if (method === 'PATCH' && pathname === '/api/volunteer/status') {
      if (user.role !== 'volunteer') {
        return sendJson(res, 403, { error: 'Tylko dla wolontariuszy.' });
      }
      const body = await readJsonBody(req);
      if (typeof body.online === 'boolean') {
        user.online = body.online;
      }
      if (body.location && typeof body.location.lat === 'number' && typeof body.location.lng === 'number') {
        user.location = { lat: body.location.lat, lng: body.location.lng };
      }
      db.save();
      broadcast('volunteer_status', { userId: user.id, online: user.online });
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    // 9. REQUESTS LIST
    if (method === 'GET' && pathname === '/api/requests') {
      let list = db.data.requests;
      if (user.role === 'institution' || user.role === 'resident') {
        list = list.filter((r) => r.institutionId === user.id);
      } else if (user.role === 'volunteer') {
        // Wolontariusz widzi wszystkie otwarte oraz swoje (aktywne i zakończone)
        list = list.filter((r) => r.status === 'oczekujace' || r.volunteerId === user.id);
      }
      const enriched = list
        .map((r) => enrichRequest(r, user))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      return sendJson(res, 200, { requests: enriched });
    }

    // 10. CREATE REQUEST (INSTITUTION OR RESIDENT)
    if (method === 'POST' && pathname === '/api/requests') {
      if (user.role !== 'institution' && user.role !== 'resident') {
        return sendJson(res, 403, { error: 'Tylko instytucje i mieszkańcy mogą zgłaszać zapotrzebowanie na pomoc.' });
      }
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const category = CATEGORIES.some((c) => c.id === body.category) ? body.category : 'biblioteka';
      const urgency = ['pilne', 'dzisiaj', 'zaplanowane'].includes(body.urgency) ? body.urgency : 'dzisiaj';
      const estimatedHours = Math.max(0.5, Math.min(12, Number(body.estimatedHours) || 2));
      const volunteersNeeded = Math.max(1, Math.min(10, parseInt(body.volunteersNeeded, 10) || 1));

      if (title.length < 5) {
        return sendJson(res, 400, { error: 'Tytuł zlecenia musi mieć co najmniej 5 znaków.' });
      }
      if (description.length < 10) {
        return sendJson(res, 400, { error: 'Opisz krótko, jakiej pomocy potrzebujesz (min. 10 znaków).' });
      }

      const district = String(body.district || user.district || 'Śródmieście');
      const districtObj = DISTRICTS.find((d) => d.name === district) || DISTRICTS[0];
      const location =
        body.location && typeof body.location.lat === 'number' && typeof body.location.lng === 'number'
          ? { lat: body.location.lat, lng: body.location.lng }
          : user.location || { lat: districtObj.lat, lng: districtObj.lng };

      const skillsRequired = Array.isArray(body.skillsRequired)
        ? body.skillsRequired.map((s) => String(s).trim()).filter(Boolean)
        : String(body.skillsRequired || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const nowIso = new Date().toISOString();
      const newReq = {
        id: db.newId('req'),
        institutionId: user.id,
        volunteerId: null,
        title,
        description,
        category,
        urgency,
        estimatedHours,
        volunteersNeeded,
        skillsRequired,
        address: String(body.address || user.address || 'Warszawa').trim(),
        district,
        location,
        status: 'oczekujace',
        etaMinutes: null,
        volunteerLocation: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        startedAt: null,
        completedAt: null,
        ratingByInstitution: null,
        ratingByVolunteer: null,
      };

      db.data.requests.unshift(newReq);
      db.addAuditLog(user, 'Nowe zlecenie pomocy', `Dodano zlecenie „${title}” (${urgency}).`);
      const enriched = enrichRequest(newReq, user);
      broadcast('request_created', { request: enriched });
      return sendJson(res, 201, { request: enriched });
    }

    // Match /api/requests/:id/...
    const reqMatch = pathname.match(/^\/api\/requests\/([^/]+)(?:\/([^/]+))?$/);
    if (reqMatch) {
      const reqId = reqMatch[1];
      const action = reqMatch[2] || '';
      const targetReq = db.data.requests.find((r) => r.id === reqId);
      if (!targetReq) {
        return sendJson(res, 404, { error: 'Nie znaleziono zlecenia.' });
      }

      // ACCEPT REQUEST (VOLUNTEER)
      if (method === 'POST' && action === 'accept') {
        if (user.role !== 'volunteer') {
          return sendJson(res, 403, { error: 'Tylko wolontariusz może przyjąć zlecenie.' });
        }
        if (targetReq.status !== 'oczekujace') {
          return sendJson(res, 409, { error: 'To zlecenie zostało już przyjęte lub zamknięte.' });
        }
        // Sprawdź, czy wolontariusz nie ma już innej aktywnej misji
        const hasActive = db.data.requests.some(
          (r) => r.volunteerId === user.id && ['przyjete', 'w_drodze', 'na_miejscu'].includes(r.status)
        );
        if (hasActive) {
          return sendJson(res, 409, { error: 'Masz już aktywną misję. Zakończ ją przed przyjęciem kolejnej.' });
        }

        const km = haversineKm(user.location, targetReq.location);
        targetReq.volunteerId = user.id;
        targetReq.status = 'przyjete';
        targetReq.volunteerLocation = { ...user.location };
        targetReq.etaMinutes = estimateEtaMinutes(km);
        targetReq.updatedAt = new Date().toISOString();
        user.online = true;

        db.data.messages.push({
          id: db.newId('msg'),
          requestId: targetReq.id,
          senderId: user.id,
          senderName: user.name,
          senderRole: 'volunteer',
          text: `Cześć! Przyjąłem/am zgłoszenie „${targetReq.title}”. Szacowany czas dojazdu: ok. ${targetReq.etaMinutes} min.`,
          createdAt: new Date().toISOString(),
        });

        db.addAuditLog(user, 'Przyjęto zlecenie', `${user.name} przyjął zlecenie „${targetReq.title}”.`);
        const enriched = enrichRequest(targetReq, user);
        broadcast('request_updated', { request: enriched });
        return sendJson(res, 200, { request: enriched });
      }

      // CHANGE STATUS
      if (method === 'POST' && action === 'status') {
        const body = await readJsonBody(req);
        const nextStatus = String(body.status || '');
        const validStatuses = ['w_drodze', 'na_miejscu', 'do_potwierdzenia', 'zakonczone', 'anulowane', 'oczekujace', 'sporne'];
        if (!validStatuses.includes(nextStatus)) {
          return sendJson(res, 400, { error: 'Nieprawidłowy status zlecenia.' });
        }

        const isOwnerVol = user.role === 'volunteer' && targetReq.volunteerId === user.id;
        const isOwnerInst = (user.role === 'institution' || user.role === 'resident') && targetReq.institutionId === user.id;
        const isAdmin = user.role === 'admin';

        if (!isOwnerVol && !isOwnerInst && !isAdmin) {
          return sendJson(res, 403, { error: 'Brak uprawnień do zmiany statusu tego zlecenia.' });
        }

        const nowIso = new Date().toISOString();

        if (nextStatus === 'oczekujace' && isOwnerVol) {
          targetReq.status = 'oczekujace';
          targetReq.volunteerId = null;
          targetReq.volunteerLocation = null;
          targetReq.etaMinutes = null;
          targetReq.updatedAt = nowIso;
          db.addAuditLog(user, 'Rezygnacja ze zlecenia', `${user.name} zwolnił zlecenie „${targetReq.title}”.`);
        } else if (nextStatus === 'w_drodze') {
          targetReq.status = 'w_drodze';
          targetReq.updatedAt = nowIso;
          const vol = db.data.users.find((u) => u.id === targetReq.volunteerId);
          if (vol && vol.location) {
            targetReq.volunteerLocation = {
              lat: +(vol.location.lat + (targetReq.location.lat - vol.location.lat) * 0.25).toFixed(5),
              lng: +(vol.location.lng + (targetReq.location.lng - vol.location.lng) * 0.25).toFixed(5),
            };
            targetReq.etaMinutes = Math.max(2, estimateEtaMinutes(haversineKm(targetReq.volunteerLocation, targetReq.location)));
          }
          db.addAuditLog(user, 'W drodze na misję', `Rozpoczęto dojazd do „${targetReq.title}”.`);
        } else if (nextStatus === 'na_miejscu') {
          targetReq.status = 'na_miejscu';
          targetReq.startedAt = targetReq.startedAt || nowIso;
          targetReq.volunteerLocation = { ...targetReq.location };
          targetReq.etaMinutes = 0;
          targetReq.updatedAt = nowIso;
          db.addAuditLog(user, 'Dotarto na miejsce', `Wolontariusz rozpoczął pomoc przy „${targetReq.title}”.`);
        } else if (nextStatus === 'do_potwierdzenia') {
          targetReq.status = 'do_potwierdzenia';
          targetReq.volunteerReportedDoneAt = nowIso;
          targetReq.startedAt = targetReq.startedAt || nowIso;
          targetReq.etaMinutes = 0;
          targetReq.updatedAt = nowIso;
          db.addAuditLog(user, 'Zgłoszono wykonanie pracy', `${user.name} oznaczył zlecenie „${targetReq.title}” jako wykonane — czeka na potwierdzenie.`);
        } else if (nextStatus === 'zakonczone') {
          if (isOwnerVol) {
            return sendJson(res, 403, { error: 'Zakończenie zlecenia musi potwierdzić instytucja lub zgłaszający.' });
          }
          if (targetReq.status !== 'zakonczone') {
            awardVolunteerHours(targetReq, nowIso);
            db.addAuditLog(user, 'Zakończono misję', `Zlecenie „${targetReq.title}” zostało pomyślnie zrealizowane (+${targetReq.estimatedHours}h).`);
          }
        } else if (nextStatus === 'anulowane') {
          targetReq.status = 'anulowane';
          targetReq.updatedAt = nowIso;
          db.addAuditLog(user, 'Anulowano zlecenie', `Zlecenie „${targetReq.title}” zostało anulowane.`);
        } else if (nextStatus === 'sporne') {
          targetReq.status = 'sporne';
          targetReq.updatedAt = nowIso;
        }

        db.save();
        const enriched = enrichRequest(targetReq, user);
        broadcast('request_updated', { request: enriched });
        return sendJson(res, 200, { request: enriched });
      }

      // CONFIRM COMPLETION BY INSTITUTION / RESIDENT (TAK | UWAGI | NIE)
      if (method === 'POST' && action === 'confirm') {
        const isOwnerInst = (user.role === 'institution' || user.role === 'resident') && targetReq.institutionId === user.id;
        const isAdmin = user.role === 'admin';
        if (!isOwnerInst && !isAdmin) {
          return sendJson(res, 403, { error: 'Tylko zgłaszający lub administrator może potwierdzić wykonanie zlecenia.' });
        }

        const body = await readJsonBody(req);
        const decision = ['tak', 'uwagi', 'nie'].includes(body.decision) ? body.decision : null;
        const note = String(body.note || '').trim();
        if (!decision) {
          return sendJson(res, 400, { error: 'Wybierz jedną z opcji: TAK, NIE lub TAK, ALE MAM UWAGI.' });
        }
        if ((decision === 'nie' || decision === 'uwagi') && note.length < 3) {
          return sendJson(res, 400, { error: 'Wpisz wyjaśnienie lub treść uwag (min. 3 znaki).' });
        }

        const nowIso = new Date().toISOString();
        targetReq.confirmation = {
          decision,
          note: note.slice(0, 1500),
          confirmedBy: user.name,
          confirmedAt: nowIso,
        };

        db.data.problems = db.data.problems || [];

        if (decision === 'tak') {
          if (targetReq.status !== 'zakonczone') {
            awardVolunteerHours(targetReq, nowIso);
          }
          db.addAuditLog(user, 'Potwierdzono wykonanie (TAK)', `Potwierdzono zlecenie „${targetReq.title}” (+${targetReq.estimatedHours}h).`);
        } else if (decision === 'uwagi') {
          if (targetReq.status !== 'zakonczone') {
            awardVolunteerHours(targetReq, nowIso);
          }
          db.data.problems.unshift({
            id: db.newId('prb'),
            type: 'uwagi_zadanie',
            subject: 'Potwierdzono z uwagami (TAK, ALE MAM UWAGI)',
            description: note.slice(0, 1500),
            requestId: targetReq.id,
            authorId: user.id,
            authorName: user.name,
            authorRole: user.role,
            status: 'otwarty',
            createdAt: nowIso,
            resolvedAt: null,
          });
          db.addAuditLog(user, 'Potwierdzono z uwagami', `Zlecenie „${targetReq.title}” potwierdzone z uwagą: ${note.slice(0, 90)}`);
        } else if (decision === 'nie') {
          targetReq.status = 'sporne';
          targetReq.updatedAt = nowIso;
          db.data.problems.unshift({
            id: db.newId('prb'),
            type: 'odmowa_potwierdzenia',
            subject: 'Zgłoszono niewykonanie pracy (NIE)',
            description: note.slice(0, 1500),
            requestId: targetReq.id,
            authorId: user.id,
            authorName: user.name,
            authorRole: user.role,
            status: 'otwarty',
            createdAt: nowIso,
            resolvedAt: null,
          });
          db.addAuditLog(user, 'Odmowa potwierdzenia (NIE)', `Zgłoszono niewykonanie zlecenia „${targetReq.title}”: ${note.slice(0, 90)}`);
        }

        db.save();
        const enriched = enrichRequest(targetReq, user);
        broadcast('request_updated', { request: enriched });
        broadcast('problem_created', {});
        return sendJson(res, 200, { request: enriched });
      }

      // LIVE LOCATION TICK (symulacja lub realny ruch wolontariusza w drodze)
      if (method === 'POST' && action === 'location') {
        if (user.role !== 'volunteer' || targetReq.volunteerId !== user.id) {
          return sendJson(res, 403, { error: 'Brak uprawnień.' });
        }
        const body = await readJsonBody(req);
        if (body.location && typeof body.location.lat === 'number' && typeof body.location.lng === 'number') {
          targetReq.volunteerLocation = { lat: body.location.lat, lng: body.location.lng };
          user.location = { ...targetReq.volunteerLocation };
          const km = haversineKm(targetReq.volunteerLocation, targetReq.location);
          targetReq.etaMinutes = km < 0.15 ? 1 : estimateEtaMinutes(km);
          targetReq.updatedAt = new Date().toISOString();
          db.save();
          const enriched = enrichRequest(targetReq, user);
          broadcast('request_updated', { request: enriched });
          return sendJson(res, 200, { request: enriched });
        }
        return sendJson(res, 400, { error: 'Brak współrzędnych.' });
      }

      // RATE MISSION
      if (method === 'POST' && action === 'rate') {
        const body = await readJsonBody(req);
        const stars = Math.max(1, Math.min(5, parseInt(body.stars, 10) || 5));
        const comment = String(body.comment || '').trim();
        const ratingObj = { stars, comment, createdAt: new Date().toISOString() };

        if ((user.role === 'institution' || user.role === 'resident') && targetReq.institutionId === user.id) {
          targetReq.ratingByInstitution = ratingObj;
          if (targetReq.volunteerId) recalculateUserRating(targetReq.volunteerId);
        } else if (user.role === 'volunteer' && targetReq.volunteerId === user.id) {
          targetReq.ratingByVolunteer = ratingObj;
          recalculateUserRating(targetReq.institutionId);
        } else {
          return sendJson(res, 403, { error: 'Nie możesz ocenić tego zlecenia.' });
        }

        db.save();
        const enriched = enrichRequest(targetReq, user);
        broadcast('request_updated', { request: enriched });
        return sendJson(res, 200, { request: enriched });
      }

      // CHAT MESSAGES
      if (action === 'messages') {
        const canAccess =
          user.role === 'admin' ||
          targetReq.institutionId === user.id ||
          targetReq.volunteerId === user.id;
        if (!canAccess) {
          return sendJson(res, 403, { error: 'Brak dostępu do czatu tej misji.' });
        }

        if (method === 'GET') {
          const msgs = db.data.messages.filter((m) => m.requestId === targetReq.id);
          return sendJson(res, 200, { messages: msgs });
        }

        if (method === 'POST') {
          const body = await readJsonBody(req);
          const text = String(body.text || '').trim();
          if (!text) {
            return sendJson(res, 400, { error: 'Wiadomość nie może być pusta.' });
          }
          const msg = {
            id: db.newId('msg'),
            requestId: targetReq.id,
            senderId: user.id,
            senderName: user.name,
            senderRole: user.role,
            text: text.slice(0, 800),
            createdAt: new Date().toISOString(),
          };
          db.data.messages.push(msg);
          db.save();
          broadcast('message_created', { requestId: targetReq.id, message: msg });
          return sendJson(res, 201, { message: msg });
        }
      }
    }

    // 11. ADMIN ENDPOINTS
    if (pathname.startsWith('/api/admin/')) {
      if (user.role !== 'admin') {
        return sendJson(res, 403, { error: 'Dostęp tylko dla administratora.' });
      }

      if (method === 'GET' && pathname === '/api/admin/overview') {
        const users = db.data.users.map(sanitizeUser);
        const requests = db.data.requests
          .map((r) => enrichRequest(r, user))
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const categoryCounts = CATEGORIES.map((c) => ({
          id: c.id,
          label: c.label,
          icon: c.icon,
          color: c.color,
          count: db.data.requests.filter((r) => r.category === c.id).length,
        }));

        const volunteers = users.filter((u) => u.role === 'volunteer');
        const institutions = users.filter((u) => u.role === 'institution');
        const pendingInstitutions = institutions.filter((i) => i.verificationStatus === 'pending');
        const problems = (db.data.problems || []).map((p) => {
          const linked = p.requestId ? db.data.requests.find((r) => r.id === p.requestId) : null;
          return {
            ...p,
            requestTitle: linked ? linked.title : null,
          };
        });

        return sendJson(res, 200, {
          kpis: {
            totalUsers: users.length,
            volunteersCount: volunteers.length,
            onlineVolunteers: volunteers.filter((v) => v.online && !v.blocked).length,
            institutionsCount: institutions.length,
            verifiedInstitutions: institutions.filter((i) => i.verified).length,
            pendingInstitutionsCount: pendingInstitutions.length,
            openProblemsCount: problems.filter((p) => p.status === 'otwarty').length,
            activeMissions: requests.filter((r) => ['oczekujace', 'przyjete', 'w_drodze', 'na_miejscu', 'do_potwierdzenia', 'sporne'].includes(r.status)).length,
            completedMissions: requests.filter((r) => r.status === 'zakonczone').length,
            totalHours: Math.round(volunteers.reduce((s, v) => s + (v.totalHours || 0), 0) * 10) / 10,
          },
          categoryCounts,
          pendingInstitutions,
          problems,
          users,
          requests,
          auditLogs: db.data.auditLogs.slice(0, 60),
        });
      }

      const resolveProbMatch = pathname.match(/^\/api\/admin\/problems\/([^/]+)\/resolve$/);
      if (method === 'POST' && resolveProbMatch) {
        db.data.problems = db.data.problems || [];
        const targetProb = db.data.problems.find((p) => p.id === resolveProbMatch[1]);
        if (!targetProb) return sendJson(res, 404, { error: 'Nie znaleziono zgłoszenia problemu.' });
        targetProb.status = targetProb.status === 'rozwiazany' ? 'otwarty' : 'rozwiazany';
        targetProb.resolvedAt = targetProb.status === 'rozwiazany' ? new Date().toISOString() : null;
        db.addAuditLog(
          user,
          targetProb.status === 'rozwiazany' ? 'Rozwiązano zgłoszenie problemu' : 'Ponownie otwarto zgłoszenie problemu',
          `${targetProb.subject} (autor: ${targetProb.authorName})`
        );
        broadcast('admin_updated', { problemId: targetProb.id });
        return sendJson(res, 200, { problem: targetProb });
      }

      const verifyMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/verify$/);
      if (method === 'POST' && verifyMatch) {
        const target = db.data.users.find((u) => u.id === verifyMatch[1]);
        if (!target) return sendJson(res, 404, { error: 'Nie znaleziono użytkownika.' });
        const body = await readJsonBody(req);
        const decision = body.decision === 'rejected' ? 'rejected' : 'approved';
        target.verificationStatus = decision;
        target.verified = decision === 'approved';
        db.addAuditLog(
          user,
          decision === 'approved' ? 'Zatwierdzono instytucję' : 'Odrzucono weryfikację',
          `${target.name} — status weryfikacji: ${decision === 'approved' ? 'zweryfikowana' : 'odrzucona'}.`
        );
        broadcast('admin_updated', { userId: target.id });
        return sendJson(res, 200, { user: sanitizeUser(target) });
      }

      const blockMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/block$/);
      if (method === 'POST' && blockMatch) {
        const target = db.data.users.find((u) => u.id === blockMatch[1]);
        if (!target) return sendJson(res, 404, { error: 'Nie znaleziono użytkownika.' });
        if (target.role === 'admin') {
          return sendJson(res, 400, { error: 'Nie można zablokować konta administratora.' });
        }
        target.blocked = !target.blocked;
        db.addAuditLog(
          user,
          target.blocked ? 'Zablokowano konto' : 'Odblokowano konto',
          `Zmieniono status konta użytkownika ${target.name}.`
        );
        broadcast('admin_updated', { userId: target.id });
        return sendJson(res, 200, { user: sanitizeUser(target) });
      }

      const deleteMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
      if (method === 'DELETE' && deleteMatch) {
        const idx = db.data.users.findIndex((u) => u.id === deleteMatch[1]);
        if (idx === -1) return sendJson(res, 404, { error: 'Nie znaleziono użytkownika.' });
        const target = db.data.users[idx];
        if (target.role === 'admin' || ['usr_vol_1', 'usr_inst_1', 'usr_res_1'].includes(target.id)) {
          return sendJson(res, 400, { error: 'Nie można usunąć głównych kont demonstracyjnych.' });
        }
        db.data.users.splice(idx, 1);
        db.addAuditLog(user, 'Usunięto konto', `Usunięto użytkownika ${target.name} (${target.email}).`);
        broadcast('admin_updated', { deletedUserId: target.id });
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'POST' && pathname === '/api/admin/reset-demo') {
        db.resetDemo();
        // Przywróć sesję bieżącego admina
        const cookies = parseCookies(req);
        const token = cookies[SESSION_COOKIE] || generateToken();
        db.createSession('usr_admin', token);
        setSessionCookie(res, token);
        broadcast('demo_reset', {});
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { error: 'Nie znaleziono punktu końcowego API.' });
  } catch (err) {
    console.error('API error:', err);
    return sendJson(res, 500, { error: err.message || 'Wewnętrzny błąd serwera.' });
  }
}

module.exports = { handleApi };
