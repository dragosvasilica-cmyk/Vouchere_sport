import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class ApproveBeneficiaryApplicationDto {
  @IsUuidLike()
  applicationId!: string;

  @IsUuidLike()
  schoolId!: string;
}

