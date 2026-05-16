import { IsEnum, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { MarkAttendanceDto } from './mark-attendance.dto';

export enum StorageProvider {
  S3 = 'S3',
  Minio = 'MINIO',
  AzureBlob = 'AZURE_BLOB',
  Local = 'LOCAL',
}

export class UploadMedicalDocumentDto extends MarkAttendanceDto {
  @IsEnum(StorageProvider)
  storageProvider!: StorageProvider;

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
  @IsString()
  @MaxLength(500)
  medicalReasonNote?: string;
}
