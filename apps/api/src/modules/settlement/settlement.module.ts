import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';
import { PostgresSettlementRepository } from './repositories/postgres-settlement.repository';
import { SETTLEMENT_REPOSITORY } from './repositories/settlement.repository';

@Module({
  imports: [AuthModule],
  controllers: [SettlementController],
  providers: [
    PostgresSettlementRepository,
    SettlementService,
    {
      provide: SETTLEMENT_REPOSITORY,
      useExisting: PostgresSettlementRepository,
    },
  ],
})
export class SettlementModule {}
