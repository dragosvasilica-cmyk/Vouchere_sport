import { IsEnum, IsOptional, IsString, Matches } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export enum EnrollmentValidationStatus {
  Validated = 'VALIDATED',
  Rejected = 'REJECTED',
}

export class ValidateStudentDto {
  @IsUuidLike()
  schoolId!: string;

  @IsUuidLike()
  studentId!: string;

  @Matches(/^[0-9]{4}-[0-9]{4}$/)
  academicYear!: string;

  @IsEnum(EnrollmentValidationStatus)
  status!: EnrollmentValidationStatus;

  @IsOptional()
  @IsString()
  rejectionReason?: string;
}
