import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { PG_POOL } from '../../../common/db/postgres.constants';
import { assertAttendanceTransition } from '../attendance.state-machine';
import {
  AttendanceChangeReason,
  AttendanceGridQueryInput,
  AttendanceSource,
  AttendanceStatus,
  AttendanceTransitionInput,
  UploadMedicalDocumentInput,
} from '../attendance.types';
import {
  AttendanceGridRow,
  AttendanceRepository,
  AttendanceTransitionResult,
} from './attendance.repository';

interface SessionContextRow {
  planned_session_id: string;
  program_cycle_id_ref: string;
  affiliate_id: string;
  student_id_ref: string;
}

interface AttendanceRecordRow {
  id: string;
  attendance_status: AttendanceStatus;
  medical_document_id_ref: string | null;
}

interface ClosureRow {
  closure_status: string;
}

interface IdRow {
  id: string;
}

interface ThresholdRow {
  attendance_threshold_pct: string;
}

interface ClosureStatusRow {
  closure_status: string;
  closed_at: Date | null;
  reopened_at: Date | null;
}

interface EligibilityAggregateRow {
  enrollment_id: string;
  student_id_ref: string;
  token_id: string | null;
  total_sessions: number;
  attended_sessions: number;
  medical_valid_sessions: number;
}

interface TokenScanRow {
  id: string;
  token_code: string;
  program_cycle_id: string;
  student_id_ref: string;
  parent_user_id_ref: string | null;
  token_status: string;
  assigned_affiliate_id_ref: string | null;
  assigned_at: Date | null;
}

interface ProgramCyclePeriodRow {
  id: string;
  period_start: string;
  period_end: string;
}

interface TrainingGroupRow {
  id: string;
}

interface BlockingObligationRow {
  id: string;
  status: string;
  due_at: Date;
}

