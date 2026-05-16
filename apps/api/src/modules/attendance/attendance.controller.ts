import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RequireRoles } from '../../common/auth/require-roles.decorator';
import { RequireScope } from '../../common/auth/require-scope.decorator';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { RoleCode } from '../../common/auth/role-code.enum';
import { RoleScopeType } from '../../common/auth/role-scope-type.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { AttendanceService } from './attendance.service';
import { AttendanceGridQueryDto } from './dto/attendance-grid-query.dto';
import { CalculateEligibilityDto } from './dto/calculate-eligibility.dto';
import { CloseMonthDto } from './dto/close-month.dto';
import { DocumentValidationDto } from './dto/document-validation.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';
import { ReopenMonthDto } from './dto/reopen-month.dto';
import { ScanVoucherDto } from './dto/scan-voucher.dto';
import { UploadMedicalDocumentDto } from './dto/upload-medical-document.dto';

@Controller('attendance')
@UseGuards(JwtAuthGuard, RbacGuard)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('grid')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AffiliateCoach)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  getGrid(@Query() query: AttendanceGridQueryDto) {
    return this.attendanceService.getGrid(query);
  }

  @Post('scan-voucher')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AffiliateCoach)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  scanVoucher(@CurrentUser() actor: AuthRequestContext, @Body() dto: ScanVoucherDto) {
    return this.attendanceService.scanVoucher(actor, dto);
  }

  @Post('mark-present')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AffiliateCoach)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  markPresent(@CurrentUser() actor: AuthRequestContext, @Body() dto: MarkAttendanceDto) {
    return this.attendanceService.markPresent(actor, dto);
  }

  @Post('reset-absent')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AffiliateCoach)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  resetAbsent(@CurrentUser() actor: AuthRequestContext, @Body() dto: MarkAttendanceDto) {
    return this.attendanceService.resetAbsent(actor, dto);
  }

  @Post('mark-medical-pending')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AffiliateCoach)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  markMedicalPending(@CurrentUser() actor: AuthRequestContext, @Body() dto: MarkAttendanceDto) {
    return this.attendanceService.markMedicalPending(actor, dto);
  }

  @Post('upload-medical-document')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AffiliateCoach)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  uploadMedicalDocument(
    @CurrentUser() actor: AuthRequestContext,
    @Body() dto: UploadMedicalDocumentDto,
  ) {
    return this.attendanceService.uploadMedicalDocument(actor, dto);
  }

  @Post('validate-medical-document')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  validateMedicalDocument(
    @CurrentUser() actor: AuthRequestContext,
    @Body() dto: DocumentValidationDto,
  ) {
    return this.attendanceService.validateMedicalDocument(actor, dto);
  }

  @Post('reject-medical-document')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  rejectMedicalDocument(@CurrentUser() actor: AuthRequestContext, @Body() dto: DocumentValidationDto) {
    return this.attendanceService.rejectMedicalDocument(actor, dto);
  }

  @Post('close-month')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  closeMonth(@CurrentUser() actor: AuthRequestContext, @Body() dto: CloseMonthDto) {
    return this.attendanceService.closeMonth(actor, dto);
  }

  @Post('reopen-month')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  reopenMonth(@CurrentUser() actor: AuthRequestContext, @Body() dto: ReopenMonthDto) {
    return this.attendanceService.reopenMonth(actor, dto);
  }

  @Post('calculate-eligibility')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  calculateEligibility(@CurrentUser() actor: AuthRequestContext, @Body() dto: CalculateEligibilityDto) {
    return this.attendanceService.calculateEligibility(actor, dto);
  }
}
