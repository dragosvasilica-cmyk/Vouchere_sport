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
  const affiliateId = '10000000-0000-0000-0000-000000000001';
  const schoolId = '20000000-0000-0000-0000-000000000001';

  const parentLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'parent@family.local', password: 'Password123!' },
  });
  const schoolLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'school.validator@school.local', password: 'Password123!' },
  });
  const managerLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'manager@club.local', password: 'Password123!' },
  });
  const adminLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'admin@sport2edu.local', password: 'Password123!' },
  });

  const parentToken = parentLogin.accessToken;
  const schoolToken = schoolLogin.accessToken;
  const managerToken = managerLogin.accessToken;
  const adminToken = adminLogin.accessToken;

  const [streets, classes, affiliates] = await Promise.all([
    api('/onboarding/public/s2-streets?limit=10'),
    api(`/onboarding/public/school-classes?schoolId=${schoolId}&academicYear=2025-2026&limit=10`),
    api('/onboarding/public/affiliates-by-sport?sportCode=BASCHET&limit=10'),
  ]);
  if (!streets.length || !classes.length) {
    throw new Error('Lipsesc lookup-uri pentru strazi sau clase.');
  }
  const targetAffiliate = affiliates.find((entry) => entry.id === affiliateId) ?? affiliates[0];
  if (!targetAffiliate) {
    throw new Error('Nu exista afiliat activ pentru BASCHET.');
  }

  const timestamp = Date.now();
  const cnpSuffix = String(timestamp).slice(-3).padStart(3, '0');
  const studentCnp = buildCnp('5', '15', '03', '12', '01', cnpSuffix);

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
      studentFullName: 'Elev FullApi Flow',
      studentCnp,
      schoolId,
      classId: classes[0].id,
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
      affiliateId: targetAffiliate.id,
      coachOrGroupName: 'Grupa U12',
      academicYear: '2025-2026',
      declarationSingleFunding: true,
      declarationAttendance: true,
      declarationGdpr: true,
      declarationProfileUpdate: true,
    },
  });

  const approve = await api('/onboarding/school/approve-beneficiary-application', {
    method: 'POST',
    token: schoolToken,
    body: {
      applicationId: submit.persisted.applicationId,
      schoolId,
    },
  });

  const scanned = await api('/attendance/scan-voucher', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      tokenCode: approve.persisted.tokenCode,
      trainingGroupName: 'Grupa U12',
      sessionStartsHour: 17,
      sessionDurationMinutes: 90,
    },
  });

  const grid = await api(
    `/attendance/grid?affiliateId=${targetAffiliate.id}&programCycleId=${scanned.programCycleId}&trainingGroupId=${scanned.trainingGroupId}`,
    {
      token: managerToken,
    },
  );

  const rows = grid.rows
    .filter(
      (row) =>
        row.enrollmentId === scanned.enrollmentId &&
        row.studentId === scanned.studentId &&
        row.trainingGroupId === scanned.trainingGroupId,
    )
    .sort((a, b) => `${a.sessionDate} ${a.startsAt}`.localeCompare(`${b.sessionDate} ${b.startsAt}`));

  if (rows.length < 5) {
    throw new Error(`Sesiuni insuficiente pentru pontaj: ${rows.length}`);
  }

  for (let i = 0; i < 4; i += 1) {
    await api('/attendance/mark-present', {
      method: 'POST',
      token: managerToken,
      body: {
        affiliateId: targetAffiliate.id,
        plannedSessionId: rows[i].plannedSessionId,
        enrollmentId: scanned.enrollmentId,
        studentId: scanned.studentId,
      },
    });
  }

  const medicalRow = rows[4];
  await api('/attendance/mark-medical-pending', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      plannedSessionId: medicalRow.plannedSessionId,
      enrollmentId: scanned.enrollmentId,
      studentId: scanned.studentId,
      note: 'Scutit medical',
    },
  });

  const upload = await api('/attendance/upload-medical-document', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      plannedSessionId: medicalRow.plannedSessionId,
      enrollmentId: scanned.enrollmentId,
      studentId: scanned.studentId,
      storageProvider: 'LOCAL',
      bucketName: 'medical-docs',
      objectKey: `flow-step16/${timestamp}/medical.pdf`,
      fileName: 'medical.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 120000,
      checksumSha256: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      medicalReasonNote: 'document justificativ',
    },
  });

  await api('/attendance/validate-medical-document', {
    method: 'POST',
    token: adminToken,
    body: {
      attendanceRecordId: upload.attendanceRecordId,
      documentId: upload.documentId,
    },
  });

  await api('/attendance/close-month', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      programCycleId: scanned.programCycleId,
    },
  });

  const eligibility = await api('/attendance/calculate-eligibility', {
    method: 'POST',
    token: adminToken,
    body: {
      affiliateId: targetAffiliate.id,
      programCycleId: scanned.programCycleId,
    },
  });

  const generated = await api('/settlement/generate-proposals', {
    method: 'POST',
    token: adminToken,
    body: {
      programCycleId: scanned.programCycleId,
      affiliateId: targetAffiliate.id,
    },
  });

  await api('/settlement/confirm-proposal', {
    method: 'POST',
    token: managerToken,
    body: {
      programCycleId: scanned.programCycleId,
      affiliateId: targetAffiliate.id,
    },
  });

  const proposals = await api(
    `/settlement/municipality/proposals?programCycleId=${scanned.programCycleId}&affiliateId=${targetAffiliate.id}&limit=20&offset=0`,
    { token: adminToken },
  );
  if (!proposals.rows.length) {
    throw new Error('Nu exista propuneri decont pentru aprobare.');
  }
  const proposalId = proposals.rows[0].proposalId;

  await api('/settlement/approve-proposal', {
    method: 'POST',
    token: adminToken,
    body: { proposalId },
  });

  const batch = await api('/settlement/create-payment-batch', {
    method: 'POST',
    token: adminToken,
    body: { programCycleId: scanned.programCycleId },
  });

  const exported = await api('/settlement/export-payment-xml', {
    method: 'POST',
    token: adminToken,
    body: { paymentBatchId: batch.paymentBatchId },
  });

  const batchItems = await api(
    `/settlement/municipality/payment-batch-items?paymentBatchId=${batch.paymentBatchId}&limit=50&offset=0`,
    { token: adminToken },
  );
  const targetItem = batchItems.rows.find((row) => row.proposalId === proposalId) ?? batchItems.rows[0];

  const reconciled = await api('/settlement/reconcile-payment-item', {
    method: 'POST',
    token: adminToken,
    body: {
      paymentBatchItemId: targetItem.paymentBatchItemId,
      status: 'CONFIRMED',
    },
  });

  const parentApplications = await api('/onboarding/parent/beneficiary-applications?limit=5', {
    token: parentToken,
  });

  console.log(
    JSON.stringify(
      {
        applicationId: submit.persisted.applicationId,
        tokenCode: approve.persisted.tokenCode,
        programCycleId: scanned.programCycleId,
        enrollmentId: scanned.enrollmentId,
        trainingGroupId: scanned.trainingGroupId,
        createdPlannedSessions: scanned.createdPlannedSessions,
        gridRows: rows.length,
        eligibility,
        generated,
        paymentBatchId: batch.paymentBatchId,
        paymentExportFile: exported.fileName,
        reconciledStatus: reconciled.batchStatus,
        latestParentApplicationStatus: parentApplications[0]?.status,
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

