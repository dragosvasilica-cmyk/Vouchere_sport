const BASE = 'http://localhost:4000/api';

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    throw new Error(`${response.status}: ${JSON.stringify(payload)}`);
  }
  return payload;
}

function buildCnp(prefix, yy, mm, dd, jj = '01', nnn = '001') {
  const base = `${prefix}${yy}${mm}${dd}${jj}${nnn}`;
  const weights = '279146358279';
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(base[i]) * Number(weights[i]);
  }
  let control = sum % 11;
  if (control === 10) {
    control = 1;
  }
  return `${base}${control}`;
}

async function run() {
  const parentLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      email: 'parent@family.local',
      password: 'Password123!',
    },
  });
  const parentToken = parentLogin.accessToken;

  const schoolLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      email: 'school.validator@school.local',
      password: 'Password123!',
    },
  });
  const schoolToken = schoolLogin.accessToken;

  const [streets, schoolClasses, affiliates] = await Promise.all([
    api('/onboarding/public/s2-streets?limit=10'),
    api(
      '/onboarding/public/school-classes?schoolId=20000000-0000-0000-0000-000000000001&academicYear=2025-2026&limit=10',
    ),
    api('/onboarding/public/affiliates-by-sport?sportCode=BASCHET&limit=10'),
  ]);

  if (!streets.length || !schoolClasses.length || !affiliates.length) {
    throw new Error('Missing lookup data: streets/classes/affiliates');
  }

  const uniqueSuffix = String(Date.now()).slice(-3).padStart(3, '0');
  const studentCnp = buildCnp('5', '15', '03', '12', '01', uniqueSuffix);
  const timestamp = Date.now();

  const submit = await api('/onboarding/parent/beneficiary-applications', {
    method: 'POST',
    token: parentToken,
    body: {
      parentFullName: 'Parent Demo User',
      parentCnp: '2890101010010',
      parentPhone: '+40740123456',
      parentEmail: 'parent@family.local',
      addressStreetId: streets[0].id,
      addressNumber: '10',
      addressBlock: 'A1',
      addressStaircase: '1',
      addressApartment: '12',
      parentIdentityDocument: {
        storageProvider: 'LOCAL',
        bucketName: 'parent-docs',
        objectKey: `beneficiary/${timestamp}/parent-ci.jpg`,
        fileName: 'parent-ci.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 120000,
        checksumSha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        documentType: 'ENROLLMENT_PROOF',
      },
      studentFullName: 'Elev Demo Test',
      studentCnp,
      schoolId: '20000000-0000-0000-0000-000000000001',
      classId: schoolClasses[0].id,
      studentIdentityDocument: {
        storageProvider: 'LOCAL',
        bucketName: 'student-docs',
        objectKey: `beneficiary/${timestamp}/student-doc.jpg`,
        fileName: 'student-doc.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 130000,
        checksumSha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        documentType: 'ENROLLMENT_PROOF',
      },
      sportCode: 'BASCHET',
      affiliateId: affiliates[0].id,
      coachOrGroupName: 'Grupa U12',
      academicYear: '2025-2026',
      declarationSingleFunding: true,
      declarationAttendance: true,
      declarationGdpr: true,
      declarationProfileUpdate: true,
    },
  });

  const pending = await api(
    '/onboarding/school/pending-beneficiary-applications?schoolId=20000000-0000-0000-0000-000000000001&status=PENDING_SCHOOL_VALIDATION&limit=20',
    { token: schoolToken },
  );

  const approve = await api('/onboarding/school/approve-beneficiary-application', {
    method: 'POST',
    token: schoolToken,
    body: {
      applicationId: submit.persisted.applicationId,
      schoolId: '20000000-0000-0000-0000-000000000001',
    },
  });

  const parentApplications = await api('/onboarding/parent/beneficiary-applications?limit=5', {
    token: parentToken,
  });

  console.log(
    JSON.stringify(
      {
        submittedApplicationId: submit.persisted.applicationId,
        schoolPendingCount: pending.length,
        approvedTokenCode: approve.persisted.tokenCode,
        approvedProgramCycleId: approve.persisted.programCycleId,
        parentLatestStatus: parentApplications[0]?.status,
        parentLatestToken: parentApplications[0]?.tokenCode,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

