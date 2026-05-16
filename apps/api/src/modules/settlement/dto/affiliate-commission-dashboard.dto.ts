import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class AffiliateCommissionDashboardDto {
  @IsUuidLike()
  affiliateId!: string;
}

