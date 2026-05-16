const STORAGE_KEY = 'sport2edu.session.v1';

const DEMO = {
  affiliateId: '10000000-0000-0000-0000-000000000001',
  schoolId: '20000000-0000-0000-0000-000000000001',
  studentId: '30000000-0000-0000-0000-000000000001',
};

const SAMPLE_CSV = [
  'email,firstName,lastName,role,scopeType,scopeRefId,status,password',
  'new.parent@sport2edu.local,New,Parent,ROLE_PARENT,GLOBAL,,INVITED,Password123!',
  `new.coach@club.local,New,Coach,ROLE_AFFILIATE_COACH,AFFILIATE,${DEMO.affiliateId},ACTIVE,Password123!`,
].join('\n');

const state = {
  session: null,
  navigation: null,
  user: null,
  activePortalId: null,
  activePath: '',
  refreshing: false,
  currentRoute: null,
  outputs: new Map(),
  publicSchools: [],
  publicAffiliates: [],
  publicAffiliateBanks: [],
  publicAffiliateLegalForms: [],
  commissionDashboard: null,
};

const elements = {
  authView: document.getElementById('auth-view'),
  appView: document.getElementById('app-view'),
  authMessage: document.getElementById('auth-message'),
  loginForm: document.getElementById('login-form'),
  openParentRegister: document.getElementById('open-parent-register'),
  openAffiliateRegister: document.getElementById('open-affiliate-register'),
  closeParentRegister: document.getElementById('close-parent-register'),
  closeAffiliateRegister: document.getElementById('close-affiliate-register'),
  parentRegisterSection: document.getElementById('parent-register-section'),
  affiliateRegisterSection: document.getElementById('affiliate-register-section'),
  parentRegisterForm: document.getElementById('parent-register-form'),
  parentRegisterMessage: document.getElementById('parent-register-message'),
  affiliateRegisterForm: document.getElementById('affiliate-register-form'),
  affiliateRegisterMessage: document.getElementById('affiliate-register-message'),
  schoolSearch: document.getElementById('school-search'),
  schoolSelect: document.getElementById('school-id'),
  affiliateSearch: document.getElementById('affiliate-search'),
  affiliateSelect: document.getElementById('affiliate-id'),
  affiliateBankSearch: document.getElementById('affiliate-bank-search'),
  affiliateBankSelect: document.getElementById('affiliate-bank-code'),
  affiliateLegalFormSelect: document.getElementById('affiliate-legal-form'),
  portalSelectorLabel: document.getElementById('portal-selector-label'),
  portalSelector: document.getElementById('portal-selector'),
  menuList: document.getElementById('menu-list'),
  userDisplayName: document.getElementById('user-display-name'),
  userEmail: document.getElementById('user-email'),
  portalTitle: document.getElementById('portal-title'),
  portalSubtitle: document.getElementById('portal-subtitle'),
  activePath: document.getElementById('active-path'),
  navigationJson: document.getElementById('navigation-json'),
  defaultPortalKey: document.getElementById('default-portal-key'),
  defaultLandingPath: document.getElementById('default-landing-path'),
  roleSummary: document.getElementById('role-summary'),
  logoutButton: document.getElementById('logout-button'),
  routeView: document.getElementById('route-view'),
  commissionPopup: document.getElementById('commission-popup'),
  commissionPopupText: document.getElementById('commission-popup-text'),
  commissionPopupSubtext: document.getElementById('commission-popup-subtext'),
  commissionPopupMessage: document.getElementById('commission-popup-message'),
  commissionPopupConfirm: document.getElementById('commission-popup-confirm'),
  commissionPopupContest: document.getElementById('commission-popup-contest'),
  commissionPopupContestArea: document.getElementById('commission-popup-contest-area'),
  commissionPopupReason: document.getElementById('commission-popup-reason'),
  commissionPopupSubmitContest: document.getElementById('commission-popup-submit-contest'),
  commissionPopupCancelContest: document.getElementById('commission-popup-cancel-contest'),
};

window.addEventListener('DOMContentLoaded', () => {
  wireEvents();
  void bootstrap();
});

function wireEvents() {
  elements.loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void handleLogin();
  });

  elements.parentRegisterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void handleParentSelfRegister();
  });

  elements.affiliateRegisterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void handleAffiliateSelfRegister();
  });

  elements.openParentRegister.addEventListener('click', () => {
    showPublicEnrollSection('parent');
  });

  elements.openAffiliateRegister.addEventListener('click', () => {
    showPublicEnrollSection('affiliate');
  });

  elements.closeParentRegister.addEventListener('click', () => {
    hidePublicEnrollSections();
  });

  elements.closeAffiliateRegister.addEventListener('click', () => {
    hidePublicEnrollSections();
  });

  elements.schoolSearch.addEventListener('input', () => {
    renderSchoolOptions(elements.schoolSearch.value);
  });

  elements.affiliateSearch.addEventListener('input', () => {
    renderAffiliateOptions(elements.affiliateSearch.value);
  });

  elements.affiliateBankSearch.addEventListener('input', () => {
    renderBankOptions(elements.affiliateBankSearch.value);
  });

  elements.portalSelector.addEventListener('change', () => {
    setActivePortal(elements.portalSelector.value, { preferHash: true });
  });

  elements.logoutButton.addEventListener('click', () => {
    void handleLogout();
  });

  elements.commissionPopupConfirm.addEventListener('click', () => {
    void handleCommissionPopupConfirm();
  });

  elements.commissionPopupContest.addEventListener('click', () => {
    setCommissionContestMode(true);
  });

  elements.commissionPopupCancelContest.addEventListener('click', () => {
    setCommissionContestMode(false);
  });

  elements.commissionPopupSubmitContest.addEventListener('click', () => {
    void handleCommissionPopupContest();
  });

  elements.routeView.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-action-id]');
    if (!form) {
      return;
    }
    event.preventDefault();
    void runAction(form);
  });

  window.addEventListener('hashchange', () => {
    const portal = getActivePortal();
    if (!portal) {
      return;
    }
    const hashPath = parseHashPath();
    if (hashPath && portalHasPath(portal, hashPath)) {
      state.activePath = hashPath;
      renderMenu(portal);
      void renderPortalContent(portal);
    }
  });
}

async function bootstrap() {
  await loadPublicDirectories();
  state.session = readStoredSession();
  if (!state.session) {
    showAuthView();
    return;
  }
  try {
    await hydrateSessionFromApi();
    showAppView();
  } catch (error) {
    console.error(error);
    clearSession();
    showAuthView('Sesiunea nu mai este valida. Reautentifica-te.');
  }
}

async function handleLogin() {
  setAuthMessage('');
  const formData = new FormData(elements.loginForm);
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!email || !password) {
    setAuthMessage('Email-ul si parola sunt obligatorii.');
    return;
  }

  try {
    const response = await fetchJson('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    state.session = {
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      accessTokenExpiresAt: response.accessTokenExpiresAt,
      refreshTokenExpiresAt: response.refreshTokenExpiresAt,
      user: response.user,
      navigation: response.navigation,
    };
    persistSession(state.session);
    await hydrateSessionFromApi();
    showAppView();
    elements.loginForm.reset();
  } catch (error) {
    setAuthMessage(error.message || 'Autentificare esuata.');
  }
}

function showPublicEnrollSection(kind) {
  if (kind === 'parent') {
    elements.parentRegisterSection.classList.remove('hidden');
    elements.affiliateRegisterSection.classList.add('hidden');
    return;
  }
  if (kind === 'affiliate') {
    elements.affiliateRegisterSection.classList.remove('hidden');
    elements.parentRegisterSection.classList.add('hidden');
  }
}

function hidePublicEnrollSections() {
  elements.parentRegisterSection.classList.add('hidden');
  elements.affiliateRegisterSection.classList.add('hidden');
}

async function loadPublicDirectories() {
  try {
    const [schools, affiliates, banks, legalForms] = await Promise.all([
      fetchJson('/api/onboarding/public/schools?limit=100'),
      fetchJson('/api/onboarding/public/affiliates?limit=100'),
      fetchJson('/api/onboarding/public/affiliate-banks?limit=100'),
      fetchJson('/api/onboarding/public/affiliate-legal-forms'),
    ]);
    state.publicSchools = Array.isArray(schools) ? schools : [];
    state.publicAffiliates = Array.isArray(affiliates) ? affiliates : [];
    state.publicAffiliateBanks = Array.isArray(banks) ? banks : [];
    state.publicAffiliateLegalForms = Array.isArray(legalForms) ? legalForms : [];
  } catch (error) {
    console.error(error);
    state.publicSchools = [];
    state.publicAffiliates = [];
    state.publicAffiliateBanks = [];
    state.publicAffiliateLegalForms = [];
  }

  renderSchoolOptions('');
  renderAffiliateOptions('');
  renderBankOptions('');
  renderAffiliateLegalFormOptions();
}

