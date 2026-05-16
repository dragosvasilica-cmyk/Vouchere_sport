import { IsEnum } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export enum AffiliateMemberRole {
  Manager = 'MANAGER',
  Coach = 'COACH',
  Staff = 'STAFF',
}

export class AssignAffiliateMemberDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsUuidLike()
  userId!: string;

  @IsEnum(AffiliateMemberRole)
  memberRole!: AffiliateMemberRole;
}
