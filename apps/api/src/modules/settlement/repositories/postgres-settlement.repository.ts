import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { Pool, PoolClient } from 'pg';
import { PG_POOL } from '../../../common/db/postgres.constants';
import { SettlementRepository } from './settlement.repository';

interface EligibleRow {
  token_id: string;
  affiliate_id_ref: string;
  student_id_ref: string;
  points_allocated: number | string;
}

interface ProposalRow {
  id: string;
  proposal_status: string;
}

interface IdRow {
  id: string;
}

interface ConfirmRow {
  id: string;
  program_cycle_id: string;
  affiliate_id_ref: string;
  proposed_amount_cents: number | string;
  proposal_status: string;
  confirmed_at: Date;
}

interface ApproveRow {
  id: string;
  proposal_status: string;
  approved_at: Date;
}

interface RejectRow {
  id: string;
  proposal_status: string;
  rejected_reason: string;
}

interface BatchSourceRow {
  proposal_id: string;
  affiliate_id_ref: string;
  proposed_amount_cents: number | string;
  iban: string;
}

interface BatchRow {
  id: string;
  batch_reference: string;
  batch_status: string;
}

interface ExportItemRow {
  id: string;
  affiliate_id_ref: string;
  affiliate_iban: string;
  amount_cents: number | string;
}

interface ReconcileItemRow {
  id: string;
  payment_batch_id: string;
  item_status: string;
}

interface BatchAggregationRow {
  total_count: number | string;
  confirmed_count: number | string;
  failed_count: number | string;
}

interface CountRow {
  total: number | string;
}

interface ProposalListRow {
  id: string;
  program_cycle_id: string;
  affiliate_id_ref: string;
  proposal_status: string;
  proposed_points: number | string;
  proposed_amount_cents: number | string;
  confirmed_at: Date | null;
  approved_at: Date | null;
  rejected_reason: string | null;
  updated_at: Date;
}

interface PaymentBatchListRow {
  id: string;
  program_cycle_id: string;
  batch_reference: string;
  batch_status: string;
  total_amount_cents: number | string;
  total_affiliates: number | string;
  exported_at: Date | null;
  settled_at: Date | null;
  updated_at: Date;
}

interface PaymentBatchItemListRow {
  id: string;
  payment_batch_id: string;
  proposal_id: string;
  affiliate_id_ref: string;
  affiliate_iban: string;
  amount_cents: number | string;
  item_status: string;
  failure_reason: string | null;
  updated_at: Date;
}

interface ObligationRow {
  id: string;
  status: string;
  gross_amount_cents: number | string;
  fee_percent: number | string;
  fee_amount_cents: number | string;
  due_at: Date;
  issued_at: Date;
  source_period_label: string | null;
  invoice_reference: string | null;
  contest_reason: string | null;
}

interface ActiveContractRow {
  id: string;
  fee_percent: number | string;
}

interface ProgramCycleCodeRow {
  cycle_code: string;
}

interface CommissionAggregateRow {
  gross_amount_cents: number | string;
  fee_amount_cents: number | string;
}

interface ConfirmObligationRow {
  id: string;
  status: string;
  confirmed_at: Date;
}

interface ContestObligationRow {
  id: string;
  status: string;
  contested_at: Date;
  contest_reason: string;
}

