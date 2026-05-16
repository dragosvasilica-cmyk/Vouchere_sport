import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ConfirmCommissionObligationDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  obligationId!: string;
}

