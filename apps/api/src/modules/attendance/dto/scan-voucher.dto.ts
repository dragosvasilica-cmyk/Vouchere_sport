import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ScanVoucherDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsString()
  @MaxLength(128)
  tokenCode!: string;

  @IsOptional()
  @IsUuidLike()
  trainingGroupId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  trainingGroupName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  sessionDurationMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(23)
  sessionStartsHour?: number;
}
