import { IsOptional } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class GenerateProposalsDto {
  @IsUuidLike()
  programCycleId!: string;

  @IsOptional()
  @IsUuidLike()
  affiliateId?: string;
}
