import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ConfirmProposalDto {
  @IsUuidLike()
  programCycleId!: string;

  @IsUuidLike()
  affiliateId!: string;
}