function renderSchoolOptions(searchText) {
  const term = String(searchText || '').trim().toLowerCase();
  const filtered = state.publicSchools.filter((school) => {
    if (!term) {
      return true;
    }
    return `${school.name} ${school.city || ''}`.toLowerCase().includes(term);
  });

  elements.schoolSelect.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'Nu exista scoli disponibile';
    elements.schoolSelect.appendChild(empty);
    return;
  }
  for (const school of filtered) {
    const option = document.createElement('option');
    option.value = school.id;
    option.textContent = `${school.name}${school.city ? ` (${school.city})` : ''}`;
    elements.schoolSelect.appendChild(option);
  }
}

function renderAffiliateOptions(searchText) {
  const term = String(searchText || '').trim().toLowerCase();
  const filtered = state.publicAffiliates.filter((affiliate) => {
    if (!term) {
      return true;
    }
    return `${affiliate.tradeName || ''} ${affiliate.legalName}`.toLowerCase().includes(term);
  });

  elements.affiliateSelect.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'Nu exista afiliati disponibili';
    elements.affiliateSelect.appendChild(empty);
    return;
  }
  for (const affiliate of filtered) {
    const option = document.createElement('option');
    option.value = affiliate.id;
    option.textContent = `${affiliate.tradeName || affiliate.legalName}`;
    elements.affiliateSelect.appendChild(option);
  }
}

function renderBankOptions(searchText) {
  const term = String(searchText || '').trim().toLowerCase();
  const filtered = state.publicAffiliateBanks.filter((bank) => {
    if (!term) {
      return true;
    }
    return `${bank.code} ${bank.name}`.toLowerCase().includes(term);
  });

  elements.affiliateBankSelect.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'Nu exista banci disponibile';
    elements.affiliateBankSelect.appendChild(empty);
    return;
  }
  for (const bank of filtered) {
    const option = document.createElement('option');
    option.value = bank.code;
    option.textContent = `${bank.name} (${bank.code})`;
    elements.affiliateBankSelect.appendChild(option);
  }
}

function renderAffiliateLegalFormOptions() {
  if (!elements.affiliateLegalFormSelect || !state.publicAffiliateLegalForms.length) {
    return;
  }

  const labels = {
    ONG_ASOCIATIE: 'ONG / Asociatie',
    SRL: 'SRL',
    CLUB_DREPT_PUBLIC: 'Club de drept public',
    ALTA_FORMA: 'Alta forma',
  };

  elements.affiliateLegalFormSelect.innerHTML = '';
  for (const item of state.publicAffiliateLegalForms) {
    const code = String(item.code || '').trim();
    if (!code) {
      continue;
    }
    const option = document.createElement('option');
    option.value = code;
    option.textContent = item.label || labels[code] || code;
    elements.affiliateLegalFormSelect.appendChild(option);
  }
}

async function handleParentSelfRegister() {
  elements.parentRegisterMessage.textContent = '';
  const formData = new FormData(elements.parentRegisterForm);
  const payload = {
    email: String(formData.get('email') ?? '').trim(),
    password: String(formData.get('password') ?? ''),
    firstName: String(formData.get('firstName') ?? '').trim(),
    lastName: String(formData.get('lastName') ?? '').trim(),
    studentFirstName: String(formData.get('studentFirstName') ?? '').trim(),
    studentLastName: String(formData.get('studentLastName') ?? '').trim(),
    schoolId: String(formData.get('schoolId') ?? '').trim(),
    affiliateId: String(formData.get('affiliateId') ?? '').trim(),
    academicYear: String(formData.get('academicYear') ?? '').trim(),
    relationshipType: String(formData.get('relationshipType') ?? '').trim(),
  };

  try {
    const response = await fetchJson('/api/onboarding/public/self-register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    elements.parentRegisterMessage.textContent = response.message || 'Inrolare trimisa.';
    elements.parentRegisterForm.reset();
    elements.schoolSearch.value = '';
    elements.affiliateSearch.value = '';
    renderSchoolOptions('');
    renderAffiliateOptions('');
  } catch (error) {
    elements.parentRegisterMessage.textContent = error.message || 'Inrolare esuata.';
  }
}

async function handleAffiliateSelfRegister() {
  elements.affiliateRegisterMessage.textContent = '';
  const formData = new FormData(elements.affiliateRegisterForm);
  const sportsParseResult = parseSportsList(String(formData.get('sportsList') ?? ''));
  if (sportsParseResult.error) {
    elements.affiliateRegisterMessage.textContent = sportsParseResult.error;
    return;
  }

  const documents = [
    {
      storageProvider: String(formData.get('docFiscalStorageProvider') ?? 'LOCAL').trim(),
      bucketName: String(formData.get('docFiscalBucket') ?? '').trim(),
      objectKey: String(formData.get('docFiscalObjectKey') ?? '').trim(),
      fileName: String(formData.get('docFiscalFileName') ?? '').trim(),
      mimeType: String(formData.get('docFiscalMimeType') ?? '').trim(),
      fileSizeBytes: Number(formData.get('docFiscalFileSizeBytes') ?? 0),
      checksumSha256: String(formData.get('docFiscalChecksumSha256') ?? '').trim(),
      documentType: 'FISCAL_CERTIFICATE',
    },
    {
      storageProvider: String(formData.get('docLogoStorageProvider') ?? 'LOCAL').trim(),
      bucketName: String(formData.get('docLogoBucket') ?? '').trim(),
      objectKey: String(formData.get('docLogoObjectKey') ?? '').trim(),
      fileName: String(formData.get('docLogoFileName') ?? '').trim(),
      mimeType: String(formData.get('docLogoMimeType') ?? '').trim(),
      fileSizeBytes: Number(formData.get('docLogoFileSizeBytes') ?? 0),
      checksumSha256: String(formData.get('docLogoChecksumSha256') ?? '').trim(),
      documentType: 'AFFILIATE_LOGO',
    },
  ];

  const payload = {
    managerEmail: String(formData.get('managerEmail') ?? '').trim(),
    managerPassword: String(formData.get('managerPassword') ?? ''),
    managerFirstName: String(formData.get('managerFirstName') ?? '').trim(),
    managerLastName: String(formData.get('managerLastName') ?? '').trim(),
    legalName: String(formData.get('legalName') ?? '').trim(),
    legalForm: String(formData.get('legalForm') ?? '').trim(),
    tradeName: String(formData.get('tradeName') ?? '').trim() || undefined,
    taxId: String(formData.get('taxId') ?? '').trim(),
    registrationNo: String(formData.get('registrationNo') ?? '').trim() || undefined,
    headOfficeAddress: String(formData.get('headOfficeAddress') ?? '').trim(),
    iban: String(formData.get('iban') ?? '').trim(),
    bankCode: String(formData.get('bankCode') ?? '').trim(),
    cisNumber: String(formData.get('cisNumber') ?? '').trim(),
    legalRepresentativeFullName: String(formData.get('legalRepresentativeFullName') ?? '').trim(),
    legalRepresentativeCnp: String(formData.get('legalRepresentativeCnp') ?? '').trim(),
    platformOperatorFullName: String(formData.get('platformOperatorFullName') ?? '').trim(),
    platformOperatorPhone: String(formData.get('platformOperatorPhone') ?? '').trim(),
    contactPhone: String(formData.get('contactPhone') ?? '').trim(),
    contactEmail: String(formData.get('contactEmail') ?? '').trim(),
    publicCity: String(formData.get('publicCity') ?? '').trim() || undefined,
    publicWebsite: String(formData.get('publicWebsite') ?? '').trim() || undefined,
    publicDescription: String(formData.get('publicDescription') ?? '').trim() || undefined,
    sports: sportsParseResult.sports,
    declarationTaxClearance: formData.get('declarationTaxClearance') === 'on',
    declarationStaffIntegrity: formData.get('declarationStaffIntegrity') === 'on',
    declarationGdprTerms: formData.get('declarationGdprTerms') === 'on',
    declarationFederation: formData.get('declarationFederation') === 'on',
    acceptPlatformContract: formData.get('acceptPlatformContract') === 'on',
    contractVersion: String(formData.get('contractVersion') ?? '').trim() || undefined,
    documents,
  };

  try {
    const response = await fetchJson('/api/onboarding/public/affiliate-self-register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    elements.affiliateRegisterMessage.textContent = response.message || 'Inrolare afiliat trimisa.';
    elements.affiliateRegisterForm.reset();
    elements.affiliateBankSearch.value = '';
    renderBankOptions('');
    renderAffiliateLegalFormOptions();
  } catch (error) {
    elements.affiliateRegisterMessage.textContent = error.message || 'Inrolare afiliat esuata.';
  }
}

function parseSportsList(value) {
  const lines = String(value || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    return { sports: [], error: 'Adauga cel putin o ramura sportiva (format: COD|Nume).' };
  }

  const sports = [];
  for (const line of lines) {
    const chunks = line.split('|');
    if (chunks.length < 2) {
      return { sports: [], error: `Format invalid pentru ramura sportiva: "${line}".` };
    }
    const sportCode = String(chunks.shift() || '').trim().toUpperCase();
    const sportName = chunks.join('|').trim();
    if (!sportCode || !sportName) {
      return { sports: [], error: `Format invalid pentru ramura sportiva: "${line}".` };
    }
    sports.push({ sportCode, sportName });
  }

  const uniqueCodes = new Set(sports.map((sport) => sport.sportCode));
  if (uniqueCodes.size !== sports.length) {
    return { sports: [], error: 'Codurile de sport sunt duplicate. Foloseste fiecare cod o singura data.' };
  }

  return { sports, error: null };
}

async function handleLogout() {
  const refreshToken = state.session?.refreshToken;
  if (refreshToken) {
    try {
      await fetchJson('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch (error) {
      console.error(error);
    }
  }
  clearSession();
  showAuthView('Deconectare realizata.');
}

async function hydrateSessionFromApi() {
  const [meResponse, navigationResponse] = await Promise.all([
    apiRequest('/api/auth/me'),
    apiRequest('/api/auth/navigation'),
  ]);
  state.user = buildUserProfile(meResponse?.user, state.session?.user);
  state.navigation = navigationResponse;
  if (!state.navigation?.portals?.length) {
    throw new Error('Cont fara roluri active.');
  }
  state.session.user = {
    id: state.user.id,
    email: state.user.email,
    firstName: state.user.firstName,
    lastName: state.user.lastName,
    roles: state.user.roles,
  };
  state.session.navigation = state.navigation;
  persistSession(state.session);
  setActivePortal(findDefaultPortalId(state.navigation), { preferHash: true });
}

function buildUserProfile(meUser, storedUser) {
  const email = storedUser?.email || meUser?.email || '';
  const firstName = storedUser?.firstName || '';
  const lastName = storedUser?.lastName || '';
  const roles = storedUser?.roles || meUser?.roles || [];
  return {
    id: storedUser?.id || meUser?.userId || '',
    email,
    firstName,
    lastName,
    displayName: [firstName, lastName].filter(Boolean).join(' ').trim() || email || 'Utilizator',
    roles,
  };
}

async function apiRequest(path, options = {}, retry = true) {
  if (!state.session?.accessToken) {
    throw new Error('Nu exista sesiune activa.');
  }
  const headers = {
    Accept: 'application/json',
    ...(options.headers || {}),
    Authorization: `Bearer ${state.session.accessToken}`,
  };
  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body,
  });
  if (response.status === 401 && retry && state.session?.refreshToken) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRequest(path, options, false);
    }
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

async function refreshSession() {
  if (state.refreshing) {
    return false;
  }
  state.refreshing = true;
  try {
    const response = await fetchJson('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: state.session.refreshToken }),
    });
    state.session.accessToken = response.accessToken;
    state.session.refreshToken = response.refreshToken;
    state.session.accessTokenExpiresAt = response.accessTokenExpiresAt;
    state.session.refreshTokenExpiresAt = response.refreshTokenExpiresAt;
    state.session.user = response.user;
    state.session.navigation = response.navigation;
    persistSession(state.session);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  } finally {
    state.refreshing = false;
  }
}

