import { IsOptional } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class AttendanceGridQueryDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  programCycleId!: string;

  @IsOptional()
  @IsUuidLike()
  trainingGroupId?: string;
}
