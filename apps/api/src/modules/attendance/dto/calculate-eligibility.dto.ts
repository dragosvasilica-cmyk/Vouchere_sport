import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class CalculateEligibilityDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  programCycleId!: string;
}
