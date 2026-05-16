import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { RoleCode } from '../../common/auth/role-code.enum';
import { RoleScopeType } from '../../common/auth/role-scope-type.enum';
import { CredentialsService } from '../../common/security/credentials.service';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { AssignAffiliateMemberDto } from './dto/assign-affiliate-member.dto';
import {
  AffiliatePublicDocumentType,
  AffiliateSelfRegisterDto,
} from './dto/affiliate-self-register.dto';
import { ApproveBeneficiaryApplicationDto } from './dto/approve-beneficiary-application.dto';
import { ImportUsersCsvDto } from './dto/import-users-csv.dto';
import { ListAffiliatesBySportDto } from './dto/list-affiliates-by-sport.dto';
import { ListParentBeneficiaryApplicationsDto } from './dto/list-parent-beneficiary-applications.dto';
import { ListPendingBeneficiaryApplicationsDto } from './dto/list-pending-beneficiary-applications.dto';
import { GetAffiliateProfileDto } from './dto/get-affiliate-profile.dto';
import { ListPublicDirectoryDto } from './dto/list-public-directory.dto';
import { ListS2StreetsDto } from './dto/list-s2-streets.dto';
import { ListSchoolClassesDto } from './dto/list-school-classes.dto';
import { LinkStudentDto } from './dto/link-student.dto';
import { SelfRegisterDto } from './dto/self-register.dto';
import { SetupProgramCycleDto } from './dto/setup-program-cycle.dto';
import {
  BeneficiaryDocumentType,
  SubmitBeneficiaryApplicationDto,
} from './dto/submit-beneficiary-application.dto';
import { UpdateAffiliatePublicProfileDto } from './dto/update-affiliate-public-profile.dto';
import { ValidateStudentDto } from './dto/validate-student.dto';
import { CsvImportUserRow } from './repositories/onboarding.repository';
import { ONBOARDING_REPOSITORY, OnboardingRepository } from './repositories/onboarding.repository';

@Injectable()
export class OnboardingService {
  constructor(
    @Inject(ONBOARDING_REPOSITORY) private readonly onboardingRepository: OnboardingRepository,
    private readonly credentialsService: CredentialsService,
  ) {}

  getFlowDefinition() {
    return {
      parent: [
        'Create or activate account',
        'Link student profile',
        'View monthly token once program cycle is active',
      ],
      school: [
        'Validate student enrollment once per academic cycle',
        'No monthly involvement after validation',
      ],
      affiliate: [
        'Assign manager or coach to affiliate scope',
        'Operate attendance and monthly closure',
      ],
      municipality: [
        'Create program cycle',
        'Configure budget and attendance threshold',
        'Approve reimbursement proposals',
      ],
    };
  }

  async linkStudent(user: AuthRequestContext, dto: LinkStudentDto) {
    const persisted = await this.onboardingRepository.linkStudent({
      parentUserId: user.userId,
      studentId: dto.studentId,
      relationshipType: dto.relationshipType,
    });

    return {
      accepted: true,
      action: 'PARENT_LINK_STUDENT',
      actorUserId: user.userId,
      studentId: dto.studentId,
      relationshipType: dto.relationshipType,
      persisted,
    };
  }

  async validateStudentEnrollment(user: AuthRequestContext, dto: ValidateStudentDto) {
    const persisted = await this.onboardingRepository.validateStudentEnrollment({
      schoolId: dto.schoolId,
      studentId: dto.studentId,
      academicYear: dto.academicYear,
      status: dto.status,
      rejectionReason: dto.rejectionReason,
      validatedByUserId: user.userId,
    });

    let activation:
      | {
          activatedUsers: number;
          activatedRoles: number;
        }
      | null = null;
    if (dto.status === 'VALIDATED') {
      activation = await this.onboardingRepository.activatePendingParentAccessForStudent({
        studentId: dto.studentId,
        actorUserId: user.userId,
      });
    }

    return {
      accepted: true,
      action: 'SCHOOL_VALIDATE_STUDENT',
      actorUserId: user.userId,
      schoolId: dto.schoolId,
      studentId: dto.studentId,
      academicYear: dto.academicYear,
      status: dto.status,
      rejectionReason: dto.rejectionReason ?? null,
      persisted,
      activation,
    };
  }

