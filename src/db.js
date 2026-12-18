const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword, SESSION_TTL_MS } = require('./auth');

const DATA_DIR = process.env.VERCEL
  ? '/tmp/wolontarjuz-data'
  : path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'database.json');

const CATEGORIES = [
  { id: 'biblioteka', label: 'Biblioteka i Edukacja', icon: 'book-open', code: 'BIB', color: '#18181b' },
  { id: 'seniorzy', label: 'Pomoc Seniorom', icon: 'users', code: 'SEN', color: '#059669' },
  { id: 'zwierzeta', label: 'Zwierzęta i Schroniska', icon: 'heart', code: 'ZWI', color: '#d97706' },
  { id: 'kultura', label: 'Kultura i Wydarzenia', icon: 'calendar', code: 'KUL', color: '#3f3f46' },
  { id: 'logistyka', label: 'Logistyka i Transport', icon: 'truck', code: 'LOG', color: '#0284c7' },
  { id: 'cyfrowa', label: 'Pomoc Cyfrowa i IT', icon: 'terminal', code: 'IT', color: '#2563eb' },
  { id: 'ekologia', label: 'Ekologia i Zieleń', icon: 'leaf', code: 'EKO', color: '#16a34a' },
];

const INSTITUTION_TYPES = [
  'Biblioteka publiczna',
  'Dom pomocy społecznej / Dom seniora',
  'Schronisko dla zwierząt',
  'Dom kultury / Muzeum',
  'Szkoła / Przedszkole',
  'Fundacja / Stowarzyszenie (NGO)',
  'Szpital / Hospicjum',
  'Ośrodek pomocy społecznej',
];

const DISTRICTS = [
  { name: 'Śródmieście', lat: 52.2319, lng: 21.0067 },
  { name: 'Mokotów', lat: 52.1935, lng: 21.0332 },
  { name: 'Żoliborz', lat: 52.2685, lng: 20.9854 },
  { name: 'Wola', lat: 52.2368, lng: 20.9682 },
  { name: 'Praga-Północ', lat: 52.2564, lng: 21.0365 },
  { name: 'Praga-Południe', lat: 52.2321, lng: 21.0668 },
  { name: 'Ochota', lat: 52.2144, lng: 20.9781 },
  { name: 'Ursynów', lat: 52.1552, lng: 21.0398 },
  { name: 'Bielany', lat: 52.2862, lng: 20.9462 },
  { name: 'Wilanów', lat: 52.1654, lng: 21.0894 },
];

