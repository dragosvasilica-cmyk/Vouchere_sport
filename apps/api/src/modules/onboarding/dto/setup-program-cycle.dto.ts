import { IsDateString, IsInt, IsOptional, IsPositive, Max, Min } from 'class-validator';

export class SetupProgramCycleDto {
  @IsInt()
  @Min(2000)
  cycleYear!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  cycleMonth!: number;

  @IsDateString()
  periodStart!: string;

  @IsDateString()
  periodEnd!: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  pointsPerStudent?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalBudgetCents?: number;
}
