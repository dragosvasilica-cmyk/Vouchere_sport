import { Inject, Injectable } from '@nestjs/common';
import { AuthRequestContext } from '../../common/auth/auth-request-context.interface';
import { AttendanceGridQueryDto } from './dto/attendance-grid-query.dto';
import { CalculateEligibilityDto } from './dto/calculate-eligibility.dto';
import { CloseMonthDto } from './dto/close-month.dto';
import { DocumentValidationDto } from './dto/document-validation.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';
import { ReopenMonthDto } from './dto/reopen-month.dto';
import { ScanVoucherDto } from './dto/scan-voucher.dto';
import { UploadMedicalDocumentDto } from './dto/upload-medical-document.dto';
import { AttendanceChangeReason, AttendanceSource, AttendanceStatus } from './attendance.types';
import { ATTENDANCE_REPOSITORY, AttendanceRepository } from './repositories/attendance.repository';

@Injectable()
export class AttendanceService {
  constructor(
    @Inject(ATTENDANCE_REPOSITORY) private readonly attendanceRepository: AttendanceRepository,
  ) {}

  async getGrid(query: AttendanceGridQueryDto) {
    const rows = await this.attendanceRepository.getGrid({
      affiliateId: query.affiliateId,
      programCycleId: query.programCycleId,
      trainingGroupId: query.trainingGroupId,
    });
    return {
      affiliateId: query.affiliateId,
      programCycleId: query.programCycleId,
      count: rows.length,
      rows,
    };
  }

  async scanVoucher(actor: AuthRequestContext, dto: ScanVoucherDto) {
    return this.attendanceRepository.scanVoucher({
      affiliateId: dto.affiliateId,
      tokenCode: dto.tokenCode.trim(),
      actorUserId: actor.userId,
      trainingGroupId: dto.trainingGroupId,
      trainingGroupName: dto.trainingGroupName?.trim() || undefined,
      sessionDurationMinutes: dto.sessionDurationMinutes,
      sessionStartsHour: dto.sessionStartsHour,
    });
  }

  async markPresent(actor: AuthRequestContext, dto: MarkAttendanceDto) {
    return this.attendanceRepository.transitionAttendance({
      affiliateId: dto.affiliateId,
      plannedSessionId: dto.plannedSessionId,
      enrollmentId: dto.enrollmentId,
      studentId: dto.studentId,
      actorUserId: actor.userId,
      targetStatus: AttendanceStatus.Present,
      source: AttendanceSource.ManualClick,
      reason: AttendanceChangeReason.ManualUpdate,
      note: dto.note,
    });
  }

  async resetAbsent(actor: AuthRequestContext, dto: MarkAttendanceDto) {
    return this.attendanceRepository.transitionAttendance({
      affiliateId: dto.affiliateId,
      plannedSessionId: dto.plannedSessionId,
      enrollmentId: dto.enrollmentId,
      studentId: dto.studentId,
      actorUserId: actor.userId,
      targetStatus: AttendanceStatus.AbsentNeutral,
      source: AttendanceSource.ManualClick,
      reason: AttendanceChangeReason.ManualUpdate,
      note: dto.note,
    });
  }

  async markMedicalPending(actor: AuthRequestContext, dto: MarkAttendanceDto) {
    return this.attendanceRepository.transitionAttendance({
      affiliateId: dto.affiliateId,
      plannedSessionId: dto.plannedSessionId,
      enrollmentId: dto.enrollmentId,
      studentId: dto.studentId,
      actorUserId: actor.userId,
      targetStatus: AttendanceStatus.MedicalPendingDocument,
      source: AttendanceSource.ManualClick,
      reason: AttendanceChangeReason.ManualUpdate,
      note: dto.note,
    });
  }

  async uploadMedicalDocument(actor: AuthRequestContext, dto: UploadMedicalDocumentDto) {
    return this.attendanceRepository.uploadMedicalDocument({
      affiliateId: dto.affiliateId,
      plannedSessionId: dto.plannedSessionId,
      enrollmentId: dto.enrollmentId,
      studentId: dto.studentId,
      actorUserId: actor.userId,
      storageProvider: dto.storageProvider,
      bucketName: dto.bucketName,
      objectKey: dto.objectKey,
      fileName: dto.fileName,
      mimeType: dto.mimeType,
      fileSizeBytes: dto.fileSizeBytes,
      checksumSha256: dto.checksumSha256,
      medicalReasonNote: dto.medicalReasonNote,
    });
  }

  async validateMedicalDocument(actor: AuthRequestContext, dto: DocumentValidationDto) {
    return this.attendanceRepository.validateMedicalDocument({
      attendanceRecordId: dto.attendanceRecordId,
      documentId: dto.documentId,
      actorUserId: actor.userId,
    });
  }

  async rejectMedicalDocument(actor: AuthRequestContext, dto: DocumentValidationDto) {
    return this.attendanceRepository.rejectMedicalDocument({
      attendanceRecordId: dto.attendanceRecordId,
      documentId: dto.documentId,
      actorUserId: actor.userId,
      reason: dto.reason,
    });
  }

  async closeMonth(actor: AuthRequestContext, dto: CloseMonthDto) {
    return this.attendanceRepository.closeMonth({
      affiliateId: dto.affiliateId,
      programCycleId: dto.programCycleId,
      actorUserId: actor.userId,
    });
  }

  async reopenMonth(actor: AuthRequestContext, dto: ReopenMonthDto) {
    return this.attendanceRepository.reopenMonth({
      affiliateId: dto.affiliateId,
      programCycleId: dto.programCycleId,
      actorUserId: actor.userId,
      reason: dto.reason,
    });
  }

  async calculateEligibility(actor: AuthRequestContext, dto: CalculateEligibilityDto) {
    return this.attendanceRepository.calculateEligibility({
      affiliateId: dto.affiliateId,
      programCycleId: dto.programCycleId,
      actorUserId: actor.userId,
    });
  }
}
