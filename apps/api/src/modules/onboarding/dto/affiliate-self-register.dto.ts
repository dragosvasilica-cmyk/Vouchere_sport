import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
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

export enum PublicStorageProvider {
  S3 = 'S3',
  Minio = 'MINIO',
  AzureBlob = 'AZURE_BLOB',
  Local = 'LOCAL',
}

export enum AffiliatePublicDocumentType {
  FiscalCertificate = 'FISCAL_CERTIFICATE',
  Logo = 'AFFILIATE_LOGO',
  Other = 'OTHER',
}

export enum AffiliateLegalForm {
  OngAsociatie = 'ONG_ASOCIATIE',
  Srl = 'SRL',
  ClubDreptPublic = 'CLUB_DREPT_PUBLIC',
  AltaForma = 'ALTA_FORMA',
}

export class AffiliateSportSelectionDto {
  @IsString()
  @MaxLength(50)
  sportCode!: string;

  @IsString()
  @MaxLength(100)
  sportName!: string;
}

export class AffiliateSelfRegisterDocumentDto {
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
  @IsEnum(AffiliatePublicDocumentType)
  documentType?: AffiliatePublicDocumentType;
}

export class AffiliateSelfRegisterDto {
  @IsEmail()
  @MaxLength(255)
  managerEmail!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  managerPassword!: string;

  @IsString()
  @MaxLength(100)
  managerFirstName!: string;

  @IsString()
  @MaxLength(100)
  managerLastName!: string;

  @IsString()
  @MaxLength(255)
  legalName!: string;

  @IsEnum(AffiliateLegalForm)
  legalForm!: AffiliateLegalForm;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  tradeName?: string;

  @IsString()
  @MaxLength(50)
  taxId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationNo?: string;

  @IsString()
  @MaxLength(500)
  headOfficeAddress!: string;

  @IsString()
  @MaxLength(34)
  @Matches(/^RO[A-Z0-9]{22}$/)
  iban!: string;

  @IsString()
  @MaxLength(30)
  bankCode!: string;

  @IsString()
  @MaxLength(100)
  cisNumber!: string;

  @IsString()
  @MaxLength(150)
  legalRepresentativeFullName!: string;

  @IsString()
  @Matches(/^[0-9]{13}$/)
  legalRepresentativeCnp!: string;

  @IsString()
  @MaxLength(150)
  platformOperatorFullName!: string;

  @IsString()
  @MaxLength(20)
  @Matches(/^\+?[0-9]{9,15}$/)
  platformOperatorPhone!: string;

  @IsString()
  @MaxLength(20)
  @Matches(/^\+?[0-9]{9,15}$/)
  contactPhone!: string;

  @IsEmail()
  @MaxLength(255)
  contactEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  publicCity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  publicWebsite?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  publicDescription?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AffiliateSportSelectionDto)
  sports!: AffiliateSportSelectionDto[];

  @IsBoolean()
  @Equals(true, {
    message: 'Declaratia privind lipsa datoriilor fiscale este obligatorie.',
  })
  declarationTaxClearance!: boolean;

  @IsBoolean()
  @Equals(true, {
    message: 'Declaratia privind integritatea personalului este obligatorie.',
  })
  declarationStaffIntegrity!: boolean;

  @IsBoolean()
  @Equals(true, { message: 'Acordul GDPR si termenii platformei sunt obligatorii.' })
  declarationGdprTerms!: boolean;

  @IsBoolean()
  @Equals(true, {
    message: 'Declaratia privind afilierea la federatii pe toate ramurile este obligatorie.',
  })
  declarationFederation!: boolean;

  @IsBoolean()
  @Equals(true, {
    message:
      'Acceptarea contractului cu SC Footpool SRL (comision 5%) este obligatorie pentru inscriere.',
  })
  acceptPlatformContract!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  contractVersion?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AffiliateSelfRegisterDocumentDto)
  documents!: AffiliateSelfRegisterDocumentDto[];
}
