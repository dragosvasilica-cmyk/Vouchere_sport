import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { ApproveProposalDto } from './dto/approve-proposal.dto';
import { AffiliateCommissionDashboardDto } from './dto/affiliate-commission-dashboard.dto';
import { ConfirmCommissionObligationDto } from './dto/confirm-commission-obligation.dto';
import { ConfirmProposalDto } from './dto/confirm-proposal.dto';
import { ContestCommissionObligationDto } from './dto/contest-commission-obligation.dto';
import { CreatePaymentBatchDto } from './dto/create-payment-batch.dto';
import { ExportPaymentXmlDto } from './dto/export-payment-xml.dto';
import { GenerateProposalsDto } from './dto/generate-proposals.dto';
import { ListPaymentBatchItemsDto } from './dto/list-payment-batch-items.dto';
import { ListPaymentBatchesDto } from './dto/list-payment-batches.dto';
import { ListProposalsDto } from './dto/list-proposals.dto';
import { ReconcilePaymentItemDto } from './dto/reconcile-payment-item.dto';
import { RejectProposalDto } from './dto/reject-proposal.dto';
import { SETTLEMENT_REPOSITORY, SettlementRepository } from './repositories/settlement.repository';

@Injectable()
export class SettlementService {
  constructor(
    @Inject(SETTLEMENT_REPOSITORY) private readonly settlementRepository: SettlementRepository,
    private readonly configService: ConfigService,
  ) {}

  async generateProposals(actor: AuthRequestContext, dto: GenerateProposalsDto) {
    return this.settlementRepository.generateProposals({
      programCycleId: dto.programCycleId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
      affiliateId: dto.affiliateId,
      pointValueCents: this.getPointValueCents(),
    });
  }

  async confirmProposal(actor: AuthRequestContext, dto: ConfirmProposalDto) {
    return this.settlementRepository.confirmProposal({
      programCycleId: dto.programCycleId,
      affiliateId: dto.affiliateId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async getAffiliateCommissionDashboard(dto: AffiliateCommissionDashboardDto) {
    return this.settlementRepository.getAffiliateCommissionDashboard({
      affiliateId: dto.affiliateId,
    });
  }

  async confirmCommissionObligation(
    actor: AuthRequestContext,
    dto: ConfirmCommissionObligationDto,
  ) {
    return this.settlementRepository.confirmCommissionObligation({
      affiliateId: dto.affiliateId,
      obligationId: dto.obligationId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async contestCommissionObligation(
    actor: AuthRequestContext,
    dto: ContestCommissionObligationDto,
  ) {
    return this.settlementRepository.contestCommissionObligation({
      affiliateId: dto.affiliateId,
      obligationId: dto.obligationId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
      reason: dto.reason.trim(),
    });
  }

  async approveProposal(actor: AuthRequestContext, dto: ApproveProposalDto) {
    return this.settlementRepository.approveProposal({
      proposalId: dto.proposalId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async rejectProposal(actor: AuthRequestContext, dto: RejectProposalDto) {
    return this.settlementRepository.rejectProposal({
      proposalId: dto.proposalId,
      reason: dto.reason,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async createPaymentBatch(actor: AuthRequestContext, dto: CreatePaymentBatchDto) {
    return this.settlementRepository.createPaymentBatch({
      programCycleId: dto.programCycleId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async exportPaymentXml(actor: AuthRequestContext, dto: ExportPaymentXmlDto) {
    return this.settlementRepository.exportPaymentXml({
      paymentBatchId: dto.paymentBatchId,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async reconcilePaymentItem(actor: AuthRequestContext, dto: ReconcilePaymentItemDto) {
    return this.settlementRepository.reconcilePaymentItem({
      paymentBatchItemId: dto.paymentBatchItemId,
      status: dto.status,
      failureReason: dto.failureReason,
      actorUserId: actor.userId,
      actorRole: this.getPrimaryRole(actor),
    });
  }

  async listMunicipalityProposals(dto: ListProposalsDto) {
    return this.settlementRepository.listProposals({
      programCycleId: dto.programCycleId,
      affiliateId: dto.affiliateId,
      status: dto.status,
      limit: dto.limit ?? 50,
      offset: dto.offset ?? 0,
    });
  }

  async listAffiliateProposals(dto: ListProposalsDto) {
    return this.settlementRepository.listProposals({
      programCycleId: dto.programCycleId,
      affiliateId: dto.affiliateId,
      status: dto.status,
      limit: dto.limit ?? 50,
      offset: dto.offset ?? 0,
    });
  }

  async listPaymentBatches(dto: ListPaymentBatchesDto) {
    return this.settlementRepository.listPaymentBatches({
      programCycleId: dto.programCycleId,
      limit: dto.limit ?? 50,
      offset: dto.offset ?? 0,
    });
  }

  async listPaymentBatchItems(dto: ListPaymentBatchItemsDto) {
    return this.settlementRepository.listPaymentBatchItems({
      paymentBatchId: dto.paymentBatchId,
      limit: dto.limit ?? 100,
      offset: dto.offset ?? 0,
    });
  }

  private getPointValueCents(): number {
    const configured = Number(this.configService.get<string>('SETTLEMENT_POINT_VALUE_CENTS') ?? 100);
    if (!Number.isInteger(configured) || configured <= 0) {
      return 100;
    }
    return configured;
  }

  private getPrimaryRole(actor: AuthRequestContext): string | undefined {
    return actor.roles[0]?.role;
  }
}