  async assignAffiliateMember(user: AuthRequestContext, dto: AssignAffiliateMemberDto) {
    const persisted = await this.onboardingRepository.assignAffiliateMember({
      affiliateId: dto.affiliateId,
      userId: dto.userId,
      memberRole: dto.memberRole,
      actorUserId: user.userId,
    });

    return {
      accepted: true,
      action: 'AFFILIATE_ASSIGN_MEMBER',
      actorUserId: user.userId,
      affiliateId: dto.affiliateId,
      targetUserId: dto.userId,
      memberRole: dto.memberRole,
      persisted,
    };
  }

  async setupProgramCycle(user: AuthRequestContext, dto: SetupProgramCycleDto) {
    const pointsPerStudent = dto.pointsPerStudent ?? 250;
    const totalBudgetCents = dto.totalBudgetCents ?? 0;
    const persisted = await this.onboardingRepository.setupProgramCycle({
      cycleYear: dto.cycleYear,
      cycleMonth: dto.cycleMonth,
      periodStart: dto.periodStart,
      periodEnd: dto.periodEnd,
      pointsPerStudent,
      totalBudgetCents,
      actorUserId: user.userId,
    });

    return {
      accepted: true,
      action: 'MUNICIPALITY_SETUP_PROGRAM_CYCLE',
      actorUserId: user.userId,
      cycleYear: dto.cycleYear,
      cycleMonth: dto.cycleMonth,
      periodStart: dto.periodStart,
      periodEnd: dto.periodEnd,
      pointsPerStudent,
      totalBudgetCents,
      persisted,
    };
  }

  async selfRegister(dto: SelfRegisterDto) {
    const [school, affiliate] = await Promise.all([
      this.onboardingRepository.findSchoolById({ schoolId: dto.schoolId }),
      this.onboardingRepository.findAffiliateById({ affiliateId: dto.affiliateId }),
    ]);
    if (!school) {
      throw new BadRequestException('School not found or inactive');
    }
    if (!affiliate) {
      throw new BadRequestException('Affiliate not found or inactive');
    }

    const passwordHash = this.credentialsService.hashPassword(dto.password);
    const persisted = await this.onboardingRepository.createSelfRegistration({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      studentFirstName: dto.studentFirstName,
      studentLastName: dto.studentLastName,
      schoolId: dto.schoolId,
      affiliateId: dto.affiliateId,
      academicYear: dto.academicYear,
      relationshipType: dto.relationshipType,
    });

    return {
      accepted: true,
      action: 'SELF_REGISTER_PARENT_PENDING_SCHOOL_VALIDATION',
      email: dto.email,
      schoolId: dto.schoolId,
      affiliateId: dto.affiliateId,
      academicYear: dto.academicYear,
      persisted,
      loginEnabled: false,
      message:
        'Cont creat cu status pending. Activarea login-ului se face automat dupa validarea scolii.',
    };
  }

