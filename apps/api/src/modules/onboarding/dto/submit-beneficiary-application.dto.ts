import {
  Equals,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';
import { PublicStorageProvider } from './affiliate-self-register.dto';

export enum BeneficiaryDocumentType {
  EnrollmentProof = 'ENROLLMENT_PROOF',
}

export class BeneficiaryDocumentInputDto {
  @IsEnum(PublicStorageProvider)
  storageProvider!: PublicStorageProvider;

  @IsString()
  @MaxLength(255)
  bucketName!: string;

  @IsString()
  @MaxLength(1024)
  objectKey!: string;

  @IsString()
  @MaxLength(255)
  fileName!: string;

  @IsString()
  @MaxLength(120)
  mimeType!: string;

  @IsInt()
  @Min(1)
  fileSizeBytes!: number;

  @IsString()
  @Matches(/^[A-Fa-f0-9]{64}$/)
  checksumSha256!: string;

  @IsOptional()
  @IsEnum(BeneficiaryDocumentType)
  documentType?: BeneficiaryDocumentType;
}

export class SubmitBeneficiaryApplicationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  parentFullName!: string;

  @IsString()
  @Matches(/^[0-9]{13}$/)
  parentCnp!: string;

  @IsString()
  @Matches(/^\+?[0-9]{9,15}$/)
  parentPhone!: string;

  @IsEmail()
  @MaxLength(255)
  parentEmail!: string;

  @IsUuidLike()
  addressStreetId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  addressNumber!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  addressBlock!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  addressStaircase!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  addressApartment!: string;

  @ValidateNested()
  @Type(() => BeneficiaryDocumentInputDto)
  parentIdentityDocument!: BeneficiaryDocumentInputDto;

  @IsString()
  @MinLength(3)
  @MaxLength(150)
  studentFullName!: string;

  @IsString()
  @Matches(/^[0-9]{13}$/)
  studentCnp!: string;

  @IsUuidLike()
  schoolId!: string;

  @IsUuidLike()
  classId!: string;

  @ValidateNested()
  @Type(() => BeneficiaryDocumentInputDto)
  studentIdentityDocument!: BeneficiaryDocumentInputDto;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  sportCode!: string;

  @IsUuidLike()
  affiliateId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  coachOrGroupName?: string;

  @Matches(/^[0-9]{4}-[0-9]{4}$/)
  academicYear!: string;

  @IsBoolean()
  @Equals(true, { message: 'Declaratia de finantare unica este obligatorie.' })
  declarationSingleFunding!: boolean;

  @IsBoolean()
  @Equals(true, { message: 'Asumarea frecventei este obligatorie.' })
  declarationAttendance!: boolean;

  @IsBoolean()
  @Equals(true, { message: 'Acordul GDPR este obligatoriu.' })
  declarationGdpr!: boolean;

  @IsBoolean()
  @Equals(true, { message: 'Declaratia de actualizare profil este obligatorie.' })
  declarationProfileUpdate!: boolean;
}

