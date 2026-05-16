import { AffiliateMemberRole } from '../dto/assign-affiliate-member.dto';
import {
  AffiliateLegalForm,
  AffiliatePublicDocumentType,
  PublicStorageProvider,
} from '../dto/affiliate-self-register.dto';
import { BeneficiaryDocumentInputDto } from '../dto/submit-beneficiary-application.dto';
import { RelationshipType } from '../dto/link-student.dto';
import { EnrollmentValidationStatus } from '../dto/validate-student.dto';
import { RoleCode } from '../../../common/auth/role-code.enum';
import { RoleScopeType } from '../../../common/auth/role-scope-type.enum';

export interface LinkStudentInput {
  parentUserId: string;
  studentId: string;
  relationshipType: RelationshipType;
}

export interface ValidateStudentInput {
  schoolId: string;
  studentId: string;
  academicYear: string;
  status: EnrollmentValidationStatus;
  rejectionReason?: string;
  validatedByUserId: string;
}

export interface AssignAffiliateMemberInput {
  affiliateId: string;
  userId: string;
  memberRole: AffiliateMemberRole;
  actorUserId: string;
}

export interface SetupProgramCycleInput {
  cycleYear: number;
  cycleMonth: number;
  periodStart: string;
  periodEnd: string;
  pointsPerStudent: number;
  totalBudgetCents: number;
  actorUserId: string;
}

export interface SelfRegisterInput {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  studentFirstName: string;
  studentLastName: string;
  schoolId: string;
  affiliateId: string;
  academicYear: string;
  relationshipType: RelationshipType;
}

export interface AffiliateSelfRegisterInput {
  managerEmail: string;
  managerPasswordHash: string;
  managerFirstName: string;
  managerLastName: string;
  legalName: string;
  legalForm: AffiliateLegalForm;
  tradeName?: string;
  taxId: string;
  registrationNo?: string;
  headOfficeAddress: string;
  iban: string;
  bankCode: string;
  cisNumber: string;
  legalRepresentativeFullName: string;
  legalRepresentativeCnpHash: string;
  platformOperatorFullName: string;
  platformOperatorPhone: string;
  contactPhone: string;
  contactEmail: string;
  publicCity?: string;
  publicWebsite?: string;
  publicDescription?: string;
  sports: Array<{
    sportCode: string;
    sportName: string;
  }>;
  declarationTaxClearance: boolean;
  declarationStaffIntegrity: boolean;
  declarationGdprTerms: boolean;
  declarationFederation: boolean;
  acceptPlatformContract: boolean;
  contractVersion: string;
  documents: Array<{
    storageProvider: PublicStorageProvider;
    bucketName: string;
    objectKey: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    checksumSha256: string;
    documentType: AffiliatePublicDocumentType;
  }>;
}

export interface PublicDirectoryListInput {
  search?: string;
  limit: number;
}

export interface PublicSchoolDirectoryItem {
  id: string;
  name: string;
  city: string | null;
}

export interface PublicLegalFormItem {
  code: string;
  label: string;
}

export interface PublicBankItem {
  code: string;
  name: string;
}

export interface PublicAffiliateDirectoryItem {
  id: string;
  legalName: string;
  tradeName: string | null;
  city: string | null;
}

export interface PublicS2StreetItem {
  id: string;
  streetName: string;
}

export interface PublicSchoolClassItem {
  id: string;
  schoolId: string;
  academicYear: string;
  gradeLevel: number;
  classLabel: string;
}

export interface PublicSportBranchItem {
  sportCode: string;
  sportName: string;
}

export interface AffiliateProfileItem {
  affiliateId: string;
  legalName: string;
  tradeName: string | null;
  legalForm: string | null;
  taxId: string;
  registrationNo: string | null;
  headOfficeAddress: string | null;
  iban: string;
  bankCode: string | null;
  bankName: string | null;
  cisNumber: string | null;
  legalRepresentativeFullName: string | null;
  platformOperatorFullName: string | null;
  platformOperatorPhone: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  publicCity: string | null;
  publicWebsite: string | null;
  publicDescription: string | null;
  status: string;
  criticalFieldsLocked: boolean;
  sports: Array<{ sportCode: string; sportName: string }>;
}

export interface SubmitBeneficiaryApplicationInput {
  parentUserId: string;
  parentFullName: string;
  parentCnpHash: string;
  parentCnpLast4: string;
  parentPhone: string;
  parentEmail: string;
  addressStreetId: string;
  addressNumber: string;
  addressBlock: string;
  addressStaircase: string;
  addressApartment: string;
  studentFullName: string;
  studentCnpHash: string;
  studentCnpLast4: string;
  studentBirthDate: string;
  studentAgeYears: number;
  schoolId: string;
  classId: string;
  sportCode: string;
  affiliateId: string;
  coachOrGroupName?: string;
  academicYear: string;
  declarationSingleFunding: boolean;
  declarationAttendance: boolean;
  declarationGdpr: boolean;
  declarationProfileUpdate: boolean;
  parentIdentityDocument: BeneficiaryDocumentInputDto;
  studentIdentityDocument: BeneficiaryDocumentInputDto;
}