function createSeedData() {
  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;
  const day = 24 * hr;

  const users = [
    {
      id: 'usr_admin',
      role: 'admin',
      name: 'Anna Nowak (Administrator)',
      email: 'admin@wologo.pl',
      passwordHash: hashPassword('admin123'),
      phone: '+48 22 500 10 00',
      district: 'Śródmieście',
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#0F172A',
      createdAt: new Date(now - 90 * day).toISOString(),
    },
    {
      id: 'usr_vol_1',
      role: 'volunteer',
      name: 'Marek Kowalski',
      email: 'marek@wolontariusz.pl',
      passwordHash: hashPassword('wolo123'),
      phone: '+48 601 234 567',
      district: 'Śródmieście',
      bio: 'Student pedagogiki i miłośnik książek. Chętnie pomagam w bibliotekach, przy obsłudze wydarzeń oraz w kursach komputerowych dla seniorów.',
      skills: ['biblioteka', 'cyfrowa', 'seniorzy', 'kultura'],
      online: true,
      location: { lat: 52.2345, lng: 21.0125 },
      rating: 4.9,
      ratingsCount: 14,
      completedMissions: 14,
      totalHours: 42.5,
      points: 1480,
      badges: ['Przyjaciel Bibliotek', 'Błyskawiczna Pomoc', 'Mistrz Cyfrowy'],
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#059669',
      createdAt: new Date(now - 60 * day).toISOString(),
    },
    {
      id: 'usr_vol_2',
      role: 'volunteer',
      name: 'Katarzyna Wiśniewska',
      email: 'kasia@wolontariusz.pl',
      passwordHash: hashPassword('wolo123'),
      phone: '+48 602 987 654',
      district: 'Mokotów',
      bio: 'Architektka z dużym sercem do zwierząt i ekologii. Dysponuję samochodem do małego transportu darów.',
      skills: ['zwierzeta', 'logistyka', 'ekologia'],
      online: true,
      location: { lat: 52.2010, lng: 21.0280 },
      rating: 5.0,
      ratingsCount: 9,
      completedMissions: 9,
      totalHours: 28,
      points: 960,
      badges: ['Serce dla Zwierząt', 'Niezawodny Transport'],
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#0891B2',
      createdAt: new Date(now - 45 * day).toISOString(),
    },
    {
      id: 'usr_vol_3',
      role: 'volunteer',
      name: 'Piotr Zieliński',
      email: 'piotr@wolontariusz.pl',
      passwordHash: hashPassword('wolo123'),
      phone: '+48 509 112 233',
      district: 'Praga-Północ',
      bio: 'Programista po godzinach. Pomagam instytucjom z komputerami, stronami oraz przy organizacji spotkań lokalnych.',
      skills: ['cyfrowa', 'kultura', 'biblioteka'],
      online: false,
      location: { lat: 52.2540, lng: 21.0380 },
      rating: 4.8,
      ratingsCount: 6,
      completedMissions: 6,
      totalHours: 19,
      points: 640,
      badges: ['Wsparcie IT'],
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#4F46E5',
      createdAt: new Date(now - 30 * day).toISOString(),
    },
    {
      id: 'usr_res_1',
      role: 'resident',
      name: 'Zofia Kowalczyk',
      email: 'zofia@mieszkaniec.pl',
      passwordHash: hashPassword('pomoc123'),
      phone: '+48 501 222 333',
      address: 'ul. Mokotowska 48 m. 12, Warszawa',
      district: 'Śródmieście',
      location: { lat: 52.2248, lng: 21.0185 },
      bio: 'Mieszkanka Śródmieścia, czasem potrzebuję wsparcia przy większych zakupach lub sprawach urzędowych.',
      rating: 5.0,
      ratingsCount: 3,
      verified: true,
      otpVerified: true,
      verificationChannel: 'phone',
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#059669',
      createdAt: new Date(now - 25 * day).toISOString(),
    },
    {
      id: 'usr_inst_1',
      role: 'institution',
      name: 'Biblioteka Publiczna im. A. Mickiewicza',
      institutionType: 'Biblioteka publiczna',
      nip: '525-210-44-12',
      contactPerson: 'Jadwiga Kamińska',
      email: 'kontakt@biblioteka-mickiewicza.pl',
      passwordHash: hashPassword('inst123'),
      phone: '+48 22 628 41 19',
      address: 'ul. Koszykowa 26/28, Warszawa',
      district: 'Śródmieście',
      location: { lat: 52.2232, lng: 21.0118 },
      bio: 'Miejska biblioteka publiczna prowadząca czytelnię, spotkania autorskie, warsztaty cyfrowe dla seniorów i wypożyczalnię zbiorów historycznych.',
      openingHours: 'Pon–Pt 8:00–20:00, Sob 9:00–15:00',
      rating: 4.95,
      ratingsCount: 18,
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#2563EB',
      createdAt: new Date(now - 80 * day).toISOString(),
    },
    {
      id: 'usr_inst_2',
      role: 'institution',
      name: 'Dom Seniora „Złota Jesień”',
      institutionType: 'Dom pomocy społecznej / Dom seniora',
      nip: '521-334-18-90',
      contactPerson: 'Tomasz Wójcik',
      email: 'biuro@zlotajesien.waw.pl',
      passwordHash: hashPassword('inst123'),
      phone: '+48 22 844 12 30',
      address: 'ul. Puławska 118, Warszawa',
      district: 'Mokotów',
      location: { lat: 52.1965, lng: 21.0242 },
      bio: 'Ośrodek dziennego i stałego pobytu dla seniorów. Organizujemy wspólne spacery, czytanie prasy i zajęcia komputerowe.',
      openingHours: 'Codziennie 7:00–19:00',
      rating: 4.9,
      ratingsCount: 11,
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#059669',
      createdAt: new Date(now - 70 * day).toISOString(),
    },
    {
      id: 'usr_inst_3',
      role: 'institution',
      name: 'Punkt Adopcyjny „Łapa w Łapę”',
      institutionType: 'Schronisko dla zwierząt',
      nip: '527-289-01-55',
      contactPerson: 'Ewa Dąbrowska',
      email: 'pomoc@lapawlape.org.pl',
      passwordHash: hashPassword('inst123'),
      phone: '+48 22 711 90 45',
      address: 'ul. Ratuszowa 14, Warszawa',
      district: 'Praga-Północ',
      location: { lat: 52.2588, lng: 21.0315 },
      bio: 'Miejski punkt tymczasowej opieki i adopcji psów oraz kotów. Potrzebujemy wsparcia przy spacerach i transporcie karmy.',
      openingHours: 'Codziennie 9:00–18:00',
      rating: 5.0,
      ratingsCount: 15,
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#D97706',
      createdAt: new Date(now - 55 * day).toISOString(),
    },
    {
      id: 'usr_inst_4',
      role: 'institution',
      name: 'Dom Kultury „Kadr i Słowo”',
      institutionType: 'Dom kultury / Muzeum',
      nip: '526-190-77-31',
      contactPerson: 'Michał Lewandowski',
      email: 'wydarzenia@kadrislowo.pl',
      passwordHash: hashPassword('inst123'),
      phone: '+48 22 632 55 10',
      address: 'ul. Wolska 44, Warszawa',
      district: 'Wola',
      location: { lat: 52.2342, lng: 20.9718 },
      bio: 'Dzielnicowy dom kultury organizujący koncerty sąsiedzkie, wystawy fotografii i bezpłatne warsztaty dla młodzieży.',
      openingHours: 'Pon–Sob 10:00–21:00',
      rating: 4.85,
      ratingsCount: 7,
      verified: true,
      verificationStatus: 'approved',
      blocked: false,
      avatarColor: '#7C3AED',
      createdAt: new Date(now - 40 * day).toISOString(),
    },
    {
      id: 'usr_inst_5',
      role: 'institution',
      name: 'Fundacja „Sąsiedzki Stół”',
      institutionType: 'Fundacja / Stowarzyszenie (NGO)',
      nip: '525-998-12-04',
      contactPerson: 'Magdalena Krawczyk',
      email: 'kontakt@sasiedzkistol.pl',
      passwordHash: hashPassword('inst123'),
      phone: '+48 512 440 889',
      address: 'ul. Grochowska 215, Warszawa',
      district: 'Praga-Południe',
      location: { lat: 52.2442, lng: 21.0762 },
      bio: 'Jadłodzielnia i punkt wydawania ciepłych posiłków dla osób w kryzysie. Nowo zarejestrowana organizacja czekająca na weryfikację.',
      openingHours: 'Pon–Sob 8:00–17:00',
      rating: 0,
      ratingsCount: 0,
      verified: false,
      verificationStatus: 'pending',
      blocked: false,
      avatarColor: '#0891B2',
      createdAt: new Date(now - 6 * hr).toISOString(),
    },
    {
      id: 'usr_inst_6',
      role: 'institution',
      name: 'Szkoła Podstawowa nr 42 — Świetlica',
      institutionType: 'Szkoła / Przedszkole',
      nip: '524-103-55-82',
      contactPerson: 'Agnieszka Mazur',
      email: 'swietlica@sp42.edu.pl',
      passwordHash: hashPassword('inst123'),
      phone: '+48 22 839 20 11',
      address: 'ul. Słowackiego 19, Warszawa',
      district: 'Żoliborz',
      location: { lat: 52.2712, lng: 20.9808 },
      bio: 'Szkolna świetlica poszukująca wolontariuszy do pomocy w odrabianiu lekcji i prowadzeniu kółka szachowego.',
      openingHours: 'Pon–Pt 12:00–17:30',
      rating: 0,
      ratingsCount: 0,
      verified: false,
      verificationStatus: 'pending',
      blocked: false,
      avatarColor: '#16A34A',
      createdAt: new Date(now - 2 * hr).toISOString(),
    },
  ];

  const requests = [
    {
      id: 'req_101',
      institutionId: 'usr_inst_1',
      volunteerId: null,
      title: 'Pilna pomoc w rozpakowaniu i skatalogowaniu 12 kartonów nowych książek',
      description: 'Otrzymaliśmy dużą dostawę nowości wydawniczych z programu Narodowego Czytania. Potrzebujemy pomocy w rozpakowaniu, oklejeniu kodami kreskowymi i ułożeniu na regałach w dziale beletrystyki. Kawa, herbata i zaświadczenie gwarantowane!',
      category: 'biblioteka',
      urgency: 'pilne',
      estimatedHours: 2,
      volunteersNeeded: 1,
      skillsRequired: ['Dokładność', 'Podstawowa obsługa komputera'],
      address: 'ul. Koszykowa 26/28, Warszawa',
      district: 'Śródmieście',
      location: { lat: 52.2232, lng: 21.0118 },
      status: 'oczekujace',
      etaMinutes: null,
      volunteerLocation: null,
      createdAt: new Date(now - 18 * min).toISOString(),
      updatedAt: new Date(now - 18 * min).toISOString(),
      startedAt: null,
      completedAt: null,
      ratingByInstitution: null,
      ratingByVolunteer: null,
    },
    {
      id: 'req_102',
      institutionId: 'usr_inst_2',
      volunteerId: null,
      title: 'Indywidualne wsparcie seniorów w obsłudze smartfonów i mObywatel',
      description: 'Pięciu naszych podopiecznych chce nauczyć się wysyłać zdjęcia wnukom przez komunikator oraz sprawdzać e-recepty. Spokojne, 2-godzinne spotkanie w sali kominkowej.',
      category: 'cyfrowa',
      urgency: 'dzisiaj',
      estimatedHours: 2,
      volunteersNeeded: 1,
      skillsRequired: ['Cierpliwość', 'Obsługa smartfona'],
      address: 'ul. Puławska 118, Warszawa',
      district: 'Mokotów',
      location: { lat: 52.1965, lng: 21.0242 },
      status: 'oczekujace',
      etaMinutes: null,
      volunteerLocation: null,
      createdAt: new Date(now - 42 * min).toISOString(),
      updatedAt: new Date(now - 42 * min).toISOString(),
      startedAt: null,
      completedAt: null,
      ratingByInstitution: null,
      ratingByVolunteer: null,
    },
    {
      id: 'req_103',
      institutionId: 'usr_inst_3',
      volunteerId: null,
      title: 'Popołudniowy spacer z 3 łagodnymi psami i pomoc przy wydawaniu karmy',
      description: 'Nasz stały wolontariusz zachorował i pilnie szukamy osoby, która wyprowadzi na 30-minutowe spacery po parku Praskim trzy bardzo przyjazne psiaki (Burek, Luna, Kajtek).',
      category: 'zwierzeta',
      urgency: 'pilne',
      estimatedHours: 2.5,
      volunteersNeeded: 1,
      skillsRequired: ['Brak lęku przed psami', 'Wygodne buty'],
      address: 'ul. Ratuszowa 14, Warszawa',
      district: 'Praga-Północ',
      location: { lat: 52.2588, lng: 21.0315 },
      status: 'oczekujace',
      etaMinutes: null,
      volunteerLocation: null,
      createdAt: new Date(now - 12 * min).toISOString(),
      updatedAt: new Date(now - 12 * min).toISOString(),
      startedAt: null,
      completedAt: null,
      ratingByInstitution: null,
      ratingByVolunteer: null,
    },
    {
      id: 'req_104',
      institutionId: 'usr_inst_4',
      volunteerId: null,
      title: 'Przygotowanie sali i obsługa punktu informacyjnego na wieczorze poezji',
      description: 'Ustawienie 40 krzeseł, rozdanie programów gościom i pomoc w ustawieniu rzutnika przed kameralnym spotkaniem autorskim lokalnych poetów.',
      category: 'kultura',
      urgency: 'dzisiaj',
      estimatedHours: 3,
      volunteersNeeded: 2,
      skillsRequired: ['Komunikatywność', 'Uśmiech'],
      address: 'ul. Wolska 44, Warszawa',
      district: 'Wola',
      location: { lat: 52.2342, lng: 20.9718 },
      status: 'oczekujace',
      etaMinutes: null,
      volunteerLocation: null,
      createdAt: new Date(now - 65 * min).toISOString(),
      updatedAt: new Date(now - 65 * min).toISOString(),
      startedAt: null,
      completedAt: null,
      ratingByInstitution: null,
      ratingByVolunteer: null,
    },
    {
      id: 'req_105',
      institutionId: 'usr_inst_1',
      volunteerId: 'usr_vol_2',
      title: 'Przewiezienie darów książkowych z filii na Mokotowie do czytelni głównej',
      description: 'Do przewiezienia 6 średnich pudeł z książkami dziecięcymi. Zapewniamy pomoc w załadunku i rozładunku na miejscu.',
      category: 'logistyka',
      urgency: 'dzisiaj',
      estimatedHours: 1.5,
      volunteersNeeded: 1,
      skillsRequired: ['Prawo jazdy kat. B'],
      address: 'ul. Koszykowa 26/28, Warszawa',
      district: 'Śródmieście',
      location: { lat: 52.2232, lng: 21.0118 },
      status: 'w_drodze',
      etaMinutes: 8,
      volunteerLocation: { lat: 52.2125, lng: 21.0190 },
      createdAt: new Date(now - 50 * min).toISOString(),
      updatedAt: new Date(now - 5 * min).toISOString(),
      startedAt: null,
      completedAt: null,
      ratingByInstitution: null,
      ratingByVolunteer: null,
    },
    {
      id: 'req_106',
      institutionId: 'usr_inst_1',
      volunteerId: 'usr_vol_1',
      title: 'Skanowanie archiwalnych fotografii dzielnicy Śródmieście',
      description: 'Digitalizacja 60 historycznych zdjęć Warszawy z lat 50. i 60. do cyfrowego archiwum biblioteki.',
      category: 'biblioteka',
      urgency: 'zaplanowane',
      estimatedHours: 3,
      volunteersNeeded: 1,
      skillsRequired: ['Obsługa skanera', 'Staranność'],
      address: 'ul. Koszykowa 26/28, Warszawa',
      district: 'Śródmieście',
      location: { lat: 52.2232, lng: 21.0118 },
      status: 'zakonczone',
      etaMinutes: 0,
      volunteerLocation: { lat: 52.2232, lng: 21.0118 },
      createdAt: new Date(now - 3 * day).toISOString(),
      updatedAt: new Date(now - 3 * day + 3.5 * hr).toISOString(),
      startedAt: new Date(now - 3 * day + 0.5 * hr).toISOString(),
      completedAt: new Date(now - 3 * day + 3.5 * hr).toISOString(),
      ratingByInstitution: {
        stars: 5,
        comment: 'Pan Marek wykonał pracę wzorowo, niezwykle starannie opisał wszystkie pliki. Serdecznie polecamy!',
        createdAt: new Date(now - 3 * day + 4 * hr).toISOString(),
      },
      ratingByVolunteer: {
        stars: 5,
        comment: 'Cudowna atmosfera, świetnie przygotowane stanowisko i bardzo życzliwy zespół biblioteki.',
        createdAt: new Date(now - 3 * day + 4.5 * hr).toISOString(),
      },
    },
    {
      id: 'req_107',
      institutionId: 'usr_inst_2',
      volunteerId: 'usr_vol_1',
      title: 'Głośne czytanie „Lalki” i wspólna herbata w ogrodzie',
      description: 'Popołudniowe spotkanie literackie dla grupy 12 mieszkańców domu seniora.',
      category: 'seniorzy',
      urgency: 'zaplanowane',
      estimatedHours: 2,
      volunteersNeeded: 1,
      skillsRequired: ['Dobra dykcja', 'Empatia'],
      address: 'ul. Puławska 118, Warszawa',
      district: 'Mokotów',
      location: { lat: 52.1965, lng: 21.0242 },
      status: 'zakonczone',
      etaMinutes: 0,
      volunteerLocation: { lat: 52.1965, lng: 21.0242 },
      createdAt: new Date(now - 6 * day).toISOString(),
      updatedAt: new Date(now - 6 * day + 2.5 * hr).toISOString(),
      startedAt: new Date(now - 6 * day + 0.5 * hr).toISOString(),
      completedAt: new Date(now - 6 * day + 2.5 * hr).toISOString(),
      ratingByInstitution: {
        stars: 5,
        comment: 'Seniorzy byli zachwyceni! Już pytają, kiedy Pan Marek wróci na kolejny rozdział.',
        createdAt: new Date(now - 6 * day + 3 * hr).toISOString(),
      },
      ratingByVolunteer: {
        stars: 5,
        comment: 'Wspaniałe rozmowy i mnóstwo pozytywnej energii.',
        createdAt: new Date(now - 6 * day + 3.2 * hr).toISOString(),
      },
    },
  ];

  const messages = [
    {
      id: 'msg_1',
      requestId: 'req_105',
      senderId: 'usr_vol_2',
      senderName: 'Katarzyna Wiśniewska',
      senderRole: 'volunteer',
      text: 'Dzień dobry! Odebrałam już wszystkie 6 pudeł z filii na Mokotowie, jestem w drodze na Koszykową. Będę za ok. 8 minut.',
      createdAt: new Date(now - 7 * min).toISOString(),
    },
    {
      id: 'msg_2',
      requestId: 'req_105',
      senderId: 'usr_inst_1',
      senderName: 'Biblioteka Publiczna im. A. Mickiewicza',
      senderRole: 'institution',
      text: 'Cudownie, pani Katarzyno! Otworzymy bramę od strony podwórza, żeby można było podjechać pod same drzwi magazynu.',
      createdAt: new Date(now - 4 * min).toISOString(),
    },
  ];

  const auditLogs = [
    {
      id: 'log_1',
      actorName: 'Biblioteka Publiczna im. A. Mickiewicza',
      actorRole: 'institution',
      action: 'Nowe pilne zlecenie',
      details: 'Dodano zlecenie „Pilna pomoc w rozpakowaniu i skatalogowaniu 12 kartonów nowych książek”',
      createdAt: new Date(now - 18 * min).toISOString(),
    },
    {
      id: 'log_2',
      actorName: 'Katarzyna Wiśniewska',
      actorRole: 'volunteer',
      action: 'W drodze na misję',
      details: 'Wolontariuszka wyruszyła do Biblioteki Publicznej im. A. Mickiewicza (ETA: 8 min)',
      createdAt: new Date(now - 5 * min).toISOString(),
    },
    {
      id: 'log_3',
      actorName: 'Szkoła Podstawowa nr 42 — Świetlica',
      actorRole: 'institution',
      action: 'Rejestracja instytucji',
      details: 'Nowe konto instytucji oczekuje na weryfikację przez administratora.',
      createdAt: new Date(now - 2 * hr).toISOString(),
    },
    {
      id: 'log_4',
      actorName: 'Fundacja „Sąsiedzki Stół”',
      actorRole: 'institution',
      action: 'Rejestracja instytucji',
      details: 'Nowe konto instytucji oczekuje na weryfikację przez administratora.',
      createdAt: new Date(now - 6 * hr).toISOString(),
    },
    {
      id: 'log_5',
      actorName: 'Anna Nowak (Administrator)',
      actorRole: 'admin',
      action: 'Weryfikacja instytucji',
      details: 'Zatwierdzono konto Dom Kultury „Kadr i Słowo” (NIP: 526-190-77-31).',
      createdAt: new Date(now - 2 * day).toISOString(),
    },
  ];

  const problems = [
    {
      id: 'prb_1',
      type: 'ogolne',
      subject: 'Pytanie o zaświadczenie szkolne',
      description: 'Czy zaświadczenie PDF z systemu jest honorowane w szkołach ponadpodstawowych w Warszawie?',
      requestId: null,
      authorId: 'usr_vol_2',
      authorName: 'Katarzyna Wiśniewska',
      authorRole: 'volunteer',
      status: 'otwarty',
      createdAt: new Date(now - 3 * hr).toISOString(),
      resolvedAt: null,
    },
  ];

  return {
    users,
    requests,
    messages,
    problems,
    sessions: {},
    otpCodes: [],
    auditLogs,
  };
}

