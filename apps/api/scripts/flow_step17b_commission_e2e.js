const { Client } = require('pg');

const BASE = 'http://localhost:4000/api';
const DEFAULT_DB_URL = 'postgresql://postgres:postgres@localhost:5432/sport2edu';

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

async function expectError(run, label) {
  try {
    await run();
  } catch (error) {
    return String(error.message || label);
  }
  throw new Error(`Expected error for: ${label}`);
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

function getCurrentMonthBounds() {
  const now = new Date();
  const cycleYear = now.getUTCFullYear();
  const cycleMonth = now.getUTCMonth() + 1;
  const periodStart = new Date(Date.UTC(cycleYear, cycleMonth - 1, 1)).toISOString().slice(0, 10);
  const periodEnd = new Date(Date.UTC(cycleYear, cycleMonth, 0)).toISOString().slice(0, 10);
  return { cycleYear, cycleMonth, periodStart, periodEnd };
}

async function setupCurrentMonthProgramCycle(adminToken) {
  const bounds = getCurrentMonthBounds();
  const result = await api('/onboarding/municipality/setup-program-cycle', {
    method: 'POST',
    token: adminToken,
    body: {
      cycleYear: bounds.cycleYear,
      cycleMonth: bounds.cycleMonth,
      periodStart: bounds.periodStart,
      periodEnd: bounds.periodEnd,
      pointsPerStudent: 250,
      totalBudgetCents: 500000000,
    },
  });
  return result.persisted.programCycleId;
}

async function cleanupAffiliateCycleArtifacts(input) {
  const db = new Client({
    connectionString: process.env.DATABASE_URL || DEFAULT_DB_URL,
  });
  await db.connect();
  try {
    await db.query('BEGIN');

    await db.query(
      `
        DELETE FROM affiliates.affiliate_platform_obligation
        WHERE affiliate_id = $1
      `,
      [input.affiliateId],
    );

    const proposalRes = await db.query(
      `
        SELECT id
        FROM municipality.reimbursement_proposal
        WHERE program_cycle_id = $1
          AND affiliate_id_ref = $2
      `,
      [input.programCycleId, input.affiliateId],
    );
    const proposalIds = proposalRes.rows.map((row) => row.id);

    if (proposalIds.length > 0) {
      await db.query(
        `
          DELETE FROM municipality.payment_batch_item
          WHERE proposal_id = ANY($1::uuid[])
        `,
        [proposalIds],
      );
      await db.query(
        `
          DELETE FROM municipality.reimbursement_line
          WHERE proposal_id = ANY($1::uuid[])
        `,
        [proposalIds],
      );
      await db.query(
        `
          DELETE FROM municipality.reimbursement_proposal
          WHERE id = ANY($1::uuid[])
        `,
        [proposalIds],
      );
    }

    await db.query(
      `
        DELETE FROM municipality.eligibility_result
        WHERE program_cycle_id = $1
          AND affiliate_id_ref = $2
      `,
      [input.programCycleId, input.affiliateId],
    );

    await db.query(
      `
        UPDATE affiliates.monthly_closure
        SET closure_status = 'OPEN'::affiliates.monthly_closure_status,
            closed_at = NULL,
            reopened_at = now(),
            reopen_reason = 'E2E cleanup pre-run',
            updated_at = now(),
            updated_by_user_id = $3
        WHERE affiliate_id = $1
          AND program_cycle_id_ref = $2
      `,
      [input.affiliateId, input.programCycleId, input.actorUserId],
    );

    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}

async function run() {
  const affiliateId = '10000000-0000-0000-0000-000000000002';
  const schoolId = '20000000-0000-0000-0000-000000000002';
  const sportCode = 'SWIM';

  const parentLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'parent2@family.local', password: 'Password123!' },
  });
  const schoolLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'school.validator.2@school.local', password: 'Password123!' },
  });
  const managerLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'manager2@club.local', password: 'Password123!' },
  });
  const adminLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'admin@sport2edu.local', password: 'Password123!' },
  });

  const parentToken = parentLogin.accessToken;
  const schoolToken = schoolLogin.accessToken;
  const managerToken = managerLogin.accessToken;
  const adminToken = adminLogin.accessToken;
  const adminUserId = adminLogin.user?.id ?? '00000000-0000-0000-0000-000000000001';

  const [streets, classes, affiliates] = await Promise.all([
    api('/onboarding/public/s2-streets?limit=10'),
    api(`/onboarding/public/school-classes?schoolId=${schoolId}&academicYear=2025-2026&limit=10`),
    api(`/onboarding/public/affiliates-by-sport?sportCode=${sportCode}&limit=10`),
  ]);
  if (!streets.length || !classes.length) {
    throw new Error('Lipsesc lookup-uri pentru strazi sau clase.');
  }
  const targetAffiliate = affiliates.find((entry) => entry.id === affiliateId) ?? affiliates[0];
  if (!targetAffiliate) {
    throw new Error(`Nu exista afiliat activ pentru ${sportCode}.`);
  }

  const currentCycleId = await setupCurrentMonthProgramCycle(adminToken);
  await cleanupAffiliateCycleArtifacts({
    affiliateId: targetAffiliate.id,
    programCycleId: currentCycleId,
    actorUserId: adminUserId,
  });

  const timestamp = Date.now();
  const cnpSuffix = String(Math.floor(Math.random() * 900) + 100);
  const studentCnp = buildCnp('6', '15', '03', '12', '01', cnpSuffix);

  const submit = await api('/onboarding/parent/beneficiary-applications', {
    method: 'POST',
    token: parentToken,
    body: {
      parentFullName: 'Parent Demo User',
      parentCnp: '2890101010010',
      parentPhone: '+40740123456',
      parentEmail: 'parent2@family.local',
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
      studentFullName: 'Elev Commission Flow',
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
      sportCode,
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
      objectKey: `flow-step17b/${timestamp}/medical.pdf`,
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

  await api('/attendance/calculate-eligibility', {
    method: 'POST',
    token: adminToken,
    body: {
      affiliateId: targetAffiliate.id,
      programCycleId: scanned.programCycleId,
    },
  });

  await api('/settlement/generate-proposals', {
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

  const commissionDashboard1 = await api(
    `/settlement/affiliate/commission-dashboard?affiliateId=${targetAffiliate.id}`,
    { token: managerToken },
  );
  if (!commissionDashboard1.activeObligation?.obligationId) {
    throw new Error('Nu exista obligatie activa de comision dupa confirm-proposal.');
  }
  const obligationId = commissionDashboard1.activeObligation.obligationId;

  const blockedPending = await expectError(
    () =>
      api('/attendance/mark-present', {
        method: 'POST',
        token: managerToken,
        body: {
          affiliateId: targetAffiliate.id,
          plannedSessionId: rows[0].plannedSessionId,
          enrollmentId: scanned.enrollmentId,
          studentId: scanned.studentId,
        },
      }),
    'mark-present blocked when pending confirmation',
  );

  const contested = await api('/settlement/affiliate/contest-obligation', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      obligationId,
      reason: 'Comisionul necesita reverificare pe baza raportului intern al clubului.',
    },
  });

  const blockedContested = await expectError(
    () =>
      api('/attendance/mark-present', {
        method: 'POST',
        token: managerToken,
        body: {
          affiliateId: targetAffiliate.id,
          plannedSessionId: rows[0].plannedSessionId,
          enrollmentId: scanned.enrollmentId,
          studentId: scanned.studentId,
        },
      }),
    'mark-present blocked when contested',
  );

  const confirmed = await api('/settlement/affiliate/confirm-obligation', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      obligationId,
    },
  });

  await api('/attendance/reopen-month', {
    method: 'POST',
    token: adminToken,
    body: {
      affiliateId: targetAffiliate.id,
      programCycleId: scanned.programCycleId,
      reason: 'Test operational post-confirmare comision',
    },
  });

  const markAfterConfirm = await api('/attendance/mark-present', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: targetAffiliate.id,
      plannedSessionId: rows[0].plannedSessionId,
      enrollmentId: scanned.enrollmentId,
      studentId: scanned.studentId,
      note: 'post confirm comision',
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

  const commissionDashboard2 = await api(
    `/settlement/affiliate/commission-dashboard?affiliateId=${targetAffiliate.id}`,
    { token: managerToken },
  );

  console.log(
    JSON.stringify(
      {
        affiliateId: targetAffiliate.id,
        sportCode,
        applicationId: submit.persisted.applicationId,
        tokenCode: approve.persisted.tokenCode,
        programCycleId: scanned.programCycleId,
        obligationId,
        obligationContestedStatus: contested.status,
        obligationConfirmedStatus: confirmed.status,
        blockedPending,
        blockedContested,
        markAfterConfirmStatus: markAfterConfirm.newStatus,
        paymentBatchId: batch.paymentBatchId,
        paymentExportFile: exported.fileName,
        reconciledBatchStatus: reconciled.batchStatus,
        latestCommissionStatuses: commissionDashboard2.lastThreeInvoices.map((entry) => entry.status),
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