@Injectable()
export class PostgresAttendanceRepository implements AttendanceRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async scanVoucher(input: {
    affiliateId: string;
    tokenCode: string;
    actorUserId: string;
    trainingGroupId?: string;
    trainingGroupName?: string;
    sessionDurationMinutes?: number;
    sessionStartsHour?: number;
  }): Promise<{
    tokenId: string;
    tokenCode: string;
    tokenStatus: string;
    programCycleId: string;
    studentId: string;
    parentUserId: string | null;
    enrollmentId: string;
    trainingGroupId: string;
    createdPlannedSessions: number;
    assignedAt: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const tokenRes = await client.query<TokenScanRow>(
        `
          SELECT
            mt.id,
            mt.token_code,
            mt.program_cycle_id,
            mt.student_id_ref,
            mt.parent_user_id_ref,
            mt.token_status::text AS token_status,
            mt.assigned_affiliate_id_ref,
            mt.assigned_at
          FROM municipality.monthly_token mt
          WHERE mt.token_code = $1
          LIMIT 1
          FOR UPDATE
        `,
        [input.tokenCode],
      );
      if ((tokenRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Voucherul scanat nu exista.');
      }
      const token = tokenRes.rows[0];

      const forbiddenStatuses = ['CANCELLED', 'EXPIRED', 'SETTLED'];
      if (forbiddenStatuses.includes(token.token_status)) {
        throw new BadRequestException(
          `Voucherul nu poate fi folosit deoarece are status ${token.token_status}.`,
        );
      }

      if (token.assigned_affiliate_id_ref && token.assigned_affiliate_id_ref !== input.affiliateId) {
        throw new BadRequestException(
          'Voucherul este deja asociat altui afiliat pentru aceasta luna.',
        );
      }

      const programCycleRes = await client.query<ProgramCyclePeriodRow>(
        `
          SELECT
            pc.id,
            pc.period_start::text AS period_start,
            pc.period_end::text AS period_end
          FROM municipality.program_cycle pc
          WHERE pc.id = $1
          LIMIT 1
        `,
        [token.program_cycle_id],
      );
      if ((programCycleRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Program cycle inexistent pentru voucherul scanat.');
      }
      const programCycle = programCycleRes.rows[0];

      const trainingGroupId = await this.ensureTrainingGroup(client, {
        affiliateId: input.affiliateId,
        actorUserId: input.actorUserId,
        explicitTrainingGroupId: input.trainingGroupId,
        requestedTrainingGroupName: input.trainingGroupName,
      });

      await client.query(
        `
          UPDATE affiliates.monthly_enrollment
          SET is_current = FALSE,
              disassociated_at = now(),
              updated_at = now(),
              updated_by_user_id = $4
          WHERE student_id_ref = $1
            AND program_cycle_id_ref = $2
            AND is_current = TRUE
            AND affiliate_id <> $3
        `,
        [token.student_id_ref, token.program_cycle_id, input.affiliateId, input.actorUserId],
      );

      const sameEnrollmentRes = await client.query<IdRow>(
        `
          SELECT id
          FROM affiliates.monthly_enrollment
          WHERE student_id_ref = $1
            AND program_cycle_id_ref = $2
            AND affiliate_id = $3
            AND is_current = TRUE
          LIMIT 1
          FOR UPDATE
        `,
        [token.student_id_ref, token.program_cycle_id, input.affiliateId],
      );

      let enrollmentId = '';
      if ((sameEnrollmentRes.rowCount ?? 0) > 0) {
        enrollmentId = sameEnrollmentRes.rows[0].id;
        await client.query(
          `
            UPDATE affiliates.monthly_enrollment
            SET token_id_ref = $2,
                parent_user_id_ref = $3,
                training_group_id = $4,
                enrollment_status = 'ACTIVE'::affiliates.monthly_enrollment_status,
                is_current = TRUE,
                disassociated_at = NULL,
                updated_at = now(),
                updated_by_user_id = $5
            WHERE id = $1
          `,
          [
            enrollmentId,
            token.id,
            token.parent_user_id_ref,
            trainingGroupId,
            input.actorUserId,
          ],
        );
      } else {
        const enrollmentRes = await client.query<IdRow>(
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
              $7,
              $7
            )
            RETURNING id
          `,
          [
            token.program_cycle_id,
            token.id,
            token.student_id_ref,
            token.parent_user_id_ref,
            input.affiliateId,
            trainingGroupId,
            input.actorUserId,
          ],
        );
        enrollmentId = enrollmentRes.rows[0].id;
      }

      const tokenUpdateRes = await client.query<TokenScanRow>(
        `
          UPDATE municipality.monthly_token
          SET token_status = 'ASSIGNED_TO_AFFILIATE'::municipality.token_status,
              assigned_affiliate_id_ref = $2,
              assigned_at = now(),
              invalidated_reason = NULL,
              updated_at = now(),
              updated_by_user_id = $3
          WHERE id = $1
          RETURNING
            id,
            token_code,
            program_cycle_id,
            student_id_ref,
            parent_user_id_ref,
            token_status::text AS token_status,
            assigned_affiliate_id_ref,
            assigned_at
        `,
        [token.id, input.affiliateId, input.actorUserId],
      );
      const updatedToken = tokenUpdateRes.rows[0];

      await client.query(
        `
          INSERT INTO affiliates.monthly_closure (
            affiliate_id,
            program_cycle_id_ref,
            closure_status,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'OPEN'::affiliates.monthly_closure_status,
            $3,
            $3
          )
          ON CONFLICT (affiliate_id, program_cycle_id_ref)
          DO UPDATE
            SET closure_status = 'OPEN'::affiliates.monthly_closure_status,
                closed_at = NULL,
                closed_by_user_id_ref = NULL,
                reopened_at = NULL,
                reopened_by_user_id_ref = NULL,
                reopen_reason = NULL,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
        `,
        [input.affiliateId, token.program_cycle_id, input.actorUserId],
      );

      const createdPlannedSessions = await this.ensurePlannedSessionsForCycle(client, {
        affiliateId: input.affiliateId,
        trainingGroupId,
        programCycleId: token.program_cycle_id,
        periodStart: programCycle.period_start,
        periodEnd: programCycle.period_end,
        actorUserId: input.actorUserId,
        sessionDurationMinutes: input.sessionDurationMinutes ?? 90,
        sessionStartsHour: input.sessionStartsHour ?? 17,
      });

      await client.query('COMMIT');
      return {
        tokenId: updatedToken.id,
        tokenCode: updatedToken.token_code,
        tokenStatus: updatedToken.token_status,
        programCycleId: updatedToken.program_cycle_id,
        studentId: updatedToken.student_id_ref,
        parentUserId: updatedToken.parent_user_id_ref,
        enrollmentId,
        trainingGroupId,
        createdPlannedSessions,
        assignedAt: (updatedToken.assigned_at ?? new Date()).toISOString(),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getGrid(input: AttendanceGridQueryInput): Promise<AttendanceGridRow[]> {
    const result = await this.pool.query<AttendanceGridRow>(
      `
        SELECT
          ps.id AS "plannedSessionId",
          ps.session_date::text AS "sessionDate",
          ps.starts_at::text AS "startsAt",
          ps.ends_at::text AS "endsAt",
          ps.session_status AS "sessionStatus",
          ps.training_group_id::text AS "trainingGroupId",
          me.id AS "enrollmentId",
          me.student_id_ref::text AS "studentId",
          ar.id::text AS "attendanceRecordId",
          ar.attendance_status::text AS "attendanceStatus",
          ar.medical_document_id_ref::text AS "medicalDocumentIdRef",
          ar.last_changed_at::text AS "lastChangedAt"
        FROM affiliates.planned_session ps
        JOIN affiliates.monthly_enrollment me
          ON me.affiliate_id = ps.affiliate_id
         AND me.program_cycle_id_ref = ps.program_cycle_id_ref
         AND me.training_group_id = ps.training_group_id
         AND me.enrollment_status IN ('ACTIVE', 'PENDING', 'CLOSED')
        LEFT JOIN affiliates.attendance_record ar
          ON ar.planned_session_id = ps.id
         AND ar.enrollment_id = me.id
        WHERE ps.affiliate_id = $1
          AND ps.program_cycle_id_ref = $2
          AND ($3::uuid IS NULL OR ps.training_group_id = $3::uuid)
        ORDER BY ps.session_date, ps.starts_at, me.student_id_ref
      `,
      [input.affiliateId, input.programCycleId, input.trainingGroupId ?? null],
    );
    return result.rows;
  }

  async transitionAttendance(input: AttendanceTransitionInput): Promise<AttendanceTransitionResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.ensureAffiliateAttendanceOperational(client, input.affiliateId);
      const context = await this.getSessionContext(client, input);
      await this.ensureMonthOpen(client, context.affiliate_id, context.program_cycle_id_ref);

      const existing = await this.getAttendanceRecord(client, input.plannedSessionId, input.enrollmentId);
      const oldStatus = existing?.attendance_status ?? AttendanceStatus.AbsentNeutral;

      assertAttendanceTransition(oldStatus, input.targetStatus, {
        requireDocumentForMedicalValid: true,
        medicalDocumentIdRef: input.medicalDocumentIdRef ?? existing?.medical_document_id_ref ?? undefined,
      });

      const upsertRes = await client.query<AttendanceRecordRow>(
        `
          INSERT INTO affiliates.attendance_record (
            planned_session_id,
            enrollment_id,
            student_id_ref,
            attendance_status,
            status_source,
            medical_document_id_ref,
            medical_reason_note,
            marked_at,
            marked_by_user_id_ref,
            last_changed_at,
            last_changed_by_user_id_ref,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            $4::affiliates.attendance_status,
            $5::affiliates.attendance_source,
            $6,
            $7,
            now(),
            $8,
            now(),
            $8,
            $8,
            $8
          )
          ON CONFLICT (planned_session_id, enrollment_id)
          DO UPDATE
            SET attendance_status = EXCLUDED.attendance_status,
                status_source = EXCLUDED.status_source,
                medical_document_id_ref = COALESCE(EXCLUDED.medical_document_id_ref, affiliates.attendance_record.medical_document_id_ref),
                medical_reason_note = COALESCE(EXCLUDED.medical_reason_note, affiliates.attendance_record.medical_reason_note),
                last_changed_at = now(),
                last_changed_by_user_id_ref = EXCLUDED.last_changed_by_user_id_ref,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id, attendance_status, medical_document_id_ref
        `,
        [
          input.plannedSessionId,
          input.enrollmentId,
          input.studentId,
          input.targetStatus,
          input.source,
          input.medicalDocumentIdRef ?? null,
          input.note ?? null,
          input.actorUserId,
        ],
      );

      const upserted = upsertRes.rows[0];

      if (oldStatus !== upserted.attendance_status || input.reason !== AttendanceChangeReason.ManualUpdate) {
        await this.insertChangeLog(
          client,
          upserted.id,
          oldStatus,
          upserted.attendance_status,
          input.reason,
          input.note,
          input.actorUserId,
        );
      } else {
        await this.insertChangeLog(
          client,
          upserted.id,
          oldStatus,
          upserted.attendance_status,
          input.reason,
          input.note ?? 'idempotent manual state set',
          input.actorUserId,
        );
      }

      await client.query('COMMIT');
      return {
        attendanceRecordId: upserted.id,
        oldStatus,
        newStatus: upserted.attendance_status,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async uploadMedicalDocument(input: UploadMedicalDocumentInput): Promise<{
    attendanceRecordId: string;
    documentId: string;
    documentValidationId: string;
    status: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.ensureAffiliateAttendanceOperational(client, input.affiliateId);

      const context = await this.getSessionContext(client, {
        affiliateId: input.affiliateId,
        plannedSessionId: input.plannedSessionId,
        enrollmentId: input.enrollmentId,
        studentId: input.studentId,
      });
      await this.ensureMonthOpen(client, context.affiliate_id, context.program_cycle_id_ref);

      const initialTransition = await this.transitionAttendanceWithClient(client, {
        affiliateId: input.affiliateId,
        plannedSessionId: input.plannedSessionId,
        enrollmentId: input.enrollmentId,
        studentId: input.studentId,
        actorUserId: input.actorUserId,
        targetStatus: AttendanceStatus.MedicalPendingDocument,
        source: AttendanceSource.ManualClick,
        reason: AttendanceChangeReason.ManualUpdate,
        note: input.medicalReasonNote,
      });

      const docRes = await client.query<IdRow>(
        `
          INSERT INTO audit.document (
            storage_provider,
            bucket_name,
            object_key,
            file_name,
            mime_type,
            file_size_bytes,
            checksum_sha256,
            document_type,
            scan_status,
            uploaded_by_user_id_ref,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1::audit.storage_provider,
            $2,
            $3,
            $4,
            $5,
            $6,
            $7,
            'MEDICAL_EXEMPTION'::audit.document_type,
            'PENDING'::audit.file_scan_status,
            $8,
            $8,
            $8
          )
          RETURNING id
        `,
        [
          input.storageProvider,
          input.bucketName,
          input.objectKey,
          input.fileName,
          input.mimeType,
          input.fileSizeBytes,
          input.checksumSha256,
          input.actorUserId,
        ],
      );
      const documentId = docRes.rows[0].id;

      const docValidationRes = await client.query<IdRow>(
        `
          INSERT INTO audit.document_validation (
            document_id,
            validation_status,
            created_by_user_id
          )
          VALUES ($1, 'PENDING'::audit.document_validation_status, $2)
          RETURNING id
        `,
        [documentId, input.actorUserId],
      );

      await client.query(
        `
          INSERT INTO audit.document_link (
            document_id,
            domain_name,
            entity_name,
            entity_id_ref,
            link_purpose,
            linked_by_user_id_ref,
            created_by_user_id
          )
          VALUES (
            $1,
            'AFFILIATES'::audit.domain_name,
            'attendance_record',
            $2,
            'MEDICAL_SUPPORT'::audit.document_link_purpose,
            $3,
            $3
          )
          ON CONFLICT (document_id, domain_name, entity_name, entity_id_ref, link_purpose)
          DO NOTHING
        `,
        [documentId, initialTransition.attendanceRecordId, input.actorUserId],
      );

      await client.query(
        `
          UPDATE affiliates.attendance_record
          SET medical_document_id_ref = $2,
              medical_reason_note = COALESCE($3, medical_reason_note),
              last_changed_at = now(),
              last_changed_by_user_id_ref = $4,
              updated_at = now(),
              updated_by_user_id = $4
          WHERE id = $1
        `,
        [
          initialTransition.attendanceRecordId,
          documentId,
          input.medicalReasonNote ?? null,
          input.actorUserId,
        ],
      );

      await client.query('COMMIT');
      return {
        attendanceRecordId: initialTransition.attendanceRecordId,
        documentId,
        documentValidationId: docValidationRes.rows[0].id,
        status: AttendanceStatus.MedicalPendingDocument,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async validateMedicalDocument(input: {
    attendanceRecordId: string;
    documentId: string;
    actorUserId: string;
  }): Promise<AttendanceTransitionResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.updateDocumentValidation(client, input.documentId, 'VALID', input.actorUserId, null);

      const result = await this.transitionByAttendanceIdWithClient(client, {
        attendanceRecordId: input.attendanceRecordId,
        actorUserId: input.actorUserId,
        targetStatus: AttendanceStatus.MedicalValid,
        source: AttendanceSource.SystemUpdate,
        reason: AttendanceChangeReason.DocumentValidated,
      });

      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async rejectMedicalDocument(input: {
    attendanceRecordId: string;
    documentId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<AttendanceTransitionResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.updateDocumentValidation(
        client,
        input.documentId,
        'REJECTED',
        input.actorUserId,
        input.reason ?? null,
      );

      const result = await this.transitionByAttendanceIdWithClient(client, {
        attendanceRecordId: input.attendanceRecordId,
        actorUserId: input.actorUserId,
        targetStatus: AttendanceStatus.MedicalRejected,
        source: AttendanceSource.SystemUpdate,
        reason: AttendanceChangeReason.DocumentRejected,
        note: input.reason,
      });

      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async closeMonth(input: {
    affiliateId: string;
    programCycleId: string;
    actorUserId: string;
  }): Promise<{ closureStatus: string; closedAt: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.ensureAffiliateAttendanceOperational(client, input.affiliateId);

      const result = await client.query<ClosureStatusRow>(
        `
          INSERT INTO affiliates.monthly_closure (
            affiliate_id,
            program_cycle_id_ref,
            closure_status,
            closed_at,
            closed_by_user_id_ref,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES ($1, $2, 'CLOSED'::affiliates.monthly_closure_status, now(), $3, $3, $3)
          ON CONFLICT (affiliate_id, program_cycle_id_ref)
          DO UPDATE
            SET closure_status = 'CLOSED'::affiliates.monthly_closure_status,
                closed_at = now(),
                closed_by_user_id_ref = $3,
                updated_at = now(),
                updated_by_user_id = $3
          RETURNING closure_status, closed_at, reopened_at
        `,
        [input.affiliateId, input.programCycleId, input.actorUserId],
      );

      await client.query('COMMIT');
      return {
        closureStatus: result.rows[0].closure_status,
        closedAt: (result.rows[0].closed_at ?? new Date()).toISOString(),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async reopenMonth(input: {
    affiliateId: string;
    programCycleId: string;
    actorUserId: string;
    reason: string;
  }): Promise<{ closureStatus: string; reopenedAt: string; reason: string }> {
    const result = await this.pool.query<ClosureStatusRow>(
      `
        INSERT INTO affiliates.monthly_closure (
          affiliate_id,
          program_cycle_id_ref,
          closure_status,
          reopened_at,
          reopened_by_user_id_ref,
          reopen_reason,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES ($1, $2, 'REOPENED'::affiliates.monthly_closure_status, now(), $3, $4, $3, $3)
        ON CONFLICT (affiliate_id, program_cycle_id_ref)
        DO UPDATE
          SET closure_status = 'REOPENED'::affiliates.monthly_closure_status,
              reopened_at = now(),
              reopened_by_user_id_ref = $3,
              reopen_reason = $4,
              updated_at = now(),
              updated_by_user_id = $3
        RETURNING closure_status, closed_at, reopened_at
      `,
      [input.affiliateId, input.programCycleId, input.actorUserId, input.reason],
    );

    return {
      closureStatus: result.rows[0].closure_status,
      reopenedAt: (result.rows[0].reopened_at ?? new Date()).toISOString(),
      reason: input.reason,
    };
  }

  async calculateEligibility(input: {
    affiliateId: string;
    programCycleId: string;
    actorUserId: string;
  }): Promise<{
    processed: number;
    eligible: number;
    ineligible: number;
    skippedNoToken: number;
    thresholdPct: number;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const closureRes = await client.query<ClosureRow>(
        `
          SELECT closure_status
          FROM affiliates.monthly_closure
          WHERE affiliate_id = $1
            AND program_cycle_id_ref = $2
          LIMIT 1
        `,
        [input.affiliateId, input.programCycleId],
      );
      if (closureRes.rowCount === 0 || closureRes.rows[0].closure_status !== 'CLOSED') {
        throw new BadRequestException(
          'Eligibility can be calculated only after month is CLOSED for the affiliate',
        );
      }

      const thresholdRes = await client.query<ThresholdRow>(
        `
          SELECT attendance_threshold_pct
          FROM municipality.program_cycle
          WHERE id = $1
          LIMIT 1
        `,
        [input.programCycleId],
      );
      if (thresholdRes.rowCount === 0) {
        throw new BadRequestException('Program cycle not found');
      }
      const thresholdPct = Number(thresholdRes.rows[0].attendance_threshold_pct);

      const aggregatesRes = await client.query<EligibilityAggregateRow>(
        `
          SELECT
            me.id AS enrollment_id,
            me.student_id_ref,
            mt.id AS token_id,
            COALESCE(
              COUNT(ps.id) FILTER (WHERE ps.session_status <> 'CANCELLED'),
              0
            )::int AS total_sessions,
            COALESCE(
              COUNT(ps.id) FILTER (WHERE ar.attendance_status = 'PRESENT'),
              0
            )::int AS attended_sessions,
            COALESCE(
              COUNT(ps.id) FILTER (WHERE ar.attendance_status = 'MEDICAL_VALID'),
              0
            )::int AS medical_valid_sessions
          FROM affiliates.monthly_enrollment me
          LEFT JOIN affiliates.planned_session ps
            ON ps.affiliate_id = me.affiliate_id
           AND ps.program_cycle_id_ref = me.program_cycle_id_ref
           AND ps.training_group_id = me.training_group_id
          LEFT JOIN affiliates.attendance_record ar
            ON ar.planned_session_id = ps.id
           AND ar.enrollment_id = me.id
          LEFT JOIN municipality.monthly_token mt
            ON mt.program_cycle_id = me.program_cycle_id_ref
           AND mt.student_id_ref = me.student_id_ref
          WHERE me.affiliate_id = $1
            AND me.program_cycle_id_ref = $2
            AND me.enrollment_status IN ('ACTIVE', 'CLOSED', 'TRANSFERRED')
          GROUP BY me.id, me.student_id_ref, mt.id
        `,
        [input.affiliateId, input.programCycleId],
      );

      let eligible = 0;
      let ineligible = 0;
      let skippedNoToken = 0;

      for (const row of aggregatesRes.rows) {
        if (!row.token_id) {
          skippedNoToken += 1;
          continue;
        }

        const qualifyingSessions = row.attended_sessions + row.medical_valid_sessions;
        const achievedPct =
          row.total_sessions > 0 ? (qualifyingSessions * 100.0) / row.total_sessions : 0;
        const achievedPctRounded = Number(achievedPct.toFixed(2));
        const isEligible = achievedPctRounded >= thresholdPct;

        if (isEligible) {
          eligible += 1;
        } else {
          ineligible += 1;
        }

        const versionRes = await client.query<{ next_version: number }>(
          `
            SELECT COALESCE(MAX(calculation_version), 0) + 1 AS next_version
            FROM municipality.eligibility_result
            WHERE token_id = $1
          `,
          [row.token_id],
        );
        const nextVersion = versionRes.rows[0].next_version;

        await client.query(
          `
            UPDATE municipality.eligibility_result
            SET is_current = FALSE,
                updated_at = now(),
                updated_by_user_id = $2
            WHERE token_id = $1
              AND is_current = TRUE
          `,
          [row.token_id, input.actorUserId],
        );

        await client.query(
          `
            INSERT INTO municipality.eligibility_result (
              program_cycle_id,
              token_id,
              affiliate_id_ref,
              student_id_ref,
              total_sessions,
              attended_sessions,
              medical_valid_sessions,
              qualifying_sessions,
              threshold_pct,
              achieved_pct,
              is_eligible,
              calculation_version,
              is_current,
              calculated_at,
              calculated_by_user_id_ref,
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
              $7,
              $8,
              $9,
              $10,
              $11,
              $12,
              TRUE,
              now(),
              $13,
              $13,
              $13
            )
          `,
          [
            input.programCycleId,
            row.token_id,
            input.affiliateId,
            row.student_id_ref,
            row.total_sessions,
            row.attended_sessions,
            row.medical_valid_sessions,
            qualifyingSessions,
            thresholdPct,
            achievedPctRounded,
            isEligible,
            nextVersion,
            input.actorUserId,
          ],
        );

        await client.query(
          `
            UPDATE municipality.monthly_token
            SET token_status = $2::municipality.token_status,
                eligible_at = CASE WHEN $3 THEN now() ELSE NULL END,
                invalidated_reason = CASE WHEN $3 THEN NULL ELSE 'attendance threshold not met' END,
                updated_at = now(),
                updated_by_user_id = $4
            WHERE id = $1
          `,
          [
            row.token_id,
            isEligible ? 'ELIGIBLE_FOR_SETTLEMENT' : 'INELIGIBLE',
            isEligible,
            input.actorUserId,
          ],
        );
      }

      await client.query('COMMIT');
      return {
        processed: aggregatesRes.rows.length,
        eligible,
        ineligible,
        skippedNoToken,
        thresholdPct,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async ensureTrainingGroup(
    client: PoolClient,
    input: {
      affiliateId: string;
      actorUserId: string;
      explicitTrainingGroupId?: string;
      requestedTrainingGroupName?: string;
    },
  ): Promise<string> {
    if (input.explicitTrainingGroupId) {
      const checkRes = await client.query<TrainingGroupRow>(
        `
          SELECT id
          FROM affiliates.training_group
          WHERE id = $1
            AND affiliate_id = $2
            AND is_active = TRUE
          LIMIT 1
        `,
        [input.explicitTrainingGroupId, input.affiliateId],
      );
      if ((checkRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Training group-ul selectat nu apartine afiliatului.');
      }
      return checkRes.rows[0].id;
    }

    const groupName = (input.requestedTrainingGroupName || 'Grupa Generala').trim();
    const existingRes = await client.query<TrainingGroupRow>(
      `
        SELECT id
        FROM affiliates.training_group
        WHERE affiliate_id = $1
          AND lower(group_name) = lower($2)
          AND is_active = TRUE
        ORDER BY id
        LIMIT 1
      `,
      [input.affiliateId, groupName],
    );
    if ((existingRes.rowCount ?? 0) > 0) {
      return existingRes.rows[0].id;
    }

    const baseCodeRaw = groupName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30);
    const groupCode = `${baseCodeRaw || 'GRUPA'}-${Date.now().toString().slice(-4)}`;

    const insertRes = await client.query<TrainingGroupRow>(
      `
        INSERT INTO affiliates.training_group (
          affiliate_id,
          affiliate_sport_id,
          group_code,
          group_name,
          is_active,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES (
          $1,
          (
            SELECT id
            FROM affiliates.affiliate_sport
            WHERE affiliate_id = $1
              AND is_active = TRUE
            ORDER BY id
            LIMIT 1
          ),
          $2,
          $3,
          TRUE,
          $4,
          $4
        )
        RETURNING id
      `,
      [input.affiliateId, groupCode, groupName, input.actorUserId],
    );
    return insertRes.rows[0].id;
  }

  private async ensurePlannedSessionsForCycle(
    client: PoolClient,
    input: {
      affiliateId: string;
      trainingGroupId: string;
      programCycleId: string;
      periodStart: string;
      periodEnd: string;
      actorUserId: string;
      sessionDurationMinutes: number;
      sessionStartsHour: number;
    },
  ): Promise<number> {
    const existingCountRes = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM affiliates.planned_session
        WHERE affiliate_id = $1
          AND training_group_id = $2
          AND program_cycle_id_ref = $3
          AND session_status <> 'CANCELLED'::affiliates.planned_session_status
      `,
      [input.affiliateId, input.trainingGroupId, input.programCycleId],
    );
    if (Number(existingCountRes.rows[0].count) > 0) {
      return 0;
    }

    const start = new Date(`${input.periodStart}T00:00:00.000Z`);
    const end = new Date(`${input.periodEnd}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      throw new BadRequestException('Interval invalid pentru program cycle.');
    }

    const startsAtHour = Math.max(0, Math.min(23, Math.floor(input.sessionStartsHour)));
    const durationMinutes = Math.max(30, Math.min(300, Math.floor(input.sessionDurationMinutes)));
    const endMinutesOfDay = startsAtHour * 60 + durationMinutes;
    const endsAtHour = Math.floor(endMinutesOfDay / 60) % 24;
    const endsAtMinutes = endMinutesOfDay % 60;

    const startsAt = `${String(startsAtHour).padStart(2, '0')}:00`;
    const endsAt = `${String(endsAtHour).padStart(2, '0')}:${String(endsAtMinutes).padStart(2, '0')}`;

    let created = 0;
    for (
      let cursor = new Date(start.getTime());
      cursor.getTime() <= end.getTime();
      cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)
    ) {
      const weekDay = cursor.getUTCDay();
      if (weekDay !== 2 && weekDay !== 4) {
        continue;
      }

      const sessionDate = cursor.toISOString().slice(0, 10);
      const insertRes = await client.query(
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
            $5,
            $6,
            'PLANNED'::affiliates.planned_session_status,
            $7,
            $7
          )
          ON CONFLICT (training_group_id, session_date, starts_at)
          DO NOTHING
        `,
        [
          input.affiliateId,
          input.trainingGroupId,
          input.programCycleId,
          sessionDate,
          startsAt,
          endsAt,
          input.actorUserId,
        ],
      );
      created += insertRes.rowCount ?? 0;
    }

    return created;
  }

  private async getSessionContext(
    client: PoolClient,
    input: {
      plannedSessionId: string;
      enrollmentId: string;
      affiliateId: string;
      studentId: string;
    },
  ): Promise<SessionContextRow> {
    const result = await client.query<SessionContextRow>(
      `
        SELECT
          ps.id AS planned_session_id,
          ps.program_cycle_id_ref,
          ps.affiliate_id,
          me.student_id_ref
        FROM affiliates.planned_session ps
        JOIN affiliates.monthly_enrollment me
          ON me.id = $2
        WHERE ps.id = $1
          AND ps.affiliate_id = $3
          AND me.affiliate_id = $3
        FOR UPDATE OF ps, me
      `,
      [input.plannedSessionId, input.enrollmentId, input.affiliateId],
    );

    if (result.rowCount === 0) {
      throw new BadRequestException('Invalid session/enrollment/affiliate combination');
    }

    const row = result.rows[0];
    if (row.student_id_ref !== input.studentId) {
      throw new BadRequestException('Student does not match enrollment');
    }

    return row;
  }

  private async ensureMonthOpen(
    client: PoolClient,
    affiliateId: string,
    programCycleId: string,
  ): Promise<void> {
    const closure = await client.query<ClosureRow>(
      `
        SELECT closure_status
        FROM affiliates.monthly_closure
        WHERE affiliate_id = $1
          AND program_cycle_id_ref = $2
        LIMIT 1
      `,
      [affiliateId, programCycleId],
    );
    if (closure.rowCount === 0) {
      return;
    }
    if (closure.rows[0].closure_status === 'CLOSED') {
      throw new BadRequestException('Month is closed for this affiliate and program cycle');
    }
  }

  private async ensureAffiliateAttendanceOperational(
    client: PoolClient,
    affiliateId: string,
  ): Promise<void> {
    await client.query(
      `
        UPDATE affiliates.affiliate_platform_obligation
        SET status = 'OVERDUE'::affiliates.affiliate_platform_obligation_status,
            updated_at = now()
        WHERE affiliate_id = $1
          AND due_at < now()
          AND status IN (
            'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status,
            'CONFIRMED'::affiliates.affiliate_platform_obligation_status,
            'INVOICED'::affiliates.affiliate_platform_obligation_status,
            'CONTESTED'::affiliates.affiliate_platform_obligation_status
          )
      `,
      [affiliateId],
    );

    const blockingRes = await client.query<BlockingObligationRow>(
      `
        SELECT id, status::text AS status, due_at
        FROM affiliates.affiliate_platform_obligation
        WHERE affiliate_id = $1
          AND status IN (
            'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status,
            'CONTESTED'::affiliates.affiliate_platform_obligation_status,
            'OVERDUE'::affiliates.affiliate_platform_obligation_status
          )
        ORDER BY
          CASE status
            WHEN 'OVERDUE'::affiliates.affiliate_platform_obligation_status THEN 0
            WHEN 'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status THEN 1
            ELSE 2
          END,
          due_at ASC
        LIMIT 1
      `,
      [affiliateId],
    );

    if ((blockingRes.rowCount ?? 0) === 0) {
      return;
    }

    const block = blockingRes.rows[0];
    if (block.status === 'PENDING_CONFIRMATION') {
      throw new BadRequestException(
        `Pontaj blocat: exista sold de comision neconfirmat (obligatia ${block.id}).`,
      );
    }
    if (block.status === 'CONTESTED') {
      throw new BadRequestException(
        `Pontaj blocat: exista o contestatie activa la comision (obligatia ${block.id}).`,
      );
    }
    throw new BadRequestException(
      `Pontaj blocat: exista o obligatie comision restanta (obligatia ${block.id}, scadenta ${block.due_at.toISOString()}).`,
    );
  }

  private async getAttendanceRecord(
    client: PoolClient,
    plannedSessionId: string,
    enrollmentId: string,
  ): Promise<AttendanceRecordRow | undefined> {
    const result = await client.query<AttendanceRecordRow>(
      `
        SELECT id, attendance_status, medical_document_id_ref
        FROM affiliates.attendance_record
        WHERE planned_session_id = $1
          AND enrollment_id = $2
        FOR UPDATE
      `,
      [plannedSessionId, enrollmentId],
    );

    if (result.rowCount === 0) {
      return undefined;
    }
    return result.rows[0];
  }

  private async insertChangeLog(
    client: PoolClient,
    attendanceRecordId: string,
    oldStatus: AttendanceStatus,
    newStatus: AttendanceStatus,
    changeReason: AttendanceChangeReason,
    note: string | undefined,
    actorUserId: string,
  ): Promise<void> {
    await client.query(
      `
        INSERT INTO affiliates.attendance_change_log (
          attendance_record_id,
          old_status,
          new_status,
          change_reason,
          note,
          changed_by_user_id_ref,
          created_by_user_id
        )
        VALUES (
          $1,
          $2::affiliates.attendance_status,
          $3::affiliates.attendance_status,
          $4::affiliates.attendance_change_reason,
          $5,
          $6,
          $6
        )
      `,
      [attendanceRecordId, oldStatus, newStatus, changeReason, note ?? null, actorUserId],
    );
  }

  private async updateDocumentValidation(
    client: PoolClient,
    documentId: string,
    status: 'VALID' | 'REJECTED',
    actorUserId: string,
    reason: string | null,
  ): Promise<void> {
    await client.query(
      `
        INSERT INTO audit.document_validation (
          document_id,
          validation_status,
          validated_by_user_id_ref,
          validated_at,
          rejection_reason,
          created_by_user_id
        )
        VALUES (
          $1,
          $2::audit.document_validation_status,
          $3,
          now(),
          $4,
          $3
        )
      `,
      [documentId, status, actorUserId, reason],
    );
  }

  private async transitionAttendanceWithClient(
    client: PoolClient,
    input: AttendanceTransitionInput,
  ): Promise<AttendanceTransitionResult> {
    const existing = await this.getAttendanceRecord(client, input.plannedSessionId, input.enrollmentId);
    const oldStatus = existing?.attendance_status ?? AttendanceStatus.AbsentNeutral;
    assertAttendanceTransition(oldStatus, input.targetStatus, {
      requireDocumentForMedicalValid: true,
      medicalDocumentIdRef: input.medicalDocumentIdRef ?? existing?.medical_document_id_ref ?? undefined,
    });

    const upsertRes = await client.query<AttendanceRecordRow>(
      `
        INSERT INTO affiliates.attendance_record (
          planned_session_id,
          enrollment_id,
          student_id_ref,
          attendance_status,
          status_source,
          medical_document_id_ref,
          medical_reason_note,
          marked_at,
          marked_by_user_id_ref,
          last_changed_at,
          last_changed_by_user_id_ref,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES (
          $1,
          $2,
          $3,
          $4::affiliates.attendance_status,
          $5::affiliates.attendance_source,
          $6,
          $7,
          now(),
          $8,
          now(),
          $8,
          $8,
          $8
        )
        ON CONFLICT (planned_session_id, enrollment_id)
        DO UPDATE
          SET attendance_status = EXCLUDED.attendance_status,
              status_source = EXCLUDED.status_source,
              medical_document_id_ref = COALESCE(EXCLUDED.medical_document_id_ref, affiliates.attendance_record.medical_document_id_ref),
              medical_reason_note = COALESCE(EXCLUDED.medical_reason_note, affiliates.attendance_record.medical_reason_note),
              last_changed_at = now(),
              last_changed_by_user_id_ref = EXCLUDED.last_changed_by_user_id_ref,
              updated_at = now(),
              updated_by_user_id = EXCLUDED.updated_by_user_id
        RETURNING id, attendance_status, medical_document_id_ref
      `,
      [
        input.plannedSessionId,
        input.enrollmentId,
        input.studentId,
        input.targetStatus,
        input.source,
        input.medicalDocumentIdRef ?? null,
        input.note ?? null,
        input.actorUserId,
      ],
    );

    const upserted = upsertRes.rows[0];
    await this.insertChangeLog(
      client,
      upserted.id,
      oldStatus,
      upserted.attendance_status,
      input.reason,
      input.note,
      input.actorUserId,
    );

    return {
      attendanceRecordId: upserted.id,
      oldStatus,
      newStatus: upserted.attendance_status,
    };
  }

  private async transitionByAttendanceIdWithClient(
    client: PoolClient,
    input: {
      attendanceRecordId: string;
      actorUserId: string;
      targetStatus: AttendanceStatus;
      source: AttendanceSource;
      reason: AttendanceChangeReason;
      note?: string;
    },
  ): Promise<AttendanceTransitionResult> {
    const result = await client.query<{
      id: string;
      planned_session_id: string;
      enrollment_id: string;
      student_id_ref: string;
      attendance_status: AttendanceStatus;
      medical_document_id_ref: string | null;
    }>(
      `
        SELECT id, planned_session_id, enrollment_id, student_id_ref, attendance_status, medical_document_id_ref
        FROM affiliates.attendance_record
        WHERE id = $1
        FOR UPDATE
      `,
      [input.attendanceRecordId],
    );
    if (result.rowCount === 0) {
      throw new BadRequestException('Attendance record not found');
    }

    const record = result.rows[0];
    const oldStatus = record.attendance_status;
    assertAttendanceTransition(oldStatus, input.targetStatus, {
      requireDocumentForMedicalValid: true,
      medicalDocumentIdRef: record.medical_document_id_ref ?? undefined,
    });

    const updateRes = await client.query<AttendanceRecordRow>(
      `
        UPDATE affiliates.attendance_record
        SET attendance_status = $2::affiliates.attendance_status,
            status_source = $3::affiliates.attendance_source,
            last_changed_at = now(),
            last_changed_by_user_id_ref = $4,
            updated_at = now(),
            updated_by_user_id = $4
        WHERE id = $1
        RETURNING id, attendance_status, medical_document_id_ref
      `,
      [record.id, input.targetStatus, input.source, input.actorUserId],
    );
    const updated = updateRes.rows[0];

    await this.insertChangeLog(
      client,
      record.id,
      oldStatus,
      updated.attendance_status,
      input.reason,
      input.note,
      input.actorUserId,
    );

    return {
      attendanceRecordId: record.id,
      oldStatus,
      newStatus: updated.attendance_status,
    };
  }
}
