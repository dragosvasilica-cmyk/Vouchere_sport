import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { PG_POOL } from '../../../common/db/postgres.constants';
import {
  AffiliateSelfRegisterInput,
  AssignAffiliateMemberInput,
  CsvImportUserRow,
  LinkStudentInput,
  OnboardingRepository,
  PublicBankItem,
  PublicAffiliateDirectoryItem,
  PublicDirectoryListInput,
  PublicLegalFormItem,
  PublicSchoolDirectoryItem,
  AffiliateProfileItem,
  PublicSchoolClassItem,
  PublicS2StreetItem,
  PublicSportBranchItem,
  PendingBeneficiaryApplicationItem,
  ParentBeneficiaryApplicationItem,
  SelfRegisterInput,
  SubmitBeneficiaryApplicationInput,
  SetupProgramCycleInput,
  ValidateStudentInput,
} from './onboarding.repository';

interface IdRow {
  id: string;
}

interface CycleRow {
  id: string;
  cycle_code: string;
}

interface RoleAssignmentExistingRow {
  id: string;
  is_active: boolean;
}

interface PublicSchoolRow {
  id: string;
  name: string;
  city: string | null;
}

interface PublicAffiliateRow {
  id: string;
  legal_name: string;
  trade_name: string | null;
  city: string | null;
}

interface PublicBankRow {
  code: string;
  name: string;
}

interface AffiliateProfileRow {
  affiliate_id: string;
  legal_name: string;
  trade_name: string | null;
  legal_form: string | null;
  tax_id: string;
  registration_no: string | null;
  head_office_address: string | null;
  iban: string;
  bank_code: string | null;
  bank_name: string | null;
  cis_number: string | null;
  legal_representative_full_name: string | null;
  platform_operator_full_name: string | null;
  platform_operator_phone: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  public_city: string | null;
  public_website: string | null;
  public_description: string | null;
  status: string;
  critical_fields_locked: boolean;
}

interface AffiliateSportRow {
  sport_code: string;
  sport_name: string;
}

interface PublicS2StreetRow {
  id: string;
  street_name: string;
}

interface PublicSchoolClassRow {
  id: string;
  school_id: string;
  academic_year: string;
  grade_level: number;
  class_label: string;
}

interface PublicSportBranchRow {
  sport_code: string;
  sport_name: string;
}

interface SubmittedBeneficiaryApplicationRow {
  application_id: string;
  student_id: string;
  parent_identity_document_id: string;
  student_identity_document_id: string;
}

interface PendingBeneficiaryApplicationRow {
  application_id: string;
  submitted_at: Date;
  parent_full_name: string;
  student_full_name: string;
  student_cnp_last4: string;
  school_id: string;
  class_id: string;
  affiliate_id: string;
  sport_code: string;
  status: string;
}

interface ParentBeneficiaryApplicationRow {
  application_id: string;
  submitted_at: Date;
  student_full_name: string;
  school_id: string;
  class_id: string;
  affiliate_id: string;
  sport_code: string;
  status: string;
  token_code: string | null;
  token_points: number | string | null;
}

interface ApproveBeneficiaryApplicationContextRow {
  id: string;
  parent_user_id_ref: string;
  student_id_ref: string;
  school_id: string;
  class_id: string;
  affiliate_id: string;
  academic_year: string;
  status: string;
}

interface ProgramCycleCurrentMonthRow {
  id: string;
  points_per_student: number | string;
}

interface ApprovedBeneficiaryApplicationRow {
  application_id: string;
  student_id: string;
  program_cycle_id: string;
  token_id: string;
  token_code: string;
  token_points: number | string;
  enrollment_id: string;
}

