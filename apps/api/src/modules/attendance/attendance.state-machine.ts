import { BadRequestException } from '@nestjs/common';
import { AttendanceStatus } from './attendance.types';

const TRANSITIONS: Record<AttendanceStatus, Set<AttendanceStatus>> = {
  [AttendanceStatus.AbsentNeutral]: new Set([
    AttendanceStatus.AbsentNeutral,
    AttendanceStatus.Present,
    AttendanceStatus.MedicalPendingDocument,
  ]),
  [AttendanceStatus.Present]: new Set([
    AttendanceStatus.Present,
    AttendanceStatus.AbsentNeutral,
    AttendanceStatus.MedicalPendingDocument,
  ]),
  [AttendanceStatus.MedicalPendingDocument]: new Set([
    AttendanceStatus.MedicalPendingDocument,
    AttendanceStatus.AbsentNeutral,
    AttendanceStatus.Present,
    AttendanceStatus.MedicalValid,
    AttendanceStatus.MedicalRejected,
  ]),
  [AttendanceStatus.MedicalValid]: new Set([
    AttendanceStatus.MedicalValid,
    AttendanceStatus.MedicalPendingDocument,
    AttendanceStatus.AbsentNeutral,
    AttendanceStatus.Present,
  ]),
  [AttendanceStatus.MedicalRejected]: new Set([
    AttendanceStatus.MedicalRejected,
    AttendanceStatus.MedicalPendingDocument,
    AttendanceStatus.AbsentNeutral,
    AttendanceStatus.Present,
  ]),
};

export function assertAttendanceTransition(
  from: AttendanceStatus,
  to: AttendanceStatus,
  options?: { requireDocumentForMedicalValid?: boolean; medicalDocumentIdRef?: string },
): void {
  const allowed = TRANSITIONS[from];
  if (!allowed?.has(to)) {
    throw new BadRequestException(`Invalid attendance transition from ${from} to ${to}`);
  }

  if (
    options?.requireDocumentForMedicalValid &&
    to === AttendanceStatus.MedicalValid &&
    !options.medicalDocumentIdRef
  ) {
    throw new BadRequestException('Medical valid status requires attached medical document');
  }
}