class Database {
  constructor() {
    this.data = null;
    this.load();
  }

  load() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      this.data = createSeedData();
      this.save();
    } else {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        this.data = JSON.parse(raw);
        this.cleanExpiredSessions();
      } catch (err) {
        console.error('Błąd odczytu bazy danych, inicjalizacja od nowa:', err);
        this.data = createSeedData();
        this.save();
      }
    }
  }

  save() {
    const tmpPath = DB_PATH + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  resetDemo() {
    this.data = createSeedData();
    this.save();
    return this.data;
  }

  newId(prefix) {
    return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
  }

  cleanExpiredSessions() {
    const now = Date.now();
    let changed = false;
    for (const [token, sess] of Object.entries(this.data.sessions || {})) {
      if (!sess || sess.expiresAt < now) {
        delete this.data.sessions[token];
        changed = true;
      }
    }
    if (changed) this.save();
  }

  createSession(userId, token) {
    this.data.sessions[token] = {
      userId,
      createdAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    this.save();
  }

  getUserBySession(token) {
    if (!token) return null;
    const sess = this.data.sessions[token];
    if (!sess) return null;
    if (sess.expiresAt < Date.now()) {
      delete this.data.sessions[token];
      this.save();
      return null;
    }
    return this.data.users.find((u) => u.id === sess.userId) || null;
  }

  deleteSession(token) {
    if (token && this.data.sessions[token]) {
      delete this.data.sessions[token];
      this.save();
    }
  }

  addAuditLog(actor, action, details) {
    const entry = {
      id: this.newId('log'),
      actorName: actor ? actor.name : 'System',
      actorRole: actor ? actor.role : 'system',
      action,
      details,
      createdAt: new Date().toISOString(),
    };
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 200);
    }
    this.save();
    return entry;
  }
}

const db = new Database();

module.exports = {
  db,
  CATEGORIES,
  INSTITUTION_TYPES,
  DISTRICTS,
};
