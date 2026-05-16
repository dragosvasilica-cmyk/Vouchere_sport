import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ListSchoolClassesDto {
  @IsUuidLike()
  schoolId!: string;

  @IsOptional()
  @Matches(/^[0-9]{4}-[0-9]{4}$/)
  academicYear?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
