import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RequireRoles } from '../../common/auth/require-roles.decorator';
import { RequireScope } from '../../common/auth/require-scope.decorator';
import { RoleCode } from '../../common/auth/role-code.enum';
import { RoleScopeType } from '../../common/auth/role-scope-type.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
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
import { SettlementService } from './settlement.service';

@Controller('settlement')
@UseGuards(JwtAuthGuard, RbacGuard)
export class SettlementController {
  constructor(private readonly settlementService: SettlementService) {}

  @Get('municipality/proposals')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  listMunicipalityProposals(@Query() query: ListProposalsDto) {
    return this.settlementService.listMunicipalityProposals(query);
  }

  @Get('affiliate/proposals')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  listAffiliateProposals(@Query() query: ListProposalsDto) {
    return this.settlementService.listAffiliateProposals(query);
  }

  @Get('affiliate/commission-dashboard')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  getAffiliateCommissionDashboard(@Query() query: AffiliateCommissionDashboardDto) {
    return this.settlementService.getAffiliateCommissionDashboard(query);
  }

  @Get('municipality/payment-batches')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  listPaymentBatches(@Query() query: ListPaymentBatchesDto) {
    return this.settlementService.listPaymentBatches(query);
  }

  @Get('municipality/payment-batch-items')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  listPaymentBatchItems(@Query() query: ListPaymentBatchItemsDto) {
    return this.settlementService.listPaymentBatchItems(query);
  }

  @Post('generate-proposals')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  generateProposals(@CurrentUser() actor: AuthRequestContext, @Body() dto: GenerateProposalsDto) {
    return this.settlementService.generateProposals(actor, dto);
  }

  @Post('confirm-proposal')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  confirmProposal(@CurrentUser() actor: AuthRequestContext, @Body() dto: ConfirmProposalDto) {
    return this.settlementService.confirmProposal(actor, dto);
  }

  @Post('affiliate/confirm-obligation')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  confirmCommissionObligation(
    @CurrentUser() actor: AuthRequestContext,
    @Body() dto: ConfirmCommissionObligationDto,
  ) {
    return this.settlementService.confirmCommissionObligation(actor, dto);
  }

  @Post('affiliate/contest-obligation')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  contestCommissionObligation(
    @CurrentUser() actor: AuthRequestContext,
    @Body() dto: ContestCommissionObligationDto,
  ) {
    return this.settlementService.contestCommissionObligation(actor, dto);
  }

  @Post('approve-proposal')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  approveProposal(@CurrentUser() actor: AuthRequestContext, @Body() dto: ApproveProposalDto) {
    return this.settlementService.approveProposal(actor, dto);
  }

  @Post('reject-proposal')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  rejectProposal(@CurrentUser() actor: AuthRequestContext, @Body() dto: RejectProposalDto) {
    return this.settlementService.rejectProposal(actor, dto);
  }

  @Post('create-payment-batch')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  createPaymentBatch(@CurrentUser() actor: AuthRequestContext, @Body() dto: CreatePaymentBatchDto) {
    return this.settlementService.createPaymentBatch(actor, dto);
  }

  @Post('export-payment-xml')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  exportPaymentXml(@CurrentUser() actor: AuthRequestContext, @Body() dto: ExportPaymentXmlDto) {
    return this.settlementService.exportPaymentXml(actor, dto);
  }

  @Post('reconcile-payment-item')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  reconcilePaymentItem(@CurrentUser() actor: AuthRequestContext, @Body() dto: ReconcilePaymentItemDto) {
    return this.settlementService.reconcilePaymentItem(actor, dto);
  }
}
