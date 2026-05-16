import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ImportUsersCsvDto {
  @IsString()
  @MinLength(1)
  csvContent!: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  defaultPassword?: string;
}
