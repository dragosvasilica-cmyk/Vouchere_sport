export interface SettlementRepository {
  generateProposals(input: {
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
  }>;
  confirmProposal(input: {
    programCycleId: string;
    affiliateId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{ proposalId: string; status: string; confirmedAt: string }>;
  approveProposal(input: {
    proposalId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{ proposalId: string; status: string; approvedAt: string }>;
  rejectProposal(input: {
    proposalId: string;
    actorUserId: string;
    actorRole?: string;
    reason: string;
  }): Promise<{ proposalId: string; status: string; rejectedReason: string }>;
  createPaymentBatch(input: {
    programCycleId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{
    paymentBatchId: string;
    batchReference: string;
    proposals: number;
    totalAmountCents: number;
  }>;
  exportPaymentXml(input: {
    paymentBatchId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{
    paymentBatchId: string;
    paymentExportId: string;
    fileName: string;
    checksumSha256: string;
    xmlPayload: string;
  }>;
  reconcilePaymentItem(input: {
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
  }>;
  listProposals(input: {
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
  }>;
  listPaymentBatches(input: {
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
  }>;
  listPaymentBatchItems(input: {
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
  }>;
  getAffiliateCommissionDashboard(input: {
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
  }>;
  confirmCommissionObligation(input: {
    affiliateId: string;
    obligationId: string;
    actorUserId: string;
    actorRole?: string;
  }): Promise<{
    obligationId: string;
    status: string;
    confirmedAt: string;
  }>;
  contestCommissionObligation(input: {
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
  }>;
}

export const SETTLEMENT_REPOSITORY = Symbol('SETTLEMENT_REPOSITORY');