function showAuthView(message = '') {
  elements.authView.classList.remove('hidden');
  elements.appView.classList.add('hidden');
  hidePublicEnrollSections();
  hideCommissionPopup();
  setAuthMessage(message);
}

function showAppView() {
  elements.authView.classList.add('hidden');
  elements.appView.classList.remove('hidden');
  renderShell();
}

function renderShell() {
  if (!state.navigation || !state.user) {
    return;
  }
  elements.userDisplayName.textContent = state.user.displayName;
  elements.userEmail.textContent = state.user.email || '-';
  elements.defaultPortalKey.textContent = state.navigation.defaultPortalKey || '-';
  elements.defaultLandingPath.textContent = state.navigation.defaultLandingPath || '-';
  elements.roleSummary.textContent = formatRoleSummary(state.user.roles);
  elements.navigationJson.textContent = JSON.stringify(state.navigation, null, 2);
  renderPortalSelector();
  const portal = getActivePortal();
  if (!portal) {
    return;
  }
  renderMenu(portal);
  void renderPortalContent(portal);
}

function renderPortalSelector() {
  elements.portalSelector.innerHTML = '';
  for (const portal of state.navigation.portals) {
    const option = document.createElement('option');
    option.value = portalId(portal);
    option.textContent = formatPortalLabel(portal);
    elements.portalSelector.appendChild(option);
  }
  const multiple = state.navigation.portals.length > 1;
  elements.portalSelector.hidden = !multiple;
  elements.portalSelectorLabel.hidden = !multiple;
  if (!state.activePortalId || !findPortalById(state.activePortalId)) {
    state.activePortalId = portalId(state.navigation.portals[0]);
  }
  elements.portalSelector.value = state.activePortalId;
}

function renderMenu(portal) {
  elements.menuList.innerHTML = '';
  for (const item of portal.menu) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.label;
    button.classList.toggle('active', item.path === state.activePath);
    button.addEventListener('click', () => {
      state.activePath = item.path;
      location.hash = `#${encodeURIComponent(item.path)}`;
      renderMenu(portal);
      void renderPortalContent(portal);
    });
    li.appendChild(button);
    elements.menuList.appendChild(li);
  }
}

async function renderPortalContent(portal) {
  const fullPath = state.activePath || portal.landingPath;
  const route = parseRoute(fullPath);

  elements.portalTitle.textContent = portal.title;
  elements.portalSubtitle.textContent = `${portal.roleLabel}${portal.scopeRefId ? ` | scope: ${portal.scopeRefId}` : ''}`;
  elements.activePath.textContent = fullPath;

  const screen = getRouteScreen(route.pathname, portal);
  state.currentRoute = {
    route,
    screen,
    actionsById: new Map(screen.actions.map((action) => [action.id, action])),
  };

  elements.routeView.innerHTML = renderScreen(route, screen);
  applySavedOutputs();
  await runAutoForms();
  await renderAffiliateCommissionWidgetIfNeeded(portal, route);
  await maybeShowCommissionPopup(portal);
}

function parseRoute(fullPath) {
  const url = new URL(fullPath, window.location.origin);
  const query = {};
  for (const [k, v] of url.searchParams.entries()) {
    query[k] = v;
  }
  return { fullPath, pathname: url.pathname, query };
}

