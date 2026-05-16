import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ApproveProposalDto {
  @IsUuidLike()
  proposalId!: string;
}