@Injectable()
export class PostgresSettlementRepository implements SettlementRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async generateProposals(input: {
    programCycleId: string;
    actorUserId: string;
    actorRole?: string;
    pointValueCents: number;
    affiliateId?: string;
  }): Promise<{
    proposals: number;
    lines: number;
    totalPoints: number;
    totalAmountCents: number;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const eligibleRes = await client.query<EligibleRow>(
        `
          SELECT
            er.token_id,
            er.affiliate_id_ref,
            er.student_id_ref,
            mt.points_allocated
          FROM municipality.eligibility_result er
          JOIN municipality.monthly_token mt
            ON mt.id = er.token_id
          WHERE er.program_cycle_id = $1
            AND er.is_current = TRUE
            AND er.is_eligible = TRUE
            AND mt.token_status = 'ELIGIBLE_FOR_SETTLEMENT'::municipality.token_status
            AND ($2::uuid IS NULL OR er.affiliate_id_ref = $2::uuid)
        `,
        [input.programCycleId, input.affiliateId ?? null],
      );
      const eligibleCount = eligibleRes.rowCount ?? 0;
      if (eligibleCount === 0) {
        await this.writeAuditEvent(client, {
          entityName: 'ReimbursementProposal',
          actionName: 'SETTLEMENT_PROPOSALS_GENERATED',
          actorUserId: input.actorUserId,
          actorRole: input.actorRole,
          payload: {
            programCycleId: input.programCycleId,
            affiliateId: input.affiliateId ?? null,
            proposals: 0,
            lines: 0,
            totalPoints: 0,
            totalAmountCents: 0,
          },
        });
        await client.query('COMMIT');
        return {
          proposals: 0,
          lines: 0,
          totalPoints: 0,
          totalAmountCents: 0,
        };
      }

      const byAffiliate = new Map<string, EligibleRow[]>();
      for (const row of eligibleRes.rows) {
        const list = byAffiliate.get(row.affiliate_id_ref) ?? [];
        list.push(row);
        byAffiliate.set(row.affiliate_id_ref, list);
      }

      let proposalsCount = 0;
      let linesCount = 0;
      let totalPoints = 0;
      let totalAmountCents = 0;

      for (const [affiliateId, rows] of byAffiliate.entries()) {
        const proposalId = await this.ensureWritableProposal(
          client,
          input.programCycleId,
          affiliateId,
          input.actorUserId,
        );

        await client.query(
          `
            DELETE FROM municipality.reimbursement_line
            WHERE proposal_id = $1
          `,
          [proposalId],
        );

        let proposalPoints = 0;
        let proposalAmountCents = 0;

        for (const row of rows) {
          const points = Number(row.points_allocated);
          const amountCents = points * input.pointValueCents;
          proposalPoints += points;
          proposalAmountCents += amountCents;
          linesCount += 1;
          totalPoints += points;
          totalAmountCents += amountCents;

          await client.query(
            `
              INSERT INTO municipality.reimbursement_line (
                proposal_id,
                token_id,
                student_id_ref,
                points,
                amount_cents,
                line_status,
                created_by_user_id,
                updated_by_user_id
              )
              VALUES (
                $1,
                $2,
                $3,
                $4,
                $5,
                'INCLUDED'::municipality.reimbursement_line_status,
                $6,
                $6
              )
            `,
            [proposalId, row.token_id, row.student_id_ref, points, amountCents, input.actorUserId],
          );
        }

        await client.query(
          `
            UPDATE municipality.reimbursement_proposal
            SET proposal_status = 'PENDING_AFFILIATE_CONFIRMATION'::municipality.reimbursement_proposal_status,
                proposed_points = $2,
                proposed_amount_cents = $3,
                confirmed_at = NULL,
                confirmed_by_user_id_ref = NULL,
                approved_at = NULL,
                approved_by_user_id_ref = NULL,
                rejected_reason = NULL,
                updated_at = now(),
                updated_by_user_id = $4
            WHERE id = $1
          `,
          [proposalId, proposalPoints, proposalAmountCents, input.actorUserId],
        );

        proposalsCount += 1;
      }

      await this.writeAuditEvent(client, {
        entityName: 'ReimbursementProposal',
        actionName: 'SETTLEMENT_PROPOSALS_GENERATED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          programCycleId: input.programCycleId,
          affiliateId: input.affiliateId ?? null,
          proposals: proposalsCount,
          lines: linesCount,
          totalPoints,
          totalAmountCents,
        },
      });

      await client.query('COMMIT');
      return {
        proposals: proposalsCount,
        lines: linesCount,
        totalPoints,
        totalAmountCents,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async confirmProposal(input: {
    programCycleId: string;
    affiliateId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{ proposalId: string; status: string; confirmedAt: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query<ConfirmRow>(
        `
          UPDATE municipality.reimbursement_proposal
          SET proposal_status = 'CONFIRMED_BY_AFFILIATE'::municipality.reimbursement_proposal_status,
              confirmed_at = now(),
              confirmed_by_user_id_ref = $3,
              updated_at = now(),
              updated_by_user_id = $3
          WHERE program_cycle_id = $1
            AND affiliate_id_ref = $2
            AND proposal_status IN (
              'PENDING_AFFILIATE_CONFIRMATION'::municipality.reimbursement_proposal_status,
              'DRAFT'::municipality.reimbursement_proposal_status,
              'REJECTED'::municipality.reimbursement_proposal_status
            )
          RETURNING
            id,
            program_cycle_id,
            affiliate_id_ref,
            proposed_amount_cents,
            proposal_status,
            confirmed_at
        `,
        [input.programCycleId, input.affiliateId, input.actorUserId],
      );
      const updatedCount = result.rowCount ?? 0;
      if (updatedCount === 0) {
        throw new BadRequestException('Proposal not found or not in confirmable status');
      }
      const row = result.rows[0];

      await this.ensureCommissionObligationForProposal(client, {
        proposalId: row.id,
        programCycleId: row.program_cycle_id,
        affiliateId: row.affiliate_id_ref,
        proposedAmountCents: Number(row.proposed_amount_cents),
        actorUserId: input.actorUserId,
      });

      await this.writeAuditEvent(client, {
        entityName: 'ReimbursementProposal',
        entityIdRef: row.id,
        actionName: 'SETTLEMENT_PROPOSAL_CONFIRMED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          programCycleId: input.programCycleId,
          affiliateId: input.affiliateId,
          status: row.proposal_status,
        },
      });

      await client.query('COMMIT');
      return {
        proposalId: row.id,
        status: row.proposal_status,
        confirmedAt: row.confirmed_at.toISOString(),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async approveProposal(input: {
    proposalId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{ proposalId: string; status: string; approvedAt: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query<ApproveRow>(
        `
          UPDATE municipality.reimbursement_proposal
          SET proposal_status = 'APPROVED'::municipality.reimbursement_proposal_status,
              approved_at = now(),
              approved_by_user_id_ref = $2,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE id = $1
            AND proposal_status IN (
              'CONFIRMED_BY_AFFILIATE'::municipality.reimbursement_proposal_status,
              'SUBMITTED_TO_MUNICIPALITY'::municipality.reimbursement_proposal_status
            )
          RETURNING id, proposal_status, approved_at
        `,
        [input.proposalId, input.actorUserId],
      );
      const updatedCount = result.rowCount ?? 0;
      if (updatedCount === 0) {
        throw new BadRequestException('Proposal not found or not in approvable status');
      }
      const row = result.rows[0];

      await this.writeAuditEvent(client, {
        entityName: 'ReimbursementProposal',
        entityIdRef: row.id,
        actionName: 'SETTLEMENT_PROPOSAL_APPROVED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          proposalId: input.proposalId,
          status: row.proposal_status,
        },
      });

      await client.query('COMMIT');
      return {
        proposalId: row.id,
        status: row.proposal_status,
        approvedAt: row.approved_at.toISOString(),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async rejectProposal(input: {
    proposalId: string;
    actorUserId: string;
    actorRole?: string;
    reason: string;
  }): Promise<{ proposalId: string; status: string; rejectedReason: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query<RejectRow>(
        `
          UPDATE municipality.reimbursement_proposal
          SET proposal_status = 'REJECTED'::municipality.reimbursement_proposal_status,
              rejected_reason = $3,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE id = $1
            AND proposal_status IN (
              'CONFIRMED_BY_AFFILIATE'::municipality.reimbursement_proposal_status,
              'SUBMITTED_TO_MUNICIPALITY'::municipality.reimbursement_proposal_status,
              'APPROVED'::municipality.reimbursement_proposal_status
            )
          RETURNING id, proposal_status, rejected_reason
        `,
        [input.proposalId, input.actorUserId, input.reason],
      );
      const updatedCount = result.rowCount ?? 0;
      if (updatedCount === 0) {
        throw new BadRequestException('Proposal not found or not rejectable');
      }
      const row = result.rows[0];

      await this.writeAuditEvent(client, {
        entityName: 'ReimbursementProposal',
        entityIdRef: row.id,
        actionName: 'SETTLEMENT_PROPOSAL_REJECTED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          proposalId: input.proposalId,
          reason: input.reason,
          status: row.proposal_status,
        },
      });

      await client.query('COMMIT');
      return {
        proposalId: row.id,
        status: row.proposal_status,
        rejectedReason: row.rejected_reason,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async createPaymentBatch(input: {
    programCycleId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{
    paymentBatchId: string;
    batchReference: string;
    proposals: number;
    totalAmountCents: number;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const sourceRes = await client.query<BatchSourceRow>(
        `
          WITH locked_candidates AS (
            SELECT
              rp.id,
              rp.affiliate_id_ref,
              rp.proposed_amount_cents
            FROM municipality.reimbursement_proposal rp
            WHERE rp.program_cycle_id = $1
              AND rp.proposal_status = 'APPROVED'::municipality.reimbursement_proposal_status
              AND NOT EXISTS (
                SELECT 1
                FROM municipality.payment_batch_item pbi
                WHERE pbi.proposal_id = rp.id
              )
            FOR UPDATE SKIP LOCKED
          ),
          updated_candidates AS (
            UPDATE municipality.reimbursement_proposal rp
            SET proposal_status = 'SUBMITTED_TO_MUNICIPALITY'::municipality.reimbursement_proposal_status,
                updated_at = now(),
                updated_by_user_id = $2
            FROM locked_candidates lc
            WHERE rp.id = lc.id
              AND rp.proposal_status = 'APPROVED'::municipality.reimbursement_proposal_status
            RETURNING rp.id AS proposal_id, rp.affiliate_id_ref, rp.proposed_amount_cents
          )
          SELECT
            uc.proposal_id,
            uc.affiliate_id_ref,
            uc.proposed_amount_cents,
            a.iban
          FROM updated_candidates uc
          JOIN affiliates.affiliate a
            ON a.id = uc.affiliate_id_ref
        `,
        [input.programCycleId, input.actorUserId],
      );
      const sourceCount = sourceRes.rowCount ?? 0;
      if (sourceCount === 0) {
        throw new BadRequestException('No approved proposals available for payment batch');
      }

      const batchReference = `PB-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const batchRes = await client.query<BatchRow>(
        `
          INSERT INTO municipality.payment_batch (
            program_cycle_id,
            batch_reference,
            batch_status,
            total_amount_cents,
            total_affiliates,
            created_by_user_id_ref,
            updated_by_user_id
          )
          VALUES ($1, $2, 'DRAFT'::municipality.payment_batch_status, 0, 0, $3, $3)
          RETURNING id, batch_reference, batch_status
        `,
        [input.programCycleId, batchReference, input.actorUserId],
      );
      const paymentBatchId = batchRes.rows[0].id;

      let totalAmount = 0;
      for (const row of sourceRes.rows) {
        const amountCents = Number(row.proposed_amount_cents);
        totalAmount += amountCents;

        await client.query(
          `
            INSERT INTO municipality.payment_batch_item (
              payment_batch_id,
              proposal_id,
              affiliate_id_ref,
              affiliate_iban,
              amount_cents,
              item_status,
              created_by_user_id,
              updated_by_user_id
            )
            VALUES (
              $1,
              $2,
              $3,
              $4,
              $5,
              'PENDING'::municipality.payment_item_status,
              $6,
              $6
            )
          `,
          [paymentBatchId, row.proposal_id, row.affiliate_id_ref, row.iban, amountCents, input.actorUserId],
        );
      }

      await client.query(
        `
          UPDATE municipality.payment_batch
          SET total_amount_cents = $2,
              total_affiliates = $3,
              updated_at = now(),
              updated_by_user_id = $4
          WHERE id = $1
        `,
        [paymentBatchId, totalAmount, sourceCount, input.actorUserId],
      );

      await this.writeAuditEvent(client, {
        entityName: 'PaymentBatch',
        entityIdRef: paymentBatchId,
        actionName: 'SETTLEMENT_PAYMENT_BATCH_CREATED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          programCycleId: input.programCycleId,
          batchReference: batchRes.rows[0].batch_reference,
          proposals: sourceCount,
          totalAmountCents: totalAmount,
        },
      });

      await client.query('COMMIT');
      return {
        paymentBatchId,
        batchReference: batchRes.rows[0].batch_reference,
        proposals: sourceCount,
        totalAmountCents: totalAmount,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async exportPaymentXml(input: {
    paymentBatchId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{
    paymentBatchId: string;
    paymentExportId: string;
    fileName: string;
    checksumSha256: string;
    xmlPayload: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const batchRes = await client.query<BatchRow>(
        `
          SELECT id, batch_reference, batch_status
          FROM municipality.payment_batch
          WHERE id = $1
          LIMIT 1
          FOR UPDATE
        `,
        [input.paymentBatchId],
      );
      const batchCount = batchRes.rowCount ?? 0;
      if (batchCount === 0) {
        throw new BadRequestException('Payment batch not found');
      }
      if (batchRes.rows[0].batch_status !== 'DRAFT') {
        throw new BadRequestException('Payment batch is not in exportable status');
      }

      const itemsRes = await client.query<ExportItemRow>(
        `
          SELECT id, affiliate_id_ref, affiliate_iban, amount_cents
          FROM municipality.payment_batch_item
          WHERE payment_batch_id = $1
          ORDER BY id
        `,
        [input.paymentBatchId],
      );
      const itemsCount = itemsRes.rowCount ?? 0;
      if (itemsCount === 0) {
        throw new BadRequestException('Payment batch has no items');
      }

      const batchReference = batchRes.rows[0].batch_reference;
      const xmlItems = itemsRes.rows
        .map((row) => {
          const amountCents = Number(row.amount_cents);
          return [
            '  <PaymentItem>',
            `    <ItemId>${this.escapeXml(row.id)}</ItemId>`,
            `    <AffiliateId>${this.escapeXml(row.affiliate_id_ref)}</AffiliateId>`,
            `    <IBAN>${this.escapeXml(row.affiliate_iban)}</IBAN>`,
            `    <AmountCents>${amountCents}</AmountCents>`,
            '  </PaymentItem>',
          ].join('\n');
        })
        .join('\n');

      const xmlPayload = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<TreasuryPaymentBatch>',
        `  <BatchReference>${this.escapeXml(batchReference)}</BatchReference>`,
        `  <GeneratedAt>${new Date().toISOString()}</GeneratedAt>`,
        `  <TotalItems>${itemsCount}</TotalItems>`,
        '  <PaymentItems>',
        xmlItems,
        '  </PaymentItems>',
        '</TreasuryPaymentBatch>',
      ].join('\n');

      const checksumSha256 = createHash('sha256').update(xmlPayload).digest('hex');
      const fileName = `${batchReference}.xml`;
      const fileUri = `generated://municipality/payment-batches/${input.paymentBatchId}/${fileName}`;

      const exportRes = await client.query<IdRow>(
        `
          INSERT INTO municipality.payment_export (
            payment_batch_id,
            export_type,
            export_status,
            file_name,
            file_uri,
            checksum_sha256,
            exported_by_user_id_ref,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            'XML_TREASURY'::municipality.payment_export_type,
            'GENERATED'::municipality.payment_export_status,
            $2,
            $3,
            $4,
            $5,
            $5,
            $5
          )
          RETURNING id
        `,
        [input.paymentBatchId, fileName, fileUri, checksumSha256, input.actorUserId],
      );

      await client.query(
        `
          UPDATE municipality.payment_batch
          SET batch_status = 'EXPORTED'::municipality.payment_batch_status,
              exported_at = now(),
              updated_at = now(),
              updated_by_user_id = $2
          WHERE id = $1
        `,
        [input.paymentBatchId, input.actorUserId],
      );

      await client.query(
        `
          UPDATE municipality.payment_batch_item
          SET item_status = 'SENT'::municipality.payment_item_status,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE payment_batch_id = $1
        `,
        [input.paymentBatchId, input.actorUserId],
      );

      await this.writeAuditEvent(client, {
        entityName: 'PaymentBatch',
        entityIdRef: input.paymentBatchId,
        actionName: 'SETTLEMENT_PAYMENT_XML_EXPORTED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          paymentBatchId: input.paymentBatchId,
          paymentExportId: exportRes.rows[0].id,
          fileName,
          checksumSha256,
          items: itemsCount,
        },
      });

      await client.query('COMMIT');
      return {
        paymentBatchId: input.paymentBatchId,
        paymentExportId: exportRes.rows[0].id,
        fileName,
        checksumSha256,
        xmlPayload,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async reconcilePaymentItem(input: {
    paymentBatchItemId: string;
    status: 'CONFIRMED' | 'FAILED';
    actorUserId: string;
    actorRole?: string;
    failureReason?: string;
  }): Promise<{
    paymentBatchId: string;
    paymentBatchItemId: string;
    itemStatus: string;
    batchStatus: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const itemRes = await client.query<ReconcileItemRow>(
        `
          SELECT id, payment_batch_id, item_status
          FROM municipality.payment_batch_item
          WHERE id = $1
          LIMIT 1
          FOR UPDATE
        `,
        [input.paymentBatchItemId],
      );
      const itemCount = itemRes.rowCount ?? 0;
      if (itemCount === 0) {
        throw new BadRequestException('Payment batch item not found');
      }

      const item = itemRes.rows[0];
      if (item.item_status !== 'SENT' && item.item_status !== input.status) {
        throw new BadRequestException(
          `Payment batch item is in status ${item.item_status} and cannot be reconciled`,
        );
      }

      if (item.item_status !== input.status) {
        await client.query(
          `
            UPDATE municipality.payment_batch_item
            SET item_status = $2::municipality.payment_item_status,
                failure_reason = CASE
                  WHEN $2::municipality.payment_item_status = 'FAILED'::municipality.payment_item_status
                    THEN $3
                  ELSE NULL
                END,
                updated_at = now(),
                updated_by_user_id = $4
            WHERE id = $1
          `,
          [input.paymentBatchItemId, input.status, input.failureReason ?? null, input.actorUserId],
        );
      }

      const aggregateRes = await client.query<BatchAggregationRow>(
        `
          SELECT
            COUNT(*) AS total_count,
            COUNT(*) FILTER (WHERE item_status = 'CONFIRMED'::municipality.payment_item_status) AS confirmed_count,
            COUNT(*) FILTER (WHERE item_status = 'FAILED'::municipality.payment_item_status) AS failed_count
          FROM municipality.payment_batch_item
          WHERE payment_batch_id = $1
        `,
        [item.payment_batch_id],
      );
      const aggregate = aggregateRes.rows[0];
      const totalCount = Number(aggregate.total_count);
      const confirmedCount = Number(aggregate.confirmed_count);
      const failedCount = Number(aggregate.failed_count);
      const batchStatus = this.resolveBatchStatus(totalCount, confirmedCount, failedCount);

      await client.query(
        `
          UPDATE municipality.payment_batch
          SET batch_status = $2::municipality.payment_batch_status,
              settled_at = CASE
                WHEN $2::municipality.payment_batch_status IN (
                  'SETTLED'::municipality.payment_batch_status,
                  'FAILED'::municipality.payment_batch_status
                )
                  THEN now()
                ELSE NULL
              END,
              updated_at = now(),
              updated_by_user_id = $3
          WHERE id = $1
        `,
        [item.payment_batch_id, batchStatus, input.actorUserId],
      );

      if (batchStatus === 'SETTLED') {
        await client.query(
          `
            UPDATE municipality.reimbursement_proposal rp
            SET proposal_status = 'PAID'::municipality.reimbursement_proposal_status,
                updated_at = now(),
                updated_by_user_id = $2
            WHERE rp.id IN (
              SELECT pbi.proposal_id
              FROM municipality.payment_batch_item pbi
              WHERE pbi.payment_batch_id = $1
            )
              AND rp.proposal_status IN (
                'SUBMITTED_TO_MUNICIPALITY'::municipality.reimbursement_proposal_status,
                'APPROVED'::municipality.reimbursement_proposal_status
              )
          `,
          [item.payment_batch_id, input.actorUserId],
        );
      }

      await this.writeAuditEvent(client, {
        entityName: 'PaymentBatchItem',
        entityIdRef: input.paymentBatchItemId,
        actionName: 'SETTLEMENT_PAYMENT_ITEM_RECONCILED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          paymentBatchId: item.payment_batch_id,
          paymentBatchItemId: input.paymentBatchItemId,
          itemStatus: input.status,
          failureReason: input.failureReason ?? null,
          batchStatus,
        },
      });

      await client.query('COMMIT');
      return {
        paymentBatchId: item.payment_batch_id,
        paymentBatchItemId: input.paymentBatchItemId,
        itemStatus: input.status,
        batchStatus,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listProposals(input: {
    programCycleId: string;
    affiliateId?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{
    total: number;
    rows: Array<{
      proposalId: string;
      programCycleId: string;
      affiliateId: string;
      status: string;
      proposedPoints: number;
      proposedAmountCents: number;
      confirmedAt: string | null;
      approvedAt: string | null;
      rejectedReason: string | null;
      updatedAt: string;
    }>;
  }> {
    const countRes = await this.pool.query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM municipality.reimbursement_proposal rp
        WHERE rp.program_cycle_id = $1
          AND ($2::uuid IS NULL OR rp.affiliate_id_ref = $2::uuid)
          AND ($3::text IS NULL OR rp.proposal_status::text = UPPER($3::text))
      `,
      [input.programCycleId, input.affiliateId ?? null, input.status ?? null],
    );

    const rowsRes = await this.pool.query<ProposalListRow>(
      `
        SELECT
          rp.id,
          rp.program_cycle_id,
          rp.affiliate_id_ref,
          rp.proposal_status,
          rp.proposed_points,
          rp.proposed_amount_cents,
          rp.confirmed_at,
          rp.approved_at,
          rp.rejected_reason,
          rp.updated_at
        FROM municipality.reimbursement_proposal rp
        WHERE rp.program_cycle_id = $1
          AND ($2::uuid IS NULL OR rp.affiliate_id_ref = $2::uuid)
          AND ($3::text IS NULL OR rp.proposal_status::text = UPPER($3::text))
        ORDER BY rp.updated_at DESC, rp.id DESC
        LIMIT $4
        OFFSET $5
      `,
      [input.programCycleId, input.affiliateId ?? null, input.status ?? null, input.limit, input.offset],
    );

    return {
      total: Number(countRes.rows[0].total),
      rows: rowsRes.rows.map((row) => ({
        proposalId: row.id,
        programCycleId: row.program_cycle_id,
        affiliateId: row.affiliate_id_ref,
        status: row.proposal_status,
        proposedPoints: Number(row.proposed_points),
        proposedAmountCents: Number(row.proposed_amount_cents),
        confirmedAt: row.confirmed_at?.toISOString() ?? null,
        approvedAt: row.approved_at?.toISOString() ?? null,
        rejectedReason: row.rejected_reason,
        updatedAt: row.updated_at.toISOString(),
      })),
    };
  }

  async listPaymentBatches(input: {
    programCycleId?: string;
    limit: number;
    offset: number;
  }): Promise<{
    total: number;
    rows: Array<{
      paymentBatchId: string;
      programCycleId: string;
      batchReference: string;
      batchStatus: string;
      totalAmountCents: number;
      totalAffiliates: number;
      exportedAt: string | null;
      settledAt: string | null;
      updatedAt: string;
    }>;
  }> {
    const countRes = await this.pool.query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM municipality.payment_batch pb
        WHERE ($1::uuid IS NULL OR pb.program_cycle_id = $1::uuid)
      `,
      [input.programCycleId ?? null],
    );

    const rowsRes = await this.pool.query<PaymentBatchListRow>(
      `
        SELECT
          pb.id,
          pb.program_cycle_id,
          pb.batch_reference,
          pb.batch_status,
          pb.total_amount_cents,
          pb.total_affiliates,
          pb.exported_at,
          pb.settled_at,
          pb.updated_at
        FROM municipality.payment_batch pb
        WHERE ($1::uuid IS NULL OR pb.program_cycle_id = $1::uuid)
        ORDER BY pb.updated_at DESC, pb.id DESC
        LIMIT $2
        OFFSET $3
      `,
      [input.programCycleId ?? null, input.limit, input.offset],
    );

    return {
      total: Number(countRes.rows[0].total),
      rows: rowsRes.rows.map((row) => ({
        paymentBatchId: row.id,
        programCycleId: row.program_cycle_id,
        batchReference: row.batch_reference,
        batchStatus: row.batch_status,
        totalAmountCents: Number(row.total_amount_cents),
        totalAffiliates: Number(row.total_affiliates),
        exportedAt: row.exported_at?.toISOString() ?? null,
        settledAt: row.settled_at?.toISOString() ?? null,
        updatedAt: row.updated_at.toISOString(),
      })),
    };
  }

  async listPaymentBatchItems(input: {
    paymentBatchId: string;
    limit: number;
    offset: number;
  }): Promise<{
    total: number;
    rows: Array<{
      paymentBatchItemId: string;
      paymentBatchId: string;
      proposalId: string;
      affiliateId: string;
      affiliateIban: string;
      amountCents: number;
      itemStatus: string;
      failureReason: string | null;
      updatedAt: string;
    }>;
  }> {
    const countRes = await this.pool.query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM municipality.payment_batch_item pbi
        WHERE pbi.payment_batch_id = $1
      `,
      [input.paymentBatchId],
    );

    const rowsRes = await this.pool.query<PaymentBatchItemListRow>(
      `
        SELECT
          pbi.id,
          pbi.payment_batch_id,
          pbi.proposal_id,
          pbi.affiliate_id_ref,
          pbi.affiliate_iban,
          pbi.amount_cents,
          pbi.item_status,
          pbi.failure_reason,
          pbi.updated_at
        FROM municipality.payment_batch_item pbi
        WHERE pbi.payment_batch_id = $1
        ORDER BY pbi.updated_at DESC, pbi.id DESC
        LIMIT $2
        OFFSET $3
      `,
      [input.paymentBatchId, input.limit, input.offset],
    );

    return {
      total: Number(countRes.rows[0].total),
      rows: rowsRes.rows.map((row) => ({
        paymentBatchItemId: row.id,
        paymentBatchId: row.payment_batch_id,
        proposalId: row.proposal_id,
        affiliateId: row.affiliate_id_ref,
        affiliateIban: row.affiliate_iban,
        amountCents: Number(row.amount_cents),
        itemStatus: row.item_status,
        failureReason: row.failure_reason,
        updatedAt: row.updated_at.toISOString(),
      })),
    };
  }

  async getAffiliateCommissionDashboard(input: {
    affiliateId: string;
  }): Promise<{
    affiliateId: string;
    requiresPopupDecision: boolean;
    blockingReasons: string[];
    activeObligation: {
      obligationId: string;
      status: string;
      grossAmountCents: number;
      feePercent: number;
      feeAmountCents: number;
      netAmountCents: number;
      dueAt: string;
      sourcePeriodLabel: string | null;
      invoiceReference: string | null;
      contestReason: string | null;
    } | null;
    lastThreeInvoices: Array<{
      obligationId: string;
      status: string;
      grossAmountCents: number;
      feePercent: number;
      feeAmountCents: number;
      netAmountCents: number;
      issuedAt: string;
      dueAt: string;
      invoiceReference: string | null;
      sourcePeriodLabel: string | null;
    }>;
    aggregate: {
      grossAmountCents: number;
      feeAmountCents: number;
      netAmountCents: number;
      netPercent: number;
    };
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.applyOverdueObligations(client, input.affiliateId);

      const activeRes = await client.query<ObligationRow>(
        `
          SELECT
            apo.id,
            apo.status::text AS status,
            apo.gross_amount_cents,
            apo.fee_percent,
            apo.fee_amount_cents,
            apo.issued_at,
            apo.due_at,
            apo.source_period_label,
            apo.invoice_reference,
            apo.contest_reason
          FROM affiliates.affiliate_platform_obligation apo
          WHERE apo.affiliate_id = $1
            AND apo.status IN (
              'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status,
              'CONTESTED'::affiliates.affiliate_platform_obligation_status,
              'OVERDUE'::affiliates.affiliate_platform_obligation_status
            )
          ORDER BY
            CASE apo.status
              WHEN 'OVERDUE'::affiliates.affiliate_platform_obligation_status THEN 0
              WHEN 'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status THEN 1
              ELSE 2
            END,
            apo.due_at ASC,
            apo.issued_at DESC
          LIMIT 1
        `,
        [input.affiliateId],
      );

      const invoicesRes = await client.query<ObligationRow>(
        `
          SELECT
            apo.id,
            apo.status::text AS status,
            apo.gross_amount_cents,
            apo.fee_percent,
            apo.fee_amount_cents,
            apo.issued_at,
            apo.due_at,
            apo.source_period_label,
            apo.invoice_reference,
            apo.contest_reason
          FROM affiliates.affiliate_platform_obligation apo
          WHERE apo.affiliate_id = $1
          ORDER BY apo.issued_at DESC, apo.id DESC
          LIMIT 3
        `,
        [input.affiliateId],
      );

      const aggregateRes = await client.query<CommissionAggregateRow>(
        `
          SELECT
            COALESCE(SUM(apo.gross_amount_cents), 0) AS gross_amount_cents,
            COALESCE(SUM(apo.fee_amount_cents), 0) AS fee_amount_cents
          FROM affiliates.affiliate_platform_obligation apo
          WHERE apo.affiliate_id = $1
            AND apo.status <> 'CANCELLED'::affiliates.affiliate_platform_obligation_status
        `,
        [input.affiliateId],
      );
      const aggregateRow = aggregateRes.rows[0];
      const aggregateGross = Number(aggregateRow.gross_amount_cents);
      const aggregateFee = Number(aggregateRow.fee_amount_cents);
      const aggregateNet = Math.max(aggregateGross - aggregateFee, 0);

      const active = activeRes.rows[0];
      const activeObligation = active
        ? {
            obligationId: active.id,
            status: active.status,
            grossAmountCents: Number(active.gross_amount_cents),
            feePercent: Number(active.fee_percent),
            feeAmountCents: Number(active.fee_amount_cents),
            netAmountCents:
              Number(active.gross_amount_cents) - Number(active.fee_amount_cents),
            dueAt: active.due_at.toISOString(),
            sourcePeriodLabel: active.source_period_label,
            invoiceReference: active.invoice_reference,
            contestReason: active.contest_reason,
          }
        : null;

      const blockingReasons: string[] = [];
      if (activeObligation?.status === 'PENDING_CONFIRMATION') {
        blockingReasons.push(
          'Confirmarea soldului de comision este obligatorie inainte de pontaj.',
        );
      }
      if (activeObligation?.status === 'CONTESTED') {
        blockingReasons.push(
          'Exista o contestatie activa pe soldul de comision; asteptati solutionarea.',
        );
      }
      if (activeObligation?.status === 'OVERDUE') {
        blockingReasons.push(
          'Exista o factura de comision scadenta depasita; operatiunile de pontaj sunt blocate.',
        );
      }

      await client.query('COMMIT');
      return {
        affiliateId: input.affiliateId,
        requiresPopupDecision: Boolean(
          activeObligation &&
            (activeObligation.status === 'PENDING_CONFIRMATION' ||
              activeObligation.status === 'CONTESTED' ||
              activeObligation.status === 'OVERDUE'),
        ),
        blockingReasons,
        activeObligation,
        lastThreeInvoices: invoicesRes.rows.map((row) => ({
          obligationId: row.id,
          status: row.status,
          grossAmountCents: Number(row.gross_amount_cents),
          feePercent: Number(row.fee_percent),
          feeAmountCents: Number(row.fee_amount_cents),
          netAmountCents: Number(row.gross_amount_cents) - Number(row.fee_amount_cents),
          issuedAt: row.issued_at.toISOString(),
          dueAt: row.due_at.toISOString(),
          invoiceReference: row.invoice_reference,
          sourcePeriodLabel: row.source_period_label,
        })),
        aggregate: {
          grossAmountCents: aggregateGross,
          feeAmountCents: aggregateFee,
          netAmountCents: aggregateNet,
          netPercent: 95,
        },
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async confirmCommissionObligation(input: {
    affiliateId: string;
    obligationId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{
    obligationId: string;
    status: string;
    confirmedAt: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.applyOverdueObligations(client, input.affiliateId);

      const res = await client.query<ConfirmObligationRow>(
        `
          UPDATE affiliates.affiliate_platform_obligation
          SET status = 'CONFIRMED'::affiliates.affiliate_platform_obligation_status,
              confirmed_at = now(),
              confirmed_by_user_id_ref = $3,
              contested_at = NULL,
              contested_by_user_id_ref = NULL,
              contest_reason = NULL,
              updated_at = now(),
              updated_by_user_id = $3
          WHERE id = $1
            AND affiliate_id = $2
            AND status IN (
              'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status,
              'CONTESTED'::affiliates.affiliate_platform_obligation_status,
              'OVERDUE'::affiliates.affiliate_platform_obligation_status
            )
          RETURNING id, status::text AS status, confirmed_at
        `,
        [input.obligationId, input.affiliateId, input.actorUserId],
      );
      if ((res.rowCount ?? 0) === 0) {
        throw new BadRequestException('Obligatia nu exista sau nu poate fi confirmata.');
      }
      const row = res.rows[0];

      await this.writeAuditEvent(client, {
        entityName: 'AffiliatePlatformObligation',
        entityIdRef: row.id,
        actionName: 'AFFILIATE_COMMISSION_OBLIGATION_CONFIRMED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          affiliateId: input.affiliateId,
          obligationId: row.id,
          status: row.status,
        },
      });

      await client.query('COMMIT');
      return {
        obligationId: row.id,
        status: row.status,
        confirmedAt: row.confirmed_at.toISOString(),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async contestCommissionObligation(input: {
    affiliateId: string;
    obligationId: string;
    actorUserId: string;
    actorRole?: string;
    reason: string;
  }): Promise<{
    obligationId: string;
    status: string;
    contestedAt: string;
    reason: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.applyOverdueObligations(client, input.affiliateId);

      const reason = input.reason.trim();
      if (!reason) {
        throw new BadRequestException('Motivul contestatiei este obligatoriu.');
      }

      const res = await client.query<ContestObligationRow>(
        `
          UPDATE affiliates.affiliate_platform_obligation
          SET status = 'CONTESTED'::affiliates.affiliate_platform_obligation_status,
              contested_at = now(),
              contested_by_user_id_ref = $3,
              contest_reason = $4,
              updated_at = now(),
              updated_by_user_id = $3
          WHERE id = $1
            AND affiliate_id = $2
            AND status IN (
              'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status,
              'CONFIRMED'::affiliates.affiliate_platform_obligation_status,
              'OVERDUE'::affiliates.affiliate_platform_obligation_status,
              'INVOICED'::affiliates.affiliate_platform_obligation_status
            )
          RETURNING id, status::text AS status, contested_at, contest_reason
        `,
        [input.obligationId, input.affiliateId, input.actorUserId, reason],
      );
      if ((res.rowCount ?? 0) === 0) {
        throw new BadRequestException('Obligatia nu exista sau nu poate fi contestata.');
      }
      const row = res.rows[0];

      await this.writeAuditEvent(client, {
        entityName: 'AffiliatePlatformObligation',
        entityIdRef: row.id,
        actionName: 'AFFILIATE_COMMISSION_OBLIGATION_CONTESTED',
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        payload: {
          affiliateId: input.affiliateId,
          obligationId: row.id,
          status: row.status,
          reason: row.contest_reason,
        },
      });

      await client.query('COMMIT');
      return {
        obligationId: row.id,
        status: row.status,
        contestedAt: row.contested_at.toISOString(),
        reason: row.contest_reason,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async ensureCommissionObligationForProposal(
    client: PoolClient,
    input: {
      proposalId: string;
      programCycleId: string;
      affiliateId: string;
      proposedAmountCents: number;
      actorUserId: string;
    },
  ): Promise<void> {
    const cycleRes = await client.query<ProgramCycleCodeRow>(
      `
        SELECT cycle_code
        FROM municipality.program_cycle
        WHERE id = $1
        LIMIT 1
      `,
      [input.programCycleId],
    );
    if ((cycleRes.rowCount ?? 0) === 0) {
      throw new BadRequestException('Program cycle inexistent pentru calculul comisionului.');
    }
    const periodLabel = cycleRes.rows[0].cycle_code;

    const contractRes = await client.query<ActiveContractRow>(
      `
        SELECT id, fee_percent
        FROM affiliates.affiliate_platform_contract
        WHERE affiliate_id = $1
          AND contract_status = 'ACCEPTED'::affiliates.affiliate_platform_contract_status
        ORDER BY accepted_at DESC NULLS LAST, generated_at DESC, id DESC
        LIMIT 1
      `,
      [input.affiliateId],
    );

    const contractId = (contractRes.rowCount ?? 0) > 0 ? contractRes.rows[0].id : null;
    const feePercent = (contractRes.rowCount ?? 0) > 0 ? Number(contractRes.rows[0].fee_percent) : 5;
    const grossAmountCents = Math.max(0, Math.round(input.proposedAmountCents));
    const feeAmountCents = Math.round((grossAmountCents * feePercent) / 100);
    const invoiceReference = `CM-${periodLabel}-${input.affiliateId.slice(0, 8).toUpperCase()}`;

    await client.query(
      `
        INSERT INTO affiliates.affiliate_platform_obligation (
          affiliate_id,
          contract_id,
          source_period_label,
          source_program_cycle_id_ref,
          gross_amount_cents,
          fee_percent,
          fee_amount_cents,
          status,
          issued_at,
          due_at,
          notes,
          invoice_reference,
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
          'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status,
          now(),
          now() + INTERVAL '15 days',
          $8,
          $9,
          $10,
          $10
        )
        ON CONFLICT (affiliate_id, source_program_cycle_id_ref)
          WHERE source_program_cycle_id_ref IS NOT NULL
        DO UPDATE
          SET contract_id = EXCLUDED.contract_id,
              source_period_label = EXCLUDED.source_period_label,
              gross_amount_cents = EXCLUDED.gross_amount_cents,
              fee_percent = EXCLUDED.fee_percent,
              fee_amount_cents = EXCLUDED.fee_amount_cents,
              status = CASE
                WHEN affiliates.affiliate_platform_obligation.status =
                  'PAID'::affiliates.affiliate_platform_obligation_status
                  THEN affiliates.affiliate_platform_obligation.status
                ELSE 'PENDING_CONFIRMATION'::affiliates.affiliate_platform_obligation_status
              END,
              issued_at = CASE
                WHEN affiliates.affiliate_platform_obligation.status =
                  'PAID'::affiliates.affiliate_platform_obligation_status
                  THEN affiliates.affiliate_platform_obligation.issued_at
                ELSE now()
              END,
              due_at = CASE
                WHEN affiliates.affiliate_platform_obligation.status =
                  'PAID'::affiliates.affiliate_platform_obligation_status
                  THEN affiliates.affiliate_platform_obligation.due_at
                ELSE now() + INTERVAL '15 days'
              END,
              confirmed_at = CASE
                WHEN affiliates.affiliate_platform_obligation.status =
                  'PAID'::affiliates.affiliate_platform_obligation_status
                  THEN affiliates.affiliate_platform_obligation.confirmed_at
                ELSE NULL
              END,
              confirmed_by_user_id_ref = CASE
                WHEN affiliates.affiliate_platform_obligation.status =
                  'PAID'::affiliates.affiliate_platform_obligation_status
                  THEN affiliates.affiliate_platform_obligation.confirmed_by_user_id_ref
                ELSE NULL
              END,
              contested_at = NULL,
              contested_by_user_id_ref = NULL,
              contest_reason = NULL,
              notes = EXCLUDED.notes,
              invoice_reference = EXCLUDED.invoice_reference,
              updated_at = now(),
              updated_by_user_id = EXCLUDED.updated_by_user_id
      `,
      [
        input.affiliateId,
        contractId,
        periodLabel,
        input.programCycleId,
        grossAmountCents,
        feePercent,
        feeAmountCents,
        `Auto-generat din propunerea de decont ${input.proposalId}`,
        invoiceReference,
        input.actorUserId,
      ],
    );
  }

  private async applyOverdueObligations(client: PoolClient, affiliateId: string): Promise<void> {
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
  }

  private async ensureWritableProposal(
    client: PoolClient,
    programCycleId: string,
    affiliateId: string,
    actorUserId: string,
  ): Promise<string> {
    const existingRes = await client.query<ProposalRow>(
      `
        SELECT id, proposal_status
        FROM municipality.reimbursement_proposal
        WHERE program_cycle_id = $1
          AND affiliate_id_ref = $2
        LIMIT 1
      `,
      [programCycleId, affiliateId],
    );
    const existingCount = existingRes.rowCount ?? 0;
    if (existingCount > 0) {
      const existing = existingRes.rows[0];
      if (existing.proposal_status === 'APPROVED' || existing.proposal_status === 'PAID') {
        throw new BadRequestException(
          `Proposal for affiliate ${affiliateId} is locked in status ${existing.proposal_status}`,
        );
      }
      return existing.id;
    }

    const insertedRes = await client.query<IdRow>(
      `
        INSERT INTO municipality.reimbursement_proposal (
          program_cycle_id,
          affiliate_id_ref,
          proposal_status,
          proposed_points,
          proposed_amount_cents,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES (
          $1,
          $2,
          'DRAFT'::municipality.reimbursement_proposal_status,
          0,
          0,
          $3,
          $3
        )
        RETURNING id
      `,
      [programCycleId, affiliateId, actorUserId],
    );
    return insertedRes.rows[0].id;
  }

  private resolveBatchStatus(totalCount: number, confirmedCount: number, failedCount: number): string {
    if (totalCount > 0 && confirmedCount === totalCount) {
      return 'SETTLED';
    }
    if (totalCount > 0 && failedCount === totalCount) {
      return 'FAILED';
    }
    if (confirmedCount > 0 || failedCount > 0) {
      return 'PARTIALLY_SETTLED';
    }
    return 'EXPORTED';
  }

  private async writeAuditEvent(
    client: PoolClient,
    input: {
      entityName: string;
      entityIdRef?: string | null;
      actionName: string;
      actorUserId?: string | null;
      actorRole?: string | null;
      payload?: Record<string, unknown>;
    },
  ): Promise<void> {
    await client.query(
      `
        INSERT INTO audit.audit_event (
          domain_name,
          entity_name,
          entity_id_ref,
          action_name,
          actor_user_id_ref,
          actor_role,
          payload
        )
        VALUES (
          'MUNICIPALITY'::audit.domain_name,
          $1,
          $2,
          $3,
          $4,
          $5,
          $6::jsonb
        )
      `,
      [
        input.entityName,
        input.entityIdRef ?? null,
        input.actionName,
        input.actorUserId ?? null,
        input.actorRole ?? null,
        JSON.stringify(input.payload ?? {}),
      ],
    );
  }

  private escapeXml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&apos;');
  }
}
