import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RequireRoles } from '../../common/auth/require-roles.decorator';
import { RequireScope } from '../../common/auth/require-scope.decorator';
import { RoleCode } from '../../common/auth/role-code.enum';
import { RoleScopeType } from '../../common/auth/role-scope-type.enum';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { ApproveBeneficiaryApplicationDto } from './dto/approve-beneficiary-application.dto';
import { AssignAffiliateMemberDto } from './dto/assign-affiliate-member.dto';
import { GetAffiliateProfileDto } from './dto/get-affiliate-profile.dto';
import { ImportUsersCsvDto } from './dto/import-users-csv.dto';
import { ListParentBeneficiaryApplicationsDto } from './dto/list-parent-beneficiary-applications.dto';
import { ListPendingBeneficiaryApplicationsDto } from './dto/list-pending-beneficiary-applications.dto';
import { LinkStudentDto } from './dto/link-student.dto';
import { SetupProgramCycleDto } from './dto/setup-program-cycle.dto';
import { SubmitBeneficiaryApplicationDto } from './dto/submit-beneficiary-application.dto';
import { UpdateAffiliatePublicProfileDto } from './dto/update-affiliate-public-profile.dto';
import { ValidateStudentDto } from './dto/validate-student.dto';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding')
@UseGuards(JwtAuthGuard, RbacGuard)
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Get('flows')
  @RequireRoles(
    RoleCode.AdminMunicipality,
    RoleCode.FinanceMunicipality,
    RoleCode.AffiliateManager,
    RoleCode.AffiliateCoach,
    RoleCode.SchoolValidator,
    RoleCode.Parent,
  )
  getFlows() {
    return this.onboardingService.getFlowDefinition();
  }

  @Post('parent/link-student')
  @RequireRoles(RoleCode.Parent)
  linkStudent(@CurrentUser() user: AuthRequestContext, @Body() dto: LinkStudentDto) {
    return this.onboardingService.linkStudent(user, dto);
  }

  @Post('parent/beneficiary-applications')
  @RequireRoles(RoleCode.Parent)
  submitBeneficiaryApplication(
    @CurrentUser() user: AuthRequestContext,
    @Body() dto: SubmitBeneficiaryApplicationDto,
  ) {
    return this.onboardingService.submitBeneficiaryApplication(user, dto);
  }

  @Get('parent/beneficiary-applications')
  @RequireRoles(RoleCode.Parent)
  listParentBeneficiaryApplications(
    @CurrentUser() user: AuthRequestContext,
    @Query() dto: ListParentBeneficiaryApplicationsDto,
  ) {
    return this.onboardingService.listParentBeneficiaryApplications(user, dto);
  }

  @Post('school/validate-student')
  @RequireRoles(RoleCode.SchoolValidator)
  @RequireScope(RoleScopeType.School, 'schoolId')
  validateStudent(@CurrentUser() user: AuthRequestContext, @Body() dto: ValidateStudentDto) {
    return this.onboardingService.validateStudentEnrollment(user, dto);
  }

  @Get('school/pending-beneficiary-applications')
  @RequireRoles(RoleCode.SchoolValidator)
  @RequireScope(RoleScopeType.School, 'schoolId')
  listPendingBeneficiaryApplications(
    @CurrentUser() _user: AuthRequestContext,
    @Query() dto: ListPendingBeneficiaryApplicationsDto,
  ) {
    return this.onboardingService.listPendingBeneficiaryApplications(dto);
  }

  @Post('school/approve-beneficiary-application')
  @RequireRoles(RoleCode.SchoolValidator)
  @RequireScope(RoleScopeType.School, 'schoolId')
  approveBeneficiaryApplication(
    @CurrentUser() user: AuthRequestContext,
    @Body() dto: ApproveBeneficiaryApplicationDto,
  ) {
    return this.onboardingService.approveBeneficiaryApplication(user, dto);
  }

  @Post('affiliate/assign-member')
  @RequireRoles(RoleCode.AffiliateManager)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  assignAffiliateMember(
    @CurrentUser() user: AuthRequestContext,
    @Body() dto: AssignAffiliateMemberDto,
  ) {
    return this.onboardingService.assignAffiliateMember(user, dto);
  }

  @Get('affiliate/profile')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  getAffiliateProfile(@Query() dto: GetAffiliateProfileDto) {
    return this.onboardingService.getAffiliateProfile(dto);
  }

  @Post('affiliate/update-public-profile')
  @RequireRoles(RoleCode.AffiliateManager, RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  @RequireScope(RoleScopeType.Affiliate, 'affiliateId')
  updateAffiliatePublicProfile(
    @CurrentUser() user: AuthRequestContext,
    @Body() dto: UpdateAffiliatePublicProfileDto,
  ) {
    return this.onboardingService.updateAffiliatePublicProfile(user, dto);
  }

  @Post('municipality/setup-program-cycle')
  @RequireRoles(RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality)
  setupProgramCycle(@CurrentUser() user: AuthRequestContext, @Body() dto: SetupProgramCycleDto) {
    return this.onboardingService.setupProgramCycle(user, dto);
  }

  @Post('municipality/import-users-csv')
  @RequireRoles(RoleCode.AdminMunicipality)
  importUsersCsv(@CurrentUser() user: AuthRequestContext, @Body() dto: ImportUsersCsvDto) {
    return this.onboardingService.importUsersCsv(user, dto);
  }
}
