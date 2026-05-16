import { IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class MarkAttendanceDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  plannedSessionId!: string;

  @IsUuidLike()
  enrollmentId!: string;

  @IsUuidLike()
  studentId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
