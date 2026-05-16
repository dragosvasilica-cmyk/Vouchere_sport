import { Module } from '@nestjs/common';
import { CredentialsService } from '../../common/security/credentials.service';
import { AuthModule } from '../auth/auth.module';
import { OnboardingController } from './onboarding.controller';
import { OnboardingPublicController } from './onboarding-public.controller';
import { OnboardingService } from './onboarding.service';
import { ONBOARDING_REPOSITORY } from './repositories/onboarding.repository';
import { PostgresOnboardingRepository } from './repositories/postgres-onboarding.repository';

@Module({
  imports: [AuthModule],
  controllers: [OnboardingController, OnboardingPublicController],
  providers: [
    PostgresOnboardingRepository,
    OnboardingService,
    CredentialsService,
    {
      provide: ONBOARDING_REPOSITORY,
      useExisting: PostgresOnboardingRepository,
    },
  ],
})
export class OnboardingModule {}
