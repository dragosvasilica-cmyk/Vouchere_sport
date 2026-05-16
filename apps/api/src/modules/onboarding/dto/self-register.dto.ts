import { IsEmail, IsEnum, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';
import { RelationshipType } from './link-student.dto';

export class SelfRegisterDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsString()
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MaxLength(100)
  lastName!: string;

  @IsString()
  @MaxLength(100)
  studentFirstName!: string;

  @IsString()
  @MaxLength(100)
  studentLastName!: string;

  @IsUuidLike()
  schoolId!: string;

  @IsUuidLike()
  affiliateId!: string;

  @Matches(/^[0-9]{4}-[0-9]{4}$/)
  academicYear!: string;

  @IsEnum(RelationshipType)
  relationshipType!: RelationshipType;
}
