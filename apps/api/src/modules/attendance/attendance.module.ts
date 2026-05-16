import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ATTENDANCE_REPOSITORY } from './repositories/attendance.repository';
import { PostgresAttendanceRepository } from './repositories/postgres-attendance.repository';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [AuthModule],
  controllers: [AttendanceController],
  providers: [
    PostgresAttendanceRepository,
    AttendanceService,
    {
      provide: ATTENDANCE_REPOSITORY,
      useExisting: PostgresAttendanceRepository,
    },
  ],
})
export class AttendanceModule {}
