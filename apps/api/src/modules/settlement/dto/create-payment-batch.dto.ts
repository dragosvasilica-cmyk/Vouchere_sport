import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class CreatePaymentBatchDto {
  @IsUuidLike()
  programCycleId!: string;
}
