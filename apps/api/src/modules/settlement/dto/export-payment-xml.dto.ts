import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ExportPaymentXmlDto {
  @IsUuidLike()
  paymentBatchId!: string;
}