  async affiliateSelfRegister(dto: AffiliateSelfRegisterDto) {
    const documents = dto.documents.map((document) => ({
      storageProvider: document.storageProvider,
      bucketName: document.bucketName,
      objectKey: document.objectKey,
      fileName: document.fileName,
      mimeType: document.mimeType,
      fileSizeBytes: document.fileSizeBytes,
      checksumSha256: document.checksumSha256,
      documentType: document.documentType ?? AffiliatePublicDocumentType.Other,
    }));
    const hasFiscalDocument = documents.some(
      (document) => document.documentType === AffiliatePublicDocumentType.FiscalCertificate,
    );
    const hasLogoDocument = documents.some(
      (document) => document.documentType === AffiliatePublicDocumentType.Logo,
    );
    if (!hasFiscalDocument || !hasLogoDocument) {
      throw new BadRequestException(
        'Dosarul afiliatului trebuie sa includa cel putin un document fiscal (CIF) si o sigla.',
      );
    }

    const normalizedSports = dto.sports.map((sport) => ({
      sportCode: sport.sportCode.trim().toUpperCase(),
      sportName: sport.sportName.trim(),
    }));
    const uniqueSportCodes = new Set(normalizedSports.map((sport) => sport.sportCode));
    if (uniqueSportCodes.size !== normalizedSports.length) {
      throw new BadRequestException(
        'Lista ramurilor sportive contine duplicate. Fiecare cod de sport trebuie trimis o singura data.',
      );
    }

    const managerPasswordHash = this.credentialsService.hashPassword(dto.managerPassword);
    const persisted = await this.onboardingRepository.createAffiliateSelfRegistration({
      managerEmail: dto.managerEmail,
      managerPasswordHash,
      managerFirstName: dto.managerFirstName,
      managerLastName: dto.managerLastName,
      legalName: dto.legalName,
      legalForm: dto.legalForm,
      tradeName: dto.tradeName,
      taxId: dto.taxId,
      registrationNo: dto.registrationNo,
      headOfficeAddress: dto.headOfficeAddress,
      iban: dto.iban,
      bankCode: dto.bankCode,
      cisNumber: dto.cisNumber,
      legalRepresentativeFullName: dto.legalRepresentativeFullName,
      legalRepresentativeCnpHash: this.credentialsService.hashToken(dto.legalRepresentativeCnp),
      platformOperatorFullName: dto.platformOperatorFullName,
      platformOperatorPhone: dto.platformOperatorPhone,
      contactPhone: dto.contactPhone,
      contactEmail: dto.contactEmail,
      publicCity: dto.publicCity,
      publicWebsite: dto.publicWebsite,
      publicDescription: dto.publicDescription,
      sports: normalizedSports,
      declarationTaxClearance: dto.declarationTaxClearance,
      declarationStaffIntegrity: dto.declarationStaffIntegrity,
      declarationGdprTerms: dto.declarationGdprTerms,
      declarationFederation: dto.declarationFederation,
      acceptPlatformContract: dto.acceptPlatformContract,
      contractVersion: dto.contractVersion?.trim() || 'v1',
      documents,
    });

    return {
      accepted: true,
      action: 'AFFILIATE_SELF_REGISTER_PENDING_APPROVAL',
      managerEmail: dto.managerEmail,
      legalName: dto.legalName,
      persisted,
      loginEnabled: false,
      message:
        'Afiliat creat cu status pending approval. Activarea contului de manager se face dupa validarea administrativa.',
    };
  }

