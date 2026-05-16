import { IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class DocumentValidationDto {
  @IsUuidLike()
  attendanceRecordId!: string;

  @IsUuidLike()
  documentId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