function getRouteScreen(pathname, portal) {
  const defaults = cycleDefaults();
  const routeMap = {
    '/app/admin/dashboard': screen('Dashboard Administrator', 'Monitorizare rapida', ['health', 'flows']),
    '/app/admin/users': screen('Utilizatori si Roluri', 'Import bulk CSV', ['importCsv']),
    '/app/admin/program-cycles': screen('Cicluri Program', 'Creare ciclu', ['setupCycle'], ['Puncte implicite: 250.']),
    '/app/admin/audit-events': screen('Audit Evenimente', 'Listarea audit dedicata nu este expusa in MVP.', ['health']),
    '/app/municipality/dashboard': screen('Dashboard Primarie', 'Control operational', ['health', 'flows']),
    '/app/municipality/program-cycles': screen('Cicluri Lunare', 'Configurare ciclu', ['setupCycle']),
    '/app/municipality/eligibility': screen('Eligibilitate', 'Calcul eligibilitate + redeschidere', ['calcEligibility', 'reopenMonth']),
    '/app/municipality/settlement/proposals': screen('Propuneri Decont', 'Generare, listare, aprobare/respingere', ['listMunicipalityProposals', 'generateProposals', 'approveProposal', 'rejectProposal']),
    '/app/municipality/settlement/batches': screen('Batch-uri Plata', 'Creare batch si reconciliere', ['createPaymentBatch', 'listPaymentBatches', 'listBatchItems', 'reconcileItem']),
    '/app/municipality/treasury-export': screen('Export Trezorerie', 'Generare XML pentru batch', ['exportXml']),
    '/app/affiliate/dashboard': screen('Dashboard Club Sportiv', 'Monitorizare club', ['health', 'flows', 'getAffiliateProfile', 'updateAffiliatePublicProfile', 'commissionDashboard', 'confirmCommissionObligation', 'contestCommissionObligation']),
    '/app/attendance/grid': screen('Pontaj', 'Scan voucher + grila + update status', ['scanVoucher', 'attendanceGrid', 'markPresent', 'markMedicalPending', 'resetAbsent']),
    '/app/attendance/medical-documents': screen('Documente Medicale', 'Upload metadata document', ['uploadMedicalDoc']),
    '/app/attendance/month-close': screen('Inchidere Luna', 'Finalizeaza pontajul lunar', ['closeMonth']),
    '/app/affiliate/settlement/proposals': screen('Status Decont', 'Vizualizare + confirmare', ['listAffiliateProposals', 'confirmProposal']),
    '/app/school/dashboard': screen('Dashboard Scoala', 'Flux scoala', ['health', 'flows']),
    '/app/school/beneficiary-applications': screen('Cereri Beneficiari', 'Validare dosare noi + emitere token', ['listPendingBeneficiaryApplications', 'approveBeneficiaryApplication']),
    '/app/school/validate-student': screen('Validare Elevi', 'Validare statut elev', ['validateStudent']),
    '/app/parent/dashboard': screen('Dashboard Elev/Parinte', 'Vizibilitate cont', ['health', 'flows'], ['Modulele wallet/notificari detaliate urmeaza.']),
    '/app/parent/beneficiary-wizard': screen('Inscriere Beneficiar', 'Wizard digital in 4 pasi: date parinte, date elev, selectie activitate, declaratii.', ['listS2Streets', 'listSportBranches', 'listSchoolClasses', 'listAffiliatesBySport', 'submitBeneficiaryApplication']),
    '/app/parent/beneficiary-applications': screen('Status Inscrieri', 'Vizualizare status dosare si token emis.', ['listParentBeneficiaryApplications']),
    '/app/parent/student-wallet': screen('Portofel Token', 'Endpoint dedicat wallet nu este in MVP.', ['flows']),
    '/app/parent/attendance-overview': screen('Prezente', 'Endpoint dedicat parinte nu este in MVP.', ['flows']),
    '/app/parent/notifications': screen('Notificari', 'Notificarile nu sunt implementate in API-ul curent.', ['flows']),
    '/app/unauthorized': screen('Fara rol activ', 'Contul nu are roluri active.', []),
  };
  return routeMap[pathname] || screen(`Ruta neimplementata: ${pathname}`, `Portal: ${portal.title}`, []);

  function screen(title, description, actionKeys, tips = []) {
    return {
      title,
      description,
      tips,
      actions: actionKeys.map((key) => actionFactory[key](defaults)),
    };
  }
}