@Injectable()
export class PostgresOnboardingRepository implements OnboardingRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async listPublicSchools(input: PublicDirectoryListInput): Promise<PublicSchoolDirectoryItem[]> {
    const result = await this.pool.query<PublicSchoolRow>(
      `
        SELECT s.id, s.name, s.city
        FROM schools.school s
        WHERE s.is_active = TRUE
          AND (
            $1::text IS NULL
            OR s.name ILIKE ('%' || $1 || '%')
            OR COALESCE(s.city, '') ILIKE ('%' || $1 || '%')
            OR s.school_code ILIKE ('%' || $1 || '%')
          )
        ORDER BY s.name ASC
        LIMIT $2
      `,
      [input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      city: row.city,
    }));
  }

  async listPublicAffiliateLegalForms(): Promise<PublicLegalFormItem[]> {
    return [
      { code: 'ONG_ASOCIATIE', label: 'ONG / Asociatie' },
      { code: 'SRL', label: 'SRL' },
      { code: 'CLUB_DREPT_PUBLIC', label: 'Club de Drept Public' },
      { code: 'ALTA_FORMA', label: 'Alta forma juridica' },
    ];
  }

  async listPublicAffiliateBanks(input: PublicDirectoryListInput): Promise<PublicBankItem[]> {
    const result = await this.pool.query<PublicBankRow>(
      `
        SELECT bd.code, bd.name
        FROM affiliates.bank_directory bd
        WHERE bd.is_active = TRUE
          AND (
            $1::text IS NULL
            OR bd.code ILIKE ('%' || $1 || '%')
            OR bd.name ILIKE ('%' || $1 || '%')
          )
        ORDER BY bd.name ASC
        LIMIT $2
      `,
      [input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      code: row.code,
      name: row.name,
    }));
  }

  async listPublicAffiliates(
    input: PublicDirectoryListInput,
  ): Promise<PublicAffiliateDirectoryItem[]> {
    const result = await this.pool.query<PublicAffiliateRow>(
      `
        SELECT a.id, a.legal_name, a.trade_name, NULL::text AS city
        FROM affiliates.affiliate a
        WHERE a.status = 'ACTIVE'::affiliates.affiliate_status
          AND (
            $1::text IS NULL
            OR a.legal_name ILIKE ('%' || $1 || '%')
            OR COALESCE(a.trade_name, '') ILIKE ('%' || $1 || '%')
            OR a.tax_id ILIKE ('%' || $1 || '%')
          )
        ORDER BY COALESCE(a.trade_name, a.legal_name) ASC
        LIMIT $2
      `,
      [input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      id: row.id,
      legalName: row.legal_name,
      tradeName: row.trade_name,
      city: row.city,
    }));
  }

  async listPublicAffiliatesBySport(input: {
    sportCode: string;
    search?: string;
    limit: number;
  }): Promise<PublicAffiliateDirectoryItem[]> {
    const result = await this.pool.query<PublicAffiliateRow>(
      `
        SELECT a.id, a.legal_name, a.trade_name, NULL::text AS city
        FROM affiliates.affiliate a
        JOIN affiliates.affiliate_sport asp
          ON asp.affiliate_id = a.id
         AND asp.is_active = TRUE
        WHERE a.status = 'ACTIVE'::affiliates.affiliate_status
          AND UPPER(asp.sport_code) = UPPER($1)
          AND (
            $2::text IS NULL
            OR a.legal_name ILIKE ('%' || $2 || '%')
            OR COALESCE(a.trade_name, '') ILIKE ('%' || $2 || '%')
            OR a.tax_id ILIKE ('%' || $2 || '%')
          )
        ORDER BY COALESCE(a.trade_name, a.legal_name) ASC
        LIMIT $3
      `,
      [input.sportCode, input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      id: row.id,
      legalName: row.legal_name,
      tradeName: row.trade_name,
      city: row.city,
    }));
  }

  async listPublicS2Streets(input: PublicDirectoryListInput): Promise<PublicS2StreetItem[]> {
    const result = await this.pool.query<PublicS2StreetRow>(
      `
        SELECT s2s.id, s2s.street_name
        FROM schools.s2_street s2s
        WHERE s2s.is_active = TRUE
          AND (
            $1::text IS NULL
            OR s2s.street_name ILIKE ('%' || $1 || '%')
          )
        ORDER BY s2s.street_name ASC
        LIMIT $2
      `,
      [input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      id: row.id,
      streetName: row.street_name,
    }));
  }

  async listPublicSchoolClasses(input: {
    schoolId: string;
    academicYear?: string;
    search?: string;
    limit: number;
  }): Promise<PublicSchoolClassItem[]> {
    const result = await this.pool.query<PublicSchoolClassRow>(
      `
        SELECT sc.id, sc.school_id, sc.academic_year, sc.grade_level, sc.class_label
        FROM schools.school_class sc
        WHERE sc.is_active = TRUE
          AND sc.school_id = $1
          AND (
            $2::text IS NULL
            OR sc.academic_year = $2
          )
          AND (
            $3::text IS NULL
            OR sc.class_label ILIKE ('%' || $3 || '%')
            OR sc.academic_year ILIKE ('%' || $3 || '%')
            OR sc.grade_level::text ILIKE ('%' || $3 || '%')
          )
        ORDER BY sc.academic_year DESC, sc.grade_level ASC, sc.class_label ASC
        LIMIT $4
      `,
      [input.schoolId, input.academicYear ?? null, input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      id: row.id,
      schoolId: row.school_id,
      academicYear: row.academic_year,
      gradeLevel: row.grade_level,
      classLabel: row.class_label,
    }));
  }

  async listPublicSportBranches(input: {
    search?: string;
    limit: number;
  }): Promise<PublicSportBranchItem[]> {
    const result = await this.pool.query<PublicSportBranchRow>(
      `
        SELECT
          asp.sport_code,
          MAX(asp.sport_name) AS sport_name
        FROM affiliates.affiliate_sport asp
        JOIN affiliates.affiliate a
          ON a.id = asp.affiliate_id
         AND a.status = 'ACTIVE'::affiliates.affiliate_status
        WHERE asp.is_active = TRUE
          AND (
            $1::text IS NULL
            OR asp.sport_code ILIKE ('%' || $1 || '%')
            OR asp.sport_name ILIKE ('%' || $1 || '%')
          )
        GROUP BY asp.sport_code
        ORDER BY MAX(asp.sport_name) ASC, asp.sport_code ASC
        LIMIT $2
      `,
      [input.search ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      sportCode: row.sport_code,
      sportName: row.sport_name,
    }));
  }

  async findAffiliateById(input: {
    affiliateId: string;
  }): Promise<PublicAffiliateDirectoryItem | null> {
    const result = await this.pool.query<PublicAffiliateRow>(
      `
        SELECT a.id, a.legal_name, a.trade_name, NULL::text AS city
        FROM affiliates.affiliate a
        WHERE a.id = $1
          AND a.status = 'ACTIVE'::affiliates.affiliate_status
        LIMIT 1
      `,
      [input.affiliateId],
    );
    if ((result.rowCount ?? 0) === 0) {
      return null;
    }
    const row = result.rows[0];
    return {
      id: row.id,
      legalName: row.legal_name,
      tradeName: row.trade_name,
      city: row.city,
    };
  }

  async getAffiliateProfile(input: {
    affiliateId: string;
  }): Promise<AffiliateProfileItem | null> {
    const profileRes = await this.pool.query<AffiliateProfileRow>(
      `
        SELECT
          a.id AS affiliate_id,
          a.legal_name,
          a.trade_name,
          a.legal_form::text AS legal_form,
          a.tax_id,
          a.registration_no,
          a.head_office_address,
          a.iban,
          a.bank_code,
          bd.name AS bank_name,
          a.cis_number,
          a.legal_representative_full_name,
          a.platform_operator_full_name,
          a.platform_operator_phone,
          a.contact_phone,
          a.contact_email::text AS contact_email,
          a.public_city,
          a.public_website,
          a.public_description,
          a.status::text AS status,
          a.critical_fields_locked
        FROM affiliates.affiliate a
        LEFT JOIN affiliates.bank_directory bd
          ON bd.code = a.bank_code
        WHERE a.id = $1
        LIMIT 1
      `,
      [input.affiliateId],
    );
    if ((profileRes.rowCount ?? 0) === 0) {
      return null;
    }
    const profile = profileRes.rows[0];

    const sportsRes = await this.pool.query<AffiliateSportRow>(
      `
        SELECT sport_code, sport_name
        FROM affiliates.affiliate_sport
        WHERE affiliate_id = $1
          AND is_active = TRUE
        ORDER BY sport_name ASC, sport_code ASC
      `,
      [input.affiliateId],
    );

    return {
      affiliateId: profile.affiliate_id,
      legalName: profile.legal_name,
      tradeName: profile.trade_name,
      legalForm: profile.legal_form,
      taxId: profile.tax_id,
      registrationNo: profile.registration_no,
      headOfficeAddress: profile.head_office_address,
      iban: profile.iban,
      bankCode: profile.bank_code,
      bankName: profile.bank_name,
      cisNumber: profile.cis_number,
      legalRepresentativeFullName: profile.legal_representative_full_name,
      platformOperatorFullName: profile.platform_operator_full_name,
      platformOperatorPhone: profile.platform_operator_phone,
      contactPhone: profile.contact_phone,
      contactEmail: profile.contact_email,
      publicCity: profile.public_city,
      publicWebsite: profile.public_website,
      publicDescription: profile.public_description,
      status: profile.status,
      criticalFieldsLocked: profile.critical_fields_locked,
      sports: sportsRes.rows.map((row) => ({
        sportCode: row.sport_code,
        sportName: row.sport_name,
      })),
    };
  }

  async updateAffiliatePublicProfile(input: {
    affiliateId: string;
    actorUserId: string;
    tradeName?: string;
    contactPhone?: string;
    contactEmail?: string;
    publicCity?: string;
    publicWebsite?: string;
    publicDescription?: string;
  }): Promise<AffiliateProfileItem> {
    const updateRes = await this.pool.query<IdRow>(
      `
        UPDATE affiliates.affiliate
        SET trade_name = COALESCE($2, trade_name),
            contact_phone = COALESCE($3, contact_phone),
            contact_email = COALESCE($4::citext, contact_email),
            public_city = COALESCE($5, public_city),
            public_website = COALESCE($6, public_website),
            public_description = COALESCE($7, public_description),
            updated_at = now(),
            updated_by_user_id = $8
        WHERE id = $1
        RETURNING id
      `,
      [
        input.affiliateId,
        input.tradeName ?? null,
        input.contactPhone ?? null,
        input.contactEmail ?? null,
        input.publicCity ?? null,
        input.publicWebsite ?? null,
        input.publicDescription ?? null,
        input.actorUserId,
      ],
    );
    if ((updateRes.rowCount ?? 0) === 0) {
      throw new BadRequestException('Afiliatul nu exista.');
    }

    const profile = await this.getAffiliateProfile({ affiliateId: input.affiliateId });
    if (!profile) {
      throw new BadRequestException('Afiliatul nu exista.');
    }
    return profile;
  }

  async findSchoolById(input: {
    schoolId: string;
  }): Promise<PublicSchoolDirectoryItem | null> {
    const result = await this.pool.query<PublicSchoolRow>(
      `
        SELECT s.id, s.name, s.city
        FROM schools.school s
        WHERE s.id = $1
          AND s.is_active = TRUE
        LIMIT 1
      `,
      [input.schoolId],
    );
    if ((result.rowCount ?? 0) === 0) {
      return null;
    }
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      city: result.rows[0].city,
    };
  }

  async submitBeneficiaryApplication(input: SubmitBeneficiaryApplicationInput): Promise<{
    applicationId: string;
    studentId: string;
    parentIdentityDocumentId: string;
    studentIdentityDocumentId: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const streetRes = await client.query<IdRow>(
        `
          SELECT id
          FROM schools.s2_street
          WHERE id = $1
            AND is_active = TRUE
          LIMIT 1
        `,
        [input.addressStreetId],
      );
      if ((streetRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Strada selectata nu este valida pentru Sectorul 2.');
      }

      const classRes = await client.query<IdRow>(
        `
          SELECT id
          FROM schools.school_class
          WHERE id = $1
            AND school_id = $2
            AND academic_year = $3
            AND is_active = TRUE
          LIMIT 1
        `,
        [input.classId, input.schoolId, input.academicYear],
      );
      if ((classRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Clasa selectata nu apartine scolii si anului academic.');
      }

      const affiliateSportRes = await client.query<IdRow>(
        `
          SELECT asp.id
          FROM affiliates.affiliate_sport asp
          JOIN affiliates.affiliate a
            ON a.id = asp.affiliate_id
          WHERE asp.affiliate_id = $1
            AND UPPER(asp.sport_code) = UPPER($2)
            AND asp.is_active = TRUE
            AND a.status = 'ACTIVE'::affiliates.affiliate_status
          LIMIT 1
        `,
        [input.affiliateId, input.sportCode],
      );
      if ((affiliateSportRes.rowCount ?? 0) === 0) {
        throw new BadRequestException(
          'Afiliatul selectat nu este activ pe ramura sportiva indicata.',
        );
      }

      const parentProfileRes = await client.query<IdRow>(
        `
          INSERT INTO users.parent_profile (
            user_id,
            national_id_hash,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES ($1, $2, $1, $1)
          ON CONFLICT (user_id)
          DO UPDATE
            SET national_id_hash = EXCLUDED.national_id_hash,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id
        `,
        [input.parentUserId, input.parentCnpHash],
      );
      const parentProfileId = parentProfileRes.rows[0].id;

      const existingStudentRes = await client.query<IdRow>(
        `
          SELECT id
          FROM users.student_profile
          WHERE national_id_hash = $1
          LIMIT 1
          FOR UPDATE
        `,
        [input.studentCnpHash],
      );

      let studentId = '';
      if ((existingStudentRes.rowCount ?? 0) > 0) {
        studentId = existingStudentRes.rows[0].id;
        const [firstName, ...rest] = input.studentFullName.split(' ');
        const lastName = rest.join(' ').trim();
        await client.query(
          `
            UPDATE users.student_profile
            SET first_name = $2,
                last_name = $3,
                birth_date = $4,
                home_school_id_ref = $5,
                home_school_class_id_ref = $6,
                updated_at = now(),
                updated_by_user_id = $7
            WHERE id = $1
          `,
          [
            studentId,
            firstName.trim(),
            (lastName || firstName).trim(),
            input.studentBirthDate,
            input.schoolId,
            input.classId,
            input.parentUserId,
          ],
        );
      } else {
        const [firstName, ...rest] = input.studentFullName.split(' ');
        const lastName = rest.join(' ').trim();
        const studentRes = await client.query<IdRow>(
          `
            INSERT INTO users.student_profile (
              first_name,
              last_name,
              birth_date,
              status,
              national_id_hash,
              home_school_id_ref,
              home_school_class_id_ref,
              created_by_user_id,
              updated_by_user_id
            )
            VALUES (
              $1,
              $2,
              $3,
              'ACTIVE'::users.student_status,
              $4,
              $5,
              $6,
              $7,
              $7
            )
            RETURNING id
          `,
          [
            firstName.trim(),
            (lastName || firstName).trim(),
            input.studentBirthDate,
            input.studentCnpHash,
            input.schoolId,
            input.classId,
            input.parentUserId,
          ],
        );
        studentId = studentRes.rows[0].id;
      }

      await client.query(
        `
          INSERT INTO users.parent_student_link (
            parent_profile_id,
            student_id,
            relationship_type,
            is_primary_guardian,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'GUARDIAN'::users.parent_relationship_type,
            TRUE,
            $3,
            $3
          )
          ON CONFLICT (parent_profile_id, student_id)
          DO UPDATE
            SET is_primary_guardian = TRUE,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
        `,
        [parentProfileId, studentId, input.parentUserId],
      );

      const parentIdentityDocumentId = await this.createDocumentRecord(client, {
        storageProvider: input.parentIdentityDocument.storageProvider,
        bucketName: input.parentIdentityDocument.bucketName,
        objectKey: input.parentIdentityDocument.objectKey,
        fileName: input.parentIdentityDocument.fileName,
        mimeType: input.parentIdentityDocument.mimeType,
        fileSizeBytes: input.parentIdentityDocument.fileSizeBytes,
        checksumSha256: input.parentIdentityDocument.checksumSha256,
        documentType: input.parentIdentityDocument.documentType ?? 'ENROLLMENT_PROOF',
        uploadedByUserId: input.parentUserId,
      });

      const studentIdentityDocumentId = await this.createDocumentRecord(client, {
        storageProvider: input.studentIdentityDocument.storageProvider,
        bucketName: input.studentIdentityDocument.bucketName,
        objectKey: input.studentIdentityDocument.objectKey,
        fileName: input.studentIdentityDocument.fileName,
        mimeType: input.studentIdentityDocument.mimeType,
        fileSizeBytes: input.studentIdentityDocument.fileSizeBytes,
        checksumSha256: input.studentIdentityDocument.checksumSha256,
        documentType: input.studentIdentityDocument.documentType ?? 'ENROLLMENT_PROOF',
        uploadedByUserId: input.parentUserId,
      });

      const applicationRes = await client.query<SubmittedBeneficiaryApplicationRow>(
        `
          INSERT INTO schools.beneficiary_application (
            parent_user_id_ref,
            parent_profile_id_ref,
            parent_full_name,
            parent_cnp_hash,
            parent_cnp_last4,
            parent_phone,
            parent_email,
            address_street_id,
            address_number,
            address_block,
            address_staircase,
            address_apartment,
            student_id_ref,
            student_full_name,
            student_cnp_hash,
            student_cnp_last4,
            student_birth_date,
            student_age_years,
            school_id,
            class_id,
            sport_code,
            affiliate_id,
            coach_or_group_name,
            academic_year,
            declaration_single_funding,
            declaration_attendance,
            declaration_gdpr,
            declaration_profile_update,
            parent_identity_document_id_ref,
            student_identity_document_id_ref,
            status,
            submitted_at,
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
            $13,
            $14,
            $15,
            $16,
            $17,
            $18,
            $19,
            $20,
            $21,
            $22,
            $23,
            $24,
            $25,
            $26,
            $27,
            $28,
            $29,
            $30,
            'PENDING_SCHOOL_VALIDATION'::schools.beneficiary_application_status,
            now(),
            $1,
            $1
          )
          RETURNING
            id AS application_id,
            student_id_ref AS student_id,
            parent_identity_document_id_ref AS parent_identity_document_id,
            student_identity_document_id_ref AS student_identity_document_id
        `,
        [
          input.parentUserId,
          parentProfileId,
          input.parentFullName,
          input.parentCnpHash,
          input.parentCnpLast4,
          input.parentPhone,
          input.parentEmail,
          input.addressStreetId,
          input.addressNumber,
          input.addressBlock,
          input.addressStaircase,
          input.addressApartment,
          studentId,
          input.studentFullName,
          input.studentCnpHash,
          input.studentCnpLast4,
          input.studentBirthDate,
          input.studentAgeYears,
          input.schoolId,
          input.classId,
          input.sportCode,
          input.affiliateId,
          input.coachOrGroupName ?? null,
          input.academicYear,
          input.declarationSingleFunding,
          input.declarationAttendance,
          input.declarationGdpr,
          input.declarationProfileUpdate,
          parentIdentityDocumentId,
          studentIdentityDocumentId,
        ],
      );

      const application = applicationRes.rows[0];

      await this.createDocumentLink(client, {
        documentId: parentIdentityDocumentId,
        entityIdRef: application.application_id,
        linkedByUserId: input.parentUserId,
      });
      await this.createDocumentLink(client, {
        documentId: studentIdentityDocumentId,
        entityIdRef: application.application_id,
        linkedByUserId: input.parentUserId,
      });

      await client.query(
        `
          INSERT INTO schools.student_enrollment_validation (
            student_id_ref,
            school_id,
            school_class_id,
            academic_year,
            validation_status,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            $4,
            'PENDING'::schools.enrollment_validation_status,
            $5,
            $5
          )
          ON CONFLICT (student_id_ref, academic_year)
          DO UPDATE
            SET school_id = EXCLUDED.school_id,
                school_class_id = EXCLUDED.school_class_id,
                validation_status = 'PENDING'::schools.enrollment_validation_status,
                rejection_reason = NULL,
                validated_by_user_id_ref = NULL,
                validated_at = NULL,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
        `,
        [studentId, input.schoolId, input.classId, input.academicYear, input.parentUserId],
      );

      await client.query('COMMIT');
      return {
        applicationId: application.application_id,
        studentId: application.student_id,
        parentIdentityDocumentId: application.parent_identity_document_id,
        studentIdentityDocumentId: application.student_identity_document_id,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      if (
        typeof error === 'object' &&
        error &&
        'code' in error &&
        (error as { code?: string }).code === '23505'
      ) {
        throw new BadRequestException(
          'Acest elev are deja o inscriere inregistrata pentru anul academic selectat.',
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async listPendingBeneficiaryApplications(input: {
    schoolId: string;
    status?: string;
    limit: number;
  }): Promise<PendingBeneficiaryApplicationItem[]> {
    const result = await this.pool.query<PendingBeneficiaryApplicationRow>(
      `
        SELECT
          ba.id AS application_id,
          ba.submitted_at,
          ba.parent_full_name,
          ba.student_full_name,
          ba.student_cnp_last4,
          ba.school_id,
          ba.class_id,
          ba.affiliate_id,
          ba.sport_code,
          ba.status::text AS status
        FROM schools.beneficiary_application ba
        WHERE ba.school_id = $1
          AND (
            $2::text IS NULL
            OR ba.status::text = UPPER($2::text)
          )
        ORDER BY ba.submitted_at DESC, ba.id DESC
        LIMIT $3
      `,
      [input.schoolId, input.status ?? null, input.limit],
    );

    return result.rows.map((row) => ({
      applicationId: row.application_id,
      submittedAt: row.submitted_at.toISOString(),
      parentFullName: row.parent_full_name,
      studentFullName: row.student_full_name,
      studentCnpLast4: row.student_cnp_last4,
      schoolId: row.school_id,
      classId: row.class_id,
      affiliateId: row.affiliate_id,
      sportCode: row.sport_code,
      status: row.status,
    }));
  }

  async approveBeneficiaryApplication(input: {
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
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const applicationRes = await client.query<ApproveBeneficiaryApplicationContextRow>(
        `
          SELECT
            ba.id,
            ba.parent_user_id_ref,
            ba.student_id_ref,
            ba.school_id,
            ba.class_id,
            ba.affiliate_id,
            ba.academic_year,
            ba.status::text AS status
          FROM schools.beneficiary_application ba
          WHERE ba.id = $1
            AND ba.school_id = $2
          LIMIT 1
          FOR UPDATE
        `,
        [input.applicationId, input.schoolId],
      );
      if ((applicationRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Dosarul nu exista sau nu apartine scolii selectate.');
      }
      const application = applicationRes.rows[0];
      if (application.status !== 'PENDING_SCHOOL_VALIDATION') {
        throw new BadRequestException(
          `Dosarul este deja procesat si are status ${application.status}.`,
        );
      }

      const programCycle = await this.ensureCurrentMonthProgramCycle(client, input.actorUserId);

      const tokenCandidateCode = `S2E-${new Date().toISOString().slice(0, 7).replace('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const tokenRes = await client.query<{
        id: string;
        token_code: string;
        points_allocated: number | string;
      }>(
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
            $5,
            'ASSIGNED_TO_AFFILIATE'::municipality.token_status,
            $6,
            now(),
            $7,
            $7
          )
          ON CONFLICT (program_cycle_id, student_id_ref)
          DO UPDATE
            SET parent_user_id_ref = EXCLUDED.parent_user_id_ref,
                points_allocated = EXCLUDED.points_allocated,
                token_status = 'ASSIGNED_TO_AFFILIATE'::municipality.token_status,
                assigned_affiliate_id_ref = EXCLUDED.assigned_affiliate_id_ref,
                assigned_at = now(),
                invalidated_reason = NULL,
                eligible_at = NULL,
                settled_at = NULL,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id, token_code, points_allocated
        `,
        [
          programCycle.id,
          application.student_id_ref,
          application.parent_user_id_ref,
          tokenCandidateCode,
          Number(programCycle.points_per_student),
          application.affiliate_id,
          input.actorUserId,
        ],
      );
      const token = tokenRes.rows[0];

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
        [application.student_id_ref, programCycle.id, application.affiliate_id, input.actorUserId],
      );

      const enrollmentExistingRes = await client.query<IdRow>(
        `
          SELECT id
          FROM affiliates.monthly_enrollment
          WHERE student_id_ref = $1
            AND program_cycle_id_ref = $2
            AND is_current = TRUE
            AND affiliate_id = $3
          LIMIT 1
          FOR UPDATE
        `,
        [application.student_id_ref, programCycle.id, application.affiliate_id],
      );

      let enrollmentId = '';
      if ((enrollmentExistingRes.rowCount ?? 0) > 0) {
        enrollmentId = enrollmentExistingRes.rows[0].id;
        await client.query(
          `
            UPDATE affiliates.monthly_enrollment
            SET token_id_ref = $2,
                parent_user_id_ref = $3,
                enrollment_status = 'ACTIVE'::affiliates.monthly_enrollment_status,
                is_current = TRUE,
                disassociated_at = NULL,
                updated_at = now(),
                updated_by_user_id = $4
            WHERE id = $1
          `,
          [enrollmentId, token.id, application.parent_user_id_ref, input.actorUserId],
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
              'ACTIVE'::affiliates.monthly_enrollment_status,
              TRUE,
              $6,
              $6
            )
            RETURNING id
          `,
          [
            programCycle.id,
            token.id,
            application.student_id_ref,
            application.parent_user_id_ref,
            application.affiliate_id,
            input.actorUserId,
          ],
        );
        enrollmentId = enrollmentRes.rows[0].id;
      }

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
        [application.affiliate_id, programCycle.id, input.actorUserId],
      );

      await client.query(
        `
          INSERT INTO schools.student_enrollment_validation (
            student_id_ref,
            school_id,
            school_class_id,
            academic_year,
            validation_status,
            validated_by_user_id_ref,
            validated_at,
            rejection_reason,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            $4,
            'VALIDATED'::schools.enrollment_validation_status,
            $5,
            now(),
            NULL,
            $5,
            $5
          )
          ON CONFLICT (student_id_ref, academic_year)
          DO UPDATE
            SET school_id = EXCLUDED.school_id,
                school_class_id = EXCLUDED.school_class_id,
                validation_status = 'VALIDATED'::schools.enrollment_validation_status,
                validated_by_user_id_ref = EXCLUDED.validated_by_user_id_ref,
                validated_at = EXCLUDED.validated_at,
                rejection_reason = NULL,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
        `,
        [
          application.student_id_ref,
          application.school_id,
          application.class_id,
          application.academic_year,
          input.actorUserId,
        ],
      );

      const approvedRes = await client.query<ApprovedBeneficiaryApplicationRow>(
        `
          UPDATE schools.beneficiary_application
          SET status = 'APPROVED_BY_SCHOOL'::schools.beneficiary_application_status,
              approved_at = now(),
              approved_by_user_id_ref = $2,
              program_cycle_id_ref = $3,
              token_id_ref = $4,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE id = $1
          RETURNING
            id AS application_id,
            student_id_ref AS student_id,
            program_cycle_id_ref AS program_cycle_id,
            token_id_ref AS token_id,
            (SELECT token_code FROM municipality.monthly_token mt WHERE mt.id = token_id_ref) AS token_code,
            (SELECT points_allocated FROM municipality.monthly_token mt WHERE mt.id = token_id_ref) AS token_points,
            $5::uuid AS enrollment_id
        `,
        [application.id, input.actorUserId, programCycle.id, token.id, enrollmentId],
      );
      const approved = approvedRes.rows[0];

      await client.query('COMMIT');
      return {
        applicationId: approved.application_id,
        studentId: approved.student_id,
        programCycleId: approved.program_cycle_id,
        tokenId: approved.token_id,
        tokenCode: approved.token_code,
        tokenPoints: Number(approved.token_points),
        enrollmentId: approved.enrollment_id,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listParentBeneficiaryApplications(input: {
    parentUserId: string;
    limit: number;
  }): Promise<ParentBeneficiaryApplicationItem[]> {
    const result = await this.pool.query<ParentBeneficiaryApplicationRow>(
      `
        SELECT
          ba.id AS application_id,
          ba.submitted_at,
          ba.student_full_name,
          ba.school_id,
          ba.class_id,
          ba.affiliate_id,
          ba.sport_code,
          ba.status::text AS status,
          mt.token_code,
          mt.points_allocated AS token_points
        FROM schools.beneficiary_application ba
        LEFT JOIN municipality.monthly_token mt
          ON mt.id = ba.token_id_ref
        WHERE ba.parent_user_id_ref = $1
        ORDER BY ba.submitted_at DESC, ba.id DESC
        LIMIT $2
      `,
      [input.parentUserId, input.limit],
    );

    return result.rows.map((row) => ({
      applicationId: row.application_id,
      submittedAt: row.submitted_at.toISOString(),
      studentFullName: row.student_full_name,
      schoolId: row.school_id,
      classId: row.class_id,
      affiliateId: row.affiliate_id,
      sportCode: row.sport_code,
      status: row.status,
      tokenCode: row.token_code,
      tokenPoints: row.token_points === null ? null : Number(row.token_points),
    }));
  }

  async linkStudent(input: LinkStudentInput): Promise<{ parentProfileId: string; linkId: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const parentProfileRes = await client.query<IdRow>(
        `
          INSERT INTO users.parent_profile (user_id, created_by_user_id, updated_by_user_id)
          VALUES ($1, $1, $1)
          ON CONFLICT (user_id)
          DO UPDATE SET updated_at = now(), updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id
        `,
        [input.parentUserId],
      );
      const parentProfileId = parentProfileRes.rows[0].id;

      const linkRes = await client.query<IdRow>(
        `
          INSERT INTO users.parent_student_link (
            parent_profile_id,
            student_id,
            relationship_type,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES ($1, $2, $3::users.parent_relationship_type, $4, $4)
          ON CONFLICT (parent_profile_id, student_id)
          DO UPDATE
            SET relationship_type = EXCLUDED.relationship_type,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id
        `,
        [parentProfileId, input.studentId, input.relationshipType, input.parentUserId],
      );

      await client.query('COMMIT');
      return { parentProfileId, linkId: linkRes.rows[0].id };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async validateStudentEnrollment(input: ValidateStudentInput): Promise<{ validationId: string }> {
    const shouldSetValidated = input.status === 'VALIDATED';
    const result = await this.pool.query<IdRow>(
      `
        INSERT INTO schools.student_enrollment_validation (
          student_id_ref,
          school_id,
          academic_year,
          validation_status,
          validated_by_user_id_ref,
          validated_at,
          rejection_reason,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES (
          $1,
          $2,
          $3,
          $4::schools.enrollment_validation_status,
          $5,
          CASE WHEN $6 THEN now() ELSE NULL END,
          $7,
          $5,
          $5
        )
        ON CONFLICT (student_id_ref, academic_year)
        DO UPDATE
          SET school_id = EXCLUDED.school_id,
              validation_status = EXCLUDED.validation_status,
              validated_by_user_id_ref = EXCLUDED.validated_by_user_id_ref,
              validated_at = EXCLUDED.validated_at,
              rejection_reason = EXCLUDED.rejection_reason,
              updated_at = now(),
              updated_by_user_id = EXCLUDED.updated_by_user_id
        RETURNING id
      `,
      [
        input.studentId,
        input.schoolId,
        input.academicYear,
        input.status,
        input.validatedByUserId,
        shouldSetValidated,
        input.rejectionReason ?? null,
      ],
    );
    return { validationId: result.rows[0].id };
  }

  async assignAffiliateMember(
    input: AssignAffiliateMemberInput,
  ): Promise<{ assignmentId: string }> {
    const result = await this.pool.query<IdRow>(
      `
        INSERT INTO affiliates.affiliate_member (
          affiliate_id,
          user_id_ref,
          member_role,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES ($1, $2, $3::affiliates.affiliate_member_role, $4, $4)
        ON CONFLICT (affiliate_id, user_id_ref, member_role)
        DO UPDATE
          SET is_active = TRUE,
              active_until = NULL,
              updated_at = now(),
              updated_by_user_id = EXCLUDED.updated_by_user_id
        RETURNING id
      `,
      [input.affiliateId, input.userId, input.memberRole, input.actorUserId],
    );

    return { assignmentId: result.rows[0].id };
  }

  async setupProgramCycle(
    input: SetupProgramCycleInput,
  ): Promise<{ programCycleId: string; budgetAllocationId: string; cycleCode: string }> {
    const cycleCode = `${input.cycleYear}${String(input.cycleMonth).padStart(2, '0')}`;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const cycleRes = await client.query<CycleRow>(
        `
          INSERT INTO municipality.program_cycle (
            cycle_code,
            cycle_year,
            cycle_month,
            period_start,
            period_end,
            points_per_student,
            status,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES ($1, $2, $3, $4, $5, $6, 'DRAFT', $7, $7)
          ON CONFLICT (cycle_year, cycle_month)
          DO UPDATE
            SET period_start = EXCLUDED.period_start,
                period_end = EXCLUDED.period_end,
                points_per_student = EXCLUDED.points_per_student,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id, cycle_code
        `,
        [
          cycleCode,
          input.cycleYear,
          input.cycleMonth,
          input.periodStart,
          input.periodEnd,
          input.pointsPerStudent,
          input.actorUserId,
        ],
      );

      const programCycleId = cycleRes.rows[0].id;
      const budgetRes = await client.query<IdRow>(
        `
          INSERT INTO municipality.budget_allocation (
            program_cycle_id,
            total_budget_cents,
            status,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES ($1, $2, 'PLANNED', $3, $3)
          ON CONFLICT (program_cycle_id)
          DO UPDATE
            SET total_budget_cents = EXCLUDED.total_budget_cents,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id
        `,
        [programCycleId, input.totalBudgetCents, input.actorUserId],
      );

      await client.query('COMMIT');
      return {
        programCycleId,
        budgetAllocationId: budgetRes.rows[0].id,
        cycleCode: cycleRes.rows[0].cycle_code,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async createAffiliateSelfRegistration(input: AffiliateSelfRegisterInput): Promise<{
    userId: string;
    affiliateId: string;
    documentIds: string[];
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      if (!input.acceptPlatformContract) {
        throw new BadRequestException(
          'Acceptarea contractului platformei este obligatorie pentru inrolarea afiliatului.',
        );
      }

      const bankRes = await client.query<PublicBankRow>(
        `
          SELECT bd.code, bd.name
          FROM affiliates.bank_directory bd
          WHERE bd.code = $1
            AND bd.is_active = TRUE
          LIMIT 1
        `,
        [input.bankCode],
      );
      if ((bankRes.rowCount ?? 0) === 0) {
        throw new BadRequestException('Codul bancii selectate nu este valid sau banca este inactiva.');
      }

      const userRes = await client.query<IdRow>(
        `
          INSERT INTO users.user_account (
            email,
            password_hash,
            status,
            first_name,
            last_name,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'INVITED'::users.user_status,
            $3,
            $4,
            NULL,
            NULL
          )
          RETURNING id
        `,
        [
          input.managerEmail,
          input.managerPasswordHash,
          input.managerFirstName,
          input.managerLastName,
        ],
      );
      const userId = userRes.rows[0].id;

      const affiliateRes = await client.query<IdRow>(
        `
          INSERT INTO affiliates.affiliate (
            legal_name,
            legal_form,
            trade_name,
            tax_id,
            registration_no,
            head_office_address,
            iban,
            bank_code,
            cis_number,
            legal_representative_full_name,
            legal_representative_cnp_hash,
            platform_operator_full_name,
            platform_operator_phone,
            contact_email,
            contact_phone,
            public_city,
            public_website,
            public_description,
            declaration_tax_clearance,
            declaration_staff_integrity,
            declaration_gdpr_terms,
            declaration_federation,
            status,
            critical_fields_locked,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2::affiliates.legal_form,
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
            $13,
            $14::citext,
            $15,
            $16,
            $17,
            $18,
            $19,
            $20,
            $21,
            $22,
            'PENDING_APPROVAL'::affiliates.affiliate_status,
            TRUE,
            $23,
            $23
          )
          RETURNING id
        `,
        [
          input.legalName,
          input.legalForm,
          input.tradeName ?? null,
          input.taxId,
          input.registrationNo ?? null,
          input.headOfficeAddress,
          input.iban,
          input.bankCode,
          input.cisNumber,
          input.legalRepresentativeFullName,
          input.legalRepresentativeCnpHash,
          input.platformOperatorFullName,
          input.platformOperatorPhone,
          input.contactEmail,
          input.contactPhone,
          input.publicCity ?? null,
          input.publicWebsite ?? null,
          input.publicDescription ?? null,
          input.declarationTaxClearance,
          input.declarationStaffIntegrity,
          input.declarationGdprTerms,
          input.declarationFederation,
          userId,
        ],
      );
      const affiliateId = affiliateRes.rows[0].id;

      for (const sport of input.sports) {
        await client.query(
          `
            INSERT INTO affiliates.affiliate_sport (
              affiliate_id,
              sport_code,
              sport_name,
              is_active,
              created_by_user_id,
              updated_by_user_id
            )
            VALUES ($1, $2, $3, TRUE, $4, $4)
            ON CONFLICT (affiliate_id, sport_code)
            DO UPDATE
              SET sport_name = EXCLUDED.sport_name,
                  is_active = TRUE,
                  updated_at = now(),
                  updated_by_user_id = EXCLUDED.updated_by_user_id
          `,
          [affiliateId, sport.sportCode, sport.sportName, userId],
        );
      }

      await client.query(
        `
          INSERT INTO users.user_role_assignment (
            user_id,
            role,
            scope_type,
            scope_ref_id,
            is_active,
            active_from,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            'ROLE_AFFILIATE_MANAGER'::users.role_code,
            'AFFILIATE'::users.role_scope_type,
            $2,
            FALSE,
            CURRENT_DATE,
            $1,
            $1
          )
        `,
        [userId, affiliateId],
      );

      await client.query(
        `
          INSERT INTO affiliates.affiliate_member (
            affiliate_id,
            user_id_ref,
            member_role,
            is_active,
            active_from,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'MANAGER'::affiliates.affiliate_member_role,
            FALSE,
            CURRENT_DATE,
            $2,
            $2
          )
          ON CONFLICT (affiliate_id, user_id_ref, member_role)
          DO UPDATE
            SET is_active = FALSE,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
        `,
        [affiliateId, userId],
      );

      const contractVersion = input.contractVersion.trim() || 'v1';
      const contractText = [
        'Contract de prestari servicii platforma Sport2Edu.',
        'Parti: SC Footpool SRL (administrator platforma) si afiliatul sportiv.',
        'Comision de administrare: 5% din suma gestionata prin platforma.',
        'Termen plata factura: 15 zile de la emitere.',
        'Neplata in termen conduce la inactivarea contului de afiliat pana la regularizare.',
      ].join('\n');

      await client.query(
        `
          INSERT INTO affiliates.affiliate_platform_contract (
            affiliate_id,
            contract_version,
            contracting_party_name,
            fee_percent,
            contract_status,
            contract_text,
            generated_at,
            accepted_at,
            accepted_by_user_id_ref,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'SC Footpool SRL',
            5.00,
            'ACCEPTED'::affiliates.affiliate_platform_contract_status,
            $3,
            now(),
            now(),
            $4,
            $4,
            $4
          )
          ON CONFLICT (affiliate_id, contract_version)
          DO UPDATE
            SET contract_status = 'ACCEPTED'::affiliates.affiliate_platform_contract_status,
                contract_text = EXCLUDED.contract_text,
                accepted_at = now(),
                accepted_by_user_id_ref = EXCLUDED.accepted_by_user_id_ref,
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
        `,
        [affiliateId, contractVersion, contractText, userId],
      );

      const documentIds: string[] = [];
      let publicLogoDocumentId: string | null = null;
      for (const document of input.documents) {
        const documentRes = await client.query<IdRow>(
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
              $8::audit.document_type,
              $9,
              $9,
              $9
            )
            RETURNING id
          `,
          [
            document.storageProvider,
            document.bucketName,
            document.objectKey,
            document.fileName,
            document.mimeType,
            document.fileSizeBytes,
            document.checksumSha256,
            document.documentType,
            userId,
          ],
        );
        const documentId = documentRes.rows[0].id;
        documentIds.push(documentId);

        await client.query(
          `
            INSERT INTO audit.document_validation (
              document_id,
              validation_status,
              created_by_user_id
            )
            VALUES (
              $1,
              'PENDING'::audit.document_validation_status,
              $2
            )
          `,
          [documentId, userId],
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
              'affiliate',
              $2,
              'OTHER'::audit.document_link_purpose,
              $3,
              $3
            )
          `,
          [documentId, affiliateId, userId],
        );

        if (document.documentType === 'AFFILIATE_LOGO' && !publicLogoDocumentId) {
          publicLogoDocumentId = documentId;
        }
      }

      if (publicLogoDocumentId) {
        await client.query(
          `
            UPDATE affiliates.affiliate
            SET public_logo_document_id_ref = $2,
                updated_at = now(),
                updated_by_user_id = $3
            WHERE id = $1
          `,
          [affiliateId, publicLogoDocumentId, userId],
        );
      }

      await client.query('COMMIT');
      return {
        userId,
        affiliateId,
        documentIds,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async createSelfRegistration(input: SelfRegisterInput): Promise<{
    userId: string;
    studentId: string;
    validationId: string;
    affiliateSelectionId: string;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const userRes = await client.query<IdRow>(
        `
          INSERT INTO users.user_account (
            email,
            password_hash,
            status,
            first_name,
            last_name,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'INVITED'::users.user_status,
            $3,
            $4,
            NULL,
            NULL
          )
          RETURNING id
        `,
        [input.email, input.passwordHash, input.firstName, input.lastName],
      );
      const userId = userRes.rows[0].id;

      const parentProfileRes = await client.query<IdRow>(
        `
          INSERT INTO users.parent_profile (user_id, created_by_user_id, updated_by_user_id)
          VALUES ($1, $1, $1)
          ON CONFLICT (user_id)
          DO UPDATE SET updated_at = now(), updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id
        `,
        [userId],
      );
      const parentProfileId = parentProfileRes.rows[0].id;

      const studentRes = await client.query<IdRow>(
        `
          INSERT INTO users.student_profile (
            first_name,
            last_name,
            status,
            home_school_id_ref,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            'ACTIVE'::users.student_status,
            $3,
            $4,
            $4
          )
          RETURNING id
        `,
        [input.studentFirstName, input.studentLastName, input.schoolId, userId],
      );
      const studentId = studentRes.rows[0].id;

      await client.query(
        `
          INSERT INTO users.parent_student_link (
            parent_profile_id,
            student_id,
            relationship_type,
            is_primary_guardian,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES ($1, $2, $3::users.parent_relationship_type, TRUE, $4, $4)
        `,
        [parentProfileId, studentId, input.relationshipType, userId],
      );

      const affiliateSelectionRes = await client.query<IdRow>(
        `
          INSERT INTO users.student_affiliate_selection (
            student_id,
            affiliate_id_ref,
            is_active,
            selected_at,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            TRUE,
            now(),
            $3,
            $3
          )
          ON CONFLICT (student_id)
          DO UPDATE
            SET affiliate_id_ref = EXCLUDED.affiliate_id_ref,
                is_active = TRUE,
                selected_at = now(),
                updated_at = now(),
                updated_by_user_id = EXCLUDED.updated_by_user_id
          RETURNING id
        `,
        [studentId, input.affiliateId, userId],
      );
      const affiliateSelectionId = affiliateSelectionRes.rows[0].id;

      await client.query(
        `
          INSERT INTO users.user_role_assignment (
            user_id,
            role,
            scope_type,
            scope_ref_id,
            is_active,
            active_from,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            'ROLE_PARENT'::users.role_code,
            'GLOBAL'::users.role_scope_type,
            NULL,
            FALSE,
            CURRENT_DATE,
            $1,
            $1
          )
        `,
        [userId],
      );

      const validationRes = await client.query<IdRow>(
        `
          INSERT INTO schools.student_enrollment_validation (
            student_id_ref,
            school_id,
            academic_year,
            validation_status,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (
            $1,
            $2,
            $3,
            'PENDING'::schools.enrollment_validation_status,
            $4,
            $4
          )
          RETURNING id
        `,
        [studentId, input.schoolId, input.academicYear, userId],
      );

      await client.query('COMMIT');
      return {
        userId,
        studentId,
        validationId: validationRes.rows[0].id,
        affiliateSelectionId,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async activatePendingParentAccessForStudent(input: {
    studentId: string;
    actorUserId: string;
  }): Promise<{
    activatedUsers: number;
    activatedRoles: number;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const usersRes = await client.query<{ id: string }>(
        `
          SELECT DISTINCT ua.id
          FROM users.user_account ua
          JOIN users.parent_profile pp ON pp.user_id = ua.id
          JOIN users.parent_student_link psl ON psl.parent_profile_id = pp.id
          WHERE psl.student_id = $1
            AND ua.deleted_at IS NULL
        `,
        [input.studentId],
      );

      const parentUserIds = usersRes.rows.map((row) => row.id);
      if (parentUserIds.length === 0) {
        await client.query('COMMIT');
        return { activatedUsers: 0, activatedRoles: 0 };
      }

      const activateUsersRes = await client.query(
        `
          UPDATE users.user_account
          SET status = 'ACTIVE'::users.user_status,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE id = ANY($1::uuid[])
            AND status <> 'ACTIVE'::users.user_status
            AND deleted_at IS NULL
        `,
        [parentUserIds, input.actorUserId],
      );

      const activateRolesRes = await client.query(
        `
          UPDATE users.user_role_assignment
          SET is_active = TRUE,
              active_until = NULL,
              updated_at = now(),
              updated_by_user_id = $2
          WHERE user_id = ANY($1::uuid[])
            AND role = 'ROLE_PARENT'::users.role_code
            AND scope_type = 'GLOBAL'::users.role_scope_type
            AND is_active = FALSE
        `,
        [parentUserIds, input.actorUserId],
      );

      await client.query('COMMIT');
      return {
        activatedUsers: activateUsersRes.rowCount ?? 0,
        activatedRoles: activateRolesRes.rowCount ?? 0,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async importUsersFromCsv(input: {
    actorUserId: string;
    rows: CsvImportUserRow[];
  }): Promise<{
    processed: number;
    createdUsers: number;
    updatedUsers: number;
    createdRoles: number;
    reactivatedRoles: number;
    skippedRoles: number;
  }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      let createdUsers = 0;
      let updatedUsers = 0;
      let createdRoles = 0;
      let reactivatedRoles = 0;
      let skippedRoles = 0;

      for (const row of input.rows) {
        const existingUserRes = await client.query<IdRow>(
          `
            SELECT id
            FROM users.user_account
            WHERE lower(email) = lower($1)
              AND deleted_at IS NULL
            LIMIT 1
          `,
          [row.email],
        );

        let userId = '';
        const exists = (existingUserRes.rowCount ?? 0) > 0;
        if (!exists) {
          const createdRes = await client.query<IdRow>(
            `
              INSERT INTO users.user_account (
                email,
                password_hash,
                status,
                first_name,
                last_name,
                created_by_user_id,
                updated_by_user_id
              )
              VALUES (
                $1,
                $2,
                $3::users.user_status,
                $4,
                $5,
                $6,
                $6
              )
              RETURNING id
            `,
            [
              row.email,
              row.passwordHash,
              row.status,
              row.firstName,
              row.lastName,
              input.actorUserId,
            ],
          );
          userId = createdRes.rows[0].id;
          createdUsers += 1;
        } else {
          userId = existingUserRes.rows[0].id;
          await client.query(
            `
              UPDATE users.user_account
              SET first_name = $2,
                  last_name = $3,
                  status = $4::users.user_status,
                  password_hash = $5,
                  updated_at = now(),
                  updated_by_user_id = $6
              WHERE id = $1
            `,
            [userId, row.firstName, row.lastName, row.status, row.passwordHash, input.actorUserId],
          );
          updatedUsers += 1;
        }

        const roleRes = await client.query<RoleAssignmentExistingRow>(
          `
            SELECT id, is_active
            FROM users.user_role_assignment
            WHERE user_id = $1
              AND role = $2::users.role_code
              AND scope_type = $3::users.role_scope_type
              AND COALESCE(scope_ref_id, '00000000-0000-0000-0000-000000000000'::uuid) =
                  COALESCE($4::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
            ORDER BY is_active DESC
            LIMIT 1
          `,
          [userId, row.role, row.scopeType, row.scopeRefId ?? null],
        );

        if ((roleRes.rowCount ?? 0) === 0) {
          await client.query(
            `
              INSERT INTO users.user_role_assignment (
                user_id,
                role,
                scope_type,
                scope_ref_id,
                is_active,
                active_from,
                created_by_user_id,
                updated_by_user_id
              )
              VALUES (
                $1,
                $2::users.role_code,
                $3::users.role_scope_type,
                $4::uuid,
                TRUE,
                CURRENT_DATE,
                $5,
                $5
              )
            `,
            [userId, row.role, row.scopeType, row.scopeRefId ?? null, input.actorUserId],
          );
          createdRoles += 1;
          continue;
        }

        const existingRole = roleRes.rows[0];
        if (existingRole.is_active) {
          skippedRoles += 1;
          continue;
        }

        await client.query(
          `
            UPDATE users.user_role_assignment
            SET is_active = TRUE,
                active_until = NULL,
                updated_at = now(),
                updated_by_user_id = $2
            WHERE id = $1
          `,
          [existingRole.id, input.actorUserId],
        );
        reactivatedRoles += 1;
      }

      await client.query('COMMIT');
      return {
        processed: input.rows.length,
        createdUsers,
        updatedUsers,
        createdRoles,
        reactivatedRoles,
        skippedRoles,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async ensureCurrentMonthProgramCycle(
    client: {
      query: <T = unknown>(queryText: string, values?: unknown[]) => Promise<{ rows: T[]; rowCount?: number }>;
    },
    actorUserId: string,
  ): Promise<ProgramCycleCurrentMonthRow> {
    const now = new Date();
    const cycleYear = now.getUTCFullYear();
    const cycleMonth = now.getUTCMonth() + 1;
    const cycleCode = `${cycleYear}${String(cycleMonth).padStart(2, '0')}`;
    const periodStart = new Date(Date.UTC(cycleYear, cycleMonth - 1, 1)).toISOString().slice(0, 10);
    const periodEnd = new Date(Date.UTC(cycleYear, cycleMonth, 0)).toISOString().slice(0, 10);

    const cycleRes = await client.query<ProgramCycleCurrentMonthRow>(
      `
        INSERT INTO municipality.program_cycle (
          cycle_code,
          cycle_year,
          cycle_month,
          period_start,
          period_end,
          points_per_student,
          status,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          250,
          'ACTIVE'::municipality.program_cycle_status,
          $6,
          $6
        )
        ON CONFLICT (cycle_year, cycle_month)
        DO UPDATE
          SET updated_at = now(),
              updated_by_user_id = EXCLUDED.updated_by_user_id
        RETURNING id, points_per_student
      `,
      [cycleCode, cycleYear, cycleMonth, periodStart, periodEnd, actorUserId],
    );

    await client.query(
      `
        INSERT INTO municipality.budget_allocation (
          program_cycle_id,
          total_budget_cents,
          status,
          created_by_user_id,
          updated_by_user_id
        )
        VALUES (
          $1,
          0,
          'PLANNED'::municipality.budget_status,
          $2,
          $2
        )
        ON CONFLICT (program_cycle_id)
        DO NOTHING
      `,
      [cycleRes.rows[0].id, actorUserId],
    );

    return cycleRes.rows[0];
  }

  private async createDocumentRecord(
    client: {
      query: <T = unknown>(queryText: string, values?: unknown[]) => Promise<{ rows: T[] }>;
    },
    input: {
      storageProvider: string;
      bucketName: string;
      objectKey: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      checksumSha256: string;
      documentType: string;
      uploadedByUserId: string;
    },
  ): Promise<string> {
    const documentRes = await client.query<IdRow>(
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
          $8::audit.document_type,
          $9,
          $9,
          $9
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
        input.documentType,
        input.uploadedByUserId,
      ],
    );

    const documentId = documentRes.rows[0].id;
    await client.query(
      `
        INSERT INTO audit.document_validation (
          document_id,
          validation_status,
          created_by_user_id
        )
        VALUES (
          $1,
          'PENDING'::audit.document_validation_status,
          $2
        )
      `,
      [documentId, input.uploadedByUserId],
    );

    return documentId;
  }

  private async createDocumentLink(
    client: {
      query: (queryText: string, values?: unknown[]) => Promise<unknown>;
    },
    input: {
      documentId: string;
      entityIdRef: string;
      linkedByUserId: string;
    },
  ): Promise<void> {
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
          'SCHOOLS'::audit.domain_name,
          'beneficiary_application',
          $2,
          'IDENTITY_PROOF'::audit.document_link_purpose,
          $3,
          $3
        )
        ON CONFLICT (document_id, domain_name, entity_name, entity_id_ref, link_purpose)
        DO NOTHING
      `,
      [input.documentId, input.entityIdRef, input.linkedByUserId],
    );
  }
}
