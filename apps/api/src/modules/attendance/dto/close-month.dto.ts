import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class CloseMonthDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  programCycleId!: string;
}