const actionFactory = {
  health: () => action({
    id: 'health',
    title: 'Health Check',
    endpoint: '/api/health',
    method: 'GET',
    payload: 'none',
    autoRun: true,
    description: 'Verifica API local.',
  }),
  flows: () => action({
    id: 'flows',
    title: 'Fluxuri Onboarding',
    endpoint: '/api/onboarding/flows',
    method: 'GET',
    payload: 'none',
    autoRun: true,
    description: 'Citeste definitiile fluxurilor pe rol.',
    submitLabel: 'Incarca fluxuri',
  }),
  importCsv: () => action({
    id: 'import_csv',
    title: 'Import CSV utilizatori',
    endpoint: '/api/onboarding/municipality/import-users-csv',
    method: 'POST',
    payload: 'body',
    submitLabel: 'Importa',
    description: 'Provisionare bulk utilizatori.',
    fields: [
      f('csvContent', 'CSV Content', 'textarea', { required: true, rows: 8, defaultValue: SAMPLE_CSV }),
      f('defaultPassword', 'Parola implicita', 'text', { defaultValue: 'Password123!' }),
    ],
  }),
  setupCycle: (defaults) => action({
    id: 'setup_cycle',
    title: 'Creeaza Program Cycle',
    endpoint: '/api/onboarding/municipality/setup-program-cycle',
    method: 'POST',
    payload: 'body',
    submitLabel: 'Creeaza ciclu',
    description: 'Puncte implicite 250.',
    fields: [
      f('cycleYear', 'An', 'number', { required: true, defaultValue: defaults.year }),
      f('cycleMonth', 'Luna', 'number', { required: true, defaultValue: defaults.month }),
      f('periodStart', 'Start perioada', 'date', { required: true, defaultValue: defaults.startDate }),
      f('periodEnd', 'Sfarsit perioada', 'date', { required: true, defaultValue: defaults.endDate }),
      f('pointsPerStudent', 'Puncte/elev', 'number', { defaultValue: 250 }),
      f('totalBudgetCents', 'Buget total (cents)', 'number', { defaultValue: 0 }),
    ],
  }),
  calcEligibility: () => action({
    id: 'calc_eligibility',
    title: 'Calculeaza Eligibilitate',
    endpoint: '/api/attendance/calculate-eligibility',
    method: 'POST',
    payload: 'body',
    fields: [affiliateField(), cycleField()],
  }),
  reopenMonth: () => action({
    id: 'reopen_month',
    title: 'Redeschide Luna',
    endpoint: '/api/attendance/reopen-month',
    method: 'POST',
    payload: 'body',
    fields: [affiliateField(), cycleField(), f('reason', 'Motiv', 'textarea', { required: true, defaultValue: 'Corectie administrativa.', rows: 3 })],
  }),
  listMunicipalityProposals: () => action({
    id: 'list_municipality_proposals',
    title: 'Listeaza Propuneri',
    endpoint: '/api/settlement/municipality/proposals',
    method: 'GET',
    payload: 'query',
    submitLabel: 'Incarca',
    fields: [cycleField(), f('affiliateId', 'Affiliate ID (optional)'), f('status', 'Status (optional)'), limitField(50), offsetField()],
  }),
  generateProposals: () => action({
    id: 'generate_proposals',
    title: 'Genereaza Propuneri',
    endpoint: '/api/settlement/generate-proposals',
    method: 'POST',
    payload: 'body',
    fields: [cycleField(), f('affiliateId', 'Affiliate ID (optional)')],
  }),
  approveProposal: () => action({
    id: 'approve_proposal',
    title: 'Aproba Propunere',
    endpoint: '/api/settlement/approve-proposal',
    method: 'POST',
    payload: 'body',
    fields: [f('proposalId', 'Proposal ID', 'text', { required: true })],
  }),
  rejectProposal: () => action({
    id: 'reject_proposal',
    title: 'Respinge Propunere',
    endpoint: '/api/settlement/reject-proposal',
    method: 'POST',
    payload: 'body',
    fields: [
      f('proposalId', 'Proposal ID', 'text', { required: true }),
      f('reason', 'Motiv respingere', 'textarea', { required: true, rows: 3, defaultValue: 'Date incomplete.' }),
    ],
  }),
  createPaymentBatch: () => action({
    id: 'create_batch',
    title: 'Creeaza Batch',
    endpoint: '/api/settlement/create-payment-batch',
    method: 'POST',
    payload: 'body',
    fields: [cycleField()],
  }),
  listPaymentBatches: () => action({
    id: 'list_batches',
    title: 'Listeaza Batch-uri',
    endpoint: '/api/settlement/municipality/payment-batches',
    method: 'GET',
    payload: 'query',
    fields: [f('programCycleId', 'Program Cycle ID (optional)'), limitField(50), offsetField()],
  }),
  listBatchItems: () => action({
    id: 'list_batch_items',
    title: 'Listeaza Item-uri Batch',
    endpoint: '/api/settlement/municipality/payment-batch-items',
    method: 'GET',
    payload: 'query',
    fields: [f('paymentBatchId', 'Payment Batch ID', 'text', { required: true }), limitField(100), offsetField()],
  }),
  reconcileItem: () => action({
    id: 'reconcile_item',
    title: 'Reconciliaza Item',
    endpoint: '/api/settlement/reconcile-payment-item',
    method: 'POST',
    payload: 'body',
    fields: [
      f('paymentBatchItemId', 'Payment Batch Item ID', 'text', { required: true }),
      f('status', 'Status', 'select', { required: true, defaultValue: 'CONFIRMED', options: [{ value: 'CONFIRMED', label: 'CONFIRMED' }, { value: 'FAILED', label: 'FAILED' }] }),
      f('failureReason', 'Motiv esec (optional)'),
    ],
  }),
  exportXml: () => action({
    id: 'export_xml',
    title: 'Export XML',
    endpoint: '/api/settlement/export-payment-xml',
    method: 'POST',
    payload: 'body',
    fields: [f('paymentBatchId', 'Payment Batch ID', 'text', { required: true })],
  }),
  attendanceGrid: () => action({
    id: 'attendance_grid',
    title: 'Incarca Grila',
    endpoint: '/api/attendance/grid',
    method: 'GET',
    payload: 'query',
    fields: [affiliateField(), cycleField(), f('trainingGroupId', 'Training Group ID (optional)')],
  }),
  scanVoucher: () => action({
    id: 'scan_voucher',
    title: 'Scan Voucher',
    endpoint: '/api/attendance/scan-voucher',
    method: 'POST',
    payload: 'body',
    description: 'Asociaza tokenul la club, creeaza/actualizeaza enrollment si initializeaza sesiuni.',
    fields: [
      affiliateField(),
      f('tokenCode', 'Token Code (din QR)', 'text', { required: true }),
      f('trainingGroupId', 'Training Group ID (optional)'),
      f('trainingGroupName', 'Training Group Name (optional)', 'text', { defaultValue: 'Grupa Generala' }),
      f('sessionStartsHour', 'Ora start sesiune', 'number', { defaultValue: 17 }),
      f('sessionDurationMinutes', 'Durata sesiune (min)', 'number', { defaultValue: 90 }),
    ],
  }),
  markPresent: () => attendanceAction('mark_present', 'Seteaza Prezent', '/api/attendance/mark-present'),
  markMedicalPending: () => attendanceAction('mark_medical_pending', 'Seteaza Medical Pending', '/api/attendance/mark-medical-pending'),
  resetAbsent: () => attendanceAction('reset_absent', 'Reseteaza la Neutru', '/api/attendance/reset-absent'),
  uploadMedicalDoc: () => action({
    id: 'upload_medical_doc',
    title: 'Upload Metadata Medical',
    endpoint: '/api/attendance/upload-medical-document',
    method: 'POST',
    payload: 'body',
    fields: [
      affiliateField(),
      plannedField(),
      enrollmentField(),
      studentField(),
      f('storageProvider', 'Storage', 'select', { required: true, defaultValue: 'LOCAL', options: [{ value: 'LOCAL', label: 'LOCAL' }, { value: 'S3', label: 'S3' }, { value: 'MINIO', label: 'MINIO' }, { value: 'AZURE_BLOB', label: 'AZURE_BLOB' }] }),
      f('bucketName', 'Bucket', 'text', { required: true, defaultValue: 'medical-docs' }),
      f('objectKey', 'Object Key', 'text', { required: true, defaultValue: 'demo/scutire.pdf' }),
      f('fileName', 'File Name', 'text', { required: true, defaultValue: 'scutire.pdf' }),
      f('mimeType', 'MIME Type', 'text', { required: true, defaultValue: 'application/pdf' }),
      f('fileSizeBytes', 'File Size Bytes', 'number', { required: true, defaultValue: 120000 }),
      f('checksumSha256', 'Checksum SHA256', 'text', { required: true, defaultValue: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }),
      f('medicalReasonNote', 'Nota medicala (optional)'),
    ],
  }),
  closeMonth: () => action({
    id: 'close_month',
    title: 'Inchide Luna',
    endpoint: '/api/attendance/close-month',
    method: 'POST',
    payload: 'body',
    fields: [affiliateField(), cycleField()],
  }),
  listAffiliateProposals: () => action({
    id: 'list_affiliate_proposals',
    title: 'Listeaza Propuneri Afiliat',
    endpoint: '/api/settlement/affiliate/proposals',
    method: 'GET',
    payload: 'query',
    fields: [cycleField(), affiliateField(), f('status', 'Status (optional)'), limitField(50), offsetField()],
  }),
  confirmProposal: () => action({
    id: 'confirm_proposal',
    title: 'Confirma Propunere',
    endpoint: '/api/settlement/confirm-proposal',
    method: 'POST',
    payload: 'body',
    fields: [cycleField(), affiliateField()],
  }),
  getAffiliateProfile: () => action({
    id: 'get_affiliate_profile',
    title: 'Profil Afiliat',
    endpoint: '/api/onboarding/affiliate/profile',
    method: 'GET',
    payload: 'query',
    fields: [affiliateField()],
  }),
  updateAffiliatePublicProfile: () => action({
    id: 'update_affiliate_public_profile',
    title: 'Update Profil Public',
    endpoint: '/api/onboarding/affiliate/update-public-profile',
    method: 'POST',
    payload: 'body',
    fields: [
      affiliateField(),
      f('tradeName', 'Denumire comerciala (optional)'),
      f('contactPhone', 'Telefon contact (optional)'),
      f('contactEmail', 'Email contact (optional)'),
      f('publicCity', 'Oras public (optional)'),
      f('publicWebsite', 'Website public (optional)'),
      f('publicDescription', 'Descriere publica (optional)', 'textarea', { rows: 3 }),
    ],
  }),
  commissionDashboard: () => action({
    id: 'commission_dashboard',
    title: 'Dashboard Comision',
    endpoint: '/api/settlement/affiliate/commission-dashboard',
    method: 'GET',
    payload: 'query',
    fields: [affiliateField()],
  }),
  confirmCommissionObligation: () => action({
    id: 'confirm_commission_obligation',
    title: 'Popup: Confirma Sold',
    endpoint: '/api/settlement/affiliate/confirm-obligation',
    method: 'POST',
    payload: 'body',
    fields: [affiliateField(), f('obligationId', 'Obligation ID', 'text', { required: true })],
  }),
  contestCommissionObligation: () => action({
    id: 'contest_commission_obligation',
    title: 'Popup: Contesta Sold',
    endpoint: '/api/settlement/affiliate/contest-obligation',
    method: 'POST',
    payload: 'body',
    fields: [
      affiliateField(),
      f('obligationId', 'Obligation ID', 'text', { required: true }),
      f('reason', 'Motiv Contestatie', 'textarea', {
        required: true,
        rows: 3,
        defaultValue: 'Valoarea comisionului nu corespunde cu raportul intern.',
      }),
    ],
  }),
  validateStudent: () => action({
    id: 'validate_student',
    title: 'Valideaza Elev',
    endpoint: '/api/onboarding/school/validate-student',
    method: 'POST',
    payload: 'body',
    fields: [
      schoolField(),
      studentField(),
      f('academicYear', 'An Academic', 'text', { required: true, defaultValue: '2025-2026' }),
      f('status', 'Status', 'select', { required: true, defaultValue: 'VALIDATED', options: [{ value: 'VALIDATED', label: 'VALIDATED' }, { value: 'REJECTED', label: 'REJECTED' }] }),
      f('rejectionReason', 'Motiv respingere (optional)'),
    ],
  }),
  listS2Streets: () => action({
    id: 'list_s2_streets',
    title: 'Pas 1 - Lista Strazi S2',
    endpoint: '/api/onboarding/public/s2-streets',
    method: 'GET',
    payload: 'query',
    submitLabel: 'Cauta strazi',
    fields: [f('search', 'Search (optional)'), limitField(50)],
  }),
  listSportBranches: () => action({
    id: 'list_sport_branches',
    title: 'Pas 3 - Ramuri Sport',
    endpoint: '/api/onboarding/public/sport-branches',
    method: 'GET',
    payload: 'query',
    submitLabel: 'Cauta ramuri',
    fields: [f('search', 'Search (optional)'), limitField(50)],
  }),
  listSchoolClasses: () => action({
    id: 'list_school_classes',
    title: 'Pas 2 - Clase Scoala',
    endpoint: '/api/onboarding/public/school-classes',
    method: 'GET',
    payload: 'query',
    submitLabel: 'Cauta clase',
    fields: [schoolField(), f('academicYear', 'An Academic', 'text', { defaultValue: '2025-2026' }), f('search', 'Search (optional)'), limitField(50)],
  }),
  listAffiliatesBySport: () => action({
    id: 'list_affiliates_by_sport',
    title: 'Pas 3 - Afiliati dupa Sport',
    endpoint: '/api/onboarding/public/affiliates-by-sport',
    method: 'GET',
    payload: 'query',
    submitLabel: 'Cauta afiliati',
    fields: [
      f('sportCode', 'Cod Sport', 'text', { required: true, defaultValue: 'BASCHET' }),
      f('search', 'Search (optional)'),
      limitField(50),
    ],
  }),
  submitBeneficiaryApplication: () => action({
    id: 'submit_beneficiary_application',
    title: 'Pas 4 - Trimite Dosarul',
    endpoint: '/api/onboarding/parent/beneficiary-applications',
    method: 'POST',
    payload: 'body',
    submitLabel: 'Trimite inscrierea',
    description: 'Toate datele parinte/elev + declaratiile sunt obligatorii.',
    fields: [
      f('parentFullName', 'Nume Prenume Parinte', 'text', { required: true, defaultValue: 'Popescu Maria Elena' }),
      f('parentCnp', 'CNP Parinte (13 cifre)', 'text', { required: true, defaultValue: '2890101010010' }),
      f('parentPhone', 'Telefon Parinte', 'text', { required: true, defaultValue: '+40740111222' }),
      f('parentEmail', 'Email Parinte (cont curent)', 'text', { required: true, defaultFromUserEmail: true }),
      f('addressStreetId', 'Street ID S2', 'text', { required: true }),
      f('addressNumber', 'Numar', 'text', { required: true, defaultValue: '10' }),
      f('addressBlock', 'Bloc', 'text', { required: true, defaultValue: 'A1' }),
      f('addressStaircase', 'Scara', 'text', { required: true, defaultValue: '1' }),
      f('addressApartment', 'Apartament', 'text', { required: true, defaultValue: '12' }),
      f('parentIdentityDocument.storageProvider', 'Doc CI Storage', 'select', { required: true, defaultValue: 'LOCAL', options: [{ value: 'LOCAL', label: 'LOCAL' }, { value: 'S3', label: 'S3' }, { value: 'MINIO', label: 'MINIO' }, { value: 'AZURE_BLOB', label: 'AZURE_BLOB' }] }),
      f('parentIdentityDocument.bucketName', 'Doc CI Bucket', 'text', { required: true, defaultValue: 'parent-docs' }),
      f('parentIdentityDocument.objectKey', 'Doc CI Object Key', 'text', { required: true, defaultValue: 'beneficiary/parent-ci.jpg' }),
      f('parentIdentityDocument.fileName', 'Doc CI File Name', 'text', { required: true, defaultValue: 'parent-ci.jpg' }),
      f('parentIdentityDocument.mimeType', 'Doc CI Mime', 'text', { required: true, defaultValue: 'image/jpeg' }),
      f('parentIdentityDocument.fileSizeBytes', 'Doc CI Size', 'number', { required: true, defaultValue: 120000 }),
      f('parentIdentityDocument.checksumSha256', 'Doc CI SHA256', 'text', { required: true, defaultValue: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }),
      f('studentFullName', 'Nume Prenume Elev', 'text', { required: true, defaultValue: 'Popescu Andrei Mihai' }),
      f('studentCnp', 'CNP Elev (13 cifre)', 'text', { required: true, defaultValue: '5150312010022' }),
      schoolField(),
      f('classId', 'Class ID', 'text', { required: true }),
      f('studentIdentityDocument.storageProvider', 'Doc Elev Storage', 'select', { required: true, defaultValue: 'LOCAL', options: [{ value: 'LOCAL', label: 'LOCAL' }, { value: 'S3', label: 'S3' }, { value: 'MINIO', label: 'MINIO' }, { value: 'AZURE_BLOB', label: 'AZURE_BLOB' }] }),
      f('studentIdentityDocument.bucketName', 'Doc Elev Bucket', 'text', { required: true, defaultValue: 'student-docs' }),
      f('studentIdentityDocument.objectKey', 'Doc Elev Object Key', 'text', { required: true, defaultValue: 'beneficiary/student-doc.jpg' }),
      f('studentIdentityDocument.fileName', 'Doc Elev File Name', 'text', { required: true, defaultValue: 'student-doc.jpg' }),
      f('studentIdentityDocument.mimeType', 'Doc Elev Mime', 'text', { required: true, defaultValue: 'image/jpeg' }),
      f('studentIdentityDocument.fileSizeBytes', 'Doc Elev Size', 'number', { required: true, defaultValue: 128000 }),
      f('studentIdentityDocument.checksumSha256', 'Doc Elev SHA256', 'text', { required: true, defaultValue: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }),
      f('sportCode', 'Cod Sport', 'text', { required: true, defaultValue: 'BASCHET' }),
      affiliateField(),
      f('coachOrGroupName', 'Antrenor/Grupa (optional)', 'text', { defaultValue: '' }),
      f('academicYear', 'An Academic', 'text', { required: true, defaultValue: '2025-2026' }),
      f('declarationSingleFunding', 'Declaratie finantare unica', 'select', { required: true, valueType: 'boolean', defaultValue: 'true', options: [{ value: 'true', label: 'true' }, { value: 'false', label: 'false' }] }),
      f('declarationAttendance', 'Asumare frecventa >=50%', 'select', { required: true, valueType: 'boolean', defaultValue: 'true', options: [{ value: 'true', label: 'true' }, { value: 'false', label: 'false' }] }),
      f('declarationGdpr', 'Acord GDPR', 'select', { required: true, valueType: 'boolean', defaultValue: 'true', options: [{ value: 'true', label: 'true' }, { value: 'false', label: 'false' }] }),
      f('declarationProfileUpdate', 'Asumare actualizare profil', 'select', { required: true, valueType: 'boolean', defaultValue: 'true', options: [{ value: 'true', label: 'true' }, { value: 'false', label: 'false' }] }),
    ],
  }),
  listParentBeneficiaryApplications: () => action({
    id: 'list_parent_beneficiary_applications',
    title: 'Status Dosare Parinte',
    endpoint: '/api/onboarding/parent/beneficiary-applications',
    method: 'GET',
    payload: 'query',
    fields: [limitField(30)],
  }),
  listPendingBeneficiaryApplications: () => action({
    id: 'list_pending_beneficiary_applications',
    title: 'Cereri In Asteptare',
    endpoint: '/api/onboarding/school/pending-beneficiary-applications',
    method: 'GET',
    payload: 'query',
    fields: [schoolField(), f('status', 'Status (optional)', 'text', { defaultValue: 'PENDING_SCHOOL_VALIDATION' }), limitField(50)],
  }),
  approveBeneficiaryApplication: () => action({
    id: 'approve_beneficiary_application',
    title: 'Aproba Cerere + Emite Token',
    endpoint: '/api/onboarding/school/approve-beneficiary-application',
    method: 'POST',
    payload: 'body',
    fields: [f('applicationId', 'Application ID', 'text', { required: true }), schoolField()],
  }),
};

