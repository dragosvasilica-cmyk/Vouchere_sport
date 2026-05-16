import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ListPendingBeneficiaryApplicationsDto {
  @IsUuidLike()
  schoolId!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
