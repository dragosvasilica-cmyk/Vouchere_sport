import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class GetAffiliateProfileDto {
  @IsUuidLike()
  affiliateId!: string;
}