function action(options) {
  return {
    description: '',
    payload: options.method === 'GET' ? 'query' : 'body',
    submitLabel: 'Ruleaza',
    fields: [],
    autoRun: false,
    ...options,
  };
}

function f(name, label, type = 'text', options = {}) {
  return { name, label, type, required: false, ...options };
}

function limitField(defaultValue) {
  return f('limit', 'Limit', 'number', { defaultValue });
}

function offsetField() {
  return f('offset', 'Offset', 'number', { defaultValue: 0 });
}

function cycleField() {
  return f('programCycleId', 'Program Cycle ID', 'text', { required: true });
}

function affiliateField() {
  return f('affiliateId', 'Affiliate ID', 'text', { required: true, defaultFromRoute: 'affiliateId', defaultValue: DEMO.affiliateId });
}

function schoolField() {
  return f('schoolId', 'School ID', 'text', { required: true, defaultFromRoute: 'schoolId', defaultValue: DEMO.schoolId });
}

function studentField() {
  return f('studentId', 'Student ID', 'text', { required: true, defaultValue: DEMO.studentId });
}

function enrollmentField() {
  return f('enrollmentId', 'Enrollment ID', 'text', { required: true });
}

function plannedField() {
  return f('plannedSessionId', 'Planned Session ID', 'text', { required: true });
}

function attendanceAction(id, title, endpoint) {
  return action({
    id,
    title,
    endpoint,
    method: 'POST',
    payload: 'body',
    fields: [affiliateField(), plannedField(), enrollmentField(), studentField(), f('note', 'Nota (optional)')],
  });
}

function cycleDefaults() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { year, month, startDate: start, endDate: end };
}