  async listPublicSchools(query: ListPublicDirectoryDto) {
    return this.onboardingRepository.listPublicSchools({
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async listPublicAffiliates(query: ListPublicDirectoryDto) {
    return this.onboardingRepository.listPublicAffiliates({
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async listPublicS2Streets(query: ListS2StreetsDto) {
    return this.onboardingRepository.listPublicS2Streets({
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async listPublicSchoolClasses(query: ListSchoolClassesDto) {
    return this.onboardingRepository.listPublicSchoolClasses({
      schoolId: query.schoolId,
      academicYear: query.academicYear,
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async listPublicSportBranches(query: ListPublicDirectoryDto) {
    return this.onboardingRepository.listPublicSportBranches({
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async listPublicAffiliatesBySport(query: ListAffiliatesBySportDto) {
    return this.onboardingRepository.listPublicAffiliatesBySport({
      sportCode: query.sportCode.trim(),
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async listPublicAffiliateLegalForms() {
    return this.onboardingRepository.listPublicAffiliateLegalForms();
  }

  async listPublicAffiliateBanks(query: ListPublicDirectoryDto) {
    return this.onboardingRepository.listPublicAffiliateBanks({
      search: query.search?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async getAffiliateProfile(dto: GetAffiliateProfileDto) {
    const profile = await this.onboardingRepository.getAffiliateProfile({
      affiliateId: dto.affiliateId,
    });
    if (!profile) {
      throw new BadRequestException('Afiliatul nu exista.');
    }
    return profile;
  }

  async updateAffiliatePublicProfile(
    user: AuthRequestContext,
    dto: UpdateAffiliatePublicProfileDto,
  ) {
    return this.onboardingRepository.updateAffiliatePublicProfile({
      affiliateId: dto.affiliateId,
      actorUserId: user.userId,
      tradeName: dto.tradeName?.trim() || undefined,
      contactPhone: dto.contactPhone?.trim() || undefined,
      contactEmail: dto.contactEmail?.trim() || undefined,
      publicCity: dto.publicCity?.trim() || undefined,
      publicWebsite: dto.publicWebsite?.trim() || undefined,
      publicDescription: dto.publicDescription?.trim() || undefined,
    });
  }

  async submitBeneficiaryApplication(user: AuthRequestContext, dto: SubmitBeneficiaryApplicationDto) {
    const parentEmail = dto.parentEmail.trim().toLowerCase();
    if (parentEmail !== user.email.trim().toLowerCase()) {
      throw new BadRequestException(
        'Adresa de e-mail a parintelui trebuie sa fie aceeasi cu adresa contului autentificat.',
      );
    }

    const school = await this.onboardingRepository.findSchoolById({ schoolId: dto.schoolId });
    if (!school) {
      throw new BadRequestException('Scoala selectata nu exista sau este inactiva.');
    }

    const affiliate = await this.onboardingRepository.findAffiliateById({
      affiliateId: dto.affiliateId,
    });
    if (!affiliate) {
      throw new BadRequestException('Afiliatul selectat nu exista sau este inactiv.');
    }

    const parentBirthDate = this.validateAndExtractBirthDateFromCnp(dto.parentCnp);
    const studentBirthDate = this.validateAndExtractBirthDateFromCnp(dto.studentCnp);
    const studentAgeYears = this.calculateAgeYears(studentBirthDate);

    const persisted = await this.onboardingRepository.submitBeneficiaryApplication({
      parentUserId: user.userId,
      parentFullName: dto.parentFullName.trim(),
      parentCnpHash: this.credentialsService.hashToken(dto.parentCnp),
      parentCnpLast4: dto.parentCnp.slice(-4),
      parentPhone: dto.parentPhone.trim(),
      parentEmail,
      addressStreetId: dto.addressStreetId,
      addressNumber: dto.addressNumber.trim(),
      addressBlock: dto.addressBlock.trim(),
      addressStaircase: dto.addressStaircase.trim(),
      addressApartment: dto.addressApartment.trim(),
      studentFullName: dto.studentFullName.trim(),
      studentCnpHash: this.credentialsService.hashToken(dto.studentCnp),
      studentCnpLast4: dto.studentCnp.slice(-4),
      studentBirthDate,
      studentAgeYears,
      schoolId: dto.schoolId,
      classId: dto.classId,
      sportCode: dto.sportCode.trim(),
      affiliateId: dto.affiliateId,
      coachOrGroupName: dto.coachOrGroupName?.trim() || undefined,
      academicYear: dto.academicYear,
      declarationSingleFunding: dto.declarationSingleFunding,
      declarationAttendance: dto.declarationAttendance,
      declarationGdpr: dto.declarationGdpr,
      declarationProfileUpdate: dto.declarationProfileUpdate,
      parentIdentityDocument: {
        storageProvider: dto.parentIdentityDocument.storageProvider,
        bucketName: dto.parentIdentityDocument.bucketName.trim(),
        objectKey: dto.parentIdentityDocument.objectKey.trim(),
        fileName: dto.parentIdentityDocument.fileName.trim(),
        mimeType: dto.parentIdentityDocument.mimeType.trim(),
        fileSizeBytes: dto.parentIdentityDocument.fileSizeBytes,
        checksumSha256: dto.parentIdentityDocument.checksumSha256,
        documentType:
          dto.parentIdentityDocument.documentType ?? BeneficiaryDocumentType.EnrollmentProof,
      },
      studentIdentityDocument: {
        storageProvider: dto.studentIdentityDocument.storageProvider,
        bucketName: dto.studentIdentityDocument.bucketName.trim(),
        objectKey: dto.studentIdentityDocument.objectKey.trim(),
        fileName: dto.studentIdentityDocument.fileName.trim(),
        mimeType: dto.studentIdentityDocument.mimeType.trim(),
        fileSizeBytes: dto.studentIdentityDocument.fileSizeBytes,
        checksumSha256: dto.studentIdentityDocument.checksumSha256,
        documentType:
          dto.studentIdentityDocument.documentType ?? BeneficiaryDocumentType.EnrollmentProof,
      },
    });

    return {
      accepted: true,
      action: 'PARENT_SUBMIT_BENEFICIARY_APPLICATION',
      actorUserId: user.userId,
      schoolId: dto.schoolId,
      classId: dto.classId,
      affiliateId: dto.affiliateId,
      sportCode: dto.sportCode,
      academicYear: dto.academicYear,
      persisted,
      message:
        'Dosarul a fost trimis spre validare scolii. Tokenul lunar se emite automat dupa aprobarea scolii.',
    };
  }

  async listPendingBeneficiaryApplications(dto: ListPendingBeneficiaryApplicationsDto) {
    return this.onboardingRepository.listPendingBeneficiaryApplications({
      schoolId: dto.schoolId,
      status: dto.status?.trim() || undefined,
      limit: this.sanitizeDirectoryLimit(dto.limit),
    });
  }

  async approveBeneficiaryApplication(
    user: AuthRequestContext,
    dto: ApproveBeneficiaryApplicationDto,
  ) {
    const persisted = await this.onboardingRepository.approveBeneficiaryApplication({
      applicationId: dto.applicationId,
      schoolId: dto.schoolId,
      actorUserId: user.userId,
    });

    return {
      accepted: true,
      action: 'SCHOOL_APPROVE_BENEFICIARY_APPLICATION',
      actorUserId: user.userId,
      schoolId: dto.schoolId,
      persisted,
      message:
        'Dosarul a fost aprobat. Tokenul de 250 puncte pentru luna curenta a fost emis automat in portofelul parintelui.',
    };
  }

  async listParentBeneficiaryApplications(
    user: AuthRequestContext,
    query: ListParentBeneficiaryApplicationsDto,
  ) {
    return this.onboardingRepository.listParentBeneficiaryApplications({
      parentUserId: user.userId,
      limit: this.sanitizeDirectoryLimit(query.limit),
    });
  }

  async importUsersCsv(user: AuthRequestContext, dto: ImportUsersCsvDto) {
    const defaultPassword = dto.defaultPassword ?? 'Password123!';
    const rows = this.parseCsvRows(dto.csvContent, defaultPassword);
    if (rows.length === 0) {
      throw new BadRequestException('CSV has no data rows');
    }

    const persisted = await this.onboardingRepository.importUsersFromCsv({
      actorUserId: user.userId,
      rows,
    });

    return {
      accepted: true,
      action: 'MUNICIPALITY_IMPORT_USERS_CSV',
      actorUserId: user.userId,
      persisted,
    };
  }

  private parseCsvRows(csvContent: string, defaultPassword: string): CsvImportUserRow[] {
    const lines = csvContent
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length === 0) {
      return [];
    }

    const header = this.parseCsvLine(lines[0]).map((value) => value.trim());
    const headerIndex = new Map<string, number>();
    for (let idx = 0; idx < header.length; idx += 1) {
      headerIndex.set(header[idx], idx);
    }

    const requiredHeaders = ['email', 'firstName', 'lastName', 'role'];
    for (const required of requiredHeaders) {
      if (!headerIndex.has(required)) {
        throw new BadRequestException(`CSV missing required header: ${required}`);
      }
    }

    const rows: CsvImportUserRow[] = [];
    for (let lineIdx = 1; lineIdx < lines.length; lineIdx += 1) {
      const rawLine = lines[lineIdx];
      const columns = this.parseCsvLine(rawLine);

      const lineNumber = lineIdx + 1;
      const email = this.readCsvValue(columns, headerIndex, 'email');
      const firstName = this.readCsvValue(columns, headerIndex, 'firstName');
      const lastName = this.readCsvValue(columns, headerIndex, 'lastName');
      const roleRaw = this.readCsvValue(columns, headerIndex, 'role');
      const scopeTypeRaw = this.readCsvValue(columns, headerIndex, 'scopeType') || 'GLOBAL';
      const scopeRefIdRaw = this.readCsvValue(columns, headerIndex, 'scopeRefId') || undefined;
      const statusRaw = this.readCsvValue(columns, headerIndex, 'status') || 'ACTIVE';
      const passwordRaw = this.readCsvValue(columns, headerIndex, 'password') || defaultPassword;

      if (!email || !firstName || !lastName || !roleRaw) {
        throw new BadRequestException(
          `CSV row ${lineNumber} requires email, firstName, lastName and role`,
        );
      }

      const role = this.parseRoleCode(roleRaw, lineNumber);
      const scopeType = this.parseScopeType(scopeTypeRaw, lineNumber);
      const status = this.parseUserStatus(statusRaw, lineNumber);
      this.validateRoleScope(role, scopeType, scopeRefIdRaw, lineNumber);

      rows.push({
        lineNumber,
        email,
        firstName,
        lastName,
        role,
        scopeType,
        scopeRefId: scopeRefIdRaw,
        status,
        passwordHash: this.credentialsService.hashPassword(passwordRaw),
      });
    }

    return rows;
  }

  private validateAndExtractBirthDateFromCnp(cnp: string): string {
    if (!/^[0-9]{13}$/.test(cnp)) {
      throw new BadRequestException('CNP invalid: formatul trebuie sa aiba 13 cifre.');
    }

    const weights = '279146358279';
    let checksum = 0;
    for (let idx = 0; idx < 12; idx += 1) {
      checksum += Number(cnp[idx]) * Number(weights[idx]);
    }
    let control = checksum % 11;
    if (control === 10) {
      control = 1;
    }
    if (control !== Number(cnp[12])) {
      throw new BadRequestException('CNP invalid: cifra de control nu corespunde.');
    }

    const genderCentury = Number(cnp[0]);
    const yearSuffix = Number(cnp.slice(1, 3));
    const month = Number(cnp.slice(3, 5));
    const day = Number(cnp.slice(5, 7));

    let century: number;
    if (genderCentury === 1 || genderCentury === 2) {
      century = 1900;
    } else if (genderCentury === 3 || genderCentury === 4) {
      century = 1800;
    } else if (genderCentury === 5 || genderCentury === 6 || genderCentury === 7 || genderCentury === 8) {
      century = 2000;
    } else {
      throw new BadRequestException('CNP invalid: prefixul de secol nu este recunoscut.');
    }

    const year = century + yearSuffix;
    const birthDate = new Date(Date.UTC(year, month - 1, day));
    if (
      Number.isNaN(birthDate.getTime()) ||
      birthDate.getUTCFullYear() !== year ||
      birthDate.getUTCMonth() + 1 !== month ||
      birthDate.getUTCDate() !== day
    ) {
      throw new BadRequestException('CNP invalid: data nasterii este invalida.');
    }

    return birthDate.toISOString().slice(0, 10);
  }

  private calculateAgeYears(birthDateIso: string): number {
    const birth = new Date(`${birthDateIso}T00:00:00.000Z`);
    const now = new Date();

    let age = now.getUTCFullYear() - birth.getUTCFullYear();
    const monthDelta = now.getUTCMonth() - birth.getUTCMonth();
    const dayDelta = now.getUTCDate() - birth.getUTCDate();
    if (monthDelta < 0 || (monthDelta === 0 && dayDelta < 0)) {
      age -= 1;
    }
    return Math.max(age, 0);
  }

  private sanitizeDirectoryLimit(limit?: number): number {
    if (!Number.isInteger(limit) || !limit) {
      return 25;
    }
    if (limit < 1) {
      return 1;
    }
    if (limit > 100) {
      return 100;
    }
    return limit;
  }

  private parseCsvLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let insideQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"') {
        if (insideQuotes && i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
          continue;
        }
        insideQuotes = !insideQuotes;
        continue;
      }
      if (char === ',' && !insideQuotes) {
        values.push(current.trim());
        current = '';
        continue;
      }
      current += char;
    }

    values.push(current.trim());
    return values;
  }

  private readCsvValue(columns: string[], headerIndex: Map<string, number>, header: string): string {
    const idx = headerIndex.get(header);
    if (idx === undefined) {
      return '';
    }
    return (columns[idx] ?? '').trim();
  }

  private parseRoleCode(value: string, lineNumber: number): RoleCode {
    const normalized = value.trim().toUpperCase();
    const byValue = Object.values(RoleCode).find((role) => role === normalized);
    if (byValue) {
      return byValue;
    }
    const aliasMap: Record<string, RoleCode> = {
      ADMIN: RoleCode.AdminMunicipality,
      ADMINISTRATOR: RoleCode.AdminMunicipality,
      MUNICIPALITY_FINANCE: RoleCode.FinanceMunicipality,
      FINANCE: RoleCode.FinanceMunicipality,
      AFFILIATE_MANAGER: RoleCode.AffiliateManager,
      AFFILIATE_COACH: RoleCode.AffiliateCoach,
      PARENT: RoleCode.Parent,
      SCHOOL_VALIDATOR: RoleCode.SchoolValidator,
    };
    const alias = aliasMap[normalized];
    if (!alias) {
      throw new BadRequestException(`CSV row ${lineNumber} has invalid role: ${value}`);
    }
    return alias;
  }

  private parseScopeType(value: string, lineNumber: number): RoleScopeType {
    const normalized = value.trim().toUpperCase();
    const byValue = Object.values(RoleScopeType).find((scope) => scope === normalized);
    if (!byValue) {
      throw new BadRequestException(`CSV row ${lineNumber} has invalid scopeType: ${value}`);
    }
    return byValue;
  }

  private parseUserStatus(
    value: string,
    lineNumber: number,
  ): 'ACTIVE' | 'INVITED' | 'SUSPENDED' {
    const normalized = value.trim().toUpperCase();
    if (normalized === 'ACTIVE' || normalized === 'INVITED' || normalized === 'SUSPENDED') {
      return normalized;
    }
    throw new BadRequestException(`CSV row ${lineNumber} has invalid status: ${value}`);
  }

  private validateRoleScope(
    role: RoleCode,
    scopeType: RoleScopeType,
    scopeRefId: string | undefined,
    lineNumber: number,
  ) {
    const requiresGlobal = [RoleCode.AdminMunicipality, RoleCode.FinanceMunicipality, RoleCode.Parent];
    if (requiresGlobal.includes(role) && scopeType !== RoleScopeType.Global) {
      throw new BadRequestException(
        `CSV row ${lineNumber} must use GLOBAL scope for role ${role}`,
      );
    }

    if (role === RoleCode.AffiliateManager || role === RoleCode.AffiliateCoach) {
      if (scopeType !== RoleScopeType.Affiliate || !scopeRefId) {
        throw new BadRequestException(
          `CSV row ${lineNumber} must provide AFFILIATE scopeType and scopeRefId for role ${role}`,
        );
      }
    }

    if (role === RoleCode.SchoolValidator) {
      if (scopeType !== RoleScopeType.School || !scopeRefId) {
        throw new BadRequestException(
          `CSV row ${lineNumber} must provide SCHOOL scopeType and scopeRefId for role ${role}`,
        );
      }
    }
  }
}