export interface PendingBeneficiaryApplicationItem {
  applicationId: string;
  submittedAt: string;
  parentFullName: string;
  studentFullName: string;
  studentCnpLast4: string;
  schoolId: string;
  classId: string;
  affiliateId: string;
  sportCode: string;
  status: string;
}

export interface ParentBeneficiaryApplicationItem {
  applicationId: string;
  submittedAt: string;
  studentFullName: string;
  schoolId: string;
  classId: string;
  affiliateId: string;
  sportCode: string;
  status: string;
  tokenCode?: string | null;
  tokenPoints?: number | null;
}

export interface CsvImportUserRow {
  lineNumber: number;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: RoleCode;
  scopeType: RoleScopeType;
  scopeRefId?: string;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
}

export interface OnboardingRepository {
  linkStudent(input: LinkStudentInput): Promise<{ parentProfileId: string; linkId: string }>;
  validateStudentEnrollment(input: ValidateStudentInput): Promise<{ validationId: string }>;
  assignAffiliateMember(input: AssignAffiliateMemberInput): Promise<{ assignmentId: string }>;
  setupProgramCycle(input: SetupProgramCycleInput): Promise<{
    programCycleId: string;
    budgetAllocationId: string;
    cycleCode: string;
  }>;
  createSelfRegistration(input: SelfRegisterInput): Promise<{
    userId: string;
    studentId: string;
    validationId: string;
    affiliateSelectionId: string;
  }>;
  createAffiliateSelfRegistration(input: AffiliateSelfRegisterInput): Promise<{
    userId: string;
    affiliateId: string;
    documentIds: string[];
  }>;
  listPublicSchools(input: PublicDirectoryListInput): Promise<PublicSchoolDirectoryItem[]>;
  listPublicAffiliateLegalForms(): Promise<PublicLegalFormItem[]>;
  listPublicAffiliateBanks(input: PublicDirectoryListInput): Promise<PublicBankItem[]>;
  listPublicAffiliates(input: PublicDirectoryListInput): Promise<PublicAffiliateDirectoryItem[]>;
  listPublicAffiliatesBySport(input: {
    sportCode: string;
    search?: string;
    limit: number;
  }): Promise<PublicAffiliateDirectoryItem[]>;
  findAffiliateById(input: { affiliateId: string }): Promise<PublicAffiliateDirectoryItem | null>;
  getAffiliateProfile(input: { affiliateId: string }): Promise<AffiliateProfileItem | null>;
  updateAffiliatePublicProfile(input: {
    affiliateId: string;
    actorUserId: string;
    tradeName?: string;
    contactPhone?: string;
    contactEmail?: string;
    publicCity?: string;
    publicWebsite?: string;
    publicDescription?: string;
  }): Promise<AffiliateProfileItem>;
  findSchoolById(input: { schoolId: string }): Promise<PublicSchoolDirectoryItem | null>;
  listPublicS2Streets(input: PublicDirectoryListInput): Promise<PublicS2StreetItem[]>;
  listPublicSchoolClasses(input: {
    schoolId: string;
    academicYear?: string;
    search?: string;
    limit: number;
  }): Promise<PublicSchoolClassItem[]>;
  listPublicSportBranches(input: { search?: string; limit: number }): Promise<PublicSportBranchItem[]>;
  submitBeneficiaryApplication(input: SubmitBeneficiaryApplicationInput): Promise<{
    applicationId: string;
    studentId: string;
    parentIdentityDocumentId: string;
    studentIdentityDocumentId: string;
  }>;
  listPendingBeneficiaryApplications(input: {
    schoolId: string;
    status?: string;
    limit: number;
  }): Promise<PendingBeneficiaryApplicationItem[]>;
  approveBeneficiaryApplication(input: {
    applicationId: string;
    schoolId: string;
    actorUserId: string;
  }): Promise<{
    applicationId: string;
    studentId: string;
    programCycleId: string;
    tokenId: string;
    tokenCode: string;
    tokenPoints: number;
    enrollmentId: string;
  }>;
  listParentBeneficiaryApplications(input: {
    parentUserId: string;
    limit: number;
  }): Promise<ParentBeneficiaryApplicationItem[]>;
  activatePendingParentAccessForStudent(input: {
    studentId: string;
    actorUserId: string;
  }): Promise<{
    activatedUsers: number;
    activatedRoles: number;
  }>;
  importUsersFromCsv(input: {
    actorUserId: string;
    rows: CsvImportUserRow[];
  }): Promise<{
    processed: number;
    createdUsers: number;
    updatedUsers: number;
    createdRoles: number;
    reactivatedRoles: number;
    skippedRoles: number;
  }>;
}

export const ONBOARDING_REPOSITORY = Symbol('ONBOARDING_REPOSITORY');