function renderScreen(route, screen) {
  const tips = (screen.tips || [])
    .map((tip) => `<li>${escapeHtml(tip)}</li>`)
    .join('');
  const tipsHtml = tips ? `<ul class="route-tips">${tips}</ul>` : '';
  const actionsHtml = screen.actions.length
    ? screen.actions.map((entry) => renderActionCard(route, entry)).join('')
    : `<article class="tool-card"><h5>Fara actiuni disponibile</h5><p>Pagina nu are endpoint conectat in etapa curenta.</p></article>`;

  return `
    <section class="route-section">
      <header class="route-header">
        <h4>${escapeHtml(screen.title)}</h4>
        <p>${escapeHtml(screen.description || '')}</p>
      </header>
      ${tipsHtml}
      <div class="tool-grid">${actionsHtml}</div>
    </section>
  `;
}

function renderActionCard(route, entry) {
  const fieldsHtml = entry.fields.map((field) => renderField(route, entry, field)).join('');
  const stored = state.outputs.get(entry.id);
  const outputText = stored ? escapeHtml(stored) : 'Rezultatul actiunii va aparea aici.';
  const outputClass = stored ? 'tool-output has-data' : 'tool-output';
  return `
    <article class="tool-card">
      <div class="tool-head">
        <h5>${escapeHtml(entry.title)}</h5>
        <span class="method-chip ${entry.method === 'GET' ? 'get' : 'post'}">${escapeHtml(entry.method)}</span>
      </div>
      <p class="tool-description">${escapeHtml(entry.description || '')}</p>
      <p class="tool-endpoint"><code>${escapeHtml(entry.endpoint)}</code></p>
      <form class="tool-form" data-action-id="${escapeHtml(entry.id)}" ${entry.autoRun ? 'data-auto-run="true"' : ''}>
        ${fieldsHtml}
        <button type="submit">${escapeHtml(entry.submitLabel || 'Ruleaza')}</button>
      </form>
      <pre class="${outputClass}" data-output-for="${escapeHtml(entry.id)}">${outputText}</pre>
    </article>
  `;
}

function renderField(route, entry, field) {
  const inputId = `${entry.id}_${field.name}`;
  const value = fieldDefault(route, field);
  const required = field.required ? 'required' : '';

  if (field.type === 'textarea') {
    const rows = Number(field.rows || 4);
    return `
      <label for="${escapeHtml(inputId)}">${escapeHtml(field.label)}</label>
      <textarea id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" rows="${rows}" ${required}>${escapeHtml(value)}</textarea>
    `;
  }

  if (field.type === 'select') {
    const options = (field.options || [])
      .map((opt) => {
        const selected = opt.value === value ? 'selected' : '';
        return `<option value="${escapeHtml(opt.value)}" ${selected}>${escapeHtml(opt.label)}</option>`;
      })
      .join('');
    return `
      <label for="${escapeHtml(inputId)}">${escapeHtml(field.label)}</label>
      <select id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" ${required}>${options}</select>
    `;
  }

  return `
    <label for="${escapeHtml(inputId)}">${escapeHtml(field.label)}</label>
    <input id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" type="${escapeHtml(field.type || 'text')}" value="${escapeHtml(value)}" ${required} />
  `;
}

function fieldDefault(route, field) {
  if (field.defaultFromUserEmail && state.user?.email) {
    return String(state.user.email);
  }
  if (field.defaultFromRoute && route.query[field.defaultFromRoute]) {
    return String(route.query[field.defaultFromRoute]);
  }
  if (field.defaultValue === undefined || field.defaultValue === null) {
    return '';
  }
  return String(field.defaultValue);
}

function getAffiliateScopeFromPortal(portal) {
  if (!portal || portal.portalKey !== 'AFFILIATE' || !portal.scopeRefId) {
    return '';
  }
  return String(portal.scopeRefId);
}

async function fetchAffiliateCommissionDashboard(affiliateId) {
  const params = new URLSearchParams();
  params.set('affiliateId', affiliateId);
  return apiRequest(`/api/settlement/affiliate/commission-dashboard?${params.toString()}`, {
    method: 'GET',
  });
}

async function renderAffiliateCommissionWidgetIfNeeded(portal, route) {
  const affiliateId = getAffiliateScopeFromPortal(portal);
  if (!affiliateId || route.pathname !== '/app/affiliate/dashboard') {
    return;
  }

  const routeSection = elements.routeView.querySelector('.route-section');
  if (!routeSection) {
    return;
  }

  const wrapper = document.createElement('article');
  wrapper.className = 'panel';
  wrapper.innerHTML = '<h4>Comision Platforma</h4><p class="muted">Se incarca...</p>';
  routeSection.insertBefore(wrapper, routeSection.querySelector('.tool-grid'));

  try {
    const dashboard = await fetchAffiliateCommissionDashboard(affiliateId);
    state.commissionDashboard = dashboard;

    const active = dashboard.activeObligation;
    const activeHtml = active
      ? `
        <p><strong>Obligatie activa:</strong> ${escapeHtml(active.obligationId)} | status: ${escapeHtml(active.status)}</p>
        <p><strong>Suma bruta:</strong> ${Number(active.grossAmountCents) / 100} RON |
           <strong>Comision:</strong> ${Number(active.feeAmountCents) / 100} RON (${active.feePercent}%) |
           <strong>Net:</strong> ${Number(active.netAmountCents) / 100} RON</p>
        <p><strong>Scadenta:</strong> ${escapeHtml(new Date(active.dueAt).toLocaleString())}</p>
      `
      : '<p>Nu exista obligatii active.</p>';

    const rows = (dashboard.lastThreeInvoices || [])
      .map(
        (item) => `
          <tr>
            <td>${escapeHtml(item.obligationId)}</td>
            <td>${escapeHtml(item.status)}</td>
            <td>${Number(item.feeAmountCents) / 100} RON</td>
            <td>${Number(item.netAmountCents) / 100} RON</td>
          </tr>
        `,
      )
      .join('');

    wrapper.innerHTML = `
      <h4>Comision Platforma</h4>
      ${activeHtml}
      <p><strong>Total brut:</strong> ${Number(dashboard.aggregate.grossAmountCents) / 100} RON |
         <strong>Total comision:</strong> ${Number(dashboard.aggregate.feeAmountCents) / 100} RON |
         <strong>Total net (${dashboard.aggregate.netPercent}%):</strong> ${Number(dashboard.aggregate.netAmountCents) / 100} RON</p>
      <h5>Ultimele 3 facturi de comision</h5>
      <table class="compact-table">
        <thead>
          <tr><th>Obligatie</th><th>Status</th><th>Comision</th><th>Net (95%)</th></tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="4">Nu exista inregistrari.</td></tr>'}</tbody>
      </table>
    `;
  } catch (error) {
    wrapper.innerHTML = `
      <h4>Comision Platforma</h4>
      <p class="message">Nu am putut incarca dashboardul de comision: ${escapeHtml(error.message || 'eroare')}</p>
    `;
  }
}

async function maybeShowCommissionPopup(portal) {
  const affiliateId = getAffiliateScopeFromPortal(portal);
  if (!affiliateId) {
    hideCommissionPopup();
    return;
  }

  try {
    const dashboard = await fetchAffiliateCommissionDashboard(affiliateId);
    state.commissionDashboard = dashboard;
    const active = dashboard.activeObligation;
    if (
      !dashboard.requiresPopupDecision ||
      !active ||
      (active.status !== 'PENDING_CONFIRMATION' && active.status !== 'OVERDUE')
    ) {
      hideCommissionPopup();
      return;
    }
    showCommissionPopup(dashboard);
  } catch (error) {
    console.error(error);
  }
}

function showCommissionPopup(dashboard) {
  const active = dashboard.activeObligation;
  if (!active) {
    hideCommissionPopup();
    return;
  }
  elements.commissionPopup.classList.remove('hidden');
  elements.commissionPopup.dataset.affiliateId = dashboard.affiliateId;
  elements.commissionPopup.dataset.obligationId = active.obligationId;
  elements.commissionPopupText.textContent = `Obligatia ${active.obligationId} este in status ${active.status}. Comision de plata: ${
    Number(active.feeAmountCents) / 100
  } RON.`;
  elements.commissionPopupSubtext.textContent = `Net estimat dupa comision (95%): ${
    Number(active.netAmountCents) / 100
  } RON. Scadenta: ${new Date(active.dueAt).toLocaleString()}.`;
  elements.commissionPopupMessage.textContent = '';
  setCommissionContestMode(false);
}

