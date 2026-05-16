import { IsEnum } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export enum RelationshipType {
  Mother = 'MOTHER',
  Father = 'FATHER',
  Guardian = 'GUARDIAN',
  Other = 'OTHER',
}

export class LinkStudentDto {
  @IsUuidLike()
  studentId!: string;

  @IsEnum(RelationshipType)
  relationshipType!: RelationshipType;
}
