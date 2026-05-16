import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export enum TreasuryItemStatus {
  Confirmed = 'CONFIRMED',
  Failed = 'FAILED',
}

export class ReconcilePaymentItemDto {
  @IsUuidLike()
  paymentBatchItemId!: string;

  @IsEnum(TreasuryItemStatus)
  status!: TreasuryItemStatus;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  failureReason?: string;
}
