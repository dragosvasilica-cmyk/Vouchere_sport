import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../common/validation/is-uuid-like.decorator';

export class UpdateAffiliatePublicProfileDto {
  @IsUuidLike()
  affiliateId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  tradeName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  publicCity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  publicWebsite?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  publicDescription?: string;
}

