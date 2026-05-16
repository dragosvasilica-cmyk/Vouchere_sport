import { IsString, MaxLength, MinLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ReopenMonthDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  programCycleId!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