function hideCommissionPopup() {
  elements.commissionPopup.classList.add('hidden');
  elements.commissionPopup.dataset.affiliateId = '';
  elements.commissionPopup.dataset.obligationId = '';
  elements.commissionPopupMessage.textContent = '';
  setCommissionContestMode(false);
}

function setCommissionContestMode(enabled) {
  if (!enabled) {
    elements.commissionPopupContestArea.classList.add('hidden');
    elements.commissionPopupReason.value = '';
    return;
  }
  elements.commissionPopupContestArea.classList.remove('hidden');
  elements.commissionPopupReason.focus();
}

async function handleCommissionPopupConfirm() {
  const affiliateId = String(elements.commissionPopup.dataset.affiliateId || '').trim();
  const obligationId = String(elements.commissionPopup.dataset.obligationId || '').trim();
  if (!affiliateId || !obligationId) {
    return;
  }
  try {
    elements.commissionPopupMessage.textContent = 'Se confirma soldul...';
    await apiRequest('/api/settlement/affiliate/confirm-obligation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ affiliateId, obligationId }),
    });
    hideCommissionPopup();
    const portal = getActivePortal();
    if (portal) {
      await renderPortalContent(portal);
    }
  } catch (error) {
    elements.commissionPopupMessage.textContent =
      error.message || 'Confirmarea soldului a esuat.';
  }
}

async function handleCommissionPopupContest() {
  const affiliateId = String(elements.commissionPopup.dataset.affiliateId || '').trim();
  const obligationId = String(elements.commissionPopup.dataset.obligationId || '').trim();
  const reason = String(elements.commissionPopupReason.value || '').trim();
  if (!affiliateId || !obligationId) {
    return;
  }
  if (!reason) {
    elements.commissionPopupMessage.textContent = 'Motivul contestatiei este obligatoriu.';
    return;
  }
  try {
    elements.commissionPopupMessage.textContent = 'Se trimite contestatia...';
    await apiRequest('/api/settlement/affiliate/contest-obligation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ affiliateId, obligationId, reason }),
    });
    hideCommissionPopup();
    const portal = getActivePortal();
    if (portal) {
      await renderPortalContent(portal);
    }
  } catch (error) {
    elements.commissionPopupMessage.textContent =
      error.message || 'Contestatia nu a putut fi trimisa.';
  }
}

function applySavedOutputs() {
  const blocks = elements.routeView.querySelectorAll('pre[data-output-for]');
  for (const block of blocks) {
    const id = block.getAttribute('data-output-for');
    if (!id) {
      continue;
    }
    const saved = state.outputs.get(id);
    if (saved) {
      block.textContent = saved;
      block.classList.add('has-data');
    }
  }
}

async function runAutoForms() {
  const forms = Array.from(elements.routeView.querySelectorAll('form[data-auto-run="true"]'));
  for (const form of forms) {
    await runAction(form, true);
  }
}

async function runAction(form, silentIfInvalid = false) {
  const actionId = form.getAttribute('data-action-id');
  if (!actionId || !state.currentRoute) {
    return;
  }
  const actionDef = state.currentRoute.actionsById.get(actionId);
  if (!actionDef) {
    return;
  }
  const output = elements.routeView.querySelector(`pre[data-output-for="${actionId}"]`);
  const payload = {};

  for (const field of actionDef.fields) {
    const input = form.elements.namedItem(field.name);
    if (!input) {
      continue;
    }
    const value = normalizeFieldValue(field, input.value);
    if (field.required && isEmpty(value)) {
      if (!silentIfInvalid) {
        writeOutput(output, `Camp obligatoriu lipsa: ${field.label}`);
      }
      return;
    }
    if (!isEmpty(value)) {
      setPayloadValue(payload, field.name, value);
    }
  }

  try {
    writeOutput(output, 'Se ruleaza...');
    const result = await executeAction(actionDef, payload);
    const formatted = JSON.stringify(result, null, 2);
    state.outputs.set(actionDef.id, formatted);
    writeOutput(output, formatted, true);
  } catch (error) {
    const message = `Eroare: ${error.message || 'Actiune esuata'}`;
    state.outputs.set(actionDef.id, message);
    writeOutput(output, message);
  }
}

async function executeAction(definition, payload) {
  if (definition.payload === 'none') {
    return apiRequest(definition.endpoint, { method: definition.method });
  }
  if (definition.payload === 'query') {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(payload)) {
      params.set(key, String(value));
    }
    const path = params.toString() ? `${definition.endpoint}?${params.toString()}` : definition.endpoint;
    return apiRequest(path, { method: definition.method });
  }
  return apiRequest(definition.endpoint, {
    method: definition.method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

function normalizeFieldValue(field, raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : raw;
  if (field.valueType === 'boolean') {
    if (trimmed === '' || trimmed === null || trimmed === undefined) {
      return '';
    }
    if (trimmed === true || trimmed === 'true') {
      return true;
    }
    if (trimmed === false || trimmed === 'false') {
      return false;
    }
    return '';
  }
  if (field.type === 'number') {
    if (trimmed === '') {
      return '';
    }
    const numeric = Number(trimmed);
    return Number.isNaN(numeric) ? '' : numeric;
  }
  return trimmed;
}

function setPayloadValue(target, fieldName, value) {
  const path = String(fieldName).split('.');
  let cursor = target;
  for (let i = 0; i < path.length - 1; i += 1) {
    const key = path[i];
    if (!cursor[key] || typeof cursor[key] !== 'object') {
      cursor[key] = {};
    }
    cursor = cursor[key];
  }
  cursor[path[path.length - 1]] = value;
}

function isEmpty(value) {
  return value === '' || value === undefined || value === null;
}

function writeOutput(element, text, success = false) {
  if (!element) {
    return;
  }
  element.textContent = text;
  if (success) {
    element.classList.add('has-data');
  } else {
    element.classList.remove('has-data');
  }
}

function setActivePortal(portalIdValue, options = { preferHash: false }) {
  const portal = findPortalById(portalIdValue);
  if (!portal) {
    return;
  }
  state.activePortalId = portalId(portal);
  elements.portalSelector.value = state.activePortalId;

  const requestedPath = options.preferHash ? parseHashPath() : '';
  if (requestedPath && portalHasPath(portal, requestedPath)) {
    state.activePath = requestedPath;
  } else {
    state.activePath = portal.landingPath;
    location.hash = `#${encodeURIComponent(portal.landingPath)}`;
  }

  renderMenu(portal);
  void renderPortalContent(portal);
}

function getActivePortal() {
  return findPortalById(state.activePortalId);
}

function findPortalById(value) {
  if (!state.navigation) {
    return null;
  }
  return state.navigation.portals.find((portal) => portalId(portal) === value) || null;
}

function portalId(portal) {
  return `${portal.portalKey}|${portal.role}|${portal.scopeRefId || ''}`;
}

function findDefaultPortalId(navigation) {
  const found = navigation.portals.find((portal) => portal.portalKey === navigation.defaultPortalKey);
  return portalId(found || navigation.portals[0]);
}

function formatPortalLabel(portal) {
  const scope = portal.scopeRefId ? ` (${portal.scopeRefId})` : '';
  return `${portal.title} - ${portal.roleLabel}${scope}`;
}

function portalHasPath(portal, path) {
  if (portal.landingPath === path) {
    return true;
  }
  return portal.menu.some((item) => item.path === path);
}

function parseHashPath() {
  if (!location.hash || location.hash.length < 2) {
    return '';
  }
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return location.hash.slice(1);
  }
}

function formatRoleSummary(roles) {
  if (!Array.isArray(roles) || roles.length === 0) {
    return '-';
  }
  return roles.map((role) => `${role.role}${role.scopeRefId ? `:${role.scopeRefId}` : ''}`).join(', ');
}

function setAuthMessage(message) {
  elements.authMessage.textContent = message || '';
}

function readStoredSession() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken || !parsed?.refreshToken) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

function clearSession() {
  state.session = null;
  state.navigation = null;
  state.user = null;
  state.activePortalId = null;
  state.activePath = '';
  state.currentRoute = null;
  state.commissionDashboard = null;
  state.outputs.clear();
  localStorage.removeItem(STORAGE_KEY);
}

async function fetchJson(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) {
    throw await toApiError(response);
  }
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

async function toApiError(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (body && Array.isArray(body.message)) {
    return new Error(body.message.join('; '));
  }
  if (body && typeof body.message === 'string') {
    return new Error(body.message);
  }
  return new Error(`Request failed (${response.status})`);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
