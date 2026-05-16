const { Client } = require('pg');

const BASE = 'http://localhost:4000/api';

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = { message: await response.text() };
    }
    const message = Array.isArray(payload?.message)
      ? payload.message.join('; ')
      : payload?.message || `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return null;
  }
  return response.json();
}

async function login(email, password) {
  const data = await api('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  return data.accessToken;
}

function getMonthBounds(offsetMonths = 0) {
  const now = new Date();
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, 1));
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth() + 1;
  const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { year, month, start, end };
}

function getCycleBoundsForRun(suffix) {
  const lastDigit = Number(suffix.slice(-1));
  const offset = Number.isNaN(lastDigit) ? 1 : lastDigit + 1;
  return getMonthBounds(offset);
}

function getCurrentMonthBounds() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { year, month, start, end };
}

async function cleanupAffiliateCycleArtifacts(db, input) {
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
          updated_at = now()
      WHERE affiliate_id = $1
        AND program_cycle_id_ref = $2
    `,
    [input.affiliateId, input.programCycleId],
  );
}

async function run() {
  const report = {};
  const schools = await api('/onboarding/public/schools?limit=20');
  const affiliates = await api('/onboarding/public/affiliates?limit=20');
  if (!schools.length || !affiliates.length) {
    throw new Error('No public schools/affiliates available');
  }

  report.publicLists = { schools: schools.length, affiliates: affiliates.length };

  const school = schools.find((entry) => entry.id === '20000000-0000-0000-0000-000000000002');
  const affiliate = affiliates.find((entry) => entry.id === '10000000-0000-0000-0000-000000000002');
  if (!school || !affiliate) {
    throw new Error('Datele demo pentru school2/affiliate2 lipsesc din seed-ul local.');
  }
  const suffix = String(Date.now()).slice(-6);
  const parentEmail = `flow.parent.${suffix}@family.local`;

  const parentSelf = await api('/onboarding/public/self-register', {
    method: 'POST',
    body: {
      email: parentEmail,
      password: 'Password123!',
      firstName: 'Flow',
      lastName: 'Parent',
      studentFirstName: 'FlowStudent',
      studentLastName: suffix,
      schoolId: school.id,
      affiliateId: affiliate.id,
      academicYear: '2025-2026',
      relationshipType: 'MOTHER',
    },
  });

  let blockedBeforeSchoolValidation = false;
  try {
    await login(parentEmail, 'Password123!');
  } catch {
    blockedBeforeSchoolValidation = true;
  }

  const schoolToken = await login('school.validator.2@school.local', 'Password123!');
  await api('/onboarding/school/validate-student', {
    method: 'POST',
    token: schoolToken,
    body: {
      schoolId: school.id,
      studentId: parentSelf.persisted.studentId,
      academicYear: '2025-2026',
      status: 'VALIDATED',
    },
  });
  await login(parentEmail, 'Password123!');

  const adminToken = await login('admin@sport2edu.local', 'Password123!');
  const bounds = getCycleBoundsForRun(suffix);
  const setup = await api('/onboarding/municipality/setup-program-cycle', {
    method: 'POST',
    token: adminToken,
    body: {
      cycleYear: bounds.year,
      cycleMonth: bounds.month,
      periodStart: bounds.start,
      periodEnd: bounds.end,
      pointsPerStudent: 250,
      totalBudgetCents: 3000000,
    },
  });
  const programCycleId = setup.persisted.programCycleId;

  const db = new Client({
    connectionString: 'postgresql://postgres:postgres@localhost:5432/sport2edu',
  });
  await db.connect();

  let trainingGroupId = '';
  let enrollmentId = '';
  let tokenId = '';

  try {
    await cleanupAffiliateCycleArtifacts(db, {
      affiliateId: affiliate.id,
      programCycleId,
    });

    const groupExisting = await db.query(
      `SELECT id FROM affiliates.training_group WHERE affiliate_id = $1 AND group_code = 'FLOW-GRP-001' LIMIT 1`,
      [affiliate.id],
    );
    if ((groupExisting.rowCount ?? 0) > 0) {
      trainingGroupId = groupExisting.rows[0].id;
    } else {
      const groupInserted = await db.query(
        `
          INSERT INTO affiliates.training_group (
            affiliate_id,
            affiliate_sport_id,
            group_code,
            group_name,
            age_min,
            age_max,
            is_active,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            (SELECT id FROM affiliates.affiliate_sport WHERE affiliate_id = $1 ORDER BY id LIMIT 1),
            'FLOW-GRP-001',
            'Flow Group 001',
            8,
            16,
            TRUE,
            $2,
            $2
          )
          RETURNING id
        `,
        [affiliate.id, parentSelf.persisted.userId],
      );
      trainingGroupId = groupInserted.rows[0].id;
    }

    const tokenExisting = await db.query(
      `SELECT id FROM municipality.monthly_token WHERE program_cycle_id = $1 AND student_id_ref = $2 LIMIT 1`,
      [programCycleId, parentSelf.persisted.studentId],
    );
    if ((tokenExisting.rowCount ?? 0) > 0) {
      tokenId = tokenExisting.rows[0].id;
      await db.query(
        `
          UPDATE municipality.monthly_token
          SET parent_user_id_ref = $2,
              token_status = 'ASSIGNED_TO_AFFILIATE'::municipality.token_status,
              assigned_affiliate_id_ref = $3,
              assigned_at = now(),
              points_allocated = 250,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE id = $1
        `,
        [tokenId, parentSelf.persisted.userId, affiliate.id],
      );
    } else {
      const tokenInserted = await db.query(
        `
          INSERT INTO municipality.monthly_token (
            program_cycle_id,
            student_id_ref,
            parent_user_id_ref,
            token_code,
            points_allocated,
            token_status,
            assigned_affiliate_id_ref,
            assigned_at,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            $4,
            250,
            'ASSIGNED_TO_AFFILIATE'::municipality.token_status,
            $5,
            now(),
            $3,
            $3
          )
          RETURNING id
        `,
        [
          programCycleId,
          parentSelf.persisted.studentId,
          parentSelf.persisted.userId,
          `FLOW-${Date.now()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
          affiliate.id,
        ],
      );
      tokenId = tokenInserted.rows[0].id;
    }

    const enrollmentExisting = await db.query(
      `
        SELECT id
        FROM affiliates.monthly_enrollment
        WHERE student_id_ref = $1
          AND program_cycle_id_ref = $2
          AND is_current = TRUE
        LIMIT 1
      `,
      [parentSelf.persisted.studentId, programCycleId],
    );
    if ((enrollmentExisting.rowCount ?? 0) > 0) {
      enrollmentId = enrollmentExisting.rows[0].id;
      await db.query(
        `
          UPDATE affiliates.monthly_enrollment
          SET token_id_ref = $2,
              parent_user_id_ref = $3,
              affiliate_id = $4,
              training_group_id = $5,
              enrollment_status = 'ACTIVE'::affiliates.monthly_enrollment_status,
              is_current = TRUE,
              updated_at = now(),
              updated_by_user_id = $3
          WHERE id = $1
        `,
        [enrollmentId, tokenId, parentSelf.persisted.userId, affiliate.id, trainingGroupId],
      );
    } else {
      const enrollmentInserted = await db.query(
        `
          INSERT INTO affiliates.monthly_enrollment (
            program_cycle_id_ref,
            token_id_ref,
            student_id_ref,
            parent_user_id_ref,
            affiliate_id,
            training_group_id,
            enrollment_status,
            is_current,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            $4,
            $5,
            $6,
            'ACTIVE'::affiliates.monthly_enrollment_status,
            TRUE,
            $4,
            $4
          )
          RETURNING id
        `,
        [
          programCycleId,
          tokenId,
          parentSelf.persisted.studentId,
          parentSelf.persisted.userId,
          affiliate.id,
          trainingGroupId,
        ],
      );
      enrollmentId = enrollmentInserted.rows[0].id;
    }

    await db.query(
      `
        INSERT INTO affiliates.monthly_closure (
          affiliate_id,
          program_cycle_id_ref,
          closure_status,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES ($1, $2, 'OPEN'::affiliates.monthly_closure_status, $3, $3)
        ON CONFLICT (affiliate_id, program_cycle_id_ref)
        DO UPDATE
          SET closure_status = 'OPEN'::affiliates.monthly_closure_status,
              closed_at = NULL,
              reopened_at = NULL,
              reopen_reason = NULL,
              updated_at = now(),
              updated_by_user_id = EXCLUDED.updated_by_user_id
      `,
      [affiliate.id, programCycleId, parentSelf.persisted.userId],
    );

    const firstDay = new Date(`${bounds.start}T00:00:00.000Z`);
    for (let index = 0; index < 8; index += 1) {
      const sessionDate = new Date(firstDay.getTime() + index * 3 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      await db.query(
        `
          INSERT INTO affiliates.planned_session (
            affiliate_id,
            training_group_id,
            program_cycle_id_ref,
            session_date,
            starts_at,
            ends_at,
            session_status,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            $4,
            '17:00',
            '18:30',
            'PLANNED'::affiliates.planned_session_status,
            $5,
            $5
          )
          ON CONFLICT (training_group_id, session_date, starts_at)
          DO NOTHING
        `,
        [affiliate.id, trainingGroupId, programCycleId, sessionDate, parentSelf.persisted.userId],
      );
    }
  } finally {
    await db.end();
  }

  const managerToken = await login('manager2@club.local', 'Password123!');
  const grid = await api(
    `/attendance/grid?affiliateId=${affiliate.id}&programCycleId=${programCycleId}&trainingGroupId=${trainingGroupId}`,
    { token: managerToken },
  );

  const rows = (grid.rows || [])
    .filter((row) => row.studentId === parentSelf.persisted.studentId && row.enrollmentId === enrollmentId)
    .sort((a, b) => `${a.sessionDate} ${a.startsAt}`.localeCompare(`${b.sessionDate} ${b.startsAt}`));

  for (let i = 0; i < 4; i += 1) {
    await api('/attendance/mark-present', {
      method: 'POST',
      token: managerToken,
      body: {
        affiliateId: affiliate.id,
        plannedSessionId: rows[i].plannedSessionId,
        enrollmentId,
        studentId: parentSelf.persisted.studentId,
      },
    });
  }

  const medicalRow = rows[4];
  const medicalPending = await api('/attendance/mark-medical-pending', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: affiliate.id,
      plannedSessionId: medicalRow.plannedSessionId,
      enrollmentId,
      studentId: parentSelf.persisted.studentId,
      note: 'medical pending',
    },
  });
  const upload = await api('/attendance/upload-medical-document', {
    method: 'POST',
    token: managerToken,
    body: {
      affiliateId: affiliate.id,
      plannedSessionId: medicalRow.plannedSessionId,
      enrollmentId,
      studentId: parentSelf.persisted.studentId,
      storageProvider: 'LOCAL',
      bucketName: 'medical-docs',
      objectKey: `flow/${suffix}/medical.pdf`,
      fileName: 'medical.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 120000,
      checksumSha256: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      medicalReasonNote: 'medical test',
    },
  });

  await api('/attendance/close-month', {
    method: 'POST',
    token: managerToken,
    body: { affiliateId: affiliate.id, programCycleId },
  });

  await api('/attendance/validate-medical-document', {
    method: 'POST',
    token: adminToken,
    body: {
      attendanceRecordId: upload.attendanceRecordId,
      documentId: upload.documentId,
    },
  });

  const eligibility = await api('/attendance/calculate-eligibility', {
    method: 'POST',
    token: adminToken,
    body: { affiliateId: affiliate.id, programCycleId },
  });
  const generated = await api('/settlement/generate-proposals', {
    method: 'POST',
    token: adminToken,
    body: { programCycleId, affiliateId: affiliate.id },
  });
  const confirmed = await api('/settlement/confirm-proposal', {
    method: 'POST',
    token: managerToken,
    body: { programCycleId, affiliateId: affiliate.id },
  });
  const proposals = await api(
    `/settlement/municipality/proposals?programCycleId=${programCycleId}&affiliateId=${affiliate.id}&limit=10&offset=0`,
    { token: adminToken },
  );
  const approved = await api('/settlement/approve-proposal', {
    method: 'POST',
    token: adminToken,
    body: { proposalId: proposals.rows[0].proposalId },
  });
  const batch = await api('/settlement/create-payment-batch', {
    method: 'POST',
    token: adminToken,
    body: { programCycleId },
  });
  const exportXml = await api('/settlement/export-payment-xml', {
    method: 'POST',
    token: adminToken,
    body: { paymentBatchId: batch.paymentBatchId },
  });
  const batchItems = await api(
    `/settlement/municipality/payment-batch-items?paymentBatchId=${batch.paymentBatchId}&limit=10&offset=0`,
    { token: adminToken },
  );
  const reconciled = await api('/settlement/reconcile-payment-item', {
    method: 'POST',
    token: adminToken,
    body: {
      paymentBatchItemId: batchItems.rows[0].paymentBatchItemId,
      status: 'CONFIRMED',
    },
  });

  report.flow = {
    blockedBeforeSchoolValidation,
    programCycleId,
    enrollmentId,
    tokenId,
    attendanceRows: rows.length,
    medicalAttendanceRecordId: medicalPending.attendanceRecordId,
    medicalDocumentId: upload.documentId,
    eligibility,
    generated,
    confirmed,
    approved,
    paymentBatchId: batch.paymentBatchId,
    exportedFileName: exportXml.fileName,
    reconciled,
  };

  console.log(JSON.stringify(report, null, 2));
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
