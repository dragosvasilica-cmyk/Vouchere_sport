import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ListPaymentBatchesDto {
  @IsOptional()
  @IsUuidLike()
  programCycleId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
