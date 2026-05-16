import { IsString, MaxLength, MinLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ContestCommissionObligationDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  obligationId!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason!: string;
}

